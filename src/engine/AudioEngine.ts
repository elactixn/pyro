import { FireworkEffectType } from '../types/pyro';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Subtle ±pct random multiplier so rapid shells/cakes never sound robotic */
function jitter(pct: number): number {
  return 1 + (Math.random() * 2 - 1) * pct;
}

/** Smooth soft-clipper waveshaper curve for visceral sub-bass punch without harsh digital clipping */
function createSoftClipCurve(drive = 2.4, samples = 1024): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

interface SharedAudioGraph {
  ctx: AudioContext | null;
  sfxBus: GainNode | null;
  compressor: DynamicsCompressorNode | null;
  masterGain: GainNode | null;
  musicGain: GainNode | null;
  reverbNode: ConvolverNode | null;
  reverbGain: GainNode | null;
  harborEchoNode: ConvolverNode | null;
  harborEchoGain: GainNode | null;
  subClipperCurve: Float32Array<ArrayBuffer> | null;
  noiseBuffer: AudioBuffer | null;
  pinkNoiseBuffer: AudioBuffer | null;
  ambientStarted: boolean;
  ambientGain: GainNode | null;
  ambientNodes: AudioNode[];
  listenersBound: boolean;
  decodedBuffers: Map<string, AudioBuffer>;
  visibilityCallbacks: Set<() => void>;
}

const sharedAudio: SharedAudioGraph = {
  ctx: null,
  sfxBus: null,
  compressor: null,
  masterGain: null,
  musicGain: null,
  reverbNode: null,
  reverbGain: null,
  harborEchoNode: null,
  harborEchoGain: null,
  subClipperCurve: null,
  noiseBuffer: null,
  pinkNoiseBuffer: null,
  ambientStarted: false,
  ambientGain: null,
  ambientNodes: [],
  listenersBound: false,
  decodedBuffers: new Map(),
  visibilityCallbacks: new Set(),
};

function bindResumeListeners(): void {
  if (sharedAudio.listenersBound || typeof window === 'undefined') return;
  sharedAudio.listenersBound = true;
  const resumeIfSuspended = () => {
    const ctx = sharedAudio.ctx;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore browser autoplay rejection before first user gesture
      });
    }
  };
  window.addEventListener('focus', resumeIfSuspended, { passive: true });
  window.addEventListener('pointerdown', resumeIfSuspended, { passive: true });
  window.addEventListener('keydown', resumeIfSuspended, { passive: true });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        resumeIfSuspended();
        sharedAudio.visibilityCallbacks.forEach((cb) => {
          try {
            cb();
          } catch {
            // Keep audio resume resilient if a visual listener throws
          }
        });
      }
    });
  }
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private harborEchoNode: ConvolverNode | null = null;
  private harborEchoGain: GainNode | null = null;
  private subClipperCurve: Float32Array<ArrayBuffer> | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private ambientStarted = false;
  private ambientGain: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private lastReactionAt = 0;
  private muted = false;
  private sfxVolume = 0.82;
  private musicVolume = 0.85;
  private realisticDelay = true;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
    this.syncMusicGain();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = clamp(volume, 0, 1);
    this.syncMasterGain();
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setMusicVolume(volume: number): void {
    this.musicVolume = clamp(volume, 0, 1);
    this.syncMusicGain();
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setRealisticDelay(enabled: boolean): void {
    this.realisticDelay = enabled;
  }

  public isRealisticDelay(): boolean {
    return this.realisticDelay;
  }

  private syncMasterGain(): void {
    const ctx = this.ctx ?? sharedAudio.ctx;
    const masterGain = this.masterGain ?? sharedAudio.masterGain;
    const ambientGain = this.ambientGain ?? sharedAudio.ambientGain;
    if (masterGain && ctx) {
      const target = this.muted ? 0 : this.sfxVolume * 0.9;
      masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.03);
    }
    if (ambientGain && ctx) {
      const ambTarget = this.muted ? 0 : Math.max(0.16, this.sfxVolume) * 0.48;
      ambientGain.gain.setTargetAtTime(ambTarget, ctx.currentTime, 0.12);
    }
  }

  private syncMusicGain(): void {
    const ctx = this.ctx ?? sharedAudio.ctx;
    const musicGain = this.musicGain ?? sharedAudio.musicGain;
    if (musicGain && ctx) {
      const target = this.muted ? 0 : this.musicVolume;
      musicGain.gain.setTargetAtTime(target, ctx.currentTime, 0.03);
    }
  }

  public ensureResumed(): void {
    const ctx = this.ctx ?? sharedAudio.ctx;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore browser autoplay rejection before first user gesture
      });
    }
  }

  public getMusicBus(): GainNode | null {
    this.unlock();
    return this.musicGain ?? sharedAudio.musicGain;
  }

  public getContext(): AudioContext | null {
    this.unlock();
    return this.ctx ?? sharedAudio.ctx;
  }

  /** Hardware AudioContext clock in seconds (never throttled by requestAnimationFrame) */
  public getCurrentTime(): number {
    const ctx = this.ctx ?? sharedAudio.ctx;
    return ctx ? ctx.currentTime : 0;
  }

  /** Cached decoded AudioBuffer singleton (decode once, play smoothly from memory) */
  public getDecodedBuffer(cacheKey: string): AudioBuffer | null {
    return sharedAudio.decodedBuffers.get(cacheKey) ?? null;
  }

  public setDecodedBuffer(cacheKey: string, buffer: AudioBuffer): void {
    sharedAudio.decodedBuffers.set(cacheKey, buffer);
  }

  public removeDecodedBuffer(cacheKey: string): void {
    sharedAudio.decodedBuffers.delete(cacheKey);
  }

  /**
   * Wire a fresh AudioBufferSourceNode straight to musicGain -> destination
   * (bypassing firework DynamicsCompressorNode completely so music plays smoothly on the audio thread).
   * An optional AnalyserNode is attached strictly as a passive parallel side tap.
   */
  public connectMusicSource(source: AudioBufferSourceNode, analyserTap?: AnalyserNode | null): boolean {
    const musicGain = this.getMusicBus();
    if (!musicGain) return false;
    source.connect(musicGain);
    if (analyserTap) {
      source.connect(analyserTap);
    }
    return true;
  }

  /** Subscribe a lightweight visual resync callback fired whenever the browser tab becomes visible again */
  public onTabVisible(cb: () => void): () => void {
    bindResumeListeners();
    sharedAudio.visibilityCallbacks.add(cb);
    return () => {
      sharedAudio.visibilityCallbacks.delete(cb);
    };
  }

  /** Speed-of-sound acoustic arrival delay between visual burst flash and sound boom */
  private getAcousticDelay(distanceMeters: number): number {
    if (!this.realisticDelay) return 0.015;
    return clamp(distanceMeters / 343, 0.15, 0.95);
  }

  /** Air absorption low-pass cutoff shifting smoothly from ~12kHz near barges to ~1.8kHz far away */
  private getAirAbsorptionCutoff(distanceMeters: number): number {
    const t = clamp((distanceMeters - 55) / 290, 0, 1);
    const curved = t * t;
    return 12000 * (1 - curved) + 1800 * curved;
  }

  /** Gentle distance attenuation preserving weight of huge distant 12"–16" aerial shells */
  private getDistanceGain(distanceMeters: number): number {
    return clamp(1.18 - Math.max(0, distanceMeters - 65) / 680, 0.48, 1.12);
  }

  /** Create a stereo panner anchored to the barge/burst horizontal screen position */
  private createStereoPanner(pan: number): StereoPannerNode | null {
    if (!this.ctx || typeof this.ctx.createStereoPanner !== 'function') return null;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -0.92, 0.92);
    return panner;
  }

  /** Route a voice through optional stereo panner into the compressed SFX bus + reverb sends */
  private connectToMix(
    node: AudioNode,
    pan: number,
    reverbSend = 0,
    harborEchoSend = 0,
  ): void {
    if (!this.ctx || !this.sfxBus) return;
    const panner = this.createStereoPanner(pan);
    const out = panner ?? node;
    if (panner) node.connect(panner);
    out.connect(this.sfxBus);

    if (reverbSend > 0.001 && this.reverbNode) {
      const sendGain = this.ctx.createGain();
      sendGain.gain.value = reverbSend;
      out.connect(sendGain);
      sendGain.connect(this.reverbNode);
    }
    if (harborEchoSend > 0.001 && this.harborEchoNode) {
      const echoGain = this.ctx.createGain();
      echoGain.gain.value = harborEchoSend;
      out.connect(echoGain);
      echoGain.connect(this.harborEchoNode);
    }
  }

  /** Build procedural 2.9s waterfront skyline reverb IR: sparse skyscraper slapback echoes + diffuse bay tail */
  private buildWaterfrontReverbIR(ctx: AudioContext, durationSec: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const irLen = Math.floor(rate * durationSec);
    const irBuf = ctx.createBuffer(2, irLen, rate);

    // Distinct skyscraper/waterfront slapback reflection taps (seconds, leftGain, rightGain, damping)
    const earlyTaps: Array<[number, number, number]> = [
      [0.115, 0.42, 0.16],
      [0.182, 0.18, 0.44],
      [0.268, 0.34, 0.25],
      [0.374, 0.15, 0.33],
      [0.495, 0.24, 0.14],
      [0.64, 0.12, 0.2],
      [0.81, 0.14, 0.09],
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = irBuf.getChannelData(ch);

      // 1. Diffuse low-passed open-water tail
      let lp1 = 0;
      let lp2 = 0;
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        const attack = i < rate * 0.055 ? i / (rate * 0.055) : 1;
        const env = Math.pow(1 - t, 2.35) * attack;
        // Progressive high-frequency damping across distance/time
        const coeff = 0.24 - t * 0.14;
        const raw = (Math.random() * 2 - 1) * env * 0.42;
        lp1 = lp1 * (1 - coeff) + raw * coeff;
        lp2 = lp2 * 0.65 + lp1 * 0.35;
        data[i] = lp2;
      }

      // 2. Sparse early skyscraper facade slapback echoes (warm, slightly blurred bursts)
      for (const [tapSec, lGain, rGain] of earlyTaps) {
        const tapCenter = Math.floor((tapSec + (ch === 1 ? 0.017 : 0)) * rate);
        const amp = ch === 0 ? lGain : rGain;
        const clusterLen = Math.floor(rate * 0.032);
        let smooth = 0;
        for (let k = 0; k < clusterLen; k++) {
          const idx = tapCenter + k;
          if (idx >= irLen) break;
          const u = k / clusterLen;
          const win = Math.sin(u * Math.PI) * Math.pow(1 - u, 1.4);
          smooth = smooth * 0.6 + (Math.random() * 2 - 1) * 0.4;
          data[idx] += smooth * amp * win * 0.52;
        }
      }
    }

    return irBuf;
  }

  /** Build longer, darker rolling harbour echo IR specifically for Titanium Salutes / Beraq */
  private buildHarborEchoIR(ctx: AudioContext): AudioBuffer {
    const rate = ctx.sampleRate;
    const durationSec = 3.5;
    const irLen = Math.floor(rate * durationSec);
    const irBuf = ctx.createBuffer(2, irLen, rate);

    const echoes: Array<[number, number, number]> = [
      [0.34, 0.52, 0.22],
      [0.62, 0.2, 0.46],
      [1.05, 0.34, 0.28],
      [1.58, 0.16, 0.24],
      [2.18, 0.14, 0.11],
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = irBuf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        const env = Math.pow(1 - t, 1.95) * (i < rate * 0.12 ? i / (rate * 0.12) : 1);
        lp = lp * 0.88 + (Math.random() * 2 - 1) * env * 0.12;
        data[i] = lp * 0.35;
      }

      for (const [sec, lGain, rGain] of echoes) {
        const start = Math.floor((sec + (ch === 1 ? 0.03 : 0)) * rate);
        const amp = ch === 0 ? lGain : rGain;
        const len = Math.floor(rate * 0.095);
        let blp = 0;
        for (let k = 0; k < len; k++) {
          const idx = start + k;
          if (idx >= irLen) break;
          const u = k / len;
          const env = Math.sin(u * Math.PI) * (1 - u * 0.45);
          blp = blp * 0.78 + (Math.random() * 2 - 1) * 0.22;
          data[idx] += blp * amp * env * 0.55;
        }
      }
    }

    return irBuf;
  }

  public unlock(): void {
    bindResumeListeners();

    if (!sharedAudio.ctx || sharedAudio.ctx.state === 'closed') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      sharedAudio.ctx = ctx;

      // Dedicated Music Gain Bus -> Destination directly (100% bypassing SFX compressor so music never ducks or drops)
      const musicGain = ctx.createGain();
      musicGain.gain.value = this.muted ? 0 : this.musicVolume;
      musicGain.connect(ctx.destination);
      sharedAudio.musicGain = musicGain;

      // Master SFX bus -> Soft Limiter DynamicsCompressorNode -> SFX Volume Gain -> Destination
      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 1.0;
      sharedAudio.sfxBus = sfxBus;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -11;
      compressor.knee.value = 14;
      compressor.ratio.value = 6.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;
      sharedAudio.compressor = compressor;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : this.sfxVolume * 0.9;
      sharedAudio.masterGain = masterGain;

      sfxBus.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Soft-clipper curve for chest-thumping sub-bass shockwaves
      sharedAudio.subClipperCurve = createSoftClipCurve(2.25);

      // Waterfront skyline reverb (2.9s) + longer harbour echo (3.5s) for salutes
      const reverbNode = ctx.createConvolver();
      reverbNode.buffer = this.buildWaterfrontReverbIR(ctx, 2.9);
      const reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.44;
      reverbNode.connect(reverbGain);
      reverbGain.connect(sfxBus);
      sharedAudio.reverbNode = reverbNode;
      sharedAudio.reverbGain = reverbGain;

      const harborEchoNode = ctx.createConvolver();
      harborEchoNode.buffer = this.buildHarborEchoIR(ctx);
      const harborEchoGain = ctx.createGain();
      harborEchoGain.gain.value = 0.56;
      harborEchoNode.connect(harborEchoGain);
      harborEchoGain.connect(sfxBus);
      sharedAudio.harborEchoNode = harborEchoNode;
      sharedAudio.harborEchoGain = harborEchoGain;

      const rate = ctx.sampleRate;

      // Shared 2.5-second white noise buffer
      const nLen = Math.floor(rate * 2.5);
      const noiseBuffer = ctx.createBuffer(1, nLen, rate);
      const nData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        nData[i] = Math.random() * 2 - 1;
      }
      sharedAudio.noiseBuffer = noiseBuffer;

      // Shared 4.0-second stereo pink-noise buffer (used for waterfalls, water lapping & crowd murmur)
      const pLen = Math.floor(rate * 4.0);
      const pinkNoiseBuffer = ctx.createBuffer(2, pLen, rate);
      for (let ch = 0; ch < 2; ch++) {
        const out = pinkNoiseBuffer.getChannelData(ch);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < pLen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.95 * b2 + white * 0.048;
          out[i] = (b0 + b1 + b2 + white * 0.015) * 1.4;
        }
      }
      sharedAudio.pinkNoiseBuffer = pinkNoiseBuffer;
      sharedAudio.ambientStarted = false;
    }

    // Attach instance references to the persistent singleton audio graph
    this.ctx = sharedAudio.ctx;
    this.sfxBus = sharedAudio.sfxBus;
    this.compressor = sharedAudio.compressor;
    this.masterGain = sharedAudio.masterGain;
    this.musicGain = sharedAudio.musicGain;
    this.reverbNode = sharedAudio.reverbNode;
    this.reverbGain = sharedAudio.reverbGain;
    this.harborEchoNode = sharedAudio.harborEchoNode;
    this.harborEchoGain = sharedAudio.harborEchoGain;
    this.subClipperCurve = sharedAudio.subClipperCurve;
    this.noiseBuffer = sharedAudio.noiseBuffer;
    this.pinkNoiseBuffer = sharedAudio.pinkNoiseBuffer;
    this.ambientGain = sharedAudio.ambientGain;
    this.ambientStarted = sharedAudio.ambientStarted;

    if (!sharedAudio.ambientStarted) {
      this.startAmbientWaterfrontBed();
      sharedAudio.ambientStarted = this.ambientStarted;
      sharedAudio.ambientGain = this.ambientGain;
      sharedAudio.ambientNodes = this.ambientNodes;
    }

    this.syncMasterGain();
    this.syncMusicGain();

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore before first user gesture
      });
    }
  }

  /** Subtle procedural bay water lapping, faint city hum, and soft promenade crowd murmur */
  private startAmbientWaterfrontBed(): void {
    if (this.ambientStarted || !this.ctx || !this.pinkNoiseBuffer) return;
    this.ambientStarted = true;

    const ctx = this.ctx;

    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = this.muted ? 0 : Math.max(0.16, this.sfxVolume) * 0.48;
    this.ambientGain.connect(ctx.destination);

    // 1. Gentle bay water lapping against seawall
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = this.pinkNoiseBuffer;
    waterSrc.loop = true;

    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = 340;
    waterFilter.Q.value = 0.8;

    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.062;

    const waveLfo = ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.value = 0.16;
    const waveLfoDepth = ctx.createGain();
    waveLfoDepth.gain.value = 150;
    waveLfo.connect(waveLfoDepth);
    waveLfoDepth.connect(waterFilter.frequency);

    waterSrc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(this.ambientGain);
    waterSrc.start();
    waveLfo.start();

    // 2. Faint distant urban harbor hum
    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.value = 62;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.014;
    humOsc.connect(humGain);
    humGain.connect(this.ambientGain);
    humOsc.start();

    // 3. Soft muffled promenade crowd murmur
    const crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = this.pinkNoiseBuffer;
    crowdSrc.loop = true;
    const crowdBp = ctx.createBiquadFilter();
    crowdBp.type = 'bandpass';
    crowdBp.frequency.value = 520;
    crowdBp.Q.value = 1.6;
    const crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.025;

    const murmurLfo = ctx.createOscillator();
    murmurLfo.type = 'sine';
    murmurLfo.frequency.value = 0.24;
    const murmurDepth = ctx.createGain();
    murmurDepth.gain.value = 0.009;
    murmurLfo.connect(murmurDepth);
    murmurDepth.connect(crowdGain.gain);

    crowdSrc.connect(crowdBp);
    crowdBp.connect(crowdGain);
    crowdGain.connect(this.ambientGain);
    crowdSrc.start(0, 1.3);
    murmurLfo.start();

    this.ambientNodes.push(
      waterSrc,
      waveLfo,
      humOsc,
      crowdSrc,
      murmurLfo,
      this.ambientGain,
    );
  }

  /**
   * Multi-layered Mortar Lift Thump (at launchTime):
   * - Low-pass impulse (90Hz -> 35Hz over ~90ms)
   * - Dry compressed paper/cardboard "thwump" transient
   * - Upward air-rush hiss scaled by caliber (2" snappy pop vs. 12"–16" cannon launch)
   */
  public playMortarThump(caliberInches: number, pan = 0, distanceMeters = 95): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const calNorm = clamp((caliberInches - 2) / 14, 0, 1); // 0 for 2", 1 for 16"
    const distGain = this.getDistanceGain(distanceMeters);
    const scale = (0.58 + calNorm * 0.92) * distGain;
    const absCutoff = this.getAirAbsorptionCutoff(distanceMeters);
    const pitchVar = jitter(0.11);

    // Layer 1: Punchy low-pass lift impulse (90 Hz -> 35 Hz over ~90ms, deeper for 12"-16")
    const osc = ctx.createOscillator();
    const oscLp = ctx.createBiquadFilter();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    const startHz = (104 - calNorm * 22) * pitchVar;
    const endHz = (42 - calNorm * 10) * pitchVar;
    const thumpDur = 0.08 + calNorm * 0.095;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endHz), now + thumpDur);

    oscLp.type = 'lowpass';
    oscLp.frequency.setValueAtTime(Math.min(absCutoff, 320 - calNorm * 70), now);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.36 * scale, now + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + thumpDur + 0.085);

    osc.connect(oscLp);
    oscLp.connect(oscGain);
    this.connectToMix(oscGain, pan, 0.14 + calNorm * 0.16);
    osc.start(now);
    osc.stop(now + thumpDur + 0.12);

    // Layer 2: Dry compressed cardboard/paper tube "thwump" transient
    const tubeSrc = ctx.createBufferSource();
    tubeSrc.buffer = this.noiseBuffer;
    const tubeBp = ctx.createBiquadFilter();
    tubeBp.type = 'bandpass';
    tubeBp.frequency.setValueAtTime(Math.min(absCutoff, (470 - calNorm * 180) * jitter(0.13)), now);
    tubeBp.Q.value = 1.65 + calNorm * 0.65;

    const tubeGain = ctx.createGain();
    const tubeDur = 0.042 + calNorm * 0.048;
    tubeGain.gain.setValueAtTime(0.001, now);
    tubeGain.gain.linearRampToValueAtTime(0.28 * scale, now + 0.004);
    tubeGain.gain.exponentialRampToValueAtTime(0.001, now + tubeDur);

    tubeSrc.connect(tubeBp);
    tubeBp.connect(tubeGain);
    this.connectToMix(tubeGain, pan, 0.1 + calNorm * 0.12);
    tubeSrc.start(now, Math.random() * 1.4, tubeDur + 0.03);

    // Layer 3: Upward air-rush hiss out of the mortar tube mouth
    const rushSrc = ctx.createBufferSource();
    rushSrc.buffer = this.noiseBuffer;
    const rushBp = ctx.createBiquadFilter();
    rushBp.type = 'bandpass';
    rushBp.frequency.setValueAtTime(340 * jitter(0.1), now);
    rushBp.frequency.exponentialRampToValueAtTime(
      Math.min(absCutoff, (1350 - calNorm * 320) * jitter(0.12)),
      now + 0.11 + calNorm * 0.09,
    );
    rushBp.Q.value = 1.2;

    const rushGain = ctx.createGain();
    const rushDur = 0.12 + calNorm * 0.14;
    rushGain.gain.setValueAtTime(0.001, now);
    rushGain.gain.linearRampToValueAtTime(0.12 * scale, now + 0.015);
    rushGain.gain.exponentialRampToValueAtTime(0.001, now + rushDur);

    rushSrc.connect(rushBp);
    rushBp.connect(rushGain);
    this.connectToMix(rushGain, pan, 0.08);
    rushSrc.start(now, Math.random() * 1.2, rushDur + 0.04);
  }

  /**
   * Rising Lift Tail or Screaming Whistle (Whistle / Tourbillion / Screaming Spangle):
   * Fast-sweeping resonant bandpass (1200 Hz -> 3600 Hz) with subtle FM flutter for whistles.
   */
  public playLiftHiss(
    durationSeconds: number,
    isWhistle = false,
    pan = 0,
    distanceMeters = 105,
  ): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = clamp(durationSeconds, 0.3, 2.5);
    const distGain = this.getDistanceGain(distanceMeters);
    const absCutoff = this.getAirAbsorptionCutoff(distanceMeters);

    if (isWhistle) {
      const startFreq = Math.min(absCutoff * 0.9, 1220 * jitter(0.12));
      const peakFreq = Math.min(absCutoff * 0.95, 3450 * jitter(0.11));

      // Resonant carrier + subtle FM flutter (characteristic of whistling pyrotechnic rockets/spangles)
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(peakFreq, now + dur * 0.58);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 1.15, now + dur);

      const flutterLfo = ctx.createOscillator();
      flutterLfo.type = 'sine';
      flutterLfo.frequency.value = 18 + Math.random() * 9;
      const flutterDepth = ctx.createGain();
      flutterDepth.gain.value = 115 + Math.random() * 55;
      flutterLfo.connect(flutterDepth);
      flutterDepth.connect(osc.frequency);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(startFreq, now);
      bp.frequency.exponentialRampToValueAtTime(peakFreq, now + dur * 0.58);
      bp.frequency.exponentialRampToValueAtTime(startFreq * 1.15, now + dur);
      bp.Q.value = 7.5;
      flutterDepth.connect(bp.frequency);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.072 * distGain, now + 0.055);
      gain.gain.setValueAtTime(0.062 * distGain, Math.max(now + 0.06, now + dur * 0.78));
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(bp);
      bp.connect(gain);
      this.connectToMix(gain, pan, 0.24);

      osc.start(now);
      flutterLfo.start(now);
      osc.stop(now + dur + 0.04);
      flutterLfo.stop(now + dur + 0.04);
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(Math.min(absCutoff, 1650 * jitter(0.12)), now);
    bp.frequency.exponentialRampToValueAtTime(Math.min(absCutoff, 720 * jitter(0.12)), now + dur);
    bp.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.046 * distGain, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(gain);
    this.connectToMix(gain, pan, 0.09);
    src.start(now, Math.random() * 1.0, dur + 0.05);
  }

  /**
   * Multi-layered Shell Burst Core (scheduled at speed-of-sound delay):
   * - Sub-Bass Shockwave (110 Hz -> 24 Hz) through soft-clipper WaveShaperNode
   * - Flash-Powder Crack Transient (8ms-22ms bright high-passed snap)
   * - Expanding Star Roar (180Hz-900Hz lower-mid swell decaying 0.4s-1.4s)
   * - Air absorption low-pass, stereo panning & waterfront skyline reverb/echo
   */
  public playBurstBreak(
    distanceMeters: number,
    caliberInches: number,
    effectType: FireworkEffectType,
    pan = 0,
    isSecondaryBreak = false,
  ): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;

    const ctx = this.ctx;
    const speedDelay = this.getAcousticDelay(distanceMeters);
    const t0 = ctx.currentTime + speedDelay;
    const calNorm = clamp((caliberInches - 2) / 14, 0, 1);
    const distGain = this.getDistanceGain(distanceMeters);
    const absCutoff = this.getAirAbsorptionCutoff(distanceMeters);

    const isSalute = effectType === 'salute' || effectType === 'beraq';
    const isBeraq = effectType === 'beraq';
    const isBigShell = effectType === 'yonshakudama' || caliberInches >= 10;
    const breakScale = isSecondaryBreak ? 0.72 : 1.0;
    const power = (0.58 + calNorm * 0.96) * (isSalute ? 1.28 : 1.0) * distGain * breakScale;
    const pitchVar = jitter(0.1);

    // 1. SUB-BASS SHOCKWAVE (110 Hz -> 24 Hz) through gentle soft-clipper
    const subOsc = ctx.createOscillator();
    const subTri = ctx.createOscillator();
    subOsc.type = 'sine';
    subTri.type = 'triangle';
    const subStart = (isSalute ? 124 : 108 - calNorm * 14) * pitchVar;
    const subEnd = (isSalute ? 21 : 24) * jitter(0.08);
    const subDecay = isSalute ? 0.56 : 0.4 + calNorm * 0.44;
    subOsc.frequency.setValueAtTime(subStart, t0);
    subOsc.frequency.exponentialRampToValueAtTime(subEnd, t0 + subDecay);
    subTri.frequency.setValueAtTime(subStart * 0.98, t0);
    subTri.frequency.exponentialRampToValueAtTime(subEnd, t0 + subDecay);

    const triTrim = ctx.createGain();
    triTrim.gain.value = 0.28;

    const subClip = ctx.createWaveShaper();
    if (this.subClipperCurve) subClip.curve = this.subClipperCurve;
    subClip.oversample = '2x';

    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.setValueAtTime(isSalute ? 260 : 195, t0);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, t0);
    subGain.gain.linearRampToValueAtTime(Math.min(0.62, 0.4 * power), t0 + 0.009);
    subGain.gain.exponentialRampToValueAtTime(0.001, t0 + subDecay + 0.14);

    subOsc.connect(subClip);
    subTri.connect(triTrim);
    triTrim.connect(subClip);
    subClip.connect(subLp);
    subLp.connect(subGain);
    this.connectToMix(
      subGain,
      pan,
      isSalute ? 0.36 : 0.22 + calNorm * 0.16,
      isSalute ? 0.62 : isBigShell ? 0.26 : 0,
    );

    subOsc.start(t0);
    subTri.start(t0);
    subOsc.stop(t0 + subDecay + 0.18);
    subTri.stop(t0 + subDecay + 0.18);

    // 2. FLASH-POWDER CRACK TRANSIENT (ultra-short 8ms-22ms high-passed supersonic snap)
    const crackDur = (isSalute ? 0.011 : 0.014 + calNorm * 0.008) * jitter(0.14);
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = this.noiseBuffer;

    const crackHp = ctx.createBiquadFilter();
    crackHp.type = isSalute ? 'bandpass' : 'highpass';
    crackHp.frequency.setValueAtTime(
      Math.min(absCutoff, (isSalute ? 2950 : 1650) * jitter(0.14)),
      t0,
    );
    if (isSalute) crackHp.Q.value = 1.1;

    const crackAbsLp = ctx.createBiquadFilter();
    crackAbsLp.type = 'lowpass';
    crackAbsLp.frequency.setValueAtTime(absCutoff * jitter(0.08), t0);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.001, t0);
    crackGain.gain.linearRampToValueAtTime(Math.min(0.68, (isSalute ? 0.56 : 0.34) * power), t0 + 0.002);
    crackGain.gain.exponentialRampToValueAtTime(0.001, t0 + crackDur);

    crackSrc.connect(crackHp);
    crackHp.connect(crackAbsLp);
    crackAbsLp.connect(crackGain);
    this.connectToMix(crackGain, pan, isSalute ? 0.42 : 0.2, isSalute ? 0.58 : 0);
    crackSrc.start(t0, Math.random() * 1.4, crackDur + 0.02);

    // 3. EXPANDING STAR ROAR (lower-mid bandpass noise swell 180Hz-900Hz decaying 0.4s-1.4s)
    const roarDur = (isSalute ? 0.92 : 0.48 + calNorm * 0.92) * jitter(0.1);
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = this.noiseBuffer;

    const roarBp = ctx.createBiquadFilter();
    roarBp.type = 'bandpass';
    roarBp.frequency.setValueAtTime(Math.min(absCutoff, (740 + calNorm * 140) * jitter(0.13)), t0);
    roarBp.frequency.exponentialRampToValueAtTime(195 * jitter(0.12), t0 + roarDur);
    roarBp.Q.value = 0.72;

    const roarAbsLp = ctx.createBiquadFilter();
    roarAbsLp.type = 'lowpass';
    roarAbsLp.frequency.setValueAtTime(absCutoff, t0);

    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.001, t0);
    roarGain.gain.linearRampToValueAtTime(Math.min(0.55, (isSalute ? 0.42 : 0.28) * power), t0 + 0.022);
    roarGain.gain.exponentialRampToValueAtTime(0.001, t0 + roarDur);

    roarSrc.connect(roarBp);
    roarBp.connect(roarAbsLp);
    roarAbsLp.connect(roarGain);
    this.connectToMix(
      roarGain,
      pan,
      0.34 + calNorm * 0.2,
      isSalute ? 0.65 : isBigShell ? 0.34 : 0.12,
    );
    roarSrc.start(t0, Math.random() * 0.9, roarDur + 0.06);

    // Special metallic ring snap on Titanium Salute / Beraq
    if (isSalute) {
      const ringSrc = ctx.createBufferSource();
      ringSrc.buffer = this.noiseBuffer;
      const ringBp = ctx.createBiquadFilter();
      ringBp.type = 'bandpass';
      ringBp.frequency.setValueAtTime(Math.min(absCutoff, (isBeraq ? 3600 : 3100) * jitter(0.1)), t0);
      ringBp.Q.value = 3.6;
      const ringGain = ctx.createGain();
      ringGain.gain.setValueAtTime(0.001, t0);
      ringGain.gain.linearRampToValueAtTime(0.24 * power, t0 + 0.003);
      ringGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);
      ringSrc.connect(ringBp);
      ringBp.connect(ringGain);
      this.connectToMix(ringGain, pan, 0.3, 0.48);
      ringSrc.start(t0, Math.random() * 1.2, 0.09);
    }
  }

  /**
   * Secondary Effect Layer: Crackling Rain / Dragon Eggs / Time-Rain Willow
   * Spawns 25-80 staggered micro-pops (2ms-6ms bandpass clicks across 2.2kHz-6.5kHz)
   * spread across 0.4s-1.8s after the main break.
   */
  public playCrackleCluster(
    extraDelaySeconds: number,
    count = 36,
    pan = 0,
    distanceMeters = 120,
    spreadSeconds = 1.15,
  ): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;

    const ctx = this.ctx;
    const acousticDelay = this.getAcousticDelay(distanceMeters);
    const baseTime = ctx.currentTime + acousticDelay + Math.max(0.08, extraDelaySeconds);
    const pops = Math.round(clamp(count, 25, 80));
    const spread = clamp(spreadSeconds, 0.4, 1.8);
    const absCutoff = this.getAirAbsorptionCutoff(distanceMeters);
    const distGain = this.getDistanceGain(distanceMeters);

    // Light distance attenuation keeps sparkle crisp up close and softer high overhead
    const airFactor = clamp(absCutoff / 8500, 0.38, 1.0);

    for (let i = 0; i < pops; i++) {
      // Cluster slightly denser toward the middle of the rain fade
      const r = (Math.random() + Math.random()) * 0.5;
      const t = baseTime + r * spread;
      const popDur = 0.002 + Math.random() * 0.004; // 2ms-6ms crisp micro-clicks
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const targetFreq = (2200 + Math.random() * 4300) * jitter(0.08);
      bp.frequency.setValueAtTime(Math.min(absCutoff * 1.15, targetFreq), t);
      bp.Q.value = 1.8 + Math.random() * 1.6;

      const gain = ctx.createGain();
      const peak = (0.065 + Math.random() * 0.085) * distGain * airFactor;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + popDur + 0.018);

      const popPan = clamp(pan + (Math.random() - 0.5) * 0.45, -0.92, 0.92);
      src.connect(bp);
      bp.connect(gain);
      this.connectToMix(gain, popPan, i % 5 === 0 ? 0.14 : 0);

      src.start(t, Math.random() * 2.0, popDur + 0.025);
    }
  }

  /** Secondary Effect Layer: Staggered mid-air snaps matching Crossette / Multi-Break splits */
  public playCrossetteSplit(
    extraDelaySeconds: number,
    pan = 0,
    distanceMeters = 120,
    splits = 6,
  ): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;

    const ctx = this.ctx;
    const acousticDelay = this.getAcousticDelay(distanceMeters);
    const baseTime = ctx.currentTime + acousticDelay + Math.max(0.08, extraDelaySeconds);
    const absCutoff = this.getAirAbsorptionCutoff(distanceMeters);
    const distGain = this.getDistanceGain(distanceMeters);
    const count = Math.round(clamp(splits, 3, 12));

    for (let i = 0; i < count; i++) {
      const t = baseTime + i * (0.032 + Math.random() * 0.042);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.min(absCutoff, (1450 + Math.random() * 1400) * jitter(0.1)), t);
      bp.Q.value = 1.4;

      const gain = ctx.createGain();
      const peak = (0.14 + Math.random() * 0.07) * distGain;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

      src.connect(bp);
      bp.connect(gain);
      this.connectToMix(gain, clamp(pan + (Math.random() - 0.5) * 0.35, -0.92, 0.92), 0.22);
      src.start(t, Math.random() * 1.8, 0.06);
    }
  }

  /** Secondary Effect Layer: Continuous soft pink-noise sizzle bed + sparkle bursts for Gold Waterfalls / Fountains */
  public playWaterfallSizzle(durationSeconds: number, pan = 0, distanceMeters = 105): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus || !this.pinkNoiseBuffer || !this.noiseBuffer) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = clamp(durationSeconds, 0.8, 7.5);
    const distGain = this.getDistanceGain(distanceMeters);
    const absCutoff = this.getAirAbsorptionCutoff(distanceMeters);

    // 1. Soft continuous pink-noise sizzle bed
    const bed = ctx.createBufferSource();
    bed.buffer = this.pinkNoiseBuffer;
    bed.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(980, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(absCutoff, 5800), now);

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.001, now);
    bedGain.gain.linearRampToValueAtTime(0.078 * distGain, now + 0.22);
    bedGain.gain.setValueAtTime(0.07 * distGain, Math.max(now + 0.25, now + dur - 0.45));
    bedGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    bed.connect(hp);
    hp.connect(lp);
    lp.connect(bedGain);
    this.connectToMix(bedGain, pan, 0.16);
    bed.start(now, Math.random() * 2.5);
    bed.stop(now + dur + 0.08);

    // 2. Fine high-frequency sparkle bursts scattered across the burn
    const sparkles = Math.min(28, Math.max(8, Math.floor(dur * 5.5)));
    for (let i = 0; i < sparkles; i++) {
      const t = now + 0.12 + Math.random() * Math.max(0.2, dur - 0.28);
      const sSrc = ctx.createBufferSource();
      sSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.min(absCutoff, 3200 + Math.random() * 3400), t);
      bp.Q.value = 3.2;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, t);
      sg.gain.linearRampToValueAtTime(0.042 * distGain, t + 0.002);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.024);
      sSrc.connect(bp);
      bp.connect(sg);
      this.connectToMix(sg, clamp(pan + (Math.random() - 0.5) * 0.25, -0.92, 0.92), 0.08);
      sSrc.start(t, Math.random() * 1.9, 0.032);
    }
  }

  /** Layered retail checkout SFX: mechanical drawer latch, brass bell chime, coin clinks & kraft bag rustle */
  public playRegisterChime(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Mechanical cash-drawer spring snap
    if (this.noiseBuffer) {
      const latch = ctx.createBufferSource();
      latch.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.Q.value = 2.4;
      const lg = ctx.createGain();
      lg.gain.setValueAtTime(0.001, now);
      lg.gain.linearRampToValueAtTime(0.095, now + 0.005);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      latch.connect(bp);
      bp.connect(lg);
      this.connectToMix(lg, -0.15, 0.04);
      latch.start(now, 0.1, 0.07);
    }

    // 2. Classic brass cash-register bell (fundamental + metallic partials)
    const bellTime = now + 0.045;
    const bellPartials: Array<[number, number, number]> = [
      [1975.5, 0.095, 0.52],
      [3951.0, 0.042, 0.34],
      [2960.0, 0.028, 0.24],
    ];
    bellPartials.forEach(([freq, peak, dur]) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * jitter(0.006), bellTime);
      g.gain.setValueAtTime(0.001, bellTime);
      g.gain.linearRampToValueAtTime(peak, bellTime + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, bellTime + dur);
      osc.connect(g);
      this.connectToMix(g, -0.05, 0.09);
      osc.start(bellTime);
      osc.stop(bellTime + dur + 0.04);
    });

    // 3. Dual bright coin clinks
    [0.14, 0.205].forEach((offset, idx) => {
      const ct = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 4280 : 5180, ct);
      g.gain.setValueAtTime(0.001, ct);
      g.gain.linearRampToValueAtTime(0.045, ct + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0008, ct + 0.095);
      osc.connect(g);
      this.connectToMix(g, idx === 0 ? 0.16 : -0.12, 0.05);
      osc.start(ct);
      osc.stop(ct + 0.11);
    });

    // 4. Soft paper bag rustle as fireworks are handed over the counter
    if (this.noiseBuffer) {
      const bagT = now + 0.18;
      const bag = ctx.createBufferSource();
      bag.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1700, bagT);
      bp.frequency.linearRampToValueAtTime(2450, bagT + 0.22);
      bp.Q.value = 1.3;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.001, bagT);
      bg.gain.linearRampToValueAtTime(0.048, bagT + 0.055);
      bg.gain.exponentialRampToValueAtTime(0.001, bagT + 0.25);
      bag.connect(bp);
      bp.connect(bg);
      this.connectToMix(bg, 0.22, 0.03);
      bag.start(bagT, 0.4, 0.28);
    }
  }

  /** Tactile workbench crafting SFX: wooden counter tap, paper/fuse wrap & celebratory sparkle chime */
  public playWorkbenchCraftSfx(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Warm wooden workbench thump
    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(165, now);
    thump.frequency.exponentialRampToValueAtTime(68, now + 0.085);
    tg.gain.setValueAtTime(0.001, now);
    tg.gain.linearRampToValueAtTime(0.14, now + 0.006);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thump.connect(tg);
    this.connectToMix(tg, 0.18, 0.05);
    thump.start(now);
    thump.stop(now + 0.12);

    // 2. Paper/tape wrap rustle
    if (this.noiseBuffer) {
      const wrap = ctx.createBufferSource();
      wrap.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2100, now + 0.04);
      bp.Q.value = 1.6;
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.001, now + 0.04);
      wg.gain.linearRampToValueAtTime(0.055, now + 0.08);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      wrap.connect(bp);
      bp.connect(wg);
      this.connectToMix(wg, 0.24, 0.04);
      wrap.start(now + 0.04, 0.25, 0.22);
    }

    // 3. Ascending craft completion chime
    [1046.5, 1318.5, 1568.0].forEach((freq, idx) => {
      const ct = now + 0.12 + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ct);
      g.gain.setValueAtTime(0.001, ct);
      g.gain.linearRampToValueAtTime(0.072, ct + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, ct + 0.28);
      osc.connect(g);
      this.connectToMix(g, 0.1, 0.08);
      osc.start(ct);
      osc.stop(ct + 0.31);
    });
  }

  /** Dynamic crowd "ooh/ahh" vocal formant swell + layered hand-clap applause */
  public playCrowdReaction(kind: 'ooh' | 'applause' | 'finale' = 'ooh'): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    if (kind !== 'finale' && now - this.lastReactionAt < 3.6) return;
    this.lastReactionAt = now;

    const delay = kind === 'finale' ? 0.15 : 0.42;
    const t0 = now + delay;

    const vocalSrc = this.ctx.createBufferSource();
    vocalSrc.buffer = this.noiseBuffer;
    vocalSrc.loop = true;

    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(kind === 'ooh' ? 420 : 640, t0);
    f1.frequency.linearRampToValueAtTime(kind === 'ooh' ? 680 : 960, t0 + 0.85);
    f1.Q.value = 3.2;

    const vGain = this.ctx.createGain();
    const peak = kind === 'finale' ? 0.095 : kind === 'applause' ? 0.068 : 0.052;
    const dur = kind === 'finale' ? 3.2 : 1.85;
    vGain.gain.setValueAtTime(0.001, t0);
    vGain.gain.linearRampToValueAtTime(peak, t0 + 0.45);
    vGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    vocalSrc.connect(f1);
    f1.connect(vGain);
    this.connectToMix(vGain, 0, 0.25);
    vocalSrc.start(t0, Math.random() * 0.6, dur + 0.1);

    if (kind === 'applause' || kind === 'finale') {
      const clapCount = kind === 'finale' ? 28 : 14;
      const spread = kind === 'finale' ? 2.6 : 1.3;
      for (let i = 0; i < clapCount; i++) {
        const ct = t0 + 0.25 + Math.random() * spread;
        const cSrc = this.ctx.createBufferSource();
        cSrc.buffer = this.noiseBuffer;
        const cBp = this.ctx.createBiquadFilter();
        cBp.type = 'bandpass';
        cBp.frequency.value = 1150 + Math.random() * 1400;
        cBp.Q.value = 1.4;
        const cGain = this.ctx.createGain();
        const cPeak = (kind === 'finale' ? 0.048 : 0.032) * (0.6 + Math.random() * 0.6);
        cGain.gain.setValueAtTime(0.001, ct);
        cGain.gain.linearRampToValueAtTime(cPeak, ct + 0.006);
        cGain.gain.exponentialRampToValueAtTime(0.001, ct + 0.065);
        cSrc.connect(cBp);
        cBp.connect(cGain);
        this.connectToMix(cGain, (Math.random() - 0.5) * 1.4, 0.05);
        cSrc.start(ct, Math.random() * 1.2, 0.08);
      }
    }
  }

  public playCrowdCheer(): void {
    this.playCrowdReaction('finale');
  }

  public dispose(): void {
    // Keep the singleton AudioContext & dedicated musicGain alive across React StrictMode
    // remounts and UI view switches so active music playback never cuts out or disappears.
  }
}
