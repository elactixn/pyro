import { FIREWORK_BY_ID } from '../data/catalog';
import {
  AnalyzedTrack,
  BargeRack,
  BurstGeometryType,
  ChemicalSaltId,
  ChoreoDensity,
  CometEmitterPattern,
  DetectedBeat,
  FireworkItem,
  LiveMusicEnergy,
  PyromusicalStyle,
  ShowAct,
  ShowCue,
  ShowPreset,
  TrackFinaleKind,
  TrackProfile,
} from '../types/pyro';
import { AudioEngine } from './AudioEngine';
import { validateAudioUploadFile } from '../utils/securityValidators';

const GRAVITY_MAG = 9.8; // Matches FireworkEngine.ts GRAVITY = -9.8 exactly!
const ANALYSIS_SAMPLE_RATE = 22050;
const FRAME_HOP_SAMPLES = 950; // ~43ms per energy frame (~23.2 fps)
const WAVEFORM_BUCKETS = 420;

export type DemoTrackId = 'midnight_overture' | 'bayfront_pulse';

export interface DemoTrackSpec {
  id: DemoTrackId;
  title: string;
  subtitle: string;
  bpm: number;
  durationSeconds: number;
  recommendedStyle: PyromusicalStyle;
}

export const BUILT_IN_DEMO_TRACKS: DemoTrackSpec[] = [
  {
    id: 'midnight_overture',
    title: 'Midnight Harbor Overture',
    subtitle: '116 BPM · Cinematic pads, rising builds & grand orchestral drop',
    bpm: 116,
    durationSeconds: 76,
    recommendedStyle: 'cinematic_gold',
  },
  {
    id: 'bayfront_pulse',
    title: 'Bayfront Festival Pulse',
    subtitle: '128 BPM · High-energy electronic kick, snare risers & double bass drop',
    bpm: 128,
    durationSeconds: 72,
    recommendedStyle: 'high_energy_edm',
  },
];

export interface PyromusicalGenerationResult {
  cues: ShowCue[];
  acts: ShowAct[];
  seed: number;
}

/**
 * Computes exact mortar launch lead time so the aerial burst flash lands dead-on the musical beat.
 * Matches FireworkEngine.ts deterministic lift physics (GRAVITY = -9.8, water shell fuse = 2.35s, ground mines instant).
 */
export function estimateShellRiseTime(item: FireworkItem): number {
  switch (item.effectType) {
    case 'ground_mine':
    case 'comet_slice':
    case 'z_fan':
    case 'w_shape':
      return 0.08;
    case 'fountain':
    case 'roman_candle':
    case 'bees_hummers':
      return 0.22;
    case 'cake_25':
    case 'cake_49':
    case 'cake_100':
    case 'cake_200':
    case 'whistle_rocket':
      return 0.52;
    case 'water_shell':
      return 2.35;
    default: {
      // Exact kinematic time to apex: t = sqrt(2 * h / g), clamped to crisp realistic mortar rise
      const vy = Math.sqrt(Math.max(120, 2 * GRAVITY_MAG * item.burstAltitude));
      return Number(Math.max(1.2, Math.min(3.6, vy / GRAVITY_MAG)).toFixed(3));
    }
  }
}

/**
 * First-class global barge comet emitters (positioned slightly forward of skyline roofs in FireworkEngine).
 * - W_SHAPE: Simultaneous 5-stream fan at exact angles (-32°, -16°, 0°, +16°, +32°).
 * - V_SHAPE: Outer framing wings ONLY (-28°, +28°) designed to frame a huge centered 12"-16" hero shell.
 * - Z_ZIPPER: Rapid sweeper stepping (-35° → -17° → 0° → +17° → +35° and back) at 60–120ms intervals.
 */
export function buildCometEmitterCue(
  id: string,
  bargeId: string,
  targetTime: number,
  emitterPattern: CometEmitterPattern,
  patternColors: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId],
  options?: {
    itemId?: string;
    angleOffset?: number;
    zipperStepMs?: number;
    customHex?: string;
  },
): ShowCue {
  const defaultItemId =
    emitterPattern === 'W_SHAPE'
      ? 'us_w_shape_zipper'
      : emitterPattern === 'V_SHAPE'
        ? 'sp_stadium_comet_vwall'
        : 'us_z_fan_comet_zipper';
  const itemId = options?.itemId && FIREWORK_BY_ID[options.itemId] ? options.itemId : defaultItemId;
  const item = FIREWORK_BY_ID[itemId];
  const rise = item ? estimateShellRiseTime(item) : 0.08;
  const launchTime = Math.max(0, Number((targetTime - rise).toFixed(3)));
  return {
    id,
    bargeId,
    timeSeconds: launchTime,
    launchTime,
    beatTime: Number(targetTime.toFixed(3)),
    riseTime: Number((targetTime - launchTime).toFixed(3)),
    itemId,
    chemicalId: patternColors[0],
    caliberInches: item?.caliberInches ?? 2,
    angleOffset: Number((options?.angleOffset ?? 0).toFixed(3)),
    customHex: options?.customHex,
    emitterPattern,
    patternColors,
    zipperStepMs:
      emitterPattern === 'Z_ZIPPER'
        ? Math.max(60, Math.min(120, Math.round(options?.zipperStepMs ?? 85)))
        : undefined,
  };
}

export function emitWShapeCometFan(
  cues: ShowCue[],
  idFactory: () => string,
  bargeId: string,
  targetTime: number,
  colors: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId],
  options?: { itemId?: string; angleOffset?: number; customHex?: string },
): ShowCue {
  const cue = buildCometEmitterCue(idFactory(), bargeId, targetTime, 'W_SHAPE', colors, options);
  cues.push(cue);
  return cue;
}

export function emitVShapeFramingWings(
  cues: ShowCue[],
  idFactory: () => string,
  bargeId: string,
  targetTime: number,
  colors: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId],
  options?: { itemId?: string; angleOffset?: number; customHex?: string },
): ShowCue {
  const cue = buildCometEmitterCue(idFactory(), bargeId, targetTime, 'V_SHAPE', colors, options);
  cues.push(cue);
  return cue;
}

export function emitZZipperSweeper(
  cues: ShowCue[],
  idFactory: () => string,
  bargeId: string,
  targetTime: number,
  colors: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId],
  stepMs = 85,
  options?: { itemId?: string; angleOffset?: number; customHex?: string },
): ShowCue {
  const cue = buildCometEmitterCue(idFactory(), bargeId, targetTime, 'Z_ZIPPER', colors, {
    ...options,
    zipperStepMs: stepMs,
  });
  cues.push(cue);
  return cue;
}

function yieldTick(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 12));
}

function computeFrameRms(samples: Float32Array, hop: number): Float32Array {
  const numFrames = Math.max(1, Math.floor(samples.length / hop));
  const out = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    const start = f * hop;
    const end = Math.min(samples.length, start + hop);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i];
      sumSq += v * v;
    }
    out[f] = Math.sqrt(sumSq / Math.max(1, end - start));
  }
  return out;
}

function detectBandOnsets(
  rms: Float32Array,
  frameDurationSec: number,
  band: 'low' | 'mid' | 'high',
  thresholdMult: number,
  minSpacingSec: number,
): DetectedBeat[] {
  const n = rms.length;
  const flux = new Float32Array(n);
  let maxFlux = 0.0001;
  for (let i = 1; i < n; i++) {
    const diff = Math.max(0, rms[i] - rms[i - 1] * 0.88);
    flux[i] = diff;
    if (diff > maxFlux) maxFlux = diff;
  }

  // Normalize flux to 0..1
  for (let i = 0; i < n; i++) flux[i] /= maxFlux;

  const winRadius = Math.max(6, Math.round(1.1 / frameDurationSec));
  const minGapFrames = Math.max(2, Math.round(minSpacingSec / frameDurationSec));
  const beats: DetectedBeat[] = [];
  let lastBeatFrame = -minGapFrames;

  // Global energy floor so pure silence never spawns spurious beats
  let globalMean = 0;
  for (let i = 0; i < n; i++) globalMean += flux[i];
  globalMean /= Math.max(1, n);
  const absFloor = Math.max(0.045, globalMean * 0.65);

  for (let i = 2; i < n - 2; i++) {
    if (i - lastBeatFrame < minGapFrames) continue;
    const cur = flux[i];
    if (cur < absFloor) continue;
    // Strict local peak check
    if (cur < flux[i - 1] || cur < flux[i + 1]) continue;

    // Rolling local mean energy threshold (handles quiet intros & loud choruses cleanly!)
    const wStart = Math.max(0, i - winRadius);
    const wEnd = Math.min(n - 1, i + winRadius);
    let localSum = 0;
    for (let k = wStart; k <= wEnd; k++) localSum += flux[k];
    const localAvg = localSum / (wEnd - wStart + 1);

    if (cur > localAvg * thresholdMult + absFloor * 0.45) {
      lastBeatFrame = i;
      const strength = Math.min(1, cur / Math.max(0.15, localAvg * 2.8));
      beats.push({
        time: Number((i * frameDurationSec).toFixed(3)),
        strength: Number(strength.toFixed(3)),
        band,
      });
    }
  }

  return beats;
}

function estimateBpmAndOffset(
  lowBeats: DetectedBeat[],
  lowRms: Float32Array,
  frameDurationSec: number,
): { bpm: number; firstBeatOffset: number; grooveStrength: number } {
  if (lowBeats.length < 4) {
    return { bpm: 120, firstBeatOffset: lowBeats[0]?.time ?? 0.5, grooveStrength: 0.42 };
  }

  // Weighted inter-onset interval (IOI) histogram between 75 and 168 BPM
  const bpmScores = new Float32Array(180); // index = integer BPM
  const maxPairs = Math.min(lowBeats.length, 260);
  for (let i = 0; i < maxPairs; i++) {
    for (let j = i + 1; j < Math.min(maxPairs, i + 8); j++) {
      const dt = lowBeats[j].time - lowBeats[i].time;
      if (dt < 0.25 || dt > 2.4) continue;
      let candidate = 60 / dt;
      // Fold half/double-time candidates cleanly into 82..162 BPM perceptual range
      while (candidate < 82) candidate *= 2;
      while (candidate > 162) candidate *= 0.5;
      const idx = Math.round(candidate);
      if (idx >= 80 && idx <= 165) {
        const w = (lowBeats[i].strength + lowBeats[j].strength) * 0.5;
        bpmScores[idx] += w;
        if (idx > 80) bpmScores[idx - 1] += w * 0.45;
        if (idx < 165) bpmScores[idx + 1] += w * 0.45;
      }
    }
  }

  let bestBpm = 120;
  let bestScore = -1;
  let totalScore = 0;
  for (let bpm = 82; bpm <= 162; bpm++) {
    totalScore += bpmScores[bpm];
    if (bpmScores[bpm] > bestScore) {
      bestScore = bpmScores[bpm];
      bestBpm = bpm;
    }
  }

  // Groove strength measures how sharply IOIs lock onto the dominant BPM peak (0..1)
  const concentration = totalScore > 0.001 ? Math.min(1, (bestScore / totalScore) * 7.5) : 0.45;

  // Find optimal first-beat phase alignment against low-band energy grid
  const beatPeriod = 60 / bestBpm;
  const phaseSteps = 20;
  let bestPhase = 0;
  let bestPhaseEnergy = -1;
  let meanPhaseEnergy = 0;
  for (let p = 0; p < phaseSteps; p++) {
    const offset = (p / phaseSteps) * beatPeriod;
    let sum = 0;
    let count = 0;
    for (let t = offset; t < lowRms.length * frameDurationSec && count < 48; t += beatPeriod) {
      const fIdx = Math.min(lowRms.length - 1, Math.floor(t / frameDurationSec));
      sum += lowRms[fIdx];
      count++;
    }
    meanPhaseEnergy += sum;
    if (sum > bestPhaseEnergy) {
      bestPhaseEnergy = sum;
      bestPhase = offset;
    }
  }
  meanPhaseEnergy /= phaseSteps;
  const phaseContrast = meanPhaseEnergy > 0.0001
    ? Math.max(0, Math.min(1, (bestPhaseEnergy / meanPhaseEnergy - 1) * 1.4))
    : 0.4;
  const grooveStrength = Number(Math.max(0.15, Math.min(1, concentration * 0.6 + phaseContrast * 0.4)).toFixed(3));

  return {
    bpm: bestBpm,
    firstBeatOffset: Number(bestPhase.toFixed(3)),
    grooveStrength,
  };
}

function hashAcousticStats(
  durationSeconds: number,
  bpm: number,
  brightness: number,
  dynamicRange: number,
  bassDominance: number,
  midDominance: number,
  highDominance: number,
  energyEnvelope: number[],
): number {
  let h = 2166136261 >>> 0;
  const mixInt = (val: number) => {
    const v = Math.round(val) >>> 0;
    h ^= v & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (v >>> 8) & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (v >>> 16) & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (v >>> 24) & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  };
  mixInt(durationSeconds * 100);
  mixInt(bpm * 10);
  mixInt(brightness * 1000);
  mixInt(dynamicRange * 1000);
  mixInt(bassDominance * 1000);
  mixInt(midDominance * 1000);
  mixInt(highDominance * 1000);
  const step = Math.max(1, Math.floor(energyEnvelope.length / 32));
  for (let i = 0; i < energyEnvelope.length; i += step) {
    mixInt((energyEnvelope[i] ?? 0) * 1000);
  }
  return h >>> 0;
}

/**
 * Offline acoustic fingerprinting pass executed BEFORE playback starts.
 * Computes brightness (spectral centroid), dynamicRange (RMS peak-to-average),
 * bass/mid/high dominance, grooveStrength, and deterministic choreoSeed so every
 * unique audio file automatically produces its own choreography identity.
 */
export function computeTrackProfile(
  durationSeconds: number,
  bpm: number,
  grooveStrength: number,
  fullRms: Float32Array,
  lowRms: Float32Array,
  midRms: Float32Array,
  highRms: Float32Array,
  energyEnvelope: number[],
): TrackProfile {
  const meanEnergy = (arr: Float32Array): number => {
    let s = 0;
    for (let i = 0; i < arr.length; i++) s += arr[i];
    return arr.length > 0 ? s / arr.length : 0;
  };

  const lowMean = meanEnergy(lowRms);
  const midMean = meanEnergy(midRms);
  const highMean = meanEnergy(highRms);
  const bandSum = Math.max(0.0001, lowMean + midMean + highMean);

  const bassDominance = Number((lowMean / bandSum).toFixed(3));
  const midDominance = Number((midMean / bandSum).toFixed(3));
  const highDominance = Number((highMean / bandSum).toFixed(3));

  // Approximate spectral centroid from weighted 3-band center frequencies (80Hz, 950Hz, 5600Hz)
  const centroidHz = (lowMean * 80 + midMean * 950 + highMean * 5600) / bandSum;
  // Log-scale normalization across ~220Hz (dark warm) .. ~3600Hz (crisp bright)
  const logNorm = (Math.log(Math.max(120, centroidHz)) - Math.log(220)) / (Math.log(3400) - Math.log(220));
  const brightness = Number(Math.max(0, Math.min(1, logNorm)).toFixed(3));

  // Dynamic range: 96th-percentile active RMS divided by mean active RMS
  const activeRms: number[] = [];
  for (let i = 0; i < fullRms.length; i++) {
    if (fullRms[i] > 0.0025) activeRms.push(fullRms[i]);
  }
  activeRms.sort((a, b) => a - b);
  const p96 = activeRms.length > 0 ? activeRms[Math.min(activeRms.length - 1, Math.floor(activeRms.length * 0.96))] : 0;
  const activeMean = activeRms.length > 0 ? activeRms.reduce((s, v) => s + v, 0) / activeRms.length : 0.0001;
  const crestRatio = p96 / Math.max(0.0001, activeMean);
  // Map typical crest ratio ~1.25 (heavily compressed EDM/pop) .. ~3.2 (dynamic orchestral/ballad) -> 0..1
  const dynamicRange = Number(Math.max(0, Math.min(1, (crestRatio - 1.2) / 1.9)).toFixed(3));

  const tempoClass: 'slow' | 'mid' | 'high' = bpm < 95 ? 'slow' : bpm <= 125 ? 'mid' : 'high';

  const rmsFingerprint = hashAcousticStats(
    durationSeconds,
    bpm,
    brightness,
    dynamicRange,
    bassDominance,
    midDominance,
    highDominance,
    energyEnvelope,
  );
  const choreoSeed = 1000 + (rmsFingerprint % 8999);

  // Select a fitting finale ending deterministically from the acoustic fingerprint
  let finaleCandidates: TrackFinaleKind[];
  if (dynamicRange >= 0.56 && tempoClass === 'slow') {
    finaleCandidates = ['willow_silence_fade', 'double_wave_crescendo'];
  } else if (brightness >= 0.58 && highDominance >= 0.24) {
    finaleCandidates = ['cyan_strobe_freeze', 'zipper_matrix_sweep'];
  } else if (bassDominance >= 0.48) {
    finaleCandidates = ['kamuro_salute_cascade', 'double_wave_crescendo'];
  } else if (midDominance >= 0.44) {
    finaleCandidates = ['crossette_opera_chords', 'double_wave_crescendo'];
  } else if (tempoClass === 'high') {
    finaleCandidates = ['zipper_matrix_sweep', 'cyan_strobe_freeze', 'kamuro_salute_cascade'];
  } else {
    finaleCandidates = [
      'kamuro_salute_cascade',
      'cyan_strobe_freeze',
      'willow_silence_fade',
      'zipper_matrix_sweep',
      'crossette_opera_chords',
      'double_wave_crescendo',
    ];
  }
  const finaleKind = finaleCandidates[rmsFingerprint % finaleCandidates.length];

  const toneWord = brightness < 0.42 ? 'Warm' : brightness > 0.58 ? 'Bright' : 'Balanced';
  const dynWord = dynamicRange >= 0.54 ? 'Dynamic' : 'Driven';
  const roleWord =
    tempoClass === 'slow'
      ? 'Nocturne'
      : bassDominance >= 0.46
        ? 'Bassline'
        : midDominance >= 0.44
          ? 'Melodic'
          : highDominance >= 0.26
            ? 'Kinetic'
            : 'Anthem';
  const styleLabel = `${toneWord} ${dynWord} ${roleWord}`;

  return {
    bpm,
    tempoClass,
    grooveStrength,
    brightness,
    dynamicRange,
    bassDominance,
    midDominance,
    highDominance,
    rmsFingerprint,
    choreoSeed,
    styleLabel,
    finaleKind,
  };
}

function buildFallbackTrackProfile(track: AnalyzedTrack): TrackProfile {
  const meanEnv = (arr: number[] | undefined): number =>
    arr && arr.length > 0 ? arr.reduce((s, v) => s + v, 0) / arr.length : 0.45;
  const fullM = meanEnv(track.energyEnvelope);
  const lowM = meanEnv(track.lowEnvelope);
  const midM = meanEnv(track.midEnvelope);
  const highM = meanEnv(track.highEnvelope);
  const sum = Math.max(0.001, lowM + midM + highM);
  const bassDominance = Number((lowM / sum).toFixed(3));
  const midDominance = Number((midM / sum).toFixed(3));
  const highDominance = Number((highM / sum).toFixed(3));
  const brightness = Number(Math.max(0, Math.min(1, (highM * 1.45 + midM * 0.45 - lowM * 0.35))).toFixed(3));
  let peak = 0;
  for (const v of track.energyEnvelope) if (v > peak) peak = v;
  const dynamicRange = Number(Math.max(0, Math.min(1, (peak / Math.max(0.08, fullM) - 1.15) / 1.4)).toFixed(3));
  const bpm = Math.max(68, Math.min(176, track.bpm || 120));
  const tempoClass: 'slow' | 'mid' | 'high' = bpm < 95 ? 'slow' : bpm <= 125 ? 'mid' : 'high';
  const rmsFingerprint = hashAcousticStats(
    track.durationSeconds,
    bpm,
    brightness,
    dynamicRange,
    bassDominance,
    midDominance,
    highDominance,
    track.energyEnvelope,
  );
  const allFinales: TrackFinaleKind[] = [
    'kamuro_salute_cascade',
    'cyan_strobe_freeze',
    'willow_silence_fade',
    'zipper_matrix_sweep',
    'crossette_opera_chords',
    'double_wave_crescendo',
  ];
  return {
    bpm,
    tempoClass,
    grooveStrength: 0.65,
    brightness,
    dynamicRange,
    bassDominance,
    midDominance,
    highDominance,
    rmsFingerprint,
    choreoSeed: 1000 + (rmsFingerprint % 8999),
    styleLabel: `${brightness < 0.42 ? 'Warm' : brightness > 0.58 ? 'Bright' : 'Balanced'} ${dynamicRange >= 0.54 ? 'Dynamic' : 'Driven'} Beat`,
    finaleKind: allFinales[rmsFingerprint % allFinales.length],
  };
}

/**
 * Builds crisp, smoothed 0..1 normalized envelopes for overall RMS loudness and each frequency band
 * (Low 40–120Hz, Mid 200–2000Hz, High 3–10kHz) with ZERO guessed song section labels.
 */
function buildNormalizedBandEnvelopes(
  fullRms: Float32Array,
  lowRms: Float32Array,
  midRms: Float32Array,
  highRms: Float32Array,
  frameDurationSec: number,
): {
  energyEnvelope: number[];
  lowEnvelope: number[];
  midEnvelope: number[];
  highEnvelope: number[];
} {
  const buildCurve = (rms: Float32Array, halfWinSec: number): number[] => {
    const n = rms.length;
    const win = Math.max(1, Math.round(halfWinSec / Math.max(0.01, frameDurationSec)));
    const smooth = new Float32Array(n);
    let maxVal = 0.0001;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - win);
      const b = Math.min(n - 1, i + win);
      let s = 0;
      for (let k = a; k <= b; k++) s += rms[k];
      const v = s / (b - a + 1);
      smooth[i] = v;
      if (v > maxVal) maxVal = v;
    }

    // Use 96th-percentile peak normalization so a single transient spike doesn't crush the rest of the track
    const sorted = Array.from(smooth).sort((a, b) => a - b);
    const refPeak = Math.max(0.0001, sorted[Math.min(n - 1, Math.floor(n * 0.96))] || maxVal);

    const buckets: number[] = new Array(WAVEFORM_BUCKETS);
    for (let b = 0; b < WAVEFORM_BUCKETS; b++) {
      const idx = Math.min(n - 1, Math.floor((b / WAVEFORM_BUCKETS) * n));
      buckets[b] = Number(Math.min(1, smooth[idx] / refPeak).toFixed(3));
    }
    return buckets;
  };

  return {
    energyEnvelope: buildCurve(fullRms, 0.28),
    lowEnvelope: buildCurve(lowRms, 0.12),
    midEnvelope: buildCurve(midRms, 0.14),
    highEnvelope: buildCurve(highRms, 0.12),
  };
}

/**
 * Pure Beat-Driven Pyromusical Choreographer (Zero Guessed Song Sections):
 *  - Steps cleanly along the BPM + phase-locked beat grid: beatTime = phaseOffset + beatIndex * beatInterval
 *  - Reads live RMS loudness & 3-band energy (Low 40–120Hz, Mid 200–2000Hz, High 3–10kHz) at every exact beat
 *  - Soft beat -> centered hero shell or gentle angled comet every 2–4 beats
 *  - Medium beat -> mirrored left/right pair (Crossette, Saturn Ring, Dahlia, Peony) with ±12°–18° outward tilt
 *  - Strong Low-band beat (Kick / Sub) -> high-altitude hero break (Kamuro, Chrysanthemum, Willow, Brocade, Salute)
 *  - Strong High-band beat (Hats / Perc) -> fast low-altitude 45mm Comet Sweep or Z-Fan Zipper
 *  - Deliberate Symmetrical Barge Stage (sorted 0..N-1 left->right) holding one motif for 8–16 beats
 *  - Per-barge last-fired spacing so consecutive shells distribute evenly across the full bay width
 */
export function generatePyromusicalCues(
  track: AnalyzedTrack,
  barges: BargeRack[],
  style: PyromusicalStyle,
  explicitSeed?: number,
  density: ChoreoDensity = 'standard',
): PyromusicalGenerationResult {
  const activeBarges: BargeRack[] =
    barges.length > 0
      ? barges
      : [
          {
            id: 'fallback_center',
            label: 'Center Barge',
            position: [0, 0.8, -64],
            angleOffset: 0,
            fanMode: 'straight',
            mountType: 'barge',
          },
        ];

  // Sort barges strictly left -> right (0 ... N-1) as a symmetrical waterfront stage
  const floatingBarges = activeBarges
    .filter((b) => b.mountType === 'barge')
    .sort((a, b) => a.position[0] - b.position[0]);
  const poolBarges =
    floatingBarges.length > 0
      ? floatingBarges
      : activeBarges.slice().sort((a, b) => a.position[0] - b.position[0]);
  const elevatedBarges = activeBarges
    .filter((b) => b.mountType !== 'barge')
    .sort((a, b) => a.position[0] - b.position[0]);

  const N = poolBarges.length;
  const centerIdx = Math.floor((N - 1) / 2);
  const ringCount = Math.max(1, Math.floor(N / 2));

  // Cohesive 2-3 color palettes held cleanly across each 8–16 beat motif
  interface PaletteMotif {
    id: string;
    primary: ChemicalSaltId;
    secondary: ChemicalSaltId;
    accent: ChemicalSaltId;
  }

  const PALETTES: Record<string, PaletteMotif> = {
    royal_classic: { id: 'royal_classic', primary: 'sodium', secondary: 'titanium', accent: 'sodium' },
    amber_crimson: { id: 'amber_crimson', primary: 'sodium', secondary: 'strontium', accent: 'titanium' },
    molten_bronze: { id: 'molten_bronze', primary: 'sodium', secondary: 'strontium', accent: 'sodium' },
    harbour_electric: { id: 'harbour_electric', primary: 'copper', secondary: 'titanium', accent: 'magnesium' },
    frost_cyan: { id: 'frost_cyan', primary: 'copper', secondary: 'magnesium', accent: 'titanium' },
    aurora_prism: { id: 'aurora_prism', primary: 'potassium', secondary: 'copper', accent: 'magnesium' },
    dramatic_opera: { id: 'dramatic_opera', primary: 'strontium', secondary: 'sodium', accent: 'titanium' },
    neon_modern: { id: 'neon_modern', primary: 'potassium', secondary: 'copper', accent: 'titanium' },
    emerald_gala: { id: 'emerald_gala', primary: 'barium', secondary: 'sodium', accent: 'titanium' },
    ice_and_fire: { id: 'ice_and_fire', primary: 'strontium', secondary: 'titanium', accent: 'copper' },
    imperial_teal: { id: 'imperial_teal', primary: 'barium', secondary: 'copper', accent: 'magnesium' },
  };

  // Ring/sphere geometry cap set (strictly capped to <= 12–13% of total cues so shows never look repetitive)
  const RING_OR_SPHERE_GEOMETRIES = new Set<BurstGeometryType>([
    'katamono_saturn',
    'katamono_double_ring',
    'dahlia_peony',
  ]);

  // Acoustic fingerprint driving this track's unique identity (pure beat-driven, zero guessed sections!)
  const fp = track.profile ?? buildFallbackTrackProfile(track);

  // Expanded role-based pyrotechnic vocabulary spanning ALL distinct 3D geometries
  const SOFT_CENTER_HEROES =
    fp.brightness < 0.44
      ? [
          'jp_falling_leaves_autumn',
          'jp_poka_mono_willow',
          'cn_horsetail_waterfall',
          'jp_ghost_half_split',
          'us_palm_tree',
          'jp_katamono_heart',
        ]
      : fp.brightness > 0.58
        ? [
            'jp_katamono_star',
            'jp_katamono_diamond',
            'jp_ghost_half_split',
            'jp_katamono_spiral',
            'us_color_wave_peony',
            'jp_katamono_bowtie',
          ]
        : [
            'jp_falling_leaves_autumn',
            'jp_ghost_half_split',
            'us_color_wave_peony',
            'cn_horsetail_waterfall',
            'us_palm_tree',
            'jp_katamono_heart',
            'jp_katamono_star',
            'jp_katamono_diamond',
            'jp_katamono_butterfly',
            'jp_katamono_spiral',
            'jp_katamono_bowtie',
          ];

  const SOFT_GENTLE_COMETS =
    fp.brightness > 0.56
      ? ['us_single_shot_cyan_slice', 'us_z_fan_comet_zipper', 'sp_comet_slice', 'it_strobe']
      : ['us_single_shot_gold_slice', 'us_cold_spark_fountain', 'sp_water_shell', 'us_z_fan_comet_zipper'];

  const MEDIUM_MIRRORED_PAIRS =
    fp.midDominance >= 0.42
      ? [
          'cn_crossette',
          'es_nit_del_foc_crossette',
          'it_farfalle_ring_hybrid',
          'it_farfalle',
          'us_color_wave_peony',
          'it_strobe',
          'it_triple_break_cylinder',
        ]
      : [
          'cn_crossette',
          'es_nit_del_foc_crossette',
          'it_strobe',
          'it_sicilian_strobe_report',
          'it_farfalle_ring_hybrid',
          'it_farfalle',
          'it_triple_break_cylinder',
          'it_multibreak_7',
          'cn_dragon_eggs_8',
          'us_electric_neon_dahlia',
        ];

  const STRONG_LOW_HEROES =
    fp.bassDominance >= 0.45
      ? [
          'jp_nishiki_kamuro',
          'cn_brocade_crown',
          'us_liberty_brocade',
          'jp_yonshakudama_16',
          'us_titanium_salute_rack_25',
          'es_mascleta_salute',
          'mt_st_catherine_beraq',
        ]
      : [
          'jp_nishiki_kamuro',
          'jp_strobe_willow_10',
          'cn_brocade_crown',
          'us_liberty_brocade',
          'jp_double_petal_chrys',
          'jp_poka_mono_willow',
          'mt_st_catherine_beraq',
          'jp_yonshakudama_16',
          'us_titanium_salute_rack_25',
          'es_mascleta_salute',
        ];

  const STRONG_HIGH_SWEEPS =
    fp.highDominance >= 0.25
      ? [
          'us_z_fan_comet_zipper',
          'us_w_shape_zipper',
          'us_single_shot_cyan_slice',
          'cn_bees_hummers',
          'sp_comet_slice',
          'es_crackling_ground_mine',
        ]
      : [
          'us_z_fan_comet_zipper',
          'us_w_shape_zipper',
          'cn_bees_hummers',
          'es_crackling_ground_mine',
          'us_single_shot_gold_slice',
          'sp_comet_slice',
          'us_cold_spark_fountain',
        ];

  const DENSE_CANOPY_EFFECTS = new Set<string>([
    'kamuro',
    'willow',
    'brocade_crown',
    'yonshakudama',
    'time_rain',
    'multi_break_5',
    'horsetail',
  ]);

  type StageFormation =
    | 'center_focal'
    | 'mirrored_wings'
    | 'center_out_v'
    | 'sweep_ltr'
    | 'sweep_rtl'
    | 'call_response'
    | 'full_curtain';

  type StyleProfile = {
    palettes: string[];
    softHeroes: string[];
    softComets: string[];
    midPairs: string[];
    lowHeroes: string[];
    highSweeps: string[];
    motifBeats: number;
    styleDensityMult: number;
    formationOrder: StageFormation[];
  };

  // Acoustic-brightness palette selection ensures dark songs feel warm & bright songs feel crisp/cool
  const acousticPalettes =
    fp.brightness < 0.44
      ? ['royal_classic', 'amber_crimson', 'molten_bronze', 'dramatic_opera']
      : fp.brightness > 0.58
        ? ['frost_cyan', 'harbour_electric', 'neon_modern', 'aurora_prism', 'imperial_teal']
        : ['dramatic_opera', 'emerald_gala', 'ice_and_fire', 'imperial_teal', 'royal_classic', 'harbour_electric'];

  // Acoustic tempo & dynamic range govern motif length, density, and barge formations
  const tempoDensityMult = fp.tempoClass === 'slow' ? 0.72 : fp.tempoClass === 'high' ? 1.24 : 1.0;
  const grooveMotifBeats = fp.tempoClass === 'slow' ? 16 : fp.tempoClass === 'high' ? 8 : 12;
  const acousticFormations: StageFormation[] =
    fp.dynamicRange >= 0.54
      ? ['center_focal', 'mirrored_wings', 'center_focal', 'center_out_v', 'call_response', 'sweep_ltr']
      : fp.tempoClass === 'high'
        ? ['sweep_ltr', 'sweep_rtl', 'mirrored_wings', 'call_response', 'center_out_v']
        : ['mirrored_wings', 'center_out_v', 'call_response', 'sweep_ltr', 'sweep_rtl', 'center_focal'];

  const STYLE_PROFILES: Record<PyromusicalStyle, StyleProfile> = {
    balanced: {
      palettes: acousticPalettes,
      softHeroes: SOFT_CENTER_HEROES,
      softComets: SOFT_GENTLE_COMETS,
      midPairs: MEDIUM_MIRRORED_PAIRS,
      lowHeroes: STRONG_LOW_HEROES,
      highSweeps: STRONG_HIGH_SWEEPS,
      motifBeats: grooveMotifBeats,
      styleDensityMult: tempoDensityMult,
      formationOrder: acousticFormations,
    },
    cinematic_gold: {
      palettes: fp.brightness > 0.62 ? ['royal_classic', 'harbour_electric', 'ice_and_fire'] : ['royal_classic', 'amber_crimson', 'molten_bronze', 'dramatic_opera'],
      softHeroes: [
        'jp_ghost_half_split',
        'cn_horsetail_waterfall',
        'jp_falling_leaves_autumn',
        'us_palm_tree',
        'jp_katamono_diamond',
        'jp_katamono_bowtie',
        'us_color_wave_peony',
      ],
      softComets: SOFT_GENTLE_COMETS,
      midPairs: MEDIUM_MIRRORED_PAIRS,
      lowHeroes: STRONG_LOW_HEROES,
      highSweeps: STRONG_HIGH_SWEEPS,
      motifBeats: Math.max(12, grooveMotifBeats),
      styleDensityMult: 0.92 * (0.85 + tempoDensityMult * 0.15),
      formationOrder: ['center_focal', 'mirrored_wings', 'center_out_v', 'call_response', 'sweep_ltr', 'sweep_rtl'],
    },
    high_energy_edm: {
      palettes: fp.brightness < 0.36 ? ['dramatic_opera', 'neon_modern', 'ice_and_fire'] : ['neon_modern', 'frost_cyan', 'harbour_electric', 'aurora_prism', 'imperial_teal'],
      softHeroes: SOFT_CENTER_HEROES,
      softComets: ['us_z_fan_comet_zipper', 'us_w_shape_zipper', 'cn_bees_hummers', 'us_single_shot_cyan_slice'],
      midPairs: [
        'es_nit_del_foc_crossette',
        'it_sicilian_strobe_report',
        'it_strobe',
        'cn_dragon_eggs_8',
        'it_farfalle_ring_hybrid',
        'it_triple_break_cylinder',
        'us_electric_neon_dahlia',
      ],
      lowHeroes: STRONG_LOW_HEROES,
      highSweeps: STRONG_HIGH_SWEEPS,
      motifBeats: 8,
      styleDensityMult: 1.2 * (0.85 + tempoDensityMult * 0.15),
      formationOrder: ['sweep_ltr', 'center_out_v', 'call_response', 'mirrored_wings', 'sweep_rtl', 'center_focal'],
    },
    romantic_slow: {
      palettes: fp.brightness > 0.56 ? ['frost_cyan', 'harbour_electric', 'royal_classic'] : ['amber_crimson', 'royal_classic', 'molten_bronze', 'emerald_gala'],
      softHeroes: [
        'jp_falling_leaves_autumn',
        'jp_ghost_half_split',
        'cn_horsetail_waterfall',
        'jp_katamono_heart',
        'jp_katamono_butterfly',
        'jp_katamono_bowtie',
        'us_color_wave_peony',
        'us_palm_tree',
      ],
      softComets: SOFT_GENTLE_COMETS,
      midPairs: [
        'it_farfalle',
        'it_farfalle_ring_hybrid',
        'it_strobe',
        'cn_crossette',
        'it_triple_break_cylinder',
      ],
      lowHeroes: [
        'jp_poka_mono_willow',
        'jp_strobe_willow_10',
        'jp_nishiki_kamuro',
        'us_liberty_brocade',
        'jp_double_petal_chrys',
      ],
      highSweeps: ['us_cold_spark_fountain', 'us_z_fan_comet_zipper', 'us_single_shot_gold_slice', 'cn_bees_hummers'],
      motifBeats: 16,
      styleDensityMult: 0.72,
      formationOrder: ['center_focal', 'mirrored_wings', 'call_response', 'center_out_v', 'sweep_ltr'],
    },
    maximum_finale: {
      palettes: acousticPalettes,
      softHeroes: SOFT_CENTER_HEROES,
      softComets: STRONG_HIGH_SWEEPS,
      midPairs: MEDIUM_MIRRORED_PAIRS,
      lowHeroes: STRONG_LOW_HEROES,
      highSweeps: STRONG_HIGH_SWEEPS,
      motifBeats: 8,
      styleDensityMult: 1.28 * (0.9 + tempoDensityMult * 0.1),
      formationOrder: ['center_out_v', 'mirrored_wings', 'call_response', 'sweep_ltr', 'sweep_rtl', 'center_focal'],
    },
  };

  const densityScaleMap: Record<ChoreoDensity, number> = {
    light: 0.68,
    standard: 1.0,
    championship: 1.34,
  };

  const profile = STYLE_PROFILES[style] ?? STYLE_PROFILES.balanced;
  const densityScale = profile.styleDensityMult * (densityScaleMap[density] ?? 1.0);
  const cues: ShowCue[] = [];
  let seq = 0;

  // Deterministic PRNG seeded from the track's ACTUAL audio fingerprint (duration + RMS + BPM)!
  // Re-generating the same song stays cohesive & reproducible; different MP3s automatically get fresh variety.
  const chosenSeed = explicitSeed ?? fp.choreoSeed;
  let prngState = (2166136261 ^ chosenSeed * 2654435761 ^ fp.rmsFingerprint) >>> 0;
  const seedKey = `${fp.rmsFingerprint}_${style}_${density}_${activeBarges.length}_${chosenSeed}`;
  for (let i = 0; i < seedKey.length; i++) {
    prngState ^= seedKey.charCodeAt(i);
    prngState = Math.imul(prngState, 16777619) >>> 0;
  }
  const rand = () => {
    prngState = (prngState + 0x6d2b79f5) >>> 0;
    let t = Math.imul(prngState ^ (prngState >>> 15), 1 | prngState);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pickRand = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length) % arr.length];
  const shuffle = <T,>(arr: T[]): T[] => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  };

  const paletteCycle = shuffle(profile.palettes);
  const formationCycle = shuffle(profile.formationOrder);
  const sweepStartsRight = (fp.rmsFingerprint & 1) === 1;

  const bpm = Math.max(68, Math.min(176, track.bpm || 120));
  const beatInterval = 60 / bpm;
  const phaseOffset = Math.max(0, Math.min(beatInterval, track.firstBeatOffset || 0));
  const totalBeats = Math.max(4, Math.floor((track.durationSeconds - 0.35 - phaseOffset) / beatInterval));

  // Helper: sample any 420-bucket normalized envelope at an exact beat timestamp
  const sampleEnvelope = (env: number[] | undefined, timeSec: number, fallback = 0.45): number => {
    if (!env || env.length === 0) return fallback;
    const u = Math.max(0, Math.min(1, timeSec / Math.max(0.1, track.durationSeconds)));
    const idx = Math.min(env.length - 1, Math.floor(u * env.length));
    return env[idx];
  };

  const lowOnsets = track.beats.filter((b) => b.band === 'low');
  const midOnsets = track.beats.filter((b) => b.band === 'mid');
  const highOnsets = track.beats.filter((b) => b.band === 'high');

  const findBandOnsetNear = (t: number, list: DetectedBeat[], halfWindow: number): DetectedBeat | null => {
    let best: DetectedBeat | null = null;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.time < t - halfWindow) continue;
      if (b.time > t + halfWindow) break;
      if (!best || b.strength > best.strength) best = b;
    }
    return best;
  };

  // Consistent Spacing Rule + Geometry Variety & Anti-Repetition Engine
  const lastFiredByBarge = new Map<string, number>();
  const lastHeavyByBarge = new Map<string, number>();
  const lastCanopyByBarge = new Map<string, number>();
  const recentGeometries: BurstGeometryType[] = [];
  let ringSphereCues = 0;
  let totalScheduledCues = 0;
  let varietyCursor = 0;

  const isRingSphereOverCap = (geom: BurstGeometryType): boolean => {
    if (!RING_OR_SPHERE_GEOMETRIES.has(geom)) return false;
    return totalScheduledCues >= 6 && (ringSphereCues + 1) / (totalScheduledCues + 1) > 0.13;
  };

  const recordPhraseGeometry = (itemId: string) => {
    const item = FIREWORK_BY_ID[itemId];
    if (!item) return;
    if (recentGeometries[recentGeometries.length - 1] !== item.geometryType) {
      recentGeometries.push(item.geometryType);
      if (recentGeometries.length > 4) recentGeometries.shift();
    }
  };

  /**
   * Variety / Cooldown selector:
   * - Never repeats the same geometryType across consecutive bars/phrases (unless allowRepeat is true)
   * - Enforces <= 13% cap on ring/sphere geometries (Saturn, Double Ring, Dahlia/Peony)
   * - Cycles cleanly across all expanded 3D geometry families so every phrase has a fresh silhouette
   */
  const pickVariedItem = (
    pool: string[],
    preferredId?: string,
    fallbackId = 'cn_crossette',
    allowRepeat = false,
  ): string => {
    const recentSet = new Set(recentGeometries.slice(-3));
    const lastGeom = recentGeometries[recentGeometries.length - 1];

    if (preferredId) {
      const pref = FIREWORK_BY_ID[preferredId];
      if (
        pref &&
        !isRingSphereOverCap(pref.geometryType) &&
        (allowRepeat || !recentSet.has(pref.geometryType))
      ) {
        return preferredId;
      }
    }

    const start = (varietyCursor++ + Math.floor(rand() * Math.max(1, pool.length))) % Math.max(1, pool.length);
    // Pass 1: Not in recent 3 geometries AND respects <= 13% ring/sphere cap
    for (let i = 0; i < pool.length; i++) {
      const id = pool[(start + i) % pool.length];
      const item = FIREWORK_BY_ID[id];
      if (!item) continue;
      if (isRingSphereOverCap(item.geometryType)) continue;
      if (!recentSet.has(item.geometryType)) return id;
    }
    // Pass 2: At least different from immediate previous geometry AND respects ring/sphere cap
    for (let i = 0; i < pool.length; i++) {
      const id = pool[(start + i) % pool.length];
      const item = FIREWORK_BY_ID[id];
      if (!item) continue;
      if (isRingSphereOverCap(item.geometryType)) continue;
      if (item.geometryType !== lastGeom) return id;
    }
    // Pass 3: Any non-ring/sphere item in pool
    for (let i = 0; i < pool.length; i++) {
      const id = pool[(start + i) % pool.length];
      const item = FIREWORK_BY_ID[id];
      if (item && !isRingSphereOverCap(item.geometryType)) return id;
    }
    return FIREWORK_BY_ID[fallbackId] ? fallbackId : (pool[0] ?? 'cn_crossette');
  };

  const MIN_BARGE_SPACING_SEC = Math.max(0.45, beatInterval * (density === 'championship' ? 0.9 : 1.35));
  const HEAVY_COOLDOWN_SEC = density === 'championship' ? 3.0 : 3.8;
  const CANOPY_COOLDOWN_SEC = 3.1;

  /**
   * Schedule a firework cue so its apex burst lands dead-on `beatTime`.
   * Applies optional explicit `angleOffset` (rad) for outward-tilted wings & inward pyramid comets.
   */
  const scheduleCue = (
    bargeIdx: number,
    beatTime: number,
    itemId: string,
    chemicalId: ChemicalSaltId,
    angleOffset: number,
    bypassSpacing = false,
    emitterOpts?: {
      emitterPattern?: CometEmitterPattern;
      patternColors?: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId];
      zipperStepMs?: number;
    },
  ): boolean => {
    const item = FIREWORK_BY_ID[itemId];
    const barge = poolBarges[Math.max(0, Math.min(N - 1, bargeIdx))];
    if (!item || !barge) return false;
    if (beatTime < 0.25 || beatTime > track.durationSeconds - 0.16) return false;

    const isHeavy = item.caliberInches >= 10;
    const isCanopy = DENSE_CANOPY_EFFECTS.has(item.effectType);

    if (!bypassSpacing) {
      const lastAny = lastFiredByBarge.get(barge.id) ?? -99;
      if (beatTime - lastAny < MIN_BARGE_SPACING_SEC) return false;
      if (isHeavy && beatTime - (lastHeavyByBarge.get(barge.id) ?? -99) < HEAVY_COOLDOWN_SEC) return false;
      if (isCanopy && beatTime - (lastCanopyByBarge.get(barge.id) ?? -99) < CANOPY_COOLDOWN_SEC) return false;
    }

    const rise = estimateShellRiseTime(item);
    const rawLaunch = beatTime - rise;
    if (rawLaunch < -1.4) return false;
    const launchTime = Math.max(0, Math.min(track.durationSeconds - 0.25, rawLaunch));
    const exactRise = Math.max(0.08, Number((beatTime - launchTime).toFixed(3)));

    lastFiredByBarge.set(barge.id, beatTime);
    if (isHeavy) lastHeavyByBarge.set(barge.id, beatTime);
    if (isCanopy) lastCanopyByBarge.set(barge.id, beatTime);
    totalScheduledCues++;
    if (RING_OR_SPHERE_GEOMETRIES.has(item.geometryType)) {
      ringSphereCues++;
    }

    cues.push({
      id: `pm_${chosenSeed}_${seq++}`,
      bargeId: barge.id,
      timeSeconds: Number(launchTime.toFixed(3)),
      launchTime: Number(launchTime.toFixed(3)),
      beatTime: Number(beatTime.toFixed(3)),
      riseTime: exactRise,
      itemId: item.id,
      chemicalId,
      caliberInches: item.caliberInches,
      angleOffset: Number(angleOffset.toFixed(3)),
      emitterPattern: emitterOpts?.emitterPattern,
      patternColors: emitterOpts?.patternColors,
      zipperStepMs: emitterOpts?.zipperStepMs,
    });
    return true;
  };

  // Pick the symmetrical ring [r, N-1-r] that has rested longest (Consistent Spacing Rule across full bay!)
  const pickRestedRing = (beatTime: number): number => {
    if (N <= 1) return 0;
    let bestRing = 0;
    let maxIdle = -Infinity;
    for (let r = 0; r < ringCount; r++) {
      const leftId = poolBarges[r].id;
      const rightId = poolBarges[N - 1 - r].id;
      const lastUsed = Math.max(lastFiredByBarge.get(leftId) ?? -99, lastFiredByBarge.get(rightId) ?? -99);
      const idle = beatTime - lastUsed;
      if (idle > maxIdle) {
        maxIdle = idle;
        bestRing = r;
      }
    }
    return bestRing;
  };

  /** Balanced Wings: fire [outerLeft, outerRight] or [innerLeft, innerRight] with matching outward tilt (±12° to ±18°) */
  const fireBalancedWings = (
    beatTime: number,
    itemId: string,
    salt: ChemicalSaltId,
    ringIdx?: number,
    outwardTiltRad = 0.26, // ~15° outward tilt to frame the sky
    bypassSpacing = false,
  ): boolean => {
    if (N === 1) {
      return scheduleCue(0, beatTime, itemId, salt, 0, bypassSpacing);
    }
    const r = ringIdx !== undefined ? Math.max(0, Math.min(ringCount - 1, ringIdx)) : pickRestedRing(beatTime);
    const leftIdx = r;
    const rightIdx = N - 1 - r;
    const tilt = r === 0 ? outwardTiltRad : outwardTiltRad * 0.8; // Outer ±15°, inner ±12°
    const okL = scheduleCue(leftIdx, beatTime, itemId, salt, -tilt, bypassSpacing);
    const okR =
      rightIdx !== leftIdx ? scheduleCue(rightIdx, beatTime, itemId, salt, +tilt, bypassSpacing) : okL;
    return okL || okR;
  };

  /** Center-Out V: center barge fires high hero while outer pairs step outward at lower outward V angles */
  const fireCenterOutV = (
    beatTime: number,
    wingItemId: string,
    heroShellId: string,
    primarySalt: ChemicalSaltId,
    secondarySalt: ChemicalSaltId,
    bypassSpacing = false,
  ): boolean => {
    const heroOk = scheduleCue(centerIdx, beatTime, heroShellId, primarySalt, 0, bypassSpacing);
    if (N >= 3) {
      // Inner pair steps outward 1/8 beat later at ±14°, outer pair steps 1/4 beat later at ±20°
      const innerL = Math.max(0, centerIdx - 1);
      const innerR = Math.min(N - 1, centerIdx + 1);
      scheduleCue(innerL, Number((beatTime + beatInterval * 0.5).toFixed(3)), wingItemId, secondarySalt, -0.24, true);
      if (innerR !== innerL) {
        scheduleCue(innerR, Number((beatTime + beatInterval * 0.5).toFixed(3)), wingItemId, secondarySalt, +0.24, true);
      }
      if (N >= 5 && density !== 'light') {
        scheduleCue(0, Number((beatTime + beatInterval).toFixed(3)), wingItemId, primarySalt, -0.34, true);
        scheduleCue(N - 1, Number((beatTime + beatInterval).toFixed(3)), wingItemId, primarySalt, +0.34, true);
      }
    }
    return heroOk;
  };

  /** Call & Response: Left wing alternates cleanly with Right wing across consecutive bars */
  const fireCallResponse = (
    beatTime: number,
    barIndex: number,
    itemId: string,
    salt: ChemicalSaltId,
    bypassSpacing = false,
  ): boolean => {
    if (N === 1) {
      return scheduleCue(0, beatTime, itemId, salt, 0, bypassSpacing);
    }
    const isLeftTurn = barIndex % 2 === 0;
    const half = Math.max(1, Math.floor(N / 2));
    let fired = false;
    if (isLeftTurn) {
      for (let i = 0; i < half; i++) {
        const tilt = -0.24 + (i / Math.max(1, half)) * 0.1;
        const ok = scheduleCue(i, Number((beatTime + i * beatInterval * 0.25).toFixed(3)), itemId, salt, tilt, bypassSpacing);
        fired = fired || ok;
      }
    } else {
      for (let i = N - half; i < N; i++) {
        const stepIdx = i - (N - half);
        const tilt = 0.14 + (stepIdx / Math.max(1, half)) * 0.1;
        const ok = scheduleCue(
          i,
          Number((beatTime + stepIdx * beatInterval * 0.25).toFixed(3)),
          itemId,
          salt,
          tilt,
          bypassSpacing,
        );
        fired = fired || ok;
      }
    }
    return fired;
  };

  /** Full Curtain (Finale only): All barges fire synchronized staggered fans + overlapping high canopies */
  const fireFullCurtainWave = (
    beatTime: number,
    lowFanId: string,
    midItemId: string,
    highCanopyId: string,
    palette: PaletteMotif,
  ): void => {
    for (let i = 0; i < N; i++) {
      const frac = N > 1 ? (i / (N - 1)) * 2 - 1 : 0;
      const fanTilt = frac * 0.28;
      // Stagger high breaks cleanly on 1/8-note steps from center outward so AgX bloom stays luminous & crisp
      const distFromCenter = Math.abs(i - centerIdx);
      const tLow = beatTime;
      const tHigh = Number((beatTime + distFromCenter * beatInterval * 0.25).toFixed(3));
      scheduleCue(i, tLow, lowFanId, palette.secondary, fanTilt, true, {
        emitterPattern: i === centerIdx || i % 2 === 0 ? 'W_SHAPE' : 'V_SHAPE',
        patternColors: [palette.primary, palette.accent, palette.secondary],
      });
      scheduleCue(
        i,
        tHigh,
        i % 2 === 0 ? highCanopyId : midItemId,
        i % 2 === 0 ? palette.primary : palette.accent,
        fanTilt * 0.85,
        true,
      );
    }
  };

  /** Smooth Sequential Sweep: clean 0 -> N-1 or N-1 -> 0 run stepped on consecutive eighth-notes or quarter-notes */
  const fireSequentialSweep = (
    startBeatTime: number,
    itemId: string,
    primarySalt: ChemicalSaltId,
    secondarySalt: ChemicalSaltId,
    direction: 'ltr' | 'rtl',
    stepBeats: 0.5 | 1 = 0.5,
  ): number => {
    const stepSec = beatInterval * stepBeats;
    for (let k = 0; k < N; k++) {
      const bIdx = direction === 'ltr' ? k : N - 1 - k;
      const frac = N > 1 ? (bIdx / (N - 1)) * 2 - 1 : 0; // -1 left -> +1 right
      const fanAngle = frac * 0.24; // Smooth progressive horizon fan (±13.7°)
      const t = Number((startBeatTime + k * stepSec).toFixed(3));
      const salt = k % 2 === 0 ? primarySalt : secondarySalt;
      scheduleCue(bIdx, t, itemId, salt, fanAngle, true, {
        emitterPattern: itemId.includes('w_shape')
          ? 'W_SHAPE'
          : itemId.includes('vwall')
            ? 'V_SHAPE'
            : itemId.includes('z_fan')
              ? 'Z_ZIPPER'
              : undefined,
        patternColors: [primarySalt, secondarySalt, primarySalt],
        zipperStepMs: fp.tempoClass === 'high' ? 68 : fp.tempoClass === 'slow' ? 110 : 85,
      });
    }
    return startBeatTime + N * stepSec;
  };

  // Pre-build 8–16 beat Motif Windows (purely musical count, ZERO section guessing!)
  interface MotifWindow {
    formation: StageFormation;
    palette: PaletteMotif;
    softHero: string;
    softComet: string;
    midPair: string;
    lowHero: string;
    highSweep: string;
  }

  const motifBeats = profile.motifBeats;
  const numMotifs = Math.max(1, Math.ceil((totalBeats + 1) / motifBeats));
  const motifs: MotifWindow[] = [];
  for (let m = 0; m < numMotifs; m++) {
    const paletteKey = paletteCycle[m % paletteCycle.length] ?? 'royal_classic';
    motifs.push({
      formation: formationCycle[m % formationCycle.length] ?? 'mirrored_wings',
      palette: PALETTES[paletteKey] ?? PALETTES.royal_classic,
      softHero: pickRand(profile.softHeroes),
      softComet: pickRand(profile.softComets),
      midPair: pickRand(profile.midPairs),
      lowHero: pickRand(profile.lowHeroes),
      highSweep: pickRand(profile.highSweeps),
    });
  }

  // Cooldown trackers for clean rhythmic pacing
  let lastSoftBeatIdx = -10;
  let lastLowHeroAt = -10;
  let lastMidPairAt = -10;
  let lastHighSweepEndAt = -10;

  const softBeatSpacing = density === 'light' ? 4 : density === 'championship' ? 2 : 3;
  const lowHeroMinGap = Math.max(beatInterval * 2.0, (beatInterval * 3.4) / densityScale);
  const midPairMinGap = Math.max(beatInterval * 1.4, (beatInterval * 2.1) / densityScale);
  const highSweepMinGap = Math.max(beatInterval * 2.2, (beatInterval * 3.6) / densityScale);

  // Reserve the final beat for a clean closing bay chord, and the last 8 beats for Full Curtain finale waves
  const finalBeatIdx = Math.max(0, totalBeats - 2);
  const fullCurtainStartBeat = Math.max(8, finalBeatIdx - 8);
  const finalBeatTime = Number((phaseOffset + finalBeatIdx * beatInterval).toFixed(3));

  // PURE BEAT-GRID CHOREOGRAPHY LOOP: beatTime = phaseOffset + beatIndex * beatInterval
  for (let beatIndex = 0; beatIndex < finalBeatIdx; beatIndex++) {
    const beatTime = Number((phaseOffset + beatIndex * beatInterval).toFixed(3));
    if (beatTime < 0.35 || beatTime >= finalBeatTime - beatInterval * 0.75) continue;

    const baseMotif = motifs[Math.min(motifs.length - 1, Math.floor(beatIndex / motifBeats))];
    const rms = sampleEnvelope(track.energyEnvelope, beatTime, 0.45);
    const lowE = sampleEnvelope(track.lowEnvelope, beatTime, rms);
    const midE = sampleEnvelope(track.midEnvelope, beatTime, rms);
    const highE = sampleEnvelope(track.highEnvelope, beatTime, rms);

    const activeFormation: StageFormation =
      beatIndex >= fullCurtainStartBeat && rms >= 0.48 ? 'full_curtain' : baseMotif.formation;

    const onsetWin = beatInterval * 0.34;
    const lowOnset = findBandOnsetNear(beatTime, lowOnsets, onsetWin);
    const midOnset = findBandOnsetNear(beatTime, midOnsets, onsetWin);
    const highOnset = findBandOnsetNear(beatTime, highOnsets, onsetWin);

    const barIndex = Math.floor(beatIndex / 4);
    const isDownbeat = beatIndex % 4 === 0;
    const isBackbeat = beatIndex % 2 === 1;

    const strongLow = lowE >= 0.58 || (lowOnset !== null && lowOnset.strength >= 0.48 && rms >= 0.36);
    const strongHigh = highE >= 0.54 || (highOnset !== null && highOnset.strength >= 0.48 && rms >= 0.34);
    const mediumBeat = rms >= 0.36 && (midE >= 0.42 || midOnset !== null || isBackbeat);
    // High dynamic-range tracks (ballads / orchestral) hold dramatic restraint on quieter beats
    const softThreshold = fp.dynamicRange >= 0.54 ? 0.46 : 0.36;
    const softBeat = rms < softThreshold && !strongLow;

    // 0. FULL CURTAIN FINALE BARS (closing high-energy bars only): synchronized staggered fans + overlapping canopies
    if (activeFormation === 'full_curtain' && beatIndex % 2 === 0 && beatTime - lastLowHeroAt >= beatInterval * 1.8) {
      const lowFanId = pickVariedItem(profile.highSweeps, baseMotif.highSweep, 'us_w_shape_zipper');
      const midId = pickVariedItem(profile.midPairs, baseMotif.midPair, 'es_nit_del_foc_crossette');
      const highId = pickVariedItem(profile.lowHeroes, baseMotif.lowHero, 'jp_nishiki_kamuro');
      fireFullCurtainWave(beatTime, lowFanId, midId, highId, baseMotif.palette);
      lastLowHeroAt = beatTime;
      lastMidPairAt = beatTime;
      recordPhraseGeometry(highId);
      continue;
    }

    // 1. SOFT BEAT: Single centered artistic hero shell or gentle angled comet, spaced every 2–4 beats
    if (softBeat) {
      if (beatIndex - lastSoftBeatIdx >= softBeatSpacing) {
        if ((beatIndex / softBeatSpacing) % 2 < 1 || N === 1) {
          const softId = pickVariedItem(profile.softHeroes, baseMotif.softHero, 'jp_ghost_half_split');
          if (scheduleCue(centerIdx, beatTime, softId, baseMotif.palette.primary, 0)) {
            recordPhraseGeometry(softId);
          }
        } else {
          const useLeft = ((Math.floor(beatIndex / softBeatSpacing) + (sweepStartsRight ? 1 : 0)) % 2) === 0;
          const bIdx = useLeft ? 0 : N - 1;
          const cometId = pickVariedItem(profile.softComets, baseMotif.softComet, 'us_z_fan_comet_zipper');
          if (scheduleCue(bIdx, beatTime, cometId, baseMotif.palette.secondary, useLeft ? +0.22 : -0.22)) {
            recordPhraseGeometry(cometId);
          }
        }
        lastSoftBeatIdx = beatIndex;
      }
      continue;
    }

    // 2. STRONG LOW-BAND BEAT (Kick / Sub Hit) -> High-Altitude Hero Break driven by active StageFormation
    if (strongLow && beatTime - lastLowHeroAt >= lowHeroMinGap) {
      const lowHeroId = pickVariedItem(profile.lowHeroes, baseMotif.lowHero, 'jp_strobe_willow_10');
      const wingFanId = pickVariedItem(profile.highSweeps, baseMotif.highSweep, 'us_z_fan_comet_zipper');
      let fired = false;
      if (activeFormation === 'center_out_v') {
        fired = fireCenterOutV(
          beatTime,
          wingFanId,
          lowHeroId,
          baseMotif.palette.primary,
          baseMotif.palette.secondary,
        );
      } else if (activeFormation === 'mirrored_wings' && N >= 3 && rms >= (fp.dynamicRange >= 0.54 ? 0.56 : 0.6)) {
        fired = fireBalancedWings(
          beatTime,
          lowHeroId,
          isDownbeat ? baseMotif.palette.primary : baseMotif.palette.secondary,
          undefined,
          0.25,
        );
      } else if (activeFormation === 'call_response' && N >= 2) {
        fired = fireCallResponse(
          beatTime,
          barIndex,
          lowHeroId,
          barIndex % 2 === 0 ? baseMotif.palette.primary : baseMotif.palette.secondary,
        );
      } else {
        fired = scheduleCue(centerIdx, beatTime, lowHeroId, baseMotif.palette.primary, 0);
      }

      if (fired) {
        lastLowHeroAt = beatTime;
        recordPhraseGeometry(lowHeroId);
        // Frame monumental centered 12"-16" hero breaks with clean V_SHAPE (-28°, +28°) comet wings
        if (isDownbeat && rms >= 0.62 && fp.tempoClass !== 'high') {
          scheduleCue(centerIdx, beatTime, 'sp_stadium_comet_vwall', baseMotif.palette.secondary, 0, true, {
            emitterPattern: 'V_SHAPE',
            patternColors: [baseMotif.palette.secondary, baseMotif.palette.accent, baseMotif.palette.secondary],
          });
        } else if (isDownbeat && rms >= 0.68 && fp.tempoClass === 'high') {
          scheduleCue(centerIdx, beatTime, 'us_w_shape_zipper', baseMotif.palette.primary, 0, true, {
            emitterPattern: 'W_SHAPE',
            patternColors: [baseMotif.palette.primary, baseMotif.palette.accent, baseMotif.palette.secondary],
          });
        }
        if (isDownbeat && elevatedBarges.length > 0 && rms >= 0.68) {
          elevatedBarges.forEach((eb) => {
            const elevItem = FIREWORK_BY_ID['us_z_fan_comet_zipper'] ?? FIREWORK_BY_ID['sp_comet_slice'];
            const rise = estimateShellRiseTime(elevItem);
            const launch = Math.max(0, beatTime - rise);
            cues.push({
              id: `pm_${chosenSeed}_${seq++}`,
              bargeId: eb.id,
              timeSeconds: Number(launch.toFixed(3)),
              launchTime: Number(launch.toFixed(3)),
              beatTime: Number(beatTime.toFixed(3)),
              riseTime: Number((beatTime - launch).toFixed(3)),
              itemId: elevItem.id,
              chemicalId: baseMotif.palette.accent,
              caliberInches: elevItem.caliberInches ?? 2,
              angleOffset: 0,
              emitterPattern: 'Z_ZIPPER',
              patternColors: [baseMotif.palette.primary, baseMotif.palette.accent, baseMotif.palette.secondary],
              zipperStepMs: fp.tempoClass === 'high' ? 68 : 85,
            });
          });
        }
      }
    }

    // 3. MEDIUM BEAT (Mid-Band Snare / Melody / Vocals) -> Mirrored Wings or Call & Response alternation
    if (mediumBeat && beatTime - lastMidPairAt >= midPairMinGap) {
      const salt = beatIndex % 4 < 2 ? baseMotif.palette.primary : baseMotif.palette.secondary;
      const tiltRad = 0.22 + rms * 0.09;
      const midId = pickVariedItem(profile.midPairs, baseMotif.midPair, 'cn_crossette');
      const firedMid =
        activeFormation === 'call_response' && N >= 2
          ? fireCallResponse(beatTime, barIndex + (isBackbeat ? 1 : 0), midId, salt)
          : fireBalancedWings(beatTime, midId, salt, undefined, tiltRad);
      if (firedMid) {
        lastMidPairAt = beatTime;
        recordPhraseGeometry(midId);
      }
    }

    // 4. STRONG HIGH-BAND BEAT (Hats / Perc) -> Fast Low-Altitude Sweeps, Z-Fans, W-Shapes, Bees/Hummers, or Mines
    if (
      strongHigh &&
      beatTime >= lastHighSweepEndAt &&
      beatTime - lastHighSweepEndAt >= highSweepMinGap - beatInterval * N * 0.5
    ) {
      const highId = pickVariedItem(profile.highSweeps, baseMotif.highSweep, 'us_z_fan_comet_zipper');
      if (activeFormation === 'sweep_ltr' || activeFormation === 'sweep_rtl') {
        const dir = activeFormation === 'sweep_ltr' ? 'ltr' : 'rtl';
        lastHighSweepEndAt = fireSequentialSweep(
          beatTime,
          highId,
          baseMotif.palette.primary,
          baseMotif.palette.secondary,
          dir,
          0.5,
        );
      } else if (activeFormation === 'center_out_v' && N >= 3) {
        scheduleCue(0, beatTime, highId, baseMotif.palette.secondary, -0.28, true);
        scheduleCue(N - 1, beatTime, highId, baseMotif.palette.secondary, +0.28, true);
        lastHighSweepEndAt = beatTime + beatInterval * 1.5;
      } else {
        const dir = ((Math.floor(beatIndex / 4) + (sweepStartsRight ? 1 : 0)) % 2 === 0) ? 'ltr' : 'rtl';
        lastHighSweepEndAt = fireSequentialSweep(
          beatTime,
          highId,
          baseMotif.palette.primary,
          baseMotif.palette.secondary,
          dir,
          0.5,
        );
      }
      recordPhraseGeometry(highId);
    }
  }

  // Final Musical Punctuation Beat: 6 Distinct Seeded Finale Endings driven by TrackProfile.finaleKind
  const finalMotif = motifs[motifs.length - 1];
  if (finalBeatTime > 2.5) {
    switch (fp.finaleKind) {
      case 'cyan_strobe_freeze': {
        for (let i = 0; i < N; i++) {
          const frac = N > 1 ? (i / (N - 1)) * 2 - 1 : 0;
          scheduleCue(i, finalBeatTime - beatInterval * 0.5, 'us_single_shot_cyan_slice', 'copper', frac * 0.3, true);
          scheduleCue(i, finalBeatTime, 'it_strobe', i % 2 === 0 ? 'magnesium' : 'copper', frac * 0.28, true);
        }
        break;
      }
      case 'willow_silence_fade': {
        scheduleCue(centerIdx, finalBeatTime - beatInterval * 1.4, 'cn_horsetail_waterfall', 'sodium', 0, true);
        fireBalancedWings(finalBeatTime - beatInterval * 0.6, 'jp_poka_mono_willow', 'titanium', 0, 0.22, true);
        scheduleCue(centerIdx, Math.min(track.durationSeconds - 0.2, finalBeatTime), 'jp_falling_leaves_autumn', 'sodium', 0, true);
        break;
      }
      case 'zipper_matrix_sweep': {
        fireSequentialSweep(finalBeatTime - beatInterval * 1.5, 'us_z_fan_comet_zipper', finalMotif.palette.primary, 'magnesium', sweepStartsRight ? 'rtl' : 'ltr', 0.5);
        fireSequentialSweep(finalBeatTime - beatInterval * 0.5, 'us_w_shape_zipper', finalMotif.palette.secondary, finalMotif.palette.primary, sweepStartsRight ? 'ltr' : 'rtl', 0.5);
        for (let i = 0; i < N; i++) {
          scheduleCue(i, Math.min(track.durationSeconds - 0.2, finalBeatTime), 'es_nit_del_foc_crossette', i % 2 === 0 ? finalMotif.palette.primary : 'magnesium', 0, true);
        }
        break;
      }
      case 'crossette_opera_chords': {
        fireBalancedWings(finalBeatTime - beatInterval * 1.2, 'it_triple_break_cylinder', finalMotif.palette.primary, 0, 0.25, true);
        [finalBeatTime - 1.1, finalBeatTime - 0.4, finalBeatTime].forEach((ct) => {
          const safeT = Math.max(0.5, Math.min(track.durationSeconds - 0.2, ct));
          for (let i = 0; i < N; i++) {
            scheduleCue(i, safeT, i % 2 === 0 ? 'us_titanium_salute_rack_25' : 'cn_crossette', 'magnesium', 0, true);
          }
        });
        break;
      }
      case 'double_wave_crescendo': {
        fireSequentialSweep(finalBeatTime - beatInterval * 2.2, 'cn_brocade_crown', finalMotif.palette.primary, finalMotif.palette.secondary, 'ltr', 0.5);
        for (let i = 0; i < N; i++) {
          const frac = N > 1 ? (i / (N - 1)) * 2 - 1 : 0;
          scheduleCue(i, Math.min(track.durationSeconds - 0.2, finalBeatTime), i === centerIdx ? 'jp_yonshakudama_16' : 'es_nit_del_foc_crossette', i % 2 === 0 ? finalMotif.palette.primary : 'magnesium', frac * 0.24, true);
        }
        break;
      }
      case 'kamuro_salute_cascade':
      default: {
        const closingCanopy = profile.lowHeroes[0] ?? 'jp_nishiki_kamuro';
        const closingMid = profile.midPairs[0] ?? 'es_nit_del_foc_crossette';
        for (let i = 0; i < N; i++) {
          const frac = N > 1 ? (i / (N - 1)) * 2 - 1 : 0;
          scheduleCue(i, finalBeatTime, 'es_crackling_ground_mine', finalMotif.palette.secondary, frac * 0.22, true);
          scheduleCue(i, finalBeatTime, i % 2 === 0 ? closingCanopy : closingMid, i % 2 === 0 ? finalMotif.palette.primary : finalMotif.palette.secondary, frac * 0.25, true);
          if (i === centerIdx) {
            scheduleCue(i, Math.min(track.durationSeconds - 0.2, finalBeatTime + 0.08), 'us_titanium_salute_rack_25', 'magnesium', 0, true);
          }
        }
        break;
      }
    }
  }

  // Sort strictly chronologically by launchTime
  cues.sort((a, b) => a.timeSeconds - b.timeSeconds);

  // Single clean track readout (no guessed song sections!)
  const acts: ShowAct[] = [
    {
      name: `♪ ${track.title} · ${bpm} BPM · ${fp.styleLabel}`,
      startSec: 0,
      endSec: Math.ceil(track.durationSeconds),
    },
  ];

  return { cues, acts, seed: chosenSeed };
}

/**
 * Synthesizes crisp, musical, stereo procedural demo songs via Web Audio OfflineAudioContext
 * so players can test real multi-band beat/drop detection & Auto-Sync immediately with zero external MP3 dependencies!
 */
async function synthesizeDemoAudioBuffer(spec: DemoTrackSpec): Promise<AudioBuffer> {
  const sampleRate = 22050;
  const totalSamples = Math.floor(spec.durationSeconds * sampleRate);
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const beatSec = 60 / spec.bpm;
  const totalBeats = Math.floor(spec.durationSeconds / beatSec);
  const isEdm = spec.id === 'bayfront_pulse';

  // Master compressor to give the procedural track warm commercial punch
  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 4;
  comp.connect(offline.destination);

  // Reusable noise buffer for snares, claps, hi-hats & risers
  const noiseBuf = offline.createBuffer(1, sampleRate * 2, sampleRate);
  const nData = noiseBuf.getChannelData(0);
  for (let i = 0; i < nData.length; i++) nData[i] = Math.random() * 2 - 1;

  // Chord progression frequencies (F major / D minor / Bb major / C major cinematic epicness)
  const chords = isEdm
    ? [
        [146.83, 220.0, 293.66, 349.23], // Dm
        [116.54, 174.61, 233.08, 293.66], // Bb
        [130.81, 196.0, 261.63, 329.63], // C
        [174.61, 220.0, 261.63, 349.23], // F
      ]
    : [
        [130.81, 196.0, 261.63, 329.63], // C
        [110.0, 164.81, 220.0, 261.63], // Am
        [87.31, 174.61, 220.0, 261.63], // F
        [98.0, 196.0, 246.94, 293.66], // G
      ];

  const scheduleKick = (t: number, gainAmt: number) => {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isEdm ? 148 : 118, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(comp);
    osc.start(t);
    osc.stop(t + 0.3);
  };

  const scheduleSnare = (t: number, gainAmt: number) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1650;
    bp.Q.value = 0.85;
    const g = offline.createGain();
    g.gain.setValueAtTime(gainAmt, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(bp);
    bp.connect(g);
    g.connect(comp);
    src.start(t, 0, 0.18);
  };

  const scheduleHat = (t: number, gainAmt: number) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5600;
    const g = offline.createGain();
    g.gain.setValueAtTime(gainAmt, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    src.connect(hp);
    hp.connect(g);
    g.connect(comp);
    src.start(t, 0.2, 0.07);
  };

  const schedulePadChord = (t: number, dur: number, notes: number[], gainAmt: number, bright: boolean) => {
    notes.forEach((freq, idx) => {
      const osc = offline.createOscillator();
      osc.type = bright ? 'sawtooth' : 'triangle';
      osc.frequency.value = freq * (bright && idx === 3 ? 2 : 1);
      const lp = offline.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(bright ? 2600 : 880, t);
      lp.frequency.linearRampToValueAtTime(bright ? 1800 : 620, t + dur);
      const g = offline.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(gainAmt / notes.length, t + Math.min(0.18, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(comp);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  };

  const scheduleArp = (t: number, freq: number, gainAmt: number) => {
    const osc = offline.createOscillator();
    osc.type = isEdm ? 'sawtooth' : 'sine';
    osc.frequency.value = freq * 2;
    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isEdm ? 3400 : 1800;
    const g = offline.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + beatSec * 0.65);
    osc.connect(lp);
    lp.connect(g);
    g.connect(comp);
    osc.start(t);
    osc.stop(t + beatSec * 0.7);
  };

  const scheduleRiser = (tStart: number, dur: number) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(300, tStart);
    bp.frequency.exponentialRampToValueAtTime(5200, tStart + dur);
    bp.Q.value = 2.4;
    const g = offline.createGain();
    g.gain.setValueAtTime(0.002, tStart);
    g.gain.linearRampToValueAtTime(0.22, tStart + dur);
    g.gain.exponentialRampToValueAtTime(0.001, tStart + dur + 0.15);
    src.connect(bp);
    bp.connect(g);
    g.connect(comp);
    src.start(tStart);
    src.stop(tStart + dur + 0.18);
  };

  // Arrange musical structure across bars (4 beats per bar):
  // Bars 0–3: Quiet Intro | Bars 4–11: Verse/Build | Bars 12–15: Riser | Bars 16–23: Drop #1 / Chorus
  // Bars 24–27: Quiet Breakdown | Bars 28–33: Drop #2 Climax | Bars 34+: Grand Outro
  const totalBars = Math.floor(totalBeats / 4);
  for (let bar = 0; bar < totalBars; bar++) {
    const barTime = bar * 4 * beatSec;
    const chord = chords[bar % chords.length];

    const isIntro = bar < 4;
    const isVerse = bar >= 4 && bar < 12;
    const isBuild = bar >= 12 && bar < 16;
    const isDrop1 = bar >= 16 && bar < 24;
    const isBreak = bar >= 24 && bar < 28;
    const isDrop2 = bar >= 28 && bar < totalBars - 3;
    const isOutro = bar >= totalBars - 3;

    if (bar === 12 || bar === 26) {
      scheduleRiser(barTime, beatSec * 8);
    }

    // Pad / Chord harmony
    const padGain = isDrop1 || isDrop2 ? 0.44 : isIntro || isBreak ? 0.16 : 0.28;
    schedulePadChord(barTime, beatSec * 3.9, chord, padGain, isDrop1 || isDrop2 || isOutro);

    // Beat-by-beat percussion & synth melody
    for (let b = 0; b < 4; b++) {
      const t = barTime + b * beatSec;
      if (t >= spec.durationSeconds - 0.5) break;

      if (isIntro || isBreak) {
        scheduleArp(t, chord[b % chord.length], 0.1);
        if (b === 0 && !isEdm) scheduleKick(t, 0.22);
      } else if (isVerse) {
        if (b === 0 || b === 2 || (isEdm && (b === 1 || b === 3))) {
          scheduleKick(t, 0.48);
        }
        if (b === 1 || b === 3) scheduleSnare(t, 0.22);
        scheduleHat(t + beatSec * 0.5, 0.1);
        scheduleArp(t, chord[(b + bar) % chord.length], 0.14);
      } else if (isBuild) {
        scheduleKick(t, 0.56);
        // Accelerating snare roll on final 2 bars of build
        const subdiv = bar >= 14 ? 4 : 2;
        for (let s = 0; s < subdiv; s++) {
          scheduleSnare(t + (s / subdiv) * beatSec, 0.22 + (bar - 12) * 0.05);
        }
        scheduleHat(t, 0.15);
      } else if (isDrop1 || isDrop2) {
        // Huge 4-on-the-floor festival kick + bright stabs + offbeat hats
        scheduleKick(t, b === 0 ? 0.92 : 0.76);
        if (b === 1 || b === 3) scheduleSnare(t, 0.36);
        scheduleHat(t + beatSec * 0.5, 0.2);
        scheduleArp(t, chord[(b * 2 + bar) % chord.length], 0.22);
        scheduleArp(t + beatSec * 0.5, chord[(b + 1) % chord.length], 0.16);
      } else if (isOutro) {
        if (bar === totalBars - 1 && b === 0) {
          // Final grand impact chord!
          scheduleKick(t, 0.95);
          schedulePadChord(t, beatSec * 3.5, chords[0], 0.5, true);
        } else if (bar < totalBars - 1) {
          scheduleKick(t, 0.65);
          if (b === 1 || b === 3) scheduleSnare(t, 0.28);
          scheduleHat(t + beatSec * 0.5, 0.18);
        }
      }
    }
  }

  return offline.startRendering();
}

export interface ItunesPreviewResult {
  previewUrl: string;
  trackName: string;
  artistName: string;
  artworkUrl?: string;
}

/**
 * Optional public iTunes Search API lookup for 30s song previews.
 * Gracefully returns null on CORS, offline, or empty results so playback never blocks.
 */
export async function lookupItunesPreview(query: string): Promise<ItunesPreviewResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&entity=song&limit=1`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{
        previewUrl?: string;
        trackName?: string;
        artistName?: string;
        artworkUrl60?: string;
      }>;
    };
    const hit = data.results?.[0];
    if (!hit?.previewUrl) return null;
    return {
      previewUrl: hit.previewUrl,
      trackName: hit.trackName ?? trimmed,
      artistName: hit.artistName ?? '',
      artworkUrl: hit.artworkUrl60,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Synthesizes a compact, loopable stereo Web Audio backing track matched to a
 * show preset's genre, exact BPM, and musical mood (instant rendering, tiny RAM).
 */
async function synthesizePresetBackingBuffer(preset: ShowPreset): Promise<AudioBuffer> {
  const sampleRate = 22050;
  const { genre, bpm } = preset.musicTrack;
  const isWaltz = preset.id === 'blue_danube_waltz';
  const is1812 = preset.id === '1812_overture_finale';
  const isStorm = preset.id === 'vivaldi_summer_storm';
  const beatsPerBar = isWaltz ? 3 : 4;
  const beatSec = 60 / Math.max(60, Math.min(180, bpm));
  const barSec = beatSec * beatsPerBar;
  const totalBars = isWaltz ? 16 : 16;
  const totalSec = totalBars * barSec;
  const totalFrames = Math.ceil(totalSec * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.68;

  const lp = offline.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = genre === 'ambient' ? 3200 : genre === 'classical' ? 4800 : 6200;
  master.connect(lp);
  lp.connect(offline.destination);

  // White noise buffer for snares, hats, timpani texture & cannon booms
  const noiseBuf = offline.createBuffer(1, sampleRate * 2, sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // Tailored chord progressions per genre/mood (frequencies in Hz)
  const chords: number[][] = isWaltz
    ? [
        [293.66, 369.99, 440.0], // D major (Blue Danube)
        [293.66, 369.99, 440.0],
        [329.63, 415.3, 493.88], // A/E warmth
        [220.0, 329.63, 440.0], // A major
      ]
    : isStorm
      ? [
          [196.0, 233.08, 293.66], // G minor
          [174.61, 207.65, 261.63], // F minor
          [155.56, 196.0, 233.08], // Eb major
          [146.83, 185.0, 220.0], // D7 tension
        ]
      : is1812
        ? [
            [155.56, 196.0, 233.08], // Eb major heroic
            [207.65, 261.63, 311.13], // Ab major
            [233.08, 293.66, 349.23], // Bb major
            [155.56, 196.0, 293.66], // Eb maj7
          ]
        : genre === 'classical'
          ? [
              [261.63, 329.63, 392.0], // C major (Ode to Joy brightness)
              [196.0, 246.94, 293.66], // G major
              [220.0, 261.63, 329.63], // A minor
              [174.61, 220.0, 261.63], // F major
            ]
          : genre === 'ambient'
            ? [
                [277.18, 329.63, 415.3], // C#m9 moonlit (Clair de Lune vibe)
                [220.0, 277.18, 329.63], // A maj
                [246.94, 311.13, 369.99], // B major
                [207.65, 246.94, 311.13], // G# minor
              ]
            : genre === 'electronic'
              ? [
                  [174.61, 207.65, 261.63], // Fm
                  [138.59, 174.61, 207.65], // Db
                  [207.65, 261.63, 311.13], // Ab
                  [155.56, 196.0, 233.08], // Eb
                ]
              : [
                  [261.63, 329.63, 392.0], // C pop anthem
                  [196.0, 246.94, 293.66], // G
                  [220.0, 261.63, 329.63], // Am
                  [174.61, 220.0, 261.63], // F
                ];

  const playKick = (time: number, gainPeak: number) => {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainPeak, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
    osc.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + 0.25);
  };

  const playSnare = (time: number, gainPeak: number) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1700;
    bp.Q.value = 0.85;
    const g = offline.createGain();
    g.gain.setValueAtTime(gainPeak, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(time);
    src.stop(time + 0.16);
  };

  const playHat = (time: number, gainPeak: number) => {
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5400;
    const g = offline.createGain();
    g.gain.setValueAtTime(gainPeak, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(hp);
    hp.connect(g);
    g.connect(master);
    src.start(time);
    src.stop(time + 0.06);
  };

  const playTimpani = (time: number, freq: number, gainPeak: number, isCannon = false) => {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isCannon ? freq * 1.4 : freq * 1.15, time);
    osc.frequency.exponentialRampToValueAtTime(isCannon ? 34 : freq * 0.88, time + (isCannon ? 0.42 : 0.35));
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainPeak, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + (isCannon ? 0.72 : 0.52));
    osc.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + 0.75);

    if (isCannon) {
      const src = offline.createBufferSource();
      src.buffer = noiseBuf;
      const clp = offline.createBiquadFilter();
      clp.type = 'lowpass';
      clp.frequency.value = 620;
      const cg = offline.createGain();
      cg.gain.setValueAtTime(gainPeak * 0.55, time);
      cg.gain.exponentialRampToValueAtTime(0.001, time + 0.55);
      src.connect(clp);
      clp.connect(cg);
      cg.connect(master);
      src.start(time);
      src.stop(time + 0.6);
    }
  };

  const playPadChord = (time: number, dur: number, notes: number[], vol: number, warmStrings = false) => {
    for (const freq of notes) {
      for (const detune of warmStrings ? [-6, 6] : [0]) {
        const osc = offline.createOscillator();
        const g = offline.createGain();
        osc.type = warmStrings ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.value = detune;
        const filter = offline.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = warmStrings ? 1450 : 1200;
        const peak = vol / (notes.length * (warmStrings ? 2.4 : 1.3));
        g.gain.setValueAtTime(0.001, time);
        g.gain.linearRampToValueAtTime(peak, time + Math.min(0.28, dur * 0.25));
        g.gain.setValueAtTime(peak * 0.85, Math.max(time + 0.05, time + dur - Math.min(0.32, dur * 0.25)));
        g.gain.exponentialRampToValueAtTime(0.001, time + dur);
        osc.connect(filter);
        filter.connect(g);
        g.connect(master);
        osc.start(time);
        osc.stop(time + dur + 0.05);
      }
    }
  };

  const playPianoNote = (time: number, freq: number, dur: number, vol: number) => {
    const osc = offline.createOscillator();
    const osc2 = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2, time);
    const g2 = offline.createGain();
    g2.gain.value = 0.22;
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(master);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);
  };

  const playBassNote = (time: number, freq: number, dur: number, vol: number) => {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.5, time);
    const bf = offline.createBiquadFilter();
    bf.type = 'lowpass';
    bf.frequency.value = 340;
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(bf);
    bf.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  };

  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = bar * barSec;
    const chord = chords[bar % chords.length];
    const isPeakPhrase = bar >= 8 && bar < 14;

    // Warm harmonic bed for every bar
    if (genre === 'classical') {
      playPadChord(barStart, barSec, chord, isPeakPhrase ? 0.38 : 0.26, true);
      // Piano / harp / string arpeggio accents
      for (let b = 0; b < beatsPerBar; b++) {
        const t = barStart + b * beatSec;
        if (isWaltz) {
          if (b === 0) {
            playTimpani(t, chord[0] * 0.5, 0.28);
            playPianoNote(t, chord[0], beatSec * 1.4, 0.2);
          } else {
            playPianoNote(t, chord[1], beatSec * 0.75, 0.14);
            playPianoNote(t, chord[2], beatSec * 0.75, 0.12);
          }
        } else if (isStorm) {
          // Urgent sixteenth-style driving baroque notes
          for (let sub = 0; sub < 2; sub++) {
            const st = t + sub * beatSec * 0.5;
            playPianoNote(st, chord[(b + sub) % chord.length] * (isPeakPhrase ? 2 : 1), beatSec * 0.42, 0.16);
          }
          if (b === 0 || (isPeakPhrase && b === 2)) playTimpani(t, chord[0] * 0.5, 0.32);
        } else {
          if (b === 0) {
            playTimpani(t, chord[0] * 0.5, is1812 && isPeakPhrase ? 0.52 : 0.3, is1812 && isPeakPhrase && bar % 2 === 1);
          }
          if (is1812 && isPeakPhrase && b === 2 && bar % 2 === 0) {
            playTimpani(t, 64, 0.48, true);
          }
          playPianoNote(t, chord[b % chord.length] * (b === 0 ? 1 : 2), beatSec * 0.85, isPeakPhrase ? 0.17 : 0.12);
        }
      }
    } else if (genre === 'ambient') {
      playPadChord(barStart, barSec + 0.2, chord, 0.32, false);
      // Sparse dreamy high piano arpeggios
      const stepCount = 4;
      for (let s = 0; s < stepCount; s++) {
        const t = barStart + s * (barSec / stepCount);
        const oct = s % 2 === 0 ? 2 : 1;
        playPianoNote(t, chord[s % chord.length] * oct, beatSec * 1.9, 0.13);
      }
      if (bar % 2 === 0) playTimpani(barStart, chord[0] * 0.5, 0.14);
    } else if (genre === 'electronic') {
      playPadChord(barStart, barSec, chord, isPeakPhrase ? 0.26 : 0.18, true);
      for (let b = 0; b < beatsPerBar; b++) {
        const t = barStart + b * beatSec;
        playKick(t, isPeakPhrase ? 0.78 : 0.62);
        playBassNote(t + beatSec * 0.5, chord[0], beatSec * 0.45, 0.22);
        playHat(t + beatSec * 0.5, 0.14);
        if (b === 1 || b === 3) playSnare(t, isPeakPhrase ? 0.32 : 0.22);
        playPianoNote(t, chord[(b + bar) % chord.length] * 2, beatSec * 0.35, 0.12);
        if (isPeakPhrase) {
          playPianoNote(t + beatSec * 0.5, chord[(b + 1) % chord.length] * 2, beatSec * 0.28, 0.1);
        }
      }
    } else {
      // Pop: bright chords, tight kick/snare groove, warm bass & uplifting arp
      playPadChord(barStart, barSec, chord, isPeakPhrase ? 0.3 : 0.22, false);
      for (let b = 0; b < beatsPerBar; b++) {
        const t = barStart + b * beatSec;
        if (b === 0 || b === 2) playKick(t, isPeakPhrase ? 0.68 : 0.52);
        if (b === 1 || b === 3) playSnare(t, isPeakPhrase ? 0.26 : 0.18);
        playHat(t, 0.08);
        playHat(t + beatSec * 0.5, 0.1);
        playBassNote(t, chord[0], beatSec * 0.85, 0.2);
        playPianoNote(t, chord[b % chord.length] * (isPeakPhrase ? 2 : 1), beatSec * 0.55, 0.13);
        if (isPeakPhrase && b === 2) {
          playPianoNote(t + beatSec * 0.5, chord[2] * 2, beatSec * 0.4, 0.11);
        }
      }
    }
  }

  return offline.startRendering();
}

interface PersistentMusicState {
  buffer: AudioBuffer | null;
  backingBuffer: AudioBuffer | null;
  pairedPresets: Map<string, { buffer: AudioBuffer; track: AnalyzedTrack; fileName: string }>;
  activeSourceMode: 'none' | 'track' | 'backing' | 'paired';
  activePairedPresetId: string | null;
  trackMeta: AnalyzedTrack | null;
  analyser: AnalyserNode | null;
  analyserCtx: AudioContext | null;
  freqData: Uint8Array<ArrayBuffer>;
  source: AudioBufferSourceNode | null;
  isPlaying: boolean;
  isPaused: boolean;
  isLoopingBacking: boolean;
  logicalDurationSec: number;
  anchorAudioTime: number;
  anchorOffsetSec: number;
  pausedOffsetSec: number;
  playbackRate: number;
  musicVolume: number;
  muted: boolean;
  playSessionId: number;
}

const persistentMusicState: PersistentMusicState = {
  buffer: null,
  backingBuffer: null,
  pairedPresets: new Map(),
  activeSourceMode: 'none',
  activePairedPresetId: null,
  trackMeta: null,
  analyser: null,
  analyserCtx: null,
  freqData: new Uint8Array(new ArrayBuffer(256)),
  source: null,
  isPlaying: false,
  isPaused: false,
  isLoopingBacking: false,
  logicalDurationSec: 0,
  anchorAudioTime: 0,
  anchorOffsetSec: 0,
  pausedOffsetSec: 0,
  playbackRate: 1,
  musicVolume: 0.85,
  muted: false,
  playSessionId: 0,
};

export class PyroMusicSync {
  private readonly audioEngine: AudioEngine;

  // Smoothed per-frame live energy (zero GC, strictly outside React)
  private readonly liveEnergy: LiveMusicEnergy = {
    low: 0,
    mid: 0,
    high: 0,
    overall: 0,
    isPlaying: false,
  };

  constructor(audioEngine: AudioEngine) {
    this.audioEngine = audioEngine;
  }

  private ensureAudioGraph(): { ctx: AudioContext; musicBus: GainNode; analyserTap: AnalyserNode } | null {
    const ctx = this.audioEngine.getContext();
    const musicBus = this.audioEngine.getMusicBus();
    if (!ctx || !musicBus) return null;

    if (!persistentMusicState.analyser || persistentMusicState.analyserCtx !== ctx) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.78;
      // Passive side-tap ONLY: NEVER connected to destination or inline with music playback!
      persistentMusicState.analyser = analyser;
      persistentMusicState.analyserCtx = ctx;
      persistentMusicState.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }

    this.syncMusicGain();
    return { ctx, musicBus, analyserTap: persistentMusicState.analyser };
  }

  public setMusicVolume(volume: number): void {
    persistentMusicState.musicVolume = Math.max(0, Math.min(1, volume));
    this.syncMusicGain();
  }

  public setMuted(muted: boolean): void {
    persistentMusicState.muted = muted;
    this.syncMusicGain();
  }

  private syncMusicGain(): void {
    this.audioEngine.setMusicVolume(persistentMusicState.muted ? 0 : persistentMusicState.musicVolume);
  }

  public hasTrackLoaded(): boolean {
    return persistentMusicState.buffer !== null && persistentMusicState.trackMeta !== null;
  }

  public getTrackMeta(): AnalyzedTrack | null {
    return persistentMusicState.trackMeta;
  }

  public clearTrack(): void {
    this.stop();
    persistentMusicState.buffer = null;
    persistentMusicState.trackMeta = null;
  }

  public hasPairedPreset(presetId: string): boolean {
    return persistentMusicState.pairedPresets.has(presetId);
  }

  public getPairedPresetMeta(presetId: string): { fileName: string; track: AnalyzedTrack } | null {
    const entry = persistentMusicState.pairedPresets.get(presetId);
    if (!entry) return null;
    return { fileName: entry.fileName, track: entry.track };
  }

  public clearPairedPreset(presetId: string): void {
    if (persistentMusicState.activeSourceMode === 'paired' && persistentMusicState.activePairedPresetId === presetId) {
      this.stop();
    }
    persistentMusicState.pairedPresets.delete(presetId);
  }

  /**
   * Decode & analyze a local audio file specifically bound to a preset ID
   * without overwriting the global Pyromusical Auto-Sync track or switching tabs.
   */
  public async analyzeAndPairPresetFile(
    presetId: string,
    file: File,
    onProgress?: (stage: string, pct: number) => void,
  ): Promise<{ fileName: string; track: AnalyzedTrack }> {
    const validation = validateAudioUploadFile(file);
    if (!validation.ok) {
      throw new Error(validation.error);
    }

    const graph = this.ensureAudioGraph();
    if (!graph) {
      throw new Error('Web Audio API is unavailable in this browser.');
    }

    // Never run OfflineAudioContext analysis while a song is actively playing
    if (persistentMusicState.isPlaying && !persistentMusicState.isPaused) {
      this.pause();
    }

    const cacheKey = `file_${validation.sanitizedName}_${file.size}_${file.lastModified}`;
    let decoded = this.audioEngine.getDecodedBuffer(cacheKey);
    if (!decoded) {
      onProgress?.('Decoding preset audio...', 15);
      await yieldTick();
      const arrayBuffer = await file.arrayBuffer();
      try {
        decoded = await graph.ctx.decodeAudioData(arrayBuffer.slice(0));
      } catch {
        throw new Error('Could not decode this audio file — it may be corrupted or use an unsupported codec.');
      }
      this.audioEngine.setDecodedBuffer(cacheKey, decoded);
    }
    const cleanTitle = validation.sanitizedName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || validation.sanitizedName;

    const track = await this.analyzeAudioBuffer(decoded, cleanTitle, false, onProgress, false);
    persistentMusicState.pairedPresets.set(presetId, { buffer: decoded, track, fileName: validation.sanitizedName });
    return { fileName: validation.sanitizedName, track };
  }

  /**
   * Decode uploaded .mp3 / .wav / .ogg File once into cached memory AudioBuffer
   * and run offline 3-band analysis + acoustic fingerprinting BEFORE playback starts.
   */
  public async analyzeUploadedFile(
    file: File,
    onProgress?: (stage: string, pct: number) => void,
  ): Promise<AnalyzedTrack> {
    const validation = validateAudioUploadFile(file);
    if (!validation.ok) {
      throw new Error(validation.error);
    }

    const graph = this.ensureAudioGraph();
    if (!graph) {
      throw new Error('Web Audio API is unavailable in this browser.');
    }

    // Stop active playback so OfflineAudioContext analysis never competes with real-time audio
    if (persistentMusicState.isPlaying) {
      this.stop();
    }

    const cacheKey = `file_${validation.sanitizedName}_${file.size}_${file.lastModified}`;
    let decoded = this.audioEngine.getDecodedBuffer(cacheKey);
    if (!decoded) {
      onProgress?.('Decoding audio file...', 15);
      await yieldTick();
      const arrayBuffer = await file.arrayBuffer();
      try {
        decoded = await graph.ctx.decodeAudioData(arrayBuffer.slice(0));
      } catch {
        throw new Error('Could not decode this audio file — it may be corrupted or use an unsupported codec.');
      }
      this.audioEngine.setDecodedBuffer(cacheKey, decoded);
    }
    const cleanTitle = validation.sanitizedName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Uploaded Track';

    return this.analyzeAudioBuffer(decoded, cleanTitle, false, onProgress, true);
  }

  /**
   * Synthesize & analyze one of the built-in procedural stereo demo tracks
   */
  public async loadDemoTrack(
    demoId: DemoTrackId,
    onProgress?: (stage: string, pct: number) => void,
  ): Promise<AnalyzedTrack> {
    const spec = BUILT_IN_DEMO_TRACKS.find((d) => d.id === demoId) ?? BUILT_IN_DEMO_TRACKS[0];
    this.ensureAudioGraph();
    onProgress?.(`Synthesizing "${spec.title}"...`, 18);
    await yieldTick();

    const audioBuffer = await synthesizeDemoAudioBuffer(spec);
    return this.analyzeAudioBuffer(audioBuffer, spec.title, true, onProgress);
  }

  /**
   * Synthesizes and loads a lightweight loopable backing arrangement for any show preset
   * without overwriting the player's uploaded MP3 / Pyromusical track.
   */
  public async loadPresetBackingTrack(preset: ShowPreset): Promise<void> {
    this.ensureAudioGraph();
    persistentMusicState.backingBuffer = await synthesizePresetBackingBuffer(preset);
  }

  private async renderBandRange(
    monoSource: AudioBuffer,
    lowCutHz: number,
    highCutHz: number,
  ): Promise<Float32Array> {
    const offline = new OfflineAudioContext(1, monoSource.length, monoSource.sampleRate);
    const src = offline.createBufferSource();
    src.buffer = monoSource;

    const nyquistSafe = monoSource.sampleRate * 0.46;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = Math.max(20, Math.min(nyquistSafe * 0.85, lowCutHz));
    hp.Q.value = 0.78;

    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.max(hp.frequency.value + 30, Math.min(nyquistSafe, highCutHz));
    lp.Q.value = 0.78;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(offline.destination);
    src.start(0);

    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  }

  private async analyzeAudioBuffer(
    decoded: AudioBuffer,
    title: string,
    isDemo: boolean,
    onProgress?: (stage: string, pct: number) => void,
    assignToGlobalTrack = true,
  ): Promise<AnalyzedTrack> {
    if (assignToGlobalTrack) {
      this.stop();
    }

    onProgress?.('Downmixing & building waveform...', 32);
    await yieldTick();

    const durationSeconds = decoded.duration;
    const monoLength = Math.max(2048, Math.floor(durationSeconds * ANALYSIS_SAMPLE_RATE));
    const resampleCtx = new OfflineAudioContext(1, monoLength, ANALYSIS_SAMPLE_RATE);
    const srcNode = resampleCtx.createBufferSource();
    srcNode.buffer = decoded;
    srcNode.connect(resampleCtx.destination);
    srcNode.start(0);
    const monoBuf = await resampleCtx.startRendering();
    const monoData = monoBuf.getChannelData(0);

    const waveformPeaks: number[] = new Array(WAVEFORM_BUCKETS);
    const bucketSize = Math.max(1, Math.floor(monoData.length / WAVEFORM_BUCKETS));
    let globalPeak = 0.0001;
    for (let b = 0; b < WAVEFORM_BUCKETS; b++) {
      const start = b * bucketSize;
      const end = Math.min(monoData.length, start + bucketSize);
      let peak = 0;
      for (let i = start; i < end; i += 4) {
        const a = Math.abs(monoData[i]);
        if (a > peak) peak = a;
      }
      waveformPeaks[b] = peak;
      if (peak > globalPeak) globalPeak = peak;
    }
    for (let b = 0; b < WAVEFORM_BUCKETS; b++) {
      waveformPeaks[b] = Number((waveformPeaks[b] / globalPeak).toFixed(3));
    }

    onProgress?.('Isolating 40–120Hz bass, 200–2000Hz melody & 3–10kHz shimmer...', 55);
    await yieldTick();

    const [lowSamples, midSamples, highSamples] = await Promise.all([
      this.renderBandRange(monoBuf, 40, 120),
      this.renderBandRange(monoBuf, 200, 2000),
      this.renderBandRange(monoBuf, 3000, 10000),
    ]);

    onProgress?.('Locking BPM beat grid & 3-band energy curves...', 82);
    await yieldTick();

    const frameDurSec = FRAME_HOP_SAMPLES / ANALYSIS_SAMPLE_RATE;
    const fullRms = computeFrameRms(monoData, FRAME_HOP_SAMPLES);
    const lowRms = computeFrameRms(lowSamples, FRAME_HOP_SAMPLES);
    const midRms = computeFrameRms(midSamples, FRAME_HOP_SAMPLES);
    const highRms = computeFrameRms(highSamples, FRAME_HOP_SAMPLES);

    const lowBeats = detectBandOnsets(lowRms, frameDurSec, 'low', 1.46, 0.36);
    const midBeats = detectBandOnsets(midRms, frameDurSec, 'mid', 1.52, 0.38);
    const highBeats = detectBandOnsets(highRms, frameDurSec, 'high', 1.62, 0.44);

    const { bpm, firstBeatOffset, grooveStrength } = estimateBpmAndOffset(lowBeats, lowRms, frameDurSec);
    const { energyEnvelope, lowEnvelope, midEnvelope, highEnvelope } = buildNormalizedBandEnvelopes(
      fullRms,
      lowRms,
      midRms,
      highRms,
      frameDurSec,
    );
    const profile = computeTrackProfile(
      durationSeconds,
      bpm,
      grooveStrength,
      fullRms,
      lowRms,
      midRms,
      highRms,
      energyEnvelope,
    );

    const beats = [...lowBeats, ...midBeats, ...highBeats].sort((a, b) => a.time - b.time);

    const track: AnalyzedTrack = {
      id: `trk_${profile.rmsFingerprint.toString(36)}`,
      title,
      durationSeconds: Number(durationSeconds.toFixed(2)),
      bpm,
      firstBeatOffset,
      beats,
      waveformPeaks,
      energyEnvelope,
      lowEnvelope,
      midEnvelope,
      highEnvelope,
      profile,
      isDemo,
    };

    if (assignToGlobalTrack) {
      persistentMusicState.buffer = decoded;
      persistentMusicState.trackMeta = track;
    }

    onProgress?.('Beat-synced choreography ready!', 100);
    return track;
  }

  /** Start or restart AudioBufferSourceNode locked to exact show offset and speed */
  public play(offsetSeconds = 0, playbackRate: 1 | 2 | 4 = 1): boolean {
    const graph = this.ensureAudioGraph();
    if (!graph || !persistentMusicState.buffer) return false;
    this.audioEngine.ensureResumed();

    this.stopSourceOnly();

    const sessionId = ++persistentMusicState.playSessionId;
    const clampedOffset = Math.max(0, Math.min(persistentMusicState.buffer.duration - 0.05, offsetSeconds));
    const src = graph.ctx.createBufferSource();
    src.buffer = persistentMusicState.buffer;
    src.loop = false;
    src.playbackRate.value = playbackRate;
    this.audioEngine.connectMusicSource(src, graph.analyserTap);

    src.onended = () => {
      if (persistentMusicState.playSessionId === sessionId && persistentMusicState.source === src) {
        persistentMusicState.source = null;
        persistentMusicState.isPlaying = false;
        persistentMusicState.activeSourceMode = 'none';
      }
    };

    const startWhen = graph.ctx.currentTime;
    persistentMusicState.source = src;
    persistentMusicState.activeSourceMode = 'track';
    persistentMusicState.isLoopingBacking = false;
    persistentMusicState.logicalDurationSec = persistentMusicState.buffer.duration;
    persistentMusicState.playbackRate = playbackRate;
    persistentMusicState.anchorOffsetSec = clampedOffset;
    persistentMusicState.anchorAudioTime = startWhen;
    persistentMusicState.pausedOffsetSec = clampedOffset;
    persistentMusicState.isPlaying = true;
    persistentMusicState.isPaused = false;

    src.start(startWhen, clampedOffset);
    return true;
  }

  /** Start or restart a looping preset backing track locked to the preset show duration */
  public playBacking(
    logicalDurationSeconds: number,
    offsetSeconds = 0,
    playbackRate: 1 | 2 | 4 = 1,
  ): boolean {
    const graph = this.ensureAudioGraph();
    if (!graph || !persistentMusicState.backingBuffer) return false;
    this.audioEngine.ensureResumed();

    this.stopSourceOnly();

    ++persistentMusicState.playSessionId;
    const clampedLogical = Math.max(0, Math.min(logicalDurationSeconds - 0.05, offsetSeconds));
    const bufOffset = clampedLogical % Math.max(0.1, persistentMusicState.backingBuffer.duration);
    const src = graph.ctx.createBufferSource();
    src.buffer = persistentMusicState.backingBuffer;
    src.loop = true;
    src.playbackRate.value = playbackRate;
    this.audioEngine.connectMusicSource(src, graph.analyserTap);

    const startWhen = graph.ctx.currentTime;
    persistentMusicState.source = src;
    persistentMusicState.activeSourceMode = 'backing';
    persistentMusicState.isLoopingBacking = true;
    persistentMusicState.logicalDurationSec = logicalDurationSeconds;
    persistentMusicState.playbackRate = playbackRate;
    persistentMusicState.anchorOffsetSec = clampedLogical;
    persistentMusicState.anchorAudioTime = startWhen;
    persistentMusicState.pausedOffsetSec = clampedLogical;
    persistentMusicState.isPlaying = true;
    persistentMusicState.isPaused = false;

    src.start(startWhen, bufOffset);
    return true;
  }

  /** Start or restart a paired preset local MP3 locked strictly to AudioContext hardware clock */
  public playPairedPreset(
    presetId: string,
    offsetSeconds = 0,
    playbackRate: 1 | 2 | 4 = 1,
  ): boolean {
    const entry = persistentMusicState.pairedPresets.get(presetId);
    const graph = this.ensureAudioGraph();
    if (!graph || !entry) return false;
    this.audioEngine.ensureResumed();

    this.stopSourceOnly();

    const sessionId = ++persistentMusicState.playSessionId;
    const clampedOffset = Math.max(0, Math.min(entry.buffer.duration - 0.05, offsetSeconds));
    const src = graph.ctx.createBufferSource();
    src.buffer = entry.buffer;
    src.loop = false;
    src.playbackRate.value = playbackRate;
    this.audioEngine.connectMusicSource(src, graph.analyserTap);

    src.onended = () => {
      if (persistentMusicState.playSessionId === sessionId && persistentMusicState.source === src) {
        persistentMusicState.source = null;
        persistentMusicState.isPlaying = false;
        persistentMusicState.activeSourceMode = 'none';
        persistentMusicState.activePairedPresetId = null;
      }
    };

    const startWhen = graph.ctx.currentTime;
    persistentMusicState.source = src;
    persistentMusicState.activeSourceMode = 'paired';
    persistentMusicState.activePairedPresetId = presetId;
    persistentMusicState.isLoopingBacking = false;
    persistentMusicState.logicalDurationSec = entry.buffer.duration;
    persistentMusicState.playbackRate = playbackRate;
    persistentMusicState.anchorOffsetSec = clampedOffset;
    persistentMusicState.anchorAudioTime = startWhen;
    persistentMusicState.pausedOffsetSec = clampedOffset;
    persistentMusicState.isPlaying = true;
    persistentMusicState.isPaused = false;

    src.start(startWhen, clampedOffset);
    return true;
  }

  public pause(): void {
    if (!persistentMusicState.isPlaying || persistentMusicState.isPaused) return;
    persistentMusicState.pausedOffsetSec = this.getCurrentTime();
    this.stopSourceOnly();
    persistentMusicState.isPaused = true;
  }

  public resume(): void {
    if (!persistentMusicState.isPaused) return;
    this.audioEngine.ensureResumed();
    if (persistentMusicState.activeSourceMode === 'backing' && persistentMusicState.backingBuffer) {
      this.playBacking(
        persistentMusicState.logicalDurationSec,
        persistentMusicState.pausedOffsetSec,
        persistentMusicState.playbackRate as 1 | 2 | 4,
      );
    } else if (persistentMusicState.activeSourceMode === 'paired' && persistentMusicState.activePairedPresetId) {
      this.playPairedPreset(
        persistentMusicState.activePairedPresetId,
        persistentMusicState.pausedOffsetSec,
        persistentMusicState.playbackRate as 1 | 2 | 4,
      );
    } else if (persistentMusicState.buffer) {
      this.play(persistentMusicState.pausedOffsetSec, persistentMusicState.playbackRate as 1 | 2 | 4);
    }
  }

  public seek(targetSeconds: number): void {
    const activeDur = this.getActiveDurationSec();
    if (activeDur <= 0) return;
    const clamped = Math.max(0, Math.min(activeDur - 0.05, targetSeconds));
    persistentMusicState.pausedOffsetSec = clamped;
    if (persistentMusicState.isPlaying && !persistentMusicState.isPaused) {
      if (persistentMusicState.activeSourceMode === 'backing' && persistentMusicState.backingBuffer) {
        this.playBacking(
          persistentMusicState.logicalDurationSec,
          clamped,
          persistentMusicState.playbackRate as 1 | 2 | 4,
        );
      } else if (persistentMusicState.activeSourceMode === 'paired' && persistentMusicState.activePairedPresetId) {
        this.playPairedPreset(
          persistentMusicState.activePairedPresetId,
          clamped,
          persistentMusicState.playbackRate as 1 | 2 | 4,
        );
      } else if (persistentMusicState.buffer) {
        this.play(clamped, persistentMusicState.playbackRate as 1 | 2 | 4);
      }
    }
  }

  private getActiveDurationSec(): number {
    if (persistentMusicState.isLoopingBacking) return persistentMusicState.logicalDurationSec;
    if (persistentMusicState.activeSourceMode === 'paired' && persistentMusicState.activePairedPresetId) {
      return persistentMusicState.pairedPresets.get(persistentMusicState.activePairedPresetId)?.buffer.duration ?? 0;
    }
    return persistentMusicState.buffer?.duration ?? 0;
  }

  public setPlaybackRate(speed: 1 | 2 | 4): void {
    if (persistentMusicState.playbackRate === speed) return;
    const current = this.getCurrentTime();
    persistentMusicState.playbackRate = speed;
    if (persistentMusicState.isPlaying && !persistentMusicState.isPaused && persistentMusicState.source) {
      const ctx = this.audioEngine.getContext();
      if (ctx) {
        persistentMusicState.anchorOffsetSec = current;
        persistentMusicState.anchorAudioTime = ctx.currentTime;
        persistentMusicState.source.playbackRate.setValueAtTime(speed, ctx.currentTime);
      }
    }
  }

  public stop(): void {
    ++persistentMusicState.playSessionId;
    this.stopSourceOnly();
    persistentMusicState.isPlaying = false;
    persistentMusicState.isPaused = false;
    persistentMusicState.activeSourceMode = 'none';
    persistentMusicState.activePairedPresetId = null;
    persistentMusicState.isLoopingBacking = false;
    persistentMusicState.logicalDurationSec = 0;
    persistentMusicState.anchorOffsetSec = 0;
    persistentMusicState.pausedOffsetSec = 0;
  }

  private stopSourceOnly(): void {
    if (persistentMusicState.source) {
      const oldSrc = persistentMusicState.source;
      persistentMusicState.source = null;
      try {
        oldSrc.onended = null;
        oldSrc.stop();
        oldSrc.disconnect();
      } catch {
        // Ignore already-stopped source errors
      }
    }
  }

  /** Master-clock audio position in seconds (zero drift vs AudioContext hardware clock) */
  public getCurrentTime(): number {
    const activeDur = this.getActiveDurationSec();
    if (activeDur <= 0) return 0;
    if (!persistentMusicState.isPlaying || persistentMusicState.isPaused) {
      return persistentMusicState.pausedOffsetSec;
    }
    const ctx = this.audioEngine.getContext();
    if (!ctx) return persistentMusicState.pausedOffsetSec;
    const elapsed =
      persistentMusicState.anchorOffsetSec +
      (ctx.currentTime - persistentMusicState.anchorAudioTime) * persistentMusicState.playbackRate;
    return Math.max(0, Math.min(activeDur, elapsed));
  }

  public isActive(): boolean {
    return persistentMusicState.isPlaying || persistentMusicState.isPaused;
  }

  public isPlayingBacking(): boolean {
    return persistentMusicState.activeSourceMode === 'backing' && (persistentMusicState.isPlaying || persistentMusicState.isPaused);
  }

  /**
   * Returns the active decoded AudioBuffer for deterministic offline MP4 video export
   * (prefers paired preset MP3, then uploaded/demo track, then preset backing synth).
   */
  public getExportAudioBuffer(presetId?: string | null): { buffer: AudioBuffer | null; loops: boolean; label: string | null } {
    if (presetId) {
      const paired = persistentMusicState.pairedPresets.get(presetId);
      if (paired) {
        return { buffer: paired.buffer, loops: false, label: paired.fileName };
      }
    }
    if (persistentMusicState.activePairedPresetId) {
      const activePaired = persistentMusicState.pairedPresets.get(persistentMusicState.activePairedPresetId);
      if (activePaired) {
        return { buffer: activePaired.buffer, loops: false, label: activePaired.fileName };
      }
    }
    if (persistentMusicState.buffer) {
      return {
        buffer: persistentMusicState.buffer,
        loops: false,
        label: persistentMusicState.trackMeta?.title ?? 'Uploaded Track',
      };
    }
    if (persistentMusicState.backingBuffer) {
      return {
        buffer: persistentMusicState.backingBuffer,
        loops: true,
        label: 'Ambient Festival Backing',
      };
    }
    return { buffer: null, loops: false, label: null };
  }

  /**
   * Zero-GC per-frame AnalyserNode sampler for crowd bobbing, promenade light glow,
   * and firework flash reactivity. Strictly decoupled from React state!
   */
  public sampleLiveEnergy(dt: number): LiveMusicEnergy {
    const smoothRate = Math.min(1, dt * 12);

    if (!persistentMusicState.isPlaying || persistentMusicState.isPaused || !persistentMusicState.analyser) {
      this.liveEnergy.low *= Math.max(0, 1 - dt * 6);
      this.liveEnergy.mid *= Math.max(0, 1 - dt * 6);
      this.liveEnergy.high *= Math.max(0, 1 - dt * 6);
      this.liveEnergy.overall *= Math.max(0, 1 - dt * 6);
      this.liveEnergy.isPlaying = false;
      return this.liveEnergy;
    }

    const analyser = persistentMusicState.analyser;
    const freqData = persistentMusicState.freqData;
    analyser.getByteFrequencyData(freqData);
    const ctx = this.audioEngine.getContext();
    const binHz = ctx ? ctx.sampleRate / analyser.fftSize : 86;

    const lowEnd = Math.max(2, Math.min(freqData.length - 1, Math.round(250 / binHz)));
    const midEnd = Math.max(lowEnd + 2, Math.min(freqData.length - 1, Math.round(2600 / binHz)));
    const highEnd = Math.min(freqData.length - 1, Math.round(9000 / binHz));

    let lowSum = 0;
    for (let i = 1; i <= lowEnd; i++) lowSum += freqData[i];
    const rawLow = lowSum / (lowEnd * 255);

    let midSum = 0;
    for (let i = lowEnd + 1; i <= midEnd; i++) midSum += freqData[i];
    const rawMid = midSum / (Math.max(1, midEnd - lowEnd) * 255);

    let highSum = 0;
    for (let i = midEnd + 1; i <= highEnd; i++) highSum += freqData[i];
    const rawHigh = highSum / (Math.max(1, highEnd - midEnd) * 255);

    this.liveEnergy.low += (rawLow - this.liveEnergy.low) * smoothRate;
    this.liveEnergy.mid += (rawMid - this.liveEnergy.mid) * smoothRate;
    this.liveEnergy.high += (rawHigh - this.liveEnergy.high) * smoothRate;
    this.liveEnergy.overall =
      this.liveEnergy.low * 0.5 + this.liveEnergy.mid * 0.35 + this.liveEnergy.high * 0.15;
    this.liveEnergy.isPlaying = true;
    return this.liveEnergy;
  }

  public dispose(): void {
    // Preserve module-level persistentMusicState across React StrictMode / view transitions
    // so loaded tracks and active playback never cut out or vanish.
  }
}
