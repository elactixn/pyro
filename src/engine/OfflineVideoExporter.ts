import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';
import { FIREWORK_BY_ID } from '../data/catalog';
import { BargeRack, ShowCue } from '../types/pyro';
import { AmbientLife } from './AmbientLife';
import { AudioEngine } from './AudioEngine';
import { DroneSwarmEmitter } from './DroneSwarmEmitter';
import { FireworkEngine } from './FireworkEngine';
import { NPCManager } from './NPCManager';
import { PlayerController } from './PlayerController';
import { PyroMusicSync } from './PyroMusicSync';
import { SceneManager } from './SceneManager';
import { ShopWorld } from './ShopWorld';
import { VenueBuilder } from './VenueBuilder';
import { WaterAndSky } from './WaterAndSky';

export type ExportResolutionId = '720p' | '1080p' | 'vertical_9_16';
export type ExportFps = 30 | 60;
export type ExportQualityId = 'standard' | 'high' | 'master';

export interface ResolutionSpec {
  id: ExportResolutionId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  aspectLabel: string;
}

export const EXPORT_RESOLUTIONS: Record<ExportResolutionId, ResolutionSpec> = {
  '720p': {
    id: '720p',
    label: 'HD 720p',
    shortLabel: '720p',
    width: 1280,
    height: 720,
    aspectLabel: '16:9',
  },
  '1080p': {
    id: '1080p',
    label: 'Full HD 1080p',
    shortLabel: '1080p',
    width: 1920,
    height: 1080,
    aspectLabel: '16:9',
  },
  vertical_9_16: {
    id: 'vertical_9_16',
    label: 'Vertical Shorts / Reels',
    shortLabel: '1080x1920',
    width: 1080,
    height: 1920,
    aspectLabel: '9:16',
  },
};

export interface QualitySpec {
  id: ExportQualityId;
  label: string;
  bitrate: number;
  subtitle: string;
}

export const EXPORT_QUALITIES: Record<ExportQualityId, QualitySpec> = {
  standard: {
    id: 'standard',
    label: 'Standard',
    bitrate: 6_000_000,
    subtitle: '6 Mbps · Fast shareable file',
  },
  high: {
    id: 'high',
    label: 'High',
    bitrate: 12_000_000,
    subtitle: '12 Mbps · Crisp trails & water reflections',
  },
  master: {
    id: 'master',
    label: 'Master',
    bitrate: 20_000_000,
    subtitle: '20 Mbps · Archival pyromusical quality',
  },
};

export interface OfflineExportConfig {
  presetName: string;
  presetId: string | null;
  startSec: number;
  endSec: number;
  totalShowDuration: number;
  resolution: ExportResolutionId;
  fps: ExportFps;
  quality: ExportQualityId;
  cues: ShowCue[];
  barges: BargeRack[];
  windStrength: number;
  syncOffsetSec: number;
  musicVolume: number;
  sfxVolume: number;
  realisticSfxDelay: boolean;
  includeAudio: boolean;
}

export interface OfflineExportProgress {
  phase: 'preparing' | 'mixing_audio' | 'preroll' | 'rendering' | 'finalizing' | 'done' | 'canceled';
  currentFrame: number;
  totalFrames: number;
  percent: number;
  elapsedRealSec: number;
  etaSec: number | null;
  encoderMode: 'webcodecs_mp4' | 'mediarecorder_webm';
  statusText: string;
}

export interface ExportCapabilityReport {
  webCodecsAvailable: boolean;
  mp4VideoSupported: boolean;
  aacAudioSupported: boolean;
  opusAudioSupported: boolean;
  mediaRecorderFallbackAvailable: boolean;
  recommendedMode: 'webcodecs_mp4' | 'mediarecorder_webm' | 'unsupported';
  detailLabel: string;
}

export interface ExportEngineContext {
  sceneManager: SceneManager;
  waterAndSky: WaterAndSky;
  venueBuilder: VenueBuilder;
  fireworkEngine: FireworkEngine;
  droneSwarm: DroneSwarmEmitter;
  shopWorld: ShopWorld;
  npcManager: NPCManager;
  ambientLife: AmbientLife;
  controller: PlayerController;
  audio: AudioEngine;
  pyroMusicSync: PyroMusicSync;
}

export interface OfflineExportResult {
  fileName: string;
  mimeType: string;
  byteLength: number;
  durationSec: number;
  totalFrames: number;
  encoderMode: 'webcodecs_mp4' | 'mediarecorder_webm';
}

const OFFLINE_SAMPLE_RATE = 48000;

function sanitizeExportFileName(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_\-\s]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 48);
  return cleaned || 'PyroEmpire_Show';
}

function triggerFileDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 8000);
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

/**
 * Checks whether WebCodecs H.264 + AAC MP4 encoding is available in this browser
 * for the target resolution/FPS/bitrate, or if MediaRecorder WebM fallback should be used.
 */
export async function probeExportCapabilities(
  resolution: ExportResolutionId = '1080p',
  fps: ExportFps = 60,
  quality: ExportQualityId = 'high',
): Promise<ExportCapabilityReport> {
  const res = EXPORT_RESOLUTIONS[resolution];
  const qual = EXPORT_QUALITIES[quality];
  const webCodecsAvailable = typeof VideoEncoder !== 'undefined';

  let mp4VideoSupported = false;
  if (webCodecsAvailable) {
    try {
      const avcProfiles = ['avc1.640032', 'avc1.640028', 'avc1.4D002A', 'avc1.42001F'];
      for (const codec of avcProfiles) {
        try {
          const check = await VideoEncoder.isConfigSupported({
            codec,
            width: res.width,
            height: res.height,
            bitrate: qual.bitrate,
            framerate: fps,
          });
          if (check.supported) {
            mp4VideoSupported = true;
            break;
          }
        } catch {
          // Try next H.264 profile
        }
      }
      if (!mp4VideoSupported) {
        mp4VideoSupported = await canEncodeVideo('avc', {
          width: res.width,
          height: res.height,
          bitrate: qual.bitrate,
        });
      }
    } catch {
      mp4VideoSupported = false;
    }
  }

  let aacAudioSupported = false;
  let opusAudioSupported = false;
  if (typeof AudioEncoder !== 'undefined') {
    try {
      aacAudioSupported = await canEncodeAudio('aac', {
        numberOfChannels: 2,
        sampleRate: OFFLINE_SAMPLE_RATE,
        bitrate: 192_000,
      });
    } catch {
      aacAudioSupported = false;
    }
    try {
      opusAudioSupported = await canEncodeAudio('opus', {
        numberOfChannels: 2,
        sampleRate: OFFLINE_SAMPLE_RATE,
        bitrate: 160_000,
      });
    } catch {
      opusAudioSupported = false;
    }
  }

  const mediaRecorderFallbackAvailable =
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';

  if (mp4VideoSupported) {
    return {
      webCodecsAvailable,
      mp4VideoSupported: true,
      aacAudioSupported,
      opusAudioSupported,
      mediaRecorderFallbackAvailable,
      recommendedMode: 'webcodecs_mp4',
      detailLabel: aacAudioSupported
        ? 'WebCodecs H.264 MP4 + AAC (Frame-Accurate Offline Render)'
        : opusAudioSupported
          ? 'WebCodecs H.264 MP4 + Opus (Frame-Accurate Offline Render)'
          : 'WebCodecs H.264 MP4 (Video Only — Audio Encoder Unavailable)',
    };
  }

  if (mediaRecorderFallbackAvailable) {
    return {
      webCodecsAvailable,
      mp4VideoSupported: false,
      aacAudioSupported,
      opusAudioSupported,
      mediaRecorderFallbackAvailable: true,
      recommendedMode: 'mediarecorder_webm',
      detailLabel: 'Browser WebM Fallback (WebCodecs H.264 Unavailable)',
    };
  }

  return {
    webCodecsAvailable: false,
    mp4VideoSupported: false,
    aacAudioSupported: false,
    opusAudioSupported: false,
    mediaRecorderFallbackAvailable: false,
    recommendedMode: 'unsupported',
    detailLabel: 'Video export requires Chrome, Edge, or Safari with WebCodecs/MediaRecorder.',
  };
}

/**
 * Creates a short deterministic white-noise buffer inside an OfflineAudioContext for
 * synthesizing mortar thumps, starburst booms, and crackle tails cleanly offline.
 */
function createOfflineNoiseBuffer(ctx: OfflineAudioContext, seconds = 2.0): AudioBuffer {
  const length = Math.max(1024, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 0x51a7c3d1;
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return buf;
}

/**
 * Renders the exact synchronized stereo audio mix for [startSec, endSec]:
 * - Active paired/uploaded/backing music track sliced & aligned cleanly
 * - Deterministically scheduled mortar launch thumps, starburst booms & crackle tails
 * - Broadcast soft limiter to prevent digital clipping during dense finales
 */
async function renderOfflineShowAudio(
  config: OfflineExportConfig,
  musicSource: { buffer: AudioBuffer | null; loops: boolean },
): Promise<{ mixedBuffer: AudioBuffer; musicEnergyByFrame: Float32Array }> {
  const durationSec = Math.max(0.5, config.endSec - config.startSec);
  const totalSamples = Math.max(4096, Math.ceil(durationSec * OFFLINE_SAMPLE_RATE));
  const totalFrames = Math.max(1, Math.round(durationSec * config.fps));
  const musicEnergyByFrame = new Float32Array(totalFrames);

  const offlineCtx = new OfflineAudioContext(2, totalSamples, OFFLINE_SAMPLE_RATE);

  const masterLimiter = offlineCtx.createDynamicsCompressor();
  masterLimiter.threshold.value = -2.5;
  masterLimiter.knee.value = 12;
  masterLimiter.ratio.value = 6;
  masterLimiter.attack.value = 0.003;
  masterLimiter.release.value = 0.14;
  masterLimiter.connect(offlineCtx.destination);

  // 1. Mix active music track (paired MP3, uploaded audio, or ambient backing)
  if (musicSource.buffer && config.musicVolume > 0.005) {
    const musicGain = offlineCtx.createGain();
    musicGain.gain.value = Math.max(0, Math.min(1, config.musicVolume));
    musicGain.connect(masterLimiter);

    const src = offlineCtx.createBufferSource();
    src.buffer = musicSource.buffer;
    src.loop = musicSource.loops;
    const bufDur = Math.max(0.1, musicSource.buffer.duration);
    const offset = musicSource.loops ? config.startSec % bufDur : Math.min(bufDur, Math.max(0, config.startSec));
    if (musicSource.loops || offset < bufDur - 0.05) {
      src.connect(musicGain);
      src.start(0, offset, durationSec);
    }

    // Pre-compute deterministic per-frame bass/energy envelope directly from source samples
    // so water shimmer, crowd sway, and MOA Eye wheel glow stay beat-reactive in offline export!
    const ch0 = musicSource.buffer.getChannelData(0);
    const sr = musicSource.buffer.sampleRate;
    const windowSamples = Math.max(64, Math.floor(sr / config.fps));
    for (let f = 0; f < totalFrames; f++) {
      const tAbs = config.startSec + f / config.fps;
      const samplePos = musicSource.loops
        ? Math.floor(((tAbs % bufDur) / bufDur) * ch0.length)
        : Math.floor(tAbs * sr);
      if (samplePos >= 0 && samplePos < ch0.length) {
        let sumSq = 0;
        const end = Math.min(ch0.length, samplePos + windowSamples);
        const step = Math.max(1, Math.floor((end - samplePos) / 64));
        let count = 0;
        for (let i = samplePos; i < end; i += step) {
          const v = ch0[i];
          sumSq += v * v;
          count++;
        }
        const rms = Math.sqrt(sumSq / Math.max(1, count));
        musicEnergyByFrame[f] = Math.min(1, rms * 2.4);
      }
    }
  }

  // 2. Mix deterministically scheduled firework mortar thumps & aerial starburst booms
  if (config.sfxVolume > 0.005 && config.cues.length > 0) {
    const sfxGain = offlineCtx.createGain();
    sfxGain.gain.value = Math.max(0, Math.min(1, config.sfxVolume)) * 0.72;
    sfxGain.connect(masterLimiter);

    const noiseBuffer = createOfflineNoiseBuffer(offlineCtx, 1.8);
    const bargeXById = new Map<string, number>();
    for (const b of config.barges) {
      bargeXById.set(b.id, b.position[0]);
    }

    // Cap simultaneous scheduled audio nodes during extreme 800-cue finales so offline render stays blazing fast
    const maxSfxEvents = 420;
    const relevantCues = config.cues.filter((c) => {
      const launchAt = c.launchTime ?? c.timeSeconds;
      const beatAt = c.beatTime ?? launchAt + (c.riseTime ?? 1.8);
      return (launchAt >= config.startSec - 0.1 && launchAt <= config.endSec) ||
        (beatAt >= config.startSec - 0.1 && beatAt <= config.endSec);
    });
    const stride = relevantCues.length > maxSfxEvents ? Math.ceil(relevantCues.length / maxSfxEvents) : 1;

    for (let i = 0; i < relevantCues.length; i += stride) {
      const cue = relevantCues[i];
      const item = FIREWORK_BY_ID[cue.itemId];
      if (!item || item.effectType === 'drone_formation' || cue.droneFormation) continue;

      const worldX = bargeXById.get(cue.bargeId) ?? 0;
      const panVal = Math.max(-0.85, Math.min(0.85, worldX / 95));
      const cal = Math.max(2, cue.caliberInches || item.caliberInches || 4);
      const launchRel = (cue.launchTime ?? cue.timeSeconds) - config.startSec;
      const speedOfSoundDelay = config.realisticSfxDelay ? Math.min(0.45, (72 + Math.abs(worldX) * 0.3) / 343) : 0;
      const burstRel = (cue.beatTime ?? (cue.launchTime ?? cue.timeSeconds) + (cue.riseTime ?? 1.6)) - config.startSec + speedOfSoundDelay;

      // Mortar lift thump
      if (launchRel >= 0 && launchRel < durationSec - 0.05) {
        const osc = offlineCtx.createOscillator();
        const g = offlineCtx.createGain();
        const pan = offlineCtx.createStereoPanner();
        pan.pan.value = panVal * 0.65;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(118 + Math.min(40, cal * 2), launchRel);
        osc.frequency.exponentialRampToValueAtTime(34, launchRel + 0.14);
        const amp = Math.min(0.24, 0.07 + cal * 0.011);
        g.gain.setValueAtTime(0.0001, launchRel);
        g.gain.linearRampToValueAtTime(amp, launchRel + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, launchRel + 0.17);
        osc.connect(g).connect(pan).connect(sfxGain);
        osc.start(launchRel);
        osc.stop(launchRel + 0.18);
      }

      // Aerial starburst boom & filtered crackle tail
      const isGroundOnly =
        item.effectType === 'fountain' ||
        item.effectType === 'ground_mine' ||
        item.effectType === 'comet_slice' ||
        item.effectType === 'z_fan' ||
        item.effectType === 'w_shape';
      if (!isGroundOnly && burstRel >= 0 && burstRel < durationSec - 0.08) {
        const pan = offlineCtx.createStereoPanner();
        pan.pan.value = panVal;
        pan.connect(sfxGain);

        const isSalute = item.id.includes('salute') || item.name.toLowerCase().includes('salute') || cal >= 10;
        const noiseSrc = offlineCtx.createBufferSource();
        noiseSrc.buffer = noiseBuffer;
        const filter = offlineCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(isSalute ? 2200 : 1250 + cal * 55, burstRel);
        filter.frequency.exponentialRampToValueAtTime(160, burstRel + (isSalute ? 0.55 : 0.85));

        const boomGain = offlineCtx.createGain();
        const peak = Math.min(0.42, (isSalute ? 0.28 : 0.14) + cal * 0.014);
        const decay = Math.min(1.35, 0.42 + cal * 0.065);
        boomGain.gain.setValueAtTime(0.0001, burstRel);
        boomGain.gain.linearRampToValueAtTime(peak, burstRel + 0.009);
        boomGain.gain.exponentialRampToValueAtTime(0.0001, burstRel + decay);
        noiseSrc.connect(filter).connect(boomGain).connect(pan);
        noiseSrc.start(burstRel, (i * 0.13) % 0.8, decay + 0.05);

        // Chest-thump sub-bass transient for medium/large caliber shells
        if (cal >= 5) {
          const subOsc = offlineCtx.createOscillator();
          const subGain = offlineCtx.createGain();
          subOsc.type = 'triangle';
          subOsc.frequency.setValueAtTime(84, burstRel);
          subOsc.frequency.exponentialRampToValueAtTime(26, burstRel + 0.28);
          subGain.gain.setValueAtTime(0.0001, burstRel);
          subGain.gain.linearRampToValueAtTime(Math.min(0.32, 0.09 + cal * 0.013), burstRel + 0.01);
          subGain.gain.exponentialRampToValueAtTime(0.0001, burstRel + 0.32);
          subOsc.connect(subGain).connect(pan);
          subOsc.start(burstRel);
          subOsc.stop(burstRel + 0.34);
        }
      }
    }
  }

  const mixedBuffer = await offlineCtx.startRendering();
  return { mixedBuffer, musicEnergyByFrame };
}

/**
 * Steps all 3D visual engines deterministically by a fixed timestep `dt` at show timestamp `t`.
 */
function stepSimulationDeterministic(
  ctx: ExportEngineContext,
  config: OfflineExportConfig,
  dt: number,
  showTimeSec: number,
  musicLowEnergy: number,
): void {
  ctx.fireworkEngine.update(dt, showTimeSec, showTimeSec, musicLowEnergy, config.syncOffsetSec);
  ctx.droneSwarm.update(dt, showTimeSec);

  const isPhFinaleWindow =
    config.presetId === 'piliin_mo_ang_pilipinas' &&
    showTimeSec >= 198 &&
    showTimeSec <= 265.5;
  ctx.sceneManager.setFinaleExposureTrim(isPhFinaleWindow ? 0.90 : 1.0);
  ctx.sceneManager.updateLights(dt);

  ctx.waterAndSky.update(
    showTimeSec,
    ctx.sceneManager.lightPositions,
    ctx.sceneManager.lightColors,
    ctx.sceneManager.lightIntensities,
  );
  ctx.venueBuilder.update(
    showTimeSec,
    dt,
    musicLowEnergy,
    ctx.sceneManager.dominantBurstColor,
    ctx.sceneManager.dominantBurstIntensity,
  );
  ctx.shopWorld.update(showTimeSec);
  ctx.npcManager.update(dt, showTimeSec, ctx.fireworkEngine.activeSpectacleEnergy, musicLowEnergy);
  ctx.ambientLife.update(dt, showTimeSec, config.windStrength, musicLowEnergy);

  const showProgress =
    config.totalShowDuration > 0 ? Math.max(0, Math.min(1, showTimeSec / config.totalShowDuration)) : 0;
  ctx.controller.update(
    dt,
    showTimeSec,
    showProgress,
    ctx.fireworkEngine.activeSpectacleEnergy,
    ctx.fireworkEngine.maxActiveAltitude,
    showTimeSec,
  );
}

/**
 * Graceful fallback for browsers without WebCodecs H.264: records the live WebGPU/WebGL canvas
 * + mixed audio track via MediaRecorder into a clean `.webm` file.
 */
async function exportViaMediaRecorderFallback(
  ctx: ExportEngineContext,
  config: OfflineExportConfig,
  mixedAudio: AudioBuffer | null,
  musicEnergyByFrame: Float32Array,
  onProgress: (progress: OfflineExportProgress) => void,
  signal: AbortSignal,
): Promise<OfflineExportResult> {
  const res = EXPORT_RESOLUTIONS[config.resolution];
  const qual = EXPORT_QUALITIES[config.quality];
  const durationSec = Math.max(0.5, config.endSec - config.startSec);
  const totalFrames = Math.max(1, Math.round(durationSec * config.fps));
  const startRealMs = performance.now();

  const canvas = ctx.sceneManager.renderer.domElement;
  const videoStream = canvas.captureStream(config.fps);
  const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  let audioSourceNode: AudioBufferSourceNode | null = null;
  if (mixedAudio && config.includeAudio) {
    try {
      audioCtx = new AudioContext({ sampleRate: mixedAudio.sampleRate });
      const dest = audioCtx.createMediaStreamDestination();
      audioSourceNode = audioCtx.createBufferSource();
      audioSourceNode.buffer = mixedAudio;
      audioSourceNode.connect(dest);
      combinedTracks.push(...dest.stream.getAudioTracks());
    } catch {
      audioCtx = null;
      audioSourceNode = null;
    }
  }

  const combinedStream = new MediaStream(combinedTracks);
  const preferredTypes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || 'video/webm';
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: qual.bitrate,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('MediaRecorder encoding error'));
  });

  recorder.start(250);
  if (audioSourceNode && audioCtx) {
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    audioSourceNode.start(0);
  }

  const dt = 1 / config.fps;
  const frameIntervalMs = 1000 / config.fps;
  const renderLoopStart = performance.now();

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (signal.aborted) {
        throw new DOMException('Export canceled', 'AbortError');
      }
      const showTime = config.startSec + frame * dt;
      const musicLow = musicEnergyByFrame[frame] ?? 0;
      stepSimulationDeterministic(ctx, config, dt, showTime, musicLow);
      ctx.sceneManager.render();

      if (frame % 4 === 0 || frame === totalFrames - 1) {
        const elapsedRealSec = (performance.now() - startRealMs) / 1000;
        const pct = Math.min(99, Math.round(((frame + 1) / totalFrames) * 100));
        const remaining = Math.max(0, ((totalFrames - frame - 1) * frameIntervalMs) / 1000);
        onProgress({
          phase: 'rendering',
          currentFrame: frame + 1,
          totalFrames,
          percent: pct,
          elapsedRealSec,
          etaSec: remaining,
          encoderMode: 'mediarecorder_webm',
          statusText: `Recording WebM fallback · Frame ${frame + 1} / ${totalFrames}`,
        });
      }

      const targetWallMs = renderLoopStart + (frame + 1) * frameIntervalMs;
      const sleepMs = Math.max(0, targetWallMs - performance.now());
      await new Promise((r) => window.setTimeout(r, sleepMs));
    }
  } finally {
    try {
      audioSourceNode?.stop();
    } catch {
      // ignore
    }
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    await stoppedPromise.catch(() => {});
    combinedTracks.forEach((t) => t.stop());
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }
  }

  const blob = new Blob(chunks, { type: 'video/webm' });
  const fileName = `${sanitizeExportFileName(config.presetName)}_${res.shortLabel}_${config.fps}fps.webm`;
  triggerFileDownload(blob, fileName);

  return {
    fileName,
    mimeType: 'video/webm',
    byteLength: blob.size,
    durationSec,
    totalFrames,
    encoderMode: 'mediarecorder_webm',
  };
}

/**
 * Main deterministic Offline Performance Video Exporter.
 * Pauses live playback, locks exact pixel export dimensions, mixes synced music + firework SFX
 * via OfflineAudioContext, steps every simulation system at fixed `dt = 1 / fps`, and muxes
 * a frame-accurate H.264/AAC `.mp4` via WebCodecs + mediabunny (with WebM fallback).
 */
export async function exportShowOffline(
  ctx: ExportEngineContext,
  config: OfflineExportConfig,
  onProgress: (progress: OfflineExportProgress) => void,
  signal: AbortSignal,
): Promise<OfflineExportResult> {
  const startRealMs = performance.now();
  const res = EXPORT_RESOLUTIONS[config.resolution];
  const qual = EXPORT_QUALITIES[config.quality];
  const clampedStart = Math.max(0, config.startSec);
  const clampedEnd = Math.max(clampedStart + 0.5, config.endSec);
  const durationSec = clampedEnd - clampedStart;
  const totalFrames = Math.max(1, Math.round(durationSec * config.fps));
  const dt = 1 / config.fps;

  const normalizedConfig: OfflineExportConfig = {
    ...config,
    startSec: clampedStart,
    endSec: clampedEnd,
  };

  onProgress({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames,
    percent: 1,
    elapsedRealSec: 0,
    etaSec: null,
    encoderMode: 'webcodecs_mp4',
    statusText: 'Checking WebCodecs H.264 & AAC encoder support…',
  });

  const caps = await probeExportCapabilities(config.resolution, config.fps, config.quality);
  if (caps.recommendedMode === 'unsupported') {
    throw new Error('Your browser does not support WebCodecs or MediaRecorder canvas video export.');
  }

  const encoderMode = caps.recommendedMode;

  // Step 1: Render deterministic offline mixed stereo audio (paired music + synthesized firework SFX)
  let mixedAudio: AudioBuffer | null = null;
  let musicEnergyByFrame: Float32Array<ArrayBufferLike> = new Float32Array(totalFrames);

  if (normalizedConfig.includeAudio) {
    onProgress({
      phase: 'mixing_audio',
      currentFrame: 0,
      totalFrames,
      percent: 4,
      elapsedRealSec: (performance.now() - startRealMs) / 1000,
      etaSec: null,
      encoderMode,
      statusText: 'Mixing synced music & pyrotechnic SFX offline…',
    });
    await yieldToBrowser();

    const activeMusic = ctx.pyroMusicSync.getExportAudioBuffer(normalizedConfig.presetId);
    const rendered = await renderOfflineShowAudio(normalizedConfig, activeMusic);
    mixedAudio = rendered.mixedBuffer;
    musicEnergyByFrame = rendered.musicEnergyByFrame;

    if (signal.aborted) {
      throw new DOMException('Export canceled', 'AbortError');
    }
  }

  // Step 2: Prepare deterministic 3D world state & exact pixel canvas size
  const bargeLookup: Record<string, { position: [number, number, number]; angleOffset?: number }> = {};
  for (const b of normalizedConfig.barges) {
    bargeLookup[b.id] = { position: b.position, angleOffset: b.angleOffset };
  }

  ctx.venueBuilder.setTrajectoryGuidesVisible(false);
  ctx.sceneManager.setExportDimensions(res.width, res.height);

  // Reset firework show runner & pre-roll 3.0s ahead of clampedStart so ascending shells land on beat 0!
  ctx.fireworkEngine.stopShow();
  ctx.droneSwarm.snapFormation('off', 0);
  ctx.fireworkEngine.startShow(
    normalizedConfig.cues.slice(),
    bargeLookup,
    Math.max(normalizedConfig.totalShowDuration, clampedEnd + 2),
    {
      onProgress: () => {},
      onComplete: () => {},
    },
  );
  const preRollStart = Math.max(0, clampedStart - 3.0);
  if (preRollStart > 0.05) {
    ctx.fireworkEngine.seekShow(preRollStart);
  }

  // Run silent pre-roll steps so shells fired right before clampedStart are in-flight at frame 0
  if (clampedStart > preRollStart + 0.01) {
    onProgress({
      phase: 'preroll',
      currentFrame: 0,
      totalFrames,
      percent: 6,
      elapsedRealSec: (performance.now() - startRealMs) / 1000,
      etaSec: null,
      encoderMode,
      statusText: 'Pre-rolling ascending shells & camera framing…',
    });
    const preRollSteps = Math.round((clampedStart - preRollStart) * config.fps);
    for (let s = 0; s < preRollSteps; s++) {
      if (signal.aborted) {
        throw new DOMException('Export canceled', 'AbortError');
      }
      const preT = preRollStart + s * dt;
      stepSimulationDeterministic(ctx, normalizedConfig, dt, preT, 0);
      if (s % 15 === 0) {
        await yieldToBrowser();
      }
    }
  }

  try {
    // Fallback path: MediaRecorder WebM when WebCodecs H.264 is unavailable
    if (encoderMode === 'mediarecorder_webm') {
      const result = await exportViaMediaRecorderFallback(
        ctx,
        normalizedConfig,
        mixedAudio,
        musicEnergyByFrame,
        onProgress,
        signal,
      );
      onProgress({
        phase: 'done',
        currentFrame: totalFrames,
        totalFrames,
        percent: 100,
        elapsedRealSec: (performance.now() - startRealMs) / 1000,
        etaSec: 0,
        encoderMode,
        statusText: `Exported ${result.fileName}`,
      });
      return result;
    }

    // Primary path: WebCodecs + mediabunny deterministic frame-by-frame MP4 muxer
    const target = new BufferTarget();
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
      target,
    });

    const canvas = ctx.sceneManager.renderer.domElement;
    const videoSource = new CanvasSource(canvas, {
      codec: 'avc',
      bitrate: qual.bitrate,
      keyFrameInterval: 2,
      hardwareAcceleration: 'prefer-hardware',
    });
    output.addVideoTrack(videoSource, { frameRate: config.fps });

    let audioSource: AudioBufferSource | null = null;
    if (mixedAudio && normalizedConfig.includeAudio && (caps.aacAudioSupported || caps.opusAudioSupported)) {
      audioSource = new AudioBufferSource({
        codec: caps.aacAudioSupported ? 'aac' : 'opus',
        bitrate: caps.aacAudioSupported ? 192_000 : 160_000,
      });
      output.addAudioTrack(audioSource);
    }

    await output.start();

    if (audioSource && mixedAudio) {
      await audioSource.add(mixedAudio);
      audioSource.close();
      audioSource = null;
    }

    const renderPhaseStartMs = performance.now();
    const keyframeStride = config.fps * 2;

    try {
      for (let frame = 0; frame < totalFrames; frame++) {
        if (signal.aborted) {
          await output.cancel().catch(() => {});
          throw new DOMException('Export canceled', 'AbortError');
        }

        const showTime = clampedStart + frame * dt;
        const musicLow = musicEnergyByFrame[frame] ?? 0;

        stepSimulationDeterministic(ctx, normalizedConfig, dt, showTime, musicLow);
        ctx.sceneManager.render();

        await videoSource.add(
          frame * dt,
          dt,
          frame % keyframeStride === 0 ? { keyFrame: true } : undefined,
        );

        // Yield periodically so React progress overlay and Cancel button stay silky-responsive
        if (frame % 2 === 1 || frame === totalFrames - 1) {
          const nowMs = performance.now();
          const elapsedRealSec = (nowMs - startRealMs) / 1000;
          const renderElapsedSec = Math.max(0.001, (nowMs - renderPhaseStartMs) / 1000);
          const framesDone = frame + 1;
          const fpsRate = framesDone / renderElapsedSec;
          const etaSec = Math.max(0, (totalFrames - framesDone) / Math.max(0.1, fpsRate));
          const percent = Math.min(96, Math.round(7 + (framesDone / totalFrames) * 89));

          onProgress({
            phase: 'rendering',
            currentFrame: framesDone,
            totalFrames,
            percent,
            elapsedRealSec,
            etaSec,
            encoderMode,
            statusText: `Rendering ${res.shortLabel} @ ${config.fps} FPS · ${fpsRate.toFixed(1)} fps encode`,
          });
          await yieldToBrowser();
        }
      }

      onProgress({
        phase: 'finalizing',
        currentFrame: totalFrames,
        totalFrames,
        percent: 98,
        elapsedRealSec: (performance.now() - startRealMs) / 1000,
        etaSec: 1,
        encoderMode,
        statusText: 'Muxing H.264 video + audio into fast-start MP4…',
      });
      await yieldToBrowser();

      videoSource.close();
      await output.finalize();
    } catch (err) {
      if (output.state === 'started') {
        await output.cancel().catch(() => {});
      }
      throw err;
    }

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('MP4 muxer produced an empty buffer.');
    }

    const blob = new Blob([buffer], { type: 'video/mp4' });
    const fileName = `${sanitizeExportFileName(config.presetName)}_${res.shortLabel}_${config.fps}fps.mp4`;
    triggerFileDownload(blob, fileName);

    onProgress({
      phase: 'done',
      currentFrame: totalFrames,
      totalFrames,
      percent: 100,
      elapsedRealSec: (performance.now() - startRealMs) / 1000,
      etaSec: 0,
      encoderMode,
      statusText: `Saved ${fileName} (${(blob.size / (1024 * 1024)).toFixed(1)} MB)`,
    });

    return {
      fileName,
      mimeType: 'video/mp4',
      byteLength: blob.size,
      durationSec,
      totalFrames,
      encoderMode,
    };
  } finally {
    // Always clean up temporary audio buffers and restore live viewport dimensions
    mixedAudio = null;
    ctx.fireworkEngine.stopShow();
    ctx.droneSwarm.snapFormation('off', 0);
    ctx.sceneManager.setFinaleExposureTrim(1.0);
    ctx.sceneManager.restoreViewportDimensions();
  }
}
