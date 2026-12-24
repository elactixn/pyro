import * as THREE from 'three/webgpu';
import {
  abs,
  cameraPosition,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  instancedBufferAttribute,
  length,
  max,
  mix,
  mrt,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import { FIREWORK_BY_ID } from '../data/catalog';
import { CHEMICAL_SALTS } from '../data/chemicals';
import {
  BargeRack,
  ChemicalSaltId,
  CometEmitterPattern,
  DroneFormationId,
  FireworkItem,
  GraphicsQuality,
  ShowCue,
} from '../types/pyro';
import { AudioEngine } from './AudioEngine';
import { MAX_SHADER_BURST_LIGHTS, SceneManager } from './SceneManager';

const MAX_SPARKS = 18500;
const MAX_SMOKE = 220;
const GRAVITY = -9.8;

const FLAG_NORMAL = 0;
const FLAG_STROBE = 1;
const FLAG_GLITTER = 2;
const FLAG_COMET = 3;

interface SparkExtra {
  secondarySaltId?: ChemicalSaltId;
  crossetteWays?: 4 | 6;
  colorWaveStart?: number;
  colorWaveEnd?: number;
  spinDir?: 1 | -1;
  overrideHex?: string;
  overrideIgnitionHex?: string;
  overrideEmberHex?: string;
}

const PH_ROYAL_BLUE = '#0038A8';
const PH_SCARLET_RED = '#CE1126';
const PH_SUN_GOLD = '#FCD116';
const PH_PEARL_WHITE = '#FFFDF6';
const PH_EMERALD = '#10D678';
const PH_TURQUOISE = '#1FD8E8';

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  drag: number;
  gravityScale: number;
  size: number;
  trailStretch: number;
  baseR: number;
  baseG: number;
  baseB: number;
  origR: number;
  origG: number;
  origB: number;
  targetR: number;
  targetG: number;
  targetB: number;
  hasColorWave: boolean;
  colorWaveStart: number;
  colorWaveEnd: number;
  ignR: number;
  ignG: number;
  ignB: number;
  embR: number;
  embG: number;
  embB: number;
  flickerPhase: number;
  flags: number;
  /** 0=none, 1=crossette split, 2=crackle/dragon_eggs, 3=farfalle/tourbillion corkscrew, 4=swimming fish, 5=falling leaves, 6=bees/hummers swarm */
  secondaryKind: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  secondaryFired: boolean;
  spinAngle: number;
  spinDir: 1 | -1;
  saltId: ChemicalSaltId;
  secondarySaltId: ChemicalSaltId;
  crossetteWays: 4 | 6;
}

interface AscendingShell {
  item: FireworkItem;
  chemicalId: ChemicalSaltId;
  x: number;
  y: number;
  z: number;
  startX: number;
  startY: number;
  startZ: number;
  apexDeltaY: number;
  lateralDeltaX: number;
  depthDeltaZ: number;
  deterministicLift: boolean;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  fuseTime: number;
  wobblePhase: number;
  wobbleAmp: number;
  trailTimer: number;
  isTourbillion: boolean;
  isWhistle: boolean;
  isGirandola: boolean;
  isWaterShell: boolean;
  waterSkimmed: boolean;
  multiBreaksLeft: number;
  customHex?: string;
}

interface ActiveEmitter {
  item: FireworkItem;
  chemicalId: ChemicalSaltId;
  origin: THREE.Vector3;
  age: number;
  duration: number;
  nextShotTime: number;
  shotsFired: number;
  totalShots: number;
  angleOffset: number;
  customHex?: string;
  emitterPattern?: CometEmitterPattern;
  patternColors?: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId];
  zipperStepMs?: number;
}

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  maxOpacity: number;
  phase: number;
  rotation: number;
}

type SmokeVec3Uniform = ReturnType<typeof uniform<'vec3'>>;
type SmokeColorUniform = ReturnType<typeof uniform<'color'>>;
type SmokeFloatUniform = ReturnType<typeof uniform<'float'>>;

interface SmokeBurstUniformSlot {
  pos: SmokeVec3Uniform;
  col: SmokeColorUniform;
  inten: SmokeFloatUniform;
}

interface ScheduledShowCue {
  cue: ShowCue;
  bargePos: THREE.Vector3;
  angleOffset: number;
  fired: boolean;
}

function createSmokeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Layered multi-lobe organic cloud silhouette (zero hard circle edges)
  const lobes = [
    { x: 128, y: 128, r: 96, a: 0.34 },
    { x: 90, y: 112, r: 68, a: 0.28 },
    { x: 164, y: 118, r: 72, a: 0.26 },
    { x: 116, y: 162, r: 64, a: 0.24 },
    { x: 140, y: 88, r: 60, a: 0.25 },
    { x: 74, y: 144, r: 50, a: 0.18 },
    { x: 180, y: 148, r: 48, a: 0.18 },
    { x: 128, y: 126, r: 44, a: 0.22 },
  ];

  for (const p of lobes) {
    const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    grad.addColorStop(0, `rgba(242, 245, 250, ${p.a})`);
    grad.addColorStop(0.45, `rgba(210, 218, 232, ${p.a * 0.56})`);
    grad.addColorStop(0.78, `rgba(162, 174, 198, ${p.a * 0.18})`);
    grad.addColorStop(1, 'rgba(128, 140, 166, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const _tmpColor = new THREE.Color();
const _ignColor = new THREE.Color();
const _embColor = new THREE.Color();
const _burstPos = new THREE.Vector3();
const _camDistVec = new THREE.Vector3();
const _camRightVec = new THREE.Vector3();
const _camRelVec = new THREE.Vector3();
const _camFwdVec = new THREE.Vector3();
const _lodToPosVec = new THREE.Vector3();

export class FireworkEngine {
  public readonly group = new THREE.Group();

  private readonly sceneManager: SceneManager;
  private readonly audio: AudioEngine;

  private readonly sparks: SparkParticle[] = [];
  private sparkCursor = 0;

  // High-count WebGPU InstancedMesh + pure TSL node material (zero GLSL ShaderMaterial)
  private readonly sparkGeometry: THREE.PlaneGeometry;
  private readonly sparkMaterial: THREE.MeshBasicNodeMaterial;
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly uTime = uniform(0);
  private readonly uShutterTrail = uniform(1.0);

  // 4 packed vec4 InstancedBufferAttributes (keeps total WebGPU vertex buffers <= 7, safely below limit of 8)
  private readonly headSizeAttr: THREE.InstancedBufferAttribute;
  private readonly tailAgeAttr: THREE.InstancedBufferAttribute;
  private readonly baseColPhaseAttr: THREE.InstancedBufferAttribute;
  private readonly ignColFlagsAttr: THREE.InstancedBufferAttribute;

  private readonly shells: AscendingShell[] = [];
  private readonly emitters: ActiveEmitter[] = [];
  private readonly smokePool: SmokePuff[] = [];
  private readonly smokeTexture: THREE.CanvasTexture;
  private readonly smokeGeometry: THREE.PlaneGeometry;
  private readonly smokeMaterial: THREE.MeshBasicNodeMaterial;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokePosScaleAttr: THREE.InstancedBufferAttribute;
  private readonly smokeMetaAttr: THREE.InstancedBufferAttribute;
  private readonly smokeBurstSlots: SmokeBurstUniformSlot[] = [];
  private smokeCursor = 0;

  private windStrength = 0.25;
  private riggerLevel = 0;
  private activeBurstCustomHex: string | undefined = undefined;

  // Choreographed full-length show runner with pause, speed & seek
  private showQueue: ScheduledShowCue[] = [];
  private showRunning = false;
  private showPaused = false;
  private showSpeedMultiplier: 1 | 2 | 4 = 1;
  private showCueCursor = 0;
  private lastTriggerClock = 0;
  private showElapsed = 0;
  private showTotalDuration = 0;
  private showCuesFired = 0;
  private onShowProgress?: (elapsed: number, cuesFired: number, liveSpectacle: number) => void;
  private onShowComplete?: (firedCues: ShowCue[]) => void;
  public onBargeFired?: (bargeId: string) => void;
  public onBurstScored?: (item: FireworkItem, chemicalId: ChemicalSaltId, worldX: number) => void;
  public onDroneCue?: (formation: DroneFormationId, durationSec: number, snap?: boolean) => void;

  // Single-instance & hard mutual-exclusion runtime trackers (zero double-stacked icons/text)
  private activeDroneFamily: DroneFormationId = 'off';
  private activeDroneUntilSec = -1;
  private lastDroneTriggerClockByFormation: Partial<Record<DroneFormationId, number>> = {};
  private lastIconShellTriggerClockByItem: Record<string, number> = {};
  private engineRuntimeClock = 0;

  public activeSpectacleEnergy = 0;
  /** Smoothly damped peak burst altitude (60m–320m) so the cinematographer camera keeps generous sky headroom */
  public maxActiveAltitude = 88;
  private livePeakAlt = 88;
  private liveMusicLowEnergy = 0;

  // Dynamic Graphics Quality Scaling, Ring-Buffer Caps & Diagnostics Counters
  private qualityPreset: GraphicsQuality = 'high';
  private activeSparkCap = 15500;
  private activeSmokeCap = 180;
  private trailStretchScale = 0.94;
  private liveActiveSparkCount = 0;
  private liveActiveSmokeCount = 0;

  constructor(sceneManager: SceneManager, audio: AudioEngine) {
    this.sceneManager = sceneManager;
    this.audio = audio;

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -500,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 1,
        life: 1,
        drag: 0.25,
        gravityScale: 1,
        size: 0,
        trailStretch: 0.08,
        baseR: 1,
        baseG: 1,
        baseB: 1,
        origR: 1,
        origG: 1,
        origB: 1,
        targetR: 1,
        targetG: 1,
        targetB: 1,
        hasColorWave: false,
        colorWaveStart: 0.25,
        colorWaveEnd: 0.65,
        ignR: 1,
        ignG: 1,
        ignB: 1,
        embR: 0.5,
        embG: 0.2,
        embB: 0.05,
        flickerPhase: 0,
        flags: 0,
        secondaryKind: 0,
        secondaryFired: false,
        spinAngle: 0,
        spinDir: 1,
        saltId: 'sodium',
        secondarySaltId: 'titanium',
        crossetteWays: 4,
      });
    }

    // 1 instance per spark packed into 4 vec4 buffers (stays safely within WebGPU's 8 vertex-buffer limit)
    this.headSizeAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 4), 4);
    this.tailAgeAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 4), 4);
    this.baseColPhaseAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 4), 4);
    this.ignColFlagsAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 4), 4);

    this.headSizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.tailAgeAttr.setUsage(THREE.DynamicDrawUsage);
    this.baseColPhaseAttr.setUsage(THREE.DynamicDrawUsage);
    this.ignColFlagsAttr.setUsage(THREE.DynamicDrawUsage);

    this.sparkGeometry = new THREE.PlaneGeometry(1, 1);
    this.sparkGeometry.deleteAttribute('normal');

    const aHeadSize = instancedBufferAttribute<'vec4'>(this.headSizeAttr);
    const aTailAge = instancedBufferAttribute<'vec4'>(this.tailAgeAttr);
    const aBaseColPhase = instancedBufferAttribute<'vec4'>(this.baseColPhaseAttr);
    const aIgnColFlags = instancedBufferAttribute<'vec4'>(this.ignColFlagsAttr);

    const aHead = aHeadSize.xyz;
    const sparkSize = aHeadSize.w;
    const aTail = aTailAge.xyz;
    const ageNorm = aTailAge.w;
    const aBaseColor = aBaseColPhase.xyz;
    const phase = aBaseColPhase.w;
    const aIgnColor = aIgnColFlags.xyz;
    const flags = aIgnColFlags.w;
    const aEmbColor = mix(aBaseColor.mul(0.55), vec3(0.84, 0.26, 0.06), float(0.58));

    const aliveMask = step(float(0.001), sparkSize).mul(step(ageNorm, float(0.999)));

    // GPU-side camera-facing velocity-stretched billboard in TSL positionNode
    const cornerX = positionLocal.x.mul(2.0); // -1..+1 across streak
    const cornerY = float(0.5).sub(positionLocal.y); // 0 at head, 1 at tail

    const viewDir = normalize(cameraPosition.sub(aHead));
    const seg = aHead.sub(aTail);
    const segLen = length(seg);

    const camRightFallback = normalize(cross(vec3(0.0, 1.0, 0.0), viewDir).add(vec3(0.0001, 0.0, 0.0)));
    const camUpFallback = normalize(cross(viewDir, camRightFallback));

    const hasStreak = segLen.greaterThan(float(0.08));
    const dir = select(hasStreak, seg.div(max(segLen, float(0.0001))), camUpFallback);
    const stretchedTail = aHead.sub(seg.mul(this.uShutterTrail));
    const tailWorld = select(
      hasStreak,
      stretchedTail,
      aHead.sub(camUpFallback.mul(sparkSize.mul(1.15).mul(this.uShutterTrail))),
    );

    const rawSide = cross(viewDir, dir);
    const rawSideLen = length(rawSide);
    const side = select(
      rawSideLen.greaterThan(float(0.001)),
      rawSide.div(max(rawSideLen, float(0.0001))),
      normalize(cross(vec3(1.0, 0.0, 0.0), dir).add(vec3(0.0, 0.0001, 0.0))),
    );

    // Needle-sharp continuous tapered ribbon behind each star head (zero chunky rectangles or gaps)
    const taper = mix(float(1.0), float(0.045), pow(cornerY, float(0.78)));
    const lifeScale = float(1.0).sub(smoothstep(float(0.78), float(1.0), ageNorm).mul(0.42));
    const basePt = mix(aHead.add(dir.mul(sparkSize.mul(0.5))), tailWorld, cornerY);
    const liveWorldPos = basePt.add(side.mul(cornerX.mul(sparkSize).mul(taper).mul(lifeScale)));
    const finalWorldPos = select(aliveMask.greaterThan(float(0.5)), liveWorldPos, vec3(0.0, -9999.0, 0.0));

    // Two-layer optical star shader: tiny blinding white-hot HDR core + soft additive chemical-salt halo
    // + smooth 4-stage blackbody cooling curve (white-hot -> salt -> warm amber -> charcoal ember)
    const fragUv = uv();
    const across = abs(fragUv.x.mul(2.0).sub(1.0));
    const along = float(1.0).sub(fragUv.y); // 0 at head, 1 at tail

    // Layer 1: pinpoint blinding white-hot ignition core
    const coreHot = exp(across.mul(across).mul(22.0).add(along.mul(along).mul(38.0)).negate());
    // Layer 2: luminous chemical-salt halo tightly framing the white-hot core
    const saltHalo = exp(across.mul(across).mul(4.2).add(along.mul(along).mul(6.8)).negate());
    // Continuous tapered spark ribbon (sharp hot spine + soft glow skirt)
    const ribbonCore = exp(across.mul(across).mul(11.0).negate());
    const ribbonGlow = exp(across.mul(across).mul(2.8).negate());
    const trailFade = pow(max(float(0.0), float(1.0).sub(along)), float(1.85));

    // 4-stage physical blackbody cooling over burn lifetime + distance back along tail
    const tempT = clamp(ageNorm.add(along.mul(0.28)), 0.0, 1.0);
    const amberSpark = vec3(1.0, 0.44, 0.09);
    const charcoalEmber = vec3(0.28, 0.08, 0.025);

    // Stage 1 (0.00-0.11): Blinding white-hot ignition -> saturated chemical salt
    const stage1 = mix(aIgnColor.mul(3.05), aBaseColor.mul(2.12), clamp(tempT.div(0.11), 0.0, 1.0));
    // Stage 2 (0.11-0.50): Peak vibrant chemical salt -> cooling salt glow
    const stage2 = mix(aBaseColor.mul(2.12), aBaseColor.mul(1.48), clamp(tempT.sub(0.11).div(0.39), 0.0, 1.0));
    // Stage 3 (0.50-0.76): Chemical salt -> warm amber-orange cooling spark
    const stage3 = mix(aBaseColor.mul(1.48), amberSpark.mul(1.22), clamp(tempT.sub(0.50).div(0.26), 0.0, 1.0));
    // Stage 4 (0.76-1.00): Warm amber spark -> dim fading charcoal ember
    const stage4 = mix(amberSpark.mul(1.22), mix(aEmbColor.mul(0.65), charcoalEmber, float(0.62)), clamp(tempT.sub(0.76).div(0.24), 0.0, 1.0));

    const stageCol = select(
      tempT.lessThan(float(0.11)),
      stage1,
      select(tempT.lessThan(float(0.50)), stage2, select(tempT.lessThan(float(0.76)), stage3, stage4)),
    );

    const ribbonEnergy = ribbonCore.mul(0.88).add(ribbonGlow.mul(0.32)).mul(trailFade);
    const haloCol = stageCol.mul(saltHalo.mul(1.02).add(ribbonEnergy));
    const coreTempFade = float(1.0).sub(smoothstep(float(0.0), float(0.74), ageNorm));
    const coreCol = aIgnColor.mul(coreHot).mul(coreTempFade.mul(2.65).add(0.45));
    const combinedCol = haloCol.add(coreCol);

    const intensityShape = max(coreHot.mul(1.35), max(saltHalo.mul(0.92), ribbonEnergy.mul(0.88)));

    // Strobe (flags === 1) & Glitter (flags === 2)
    // High-contrast strobe alternates sharply between blinding white-hot flash and vivid salt color
    const isStrobe = flags.greaterThan(float(0.5)).and(flags.lessThan(float(1.5)));
    const isGlitter = flags.greaterThan(float(1.5)).and(flags.lessThan(float(2.5)));

    const strobeWave = sin(this.uTime.mul(31.0).add(phase.mul(14.0)));
    const strobeWhiteFlash = smoothstep(float(0.38), float(0.86), strobeWave);
    const strobeColorFlash = smoothstep(float(0.28), float(0.84), strobeWave.negate());
    const strobePulse = float(0.05).add(strobeWhiteFlash.mul(2.35)).add(strobeColorFlash.mul(1.55));
    const strobeTintedCol = mix(combinedCol, aIgnColor.mul(2.85), strobeWhiteFlash.mul(0.85));

    const glitterPulse = float(0.52).add(
      pow(
        sin(this.uTime.mul(34.0).add(phase.mul(19.0)).add(along.mul(7.0))).mul(0.5).add(0.5),
        float(3.2),
      ).mul(0.82),
    );

    const modFactor = select(isStrobe, strobePulse, select(isGlitter, glitterPulse, float(1.0)));
    const activeCol = select(isStrobe, strobeTintedCol, combinedCol);

    const fadeOut = float(1.0).sub(smoothstep(float(0.72), float(1.0), ageNorm));
    const energyWeight = fadeOut.mul(modFactor).mul(aliveMask);
    const sparkRgb = activeCol.mul(energyWeight);
    const sparkAlpha = clamp(intensityShape.mul(energyWeight), 0.0, 1.0);

    this.sparkMaterial = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.sparkMaterial.positionNode = finalWorldPos;
    this.sparkMaterial.colorNode = sparkRgb;
    this.sparkMaterial.opacityNode = sparkAlpha;
    // Selective MRT Emissive output: only blinding white cores & strobe peaks exceed bloom threshold (1.22)
    this.sparkMaterial.mrtNode = mrt({ emissive: sparkRgb.mul(0.95) });

    this.sparkMesh = new THREE.InstancedMesh(this.sparkGeometry, this.sparkMaterial, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.renderOrder = 5;

    // Initialize identity instance matrices once so positionNode world coordinates render directly
    const ident = new THREE.Matrix4();
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparkMesh.setMatrixAt(i, ident);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.sparkMesh);

    // Single-draw-call GPU volumetric drifting smoke illuminated by top 12 active shell bursts!
    this.smokeTexture = createSmokeTexture();
    for (let i = 0; i < MAX_SHADER_BURST_LIGHTS; i++) {
      this.smokeBurstSlots.push({
        pos: uniform(new THREE.Vector3(0, -120, 0)),
        col: uniform(new THREE.Color('#000000')),
        inten: uniform(0),
      });
    }

    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokePool.push({
        active: false,
        x: 0,
        y: -500,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 1,
        startScale: 8,
        endScale: 34,
        maxOpacity: 0.12,
        phase: Math.random() * Math.PI * 2,
        rotation: Math.random() * Math.PI * 2,
      });
    }

    this.smokePosScaleAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SMOKE * 4), 4);
    this.smokeMetaAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SMOKE * 4), 4);
    this.smokePosScaleAttr.setUsage(THREE.DynamicDrawUsage);
    this.smokeMetaAttr.setUsage(THREE.DynamicDrawUsage);

    this.smokeGeometry = new THREE.PlaneGeometry(1, 1);
    this.smokeGeometry.deleteAttribute('normal');

    const aSmkPosScale = instancedBufferAttribute<'vec4'>(this.smokePosScaleAttr);
    const aSmkMeta = instancedBufferAttribute<'vec4'>(this.smokeMetaAttr); // x=opacity, y=phase, z=rot, w=ageNorm

    const smkCenter = aSmkPosScale.xyz;
    const smkScale = aSmkPosScale.w;
    const smkAlphaAttr = aSmkMeta.x;
    const smkPhase = aSmkMeta.y;
    const smkRot = aSmkMeta.z;
    const smkAge = aSmkMeta.w;
    const smkAlive = step(float(0.002), smkAlphaAttr).mul(step(float(0.1), smkScale));

    // Camera-facing billboard with slow per-puff spin for billowing volumetric depth
    const sViewDir = normalize(cameraPosition.sub(smkCenter));
    const sRight0 = normalize(cross(vec3(0.0, 1.0, 0.0), sViewDir).add(vec3(0.0001, 0.0, 0.0)));
    const sUp0 = normalize(cross(sViewDir, sRight0));
    const rotCos = cos(smkRot);
    const rotSin = sin(smkRot);
    const sRight = sRight0.mul(rotCos).add(sUp0.mul(rotSin));
    const sUp = sUp0.mul(rotCos).sub(sRight0.mul(rotSin));

    const smkWorldPos = select(
      smkAlive.greaterThan(float(0.5)),
      smkCenter
        .add(sRight.mul(positionLocal.x.mul(smkScale)))
        .add(sUp.mul(positionLocal.y.mul(smkScale))),
      vec3(0.0, -9999.0, 0.0),
    );

    // Volumetric scatter: smoke puffs catch warm gold, cyan, crimson & strobe flashes from 12 nearby bursts
    const smkUv = uv();
    const smkTexAlpha = texture(this.smokeTexture, smkUv).a;
    // Soft procedural puff density layered over multi-lobe cloud texture (zero hard borders)
    const pCentered = smkUv.sub(0.5).mul(2.0);
    const rSq = dot(pCentered, pCentered);
    const billowNoise = float(0.82)
      .add(sin(pCentered.x.mul(4.2).add(smkPhase).add(this.uTime.mul(0.28))).mul(0.12))
      .add(cos(pCentered.y.mul(4.8).sub(smkPhase.mul(1.3)).sub(this.uTime.mul(0.22))).mul(0.12));
    const radialSoft = pow(clamp(float(1.0).sub(rSq), 0.0, 1.0), float(1.45));
    const softMask = smkTexAlpha.mul(radialSoft).mul(clamp(billowNoise, 0.52, 1.15));

    // Ambient night blue-grey plume base (darkens gently as smoke disperses)
    let litBounce = vec3(0.055, 0.068, 0.11).mul(mix(float(1.05), float(0.68), smkAge));
    let totalFlash = float(0.0).add(0.0);

    for (let i = 0; i < MAX_SHADER_BURST_LIGHTS; i++) {
      const bSlot = this.smokeBurstSlots[i];
      const delta = bSlot.pos.sub(positionWorld);
      const distSq = dot(delta, delta);
      const dist = max(float(1.0), length(delta));
      // Smooth internal + underside scatter falloff across ~140m radius
      const atten = bSlot.inten.div(float(1.0).add(distSq.mul(0.00038)));
      // Slight under-lighting preference when burst glows below/inside plume billowing edge
      const underBias = float(0.72).add(clamp(delta.y.negate().div(dist), float(-0.35), float(0.65)).mul(0.45));
      const contrib = atten.mul(underBias);
      litBounce = litBounce.add(bSlot.col.mul(contrib).mul(0.95));
      totalFlash = totalFlash.add(contrib);
    }

    // NaN-safe clamp of peak illuminated smoke color cleanly below bloom threshold (1.22)
    const bounceLen = max(float(0.001), length(litBounce));
    const clampedSmokeCol = mix(
      litBounce,
      litBounce.div(bounceLen).mul(0.98),
      smoothstep(float(0.88), float(2.2), bounceLen),
    );
    // Volumetric smoke keeps colored bounce light cleanly below the selective bloom threshold (1.24)
    const smokeFinalAlpha = clamp(softMask.mul(smkAlphaAttr).mul(float(1.0).add(clamp(totalFlash, 0.0, 1.05).mul(0.84))), 0.0, 0.36);

    this.smokeMaterial = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
    this.smokeMaterial.positionNode = smkWorldPos;
    this.smokeMaterial.colorNode = clampedSmokeCol;
    this.smokeMaterial.opacityNode = smokeFinalAlpha;
    // Keep smoke emissive strictly below bloom threshold (1.22) so illuminated plumes never wash white
    this.smokeMaterial.mrtNode = mrt({ emissive: clampedSmokeCol.mul(smokeFinalAlpha).mul(0.28) });

    this.smokeMesh = new THREE.InstancedMesh(this.smokeGeometry, this.smokeMaterial, MAX_SMOKE);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.renderOrder = 2;
    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokeMesh.setMatrixAt(i, ident);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.smokeMesh);
  }

  public setWindStrength(wind: number): void {
    this.windStrength = Math.max(0, Math.min(1, wind));
  }

  public setRiggerLevel(level: number): void {
    this.riggerLevel = Math.max(0, Math.min(5, Math.round(level)));
  }

  public setShutterTrailLength(multiplier: number): void {
    this.uShutterTrail.value = Math.max(0.5, Math.min(5.0, multiplier));
  }

  /** Brief bright mortar tube muzzle flash & rising launch smoke puff right inside the tube mouth */
  private spawnMuzzleBlast(
    launchPos: THREE.Vector3,
    angleOffset: number,
    caliberInches: number,
    chemicalId: ChemicalSaltId,
  ): void {
    const mouthY = launchPos.y + 1.55;
    const sinA = Math.sin(angleOffset);
    const cosA = Math.cos(angleOffset);

    // 1. Bright hot muzzle flash sparks shooting out of the mortar tube mouth
    const sparkCount = Math.min(18, Math.max(7, Math.round(5 + caliberInches)));
    for (let i = 0; i < sparkCount; i++) {
      const spd = 8 + Math.random() * 14;
      const spreadX = (Math.random() - 0.5) * 4.2;
      const spreadZ = (Math.random() - 0.5) * 3.8;
      this.spawnSpark(
        launchPos.x + (Math.random() - 0.5) * 0.4,
        mouthY,
        launchPos.z + (Math.random() - 0.5) * 0.4,
        sinA * spd + spreadX,
        cosA * spd + 4.5,
        spreadZ,
        0.16 + Math.random() * 0.16,
        0.18,
        0.7,
        0.52 + Math.random() * 0.32,
        0.12,
        i % 3 === 0 ? chemicalId : 'sodium',
        FLAG_GLITTER,
      );
    }

    // 2. Rising mortar launch smoke puff from the rack deck
    const puff = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
    puff.active = true;
    puff.age = 0;
    puff.life = 4.6 + Math.random() * 2.8;
    puff.startScale = 2.6 + caliberInches * 0.28;
    puff.endScale = 12.5 + caliberInches * 1.15;
    puff.maxOpacity = 0.2;
    puff.x = launchPos.x;
    puff.y = mouthY + 0.4;
    puff.z = launchPos.z;
    puff.vx = 0.7 + this.windStrength * 4.2 + sinA * 2.2;
    puff.vy = 2.3 + Math.random() * 1.1;
    puff.vz = (Math.random() - 0.5) * 0.8;
    puff.phase = Math.random() * Math.PI * 2;
    puff.rotation = Math.random() * Math.PI * 2;

    // 3. Brief localized muzzle flash light on the barge
    _burstPos.set(launchPos.x, mouthY + 0.5, launchPos.z);
    this.sceneManager.spawnBurstFlash(_burstPos, '#FFD89B', Math.max(1.5, caliberInches * 0.3), 0.18);
  }

  public setQualityPreset(quality: GraphicsQuality): void {
    this.qualityPreset = quality;
    if (quality === 'low') {
      this.activeSparkCap = 5800;
      this.activeSmokeCap = 64;
      this.trailStretchScale = 0.65;
    } else if (quality === 'medium') {
      this.activeSparkCap = 10500;
      this.activeSmokeCap = 120;
      this.trailStretchScale = 0.82;
    } else if (quality === 'high') {
      this.activeSparkCap = 15500;
      this.activeSmokeCap = 180;
      this.trailStretchScale = 0.94;
    } else {
      this.activeSparkCap = MAX_SPARKS;
      this.activeSmokeCap = MAX_SMOKE;
      this.trailStretchScale = 1.0;
    }
    this.sparkCursor = this.sparkCursor % this.activeSparkCap;
    this.smokeCursor = this.smokeCursor % this.activeSmokeCap;
    // Deactivate tail slots above new cap cleanly
    for (let i = this.activeSparkCap; i < MAX_SPARKS; i++) {
      this.sparks[i].active = false;
    }
    for (let i = this.activeSmokeCap; i < MAX_SMOKE; i++) {
      this.smokePool[i].active = false;
    }
  }

  public getDiagnostics(): {
    activeSparks: number;
    maxSparks: number;
    activeSmoke: number;
    maxSmoke: number;
    activeShells: number;
  } {
    return {
      activeSparks: this.liveActiveSparkCount,
      maxSparks: this.activeSparkCap,
      activeSmoke: this.liveActiveSmokeCount,
      maxSmoke: this.activeSmokeCap,
      activeShells: this.shells.length,
    };
  }

  private isPointDistantOrOffscreen(x: number, y: number, z: number): boolean {
    const camPos = this.sceneManager.camera.position;
    _lodToPosVec.set(x - camPos.x, y - camPos.y, z - camPos.z);
    const distSq = _lodToPosVec.lengthSq();
    if (distSq > 390 * 390) return true;
    if (distSq < 18 * 18) return false;
    const invLen = 1 / Math.sqrt(distSq);
    const dotFwd =
      (_lodToPosVec.x * _camFwdVec.x + _lodToPosVec.y * _camFwdVec.y + _lodToPosVec.z * _camFwdVec.z) * invLen;
    return dotFwd < -0.18;
  }

  /** Ring-buffer allocation that prefers inactive slots or recycles oldest/lowest-alpha spark with zero allocations. */
  private allocSpark(): SparkParticle {
    const cap = this.activeSparkCap;
    let bestIdx = this.sparkCursor % cap;
    let bestAgeNorm = -1;
    for (let probe = 0; probe < 4; probe++) {
      const idx = (this.sparkCursor + probe) % cap;
      const cand = this.sparks[idx];
      if (!cand.active) {
        this.sparkCursor = (idx + 1) % cap;
        return cand;
      }
      const ageNorm = cand.age / Math.max(0.05, cand.life);
      if (ageNorm > bestAgeNorm) {
        bestAgeNorm = ageNorm;
        bestIdx = idx;
      }
    }
    this.sparkCursor = (bestIdx + 1) % cap;
    return this.sparks[bestIdx];
  }

  private spawnSmoke(pos: THREE.Vector3, caliberInches: number, opacityScale = 1): void {
    const distant = this.isPointDistantOrOffscreen(pos.x, pos.y, pos.z);
    if (distant && this.qualityPreset === 'low') return;
    // Layered 2-3 soft billowing puffs on medium/large shell breaks for volumetric depth
    let layers = caliberInches >= 8 ? 3 : caliberInches >= 5 ? 2 : 1;
    if (this.qualityPreset === 'low' || distant) layers = 1;
    else if (this.qualityPreset === 'medium' && layers > 2) layers = 2;

    const windVx = 0.65 + this.windStrength * 3.8;
    const cap = this.activeSmokeCap;
    for (let k = 0; k < layers; k++) {
      const puff = this.smokePool[this.smokeCursor % cap];
      this.smokeCursor = (this.smokeCursor + 1) % cap;
      const spread = 2.4 + caliberInches * 0.65 + k * 2.5;
      puff.active = true;
      puff.age = 0;
      puff.life = 8.5 + Math.random() * 5.2 + k * 1.2;
      puff.startScale = (7.5 + caliberInches * 1.65) * (0.85 + k * 0.18);
      puff.endScale = (30 + caliberInches * 5.0) * (0.9 + k * 0.22);
      puff.maxOpacity = Math.min(
        0.22,
        ((0.072 + caliberInches * 0.0052) * opacityScale) / (layers > 1 ? 1.15 : 1.0),
      );
      puff.x = pos.x + (Math.random() - 0.5) * spread;
      puff.y = pos.y + (Math.random() - 0.5) * spread * 0.72 + k * 1.2;
      puff.z = pos.z + (Math.random() - 0.5) * spread;
      puff.vx = windVx + (Math.random() - 0.5) * 1.15;
      puff.vy = 0.42 + Math.random() * 0.48 + k * 0.12;
      puff.vz = (Math.random() - 0.5) * 0.9;
      puff.phase = Math.random() * Math.PI * 2;
      puff.rotation = Math.random() * Math.PI * 2;
    }
  }

  public launchFirework(
    itemId: string,
    chemicalId: ChemicalSaltId,
    launchPos: THREE.Vector3,
    angleOffset = 0,
    exactRiseTime?: number,
    bargeId?: string,
    customHex?: string,
    emitterPattern?: CometEmitterPattern,
    patternColors?: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId],
    zipperStepMs?: number,
    droneFormationOverride?: DroneFormationId,
    droneDurationSec?: number,
  ): void {
    const item = FIREWORK_BY_ID[itemId];
    if (!item) return;

    const ICON_SHELL_TO_FAMILY: Record<string, DroneFormationId> = {
      ph_sunburst_16: 'philippine_sun',
      ph_three_stars_katamono: 'three_stars',
      ph_moonlight_crescent: 'moonlight_crescent',
      ph_hero_haribon: 'haribon',
      ph_hero_barong_salakot: 'barong_salakot',
      ph_hero_rizal: 'rizal',
      ph_hero_bonifacio: 'bonifacio',
      ph_pilipinas_tricolor_text: 'pilipinas_text',
    };

    const resolvedDrone = droneFormationOverride ?? item.droneFormation;
    if (resolvedDrone || item.effectType === 'drone_formation') {
      const form: DroneFormationId = resolvedDrone ?? 'dove';
      const durSec = droneDurationSec ?? item.duration ?? 10.5;
      const prevAt = this.lastDroneTriggerClockByFormation[form];
      // Single-instance guard: ignore duplicate drone cues within 1.6s
      if (form !== 'off' && prevAt !== undefined && Math.abs(this.engineRuntimeClock - prevAt) < 1.6) {
        return;
      }
      this.lastDroneTriggerClockByFormation[form] = this.engineRuntimeClock;
      this.activeDroneFamily = form;
      this.activeDroneUntilSec = form === 'off' ? -1 : this.engineRuntimeClock + durSec + 0.85;
      this.onDroneCue?.(form, durSec, false);
      return;
    }

    // Hard Mutual Exclusion + Single-Instance Guard for matching pyrotechnic icon/text shells
    const matchingFamily = ICON_SHELL_TO_FAMILY[item.id];
    if (matchingFamily) {
      if (
        this.activeDroneFamily === matchingFamily &&
        this.engineRuntimeClock <= this.activeDroneUntilSec
      ) {
        return;
      }
      const prevShellAt = this.lastIconShellTriggerClockByItem[item.id];
      if (prevShellAt !== undefined && Math.abs(this.engineRuntimeClock - prevShellAt) < 1.6) {
        return;
      }
      this.lastIconShellTriggerClockByItem[item.id] = this.engineRuntimeClock;
    }

    if (bargeId) {
      this.onBargeFired?.(bargeId);
    }

    // Determine effective first-class comet emitter pattern
    const resolvedPattern: CometEmitterPattern | undefined =
      emitterPattern ??
      (item.effectType === 'w_shape'
        ? 'W_SHAPE'
        : item.effectType === 'z_fan'
          ? 'Z_ZIPPER'
          : item.id === 'sp_stadium_comet_vwall'
            ? 'V_SHAPE'
            : undefined);

    // Offset W_SHAPE / V_SHAPE / Z_ZIPPER launchers slightly forward of skyline buildings (+Z toward viewer)
    // so angled comet streams never clip behind roofs
    const effectivePos =
      resolvedPattern && launchPos.y < 20
        ? new THREE.Vector3(launchPos.x, launchPos.y, launchPos.z + 10)
        : launchPos;

    if (resolvedPattern === 'W_SHAPE' || resolvedPattern === 'V_SHAPE') {
      const ac = this.computeSpatialAudio(effectivePos);
      this.audio.playMortarThump(4, ac.pan, ac.dist);
      this.spawnMuzzleBlast(effectivePos, angleOffset, item.caliberInches, chemicalId);
      this.spawnCometSlice(
        effectivePos,
        item,
        chemicalId,
        angleOffset,
        customHex,
        resolvedPattern,
        patternColors,
      );
      return;
    }

    if (resolvedPattern === 'Z_ZIPPER') {
      const stepMs = Math.max(60, Math.min(120, zipperStepMs ?? 85));
      const totalShots = 9; // -35 -> -17 -> 0 -> +17 -> +35 -> +17 -> 0 -> -17 -> -35
      this.emitters.push({
        item,
        chemicalId,
        origin: effectivePos.clone(),
        age: 0,
        duration: (stepMs / 1000) * totalShots,
        nextShotTime: 0,
        shotsFired: 0,
        totalShots,
        angleOffset,
        customHex,
        emitterPattern: 'Z_ZIPPER',
        patternColors,
        zipperStepMs: stepMs,
      });
      return;
    }

    if (
      item.effectType === 'cake_25' ||
      item.effectType === 'cake_49' ||
      item.effectType === 'cake_100' ||
      item.effectType === 'cake_200' ||
      item.effectType === 'roman_candle' ||
      item.effectType === 'fountain' ||
      item.effectType === 'whistle_rocket'
    ) {
      const totalShots =
        item.effectType === 'cake_200'
          ? 36
          : item.effectType === 'cake_100'
            ? 26
            : item.effectType === 'cake_49'
              ? 18
              : item.effectType === 'cake_25'
                ? 12
                : item.effectType === 'roman_candle'
                  ? 8
                  : item.effectType === 'whistle_rocket'
                    ? 6
                    : 48;

      this.emitters.push({
        item,
        chemicalId,
        origin: effectivePos.clone(),
        age: 0,
        duration: item.duration,
        nextShotTime: 0,
        shotsFired: 0,
        totalShots,
        angleOffset,
        customHex,
      });
      if (item.effectType === 'fountain') {
        const ac = this.computeSpatialAudio(effectivePos);
        this.audio.playWaterfallSizzle(Math.min(7.5, item.duration), ac.pan, ac.dist);
      }
      return;
    }

    if (item.effectType === 'ground_mine') {
      const ac = this.computeSpatialAudio(launchPos);
      this.audio.playMortarThump(item.caliberInches + 2, ac.pan, ac.dist);
      this.spawnMuzzleBlast(launchPos, angleOffset, item.caliberInches, chemicalId);
      this.spawnGroundMine(launchPos, item, chemicalId, angleOffset, customHex);
      return;
    }

    if (item.effectType === 'comet_slice') {
      const ac = this.computeSpatialAudio(launchPos);
      this.audio.playMortarThump(4, ac.pan, ac.dist);
      this.spawnMuzzleBlast(launchPos, angleOffset, item.caliberInches, chemicalId);
      this.spawnCometSlice(launchPos, item, chemicalId, angleOffset, customHex);
      return;
    }

    if (item.effectType === 'water_shell') {
      this.launchWaterShell(item, chemicalId, launchPos, angleOffset, exactRiseTime);
      return;
    }

    this.launchAerialShell(item, chemicalId, launchPos, angleOffset, 1.0, exactRiseTime, customHex);
  }

  /** Computes acoustic distance (meters) and stereo pan (-0.92..0.92) relative to the viewer camera */
  private computeSpatialAudio(worldPos: THREE.Vector3): { dist: number; pan: number } {
    const cam = this.sceneManager.camera;
    const dist = _camDistVec.copy(cam.position).distanceTo(worldPos);
    if (dist < 0.001) return { dist: 0, pan: 0 };
    _camRelVec.copy(worldPos).sub(cam.position).divideScalar(dist);
    _camRightVec.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const pan = Math.max(-0.92, Math.min(0.92, _camRelVec.dot(_camRightVec) * 1.15));
    return { dist, pan };
  }

  private launchWaterShell(
    item: FireworkItem,
    chemicalId: ChemicalSaltId,
    launchPos: THREE.Vector3,
    angleOffset: number,
    exactRiseTime?: number,
  ): void {
    const vx = Math.sin(angleOffset) * 18 + (Math.random() - 0.5) * 14;
    const vz = 14 + Math.random() * 8;
    const vy = 10.5;
    this.spawnMuzzleBlast(launchPos, angleOffset, item.caliberInches, chemicalId);
    this.shells.push({
      item,
      chemicalId,
      x: launchPos.x,
      y: launchPos.y + 1.35,
      z: launchPos.z,
      startX: launchPos.x,
      startY: launchPos.y + 1.35,
      startZ: launchPos.z,
      apexDeltaY: 0,
      lateralDeltaX: 0,
      depthDeltaZ: 0,
      deterministicLift: false,
      vx,
      vy,
      vz,
      age: 0,
      fuseTime: exactRiseTime ?? 2.35,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: 0.6,
      trailTimer: 0,
      isTourbillion: false,
      isWhistle: false,
      isGirandola: false,
      isWaterShell: true,
      waterSkimmed: false,
      multiBreaksLeft: 0,
    });
    const ac = this.computeSpatialAudio(launchPos);
    this.audio.playMortarThump(item.caliberInches, ac.pan, ac.dist);
  }

  private launchAerialShell(
    item: FireworkItem,
    chemicalId: ChemicalSaltId,
    launchPos: THREE.Vector3,
    angleOffset: number,
    altScale: number,
    exactRiseTime?: number,
    customHex?: string,
  ): void {
    const isSynced = typeof exactRiseTime === 'number' && exactRiseTime > 0.15;
    const targetAlt = isSynced
      ? item.burstAltitude * altScale
      : item.burstAltitude * altScale * (0.94 + Math.random() * 0.12);
    const vy = Math.sqrt(Math.max(120, 2 * Math.abs(GRAVITY) * targetAlt));
    const fuseTime = isSynced
      ? exactRiseTime
      : (vy / Math.abs(GRAVITY)) * (0.93 + Math.random() * 0.07);

    const lateralSpread = isSynced
      ? Math.sin(angleOffset) * 32 + (Math.random() - 0.5) * 2.4
      : (Math.random() - 0.5) * 4.5 + Math.sin(angleOffset) * 32;
    const depthSpread = (Math.random() - 0.5) * 3.0;

    const multiCount =
      item.effectType === 'multi_break_5'
        ? 4
        : item.effectType === 'multi_break' || item.effectType === 'salute' || item.effectType === 'beraq'
          ? 2
          : item.effectType === 'color_report'
            ? 1
            : 0;

    this.spawnMuzzleBlast(launchPos, angleOffset, item.caliberInches, chemicalId);

    const startY = launchPos.y + 1.45;
    this.shells.push({
      item,
      chemicalId,
      x: launchPos.x,
      y: startY,
      z: launchPos.z,
      startX: launchPos.x,
      startY,
      startZ: launchPos.z,
      apexDeltaY: Math.max(14, targetAlt - startY),
      lateralDeltaX: lateralSpread * fuseTime * 0.72,
      depthDeltaZ: depthSpread * fuseTime * 0.72,
      deterministicLift: isSynced,
      vx: lateralSpread,
      vy,
      vz: depthSpread,
      age: 0,
      fuseTime,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: item.effectType === 'whistle' ? 12.0 : isSynced ? 0.55 : 1.5,
      trailTimer: 0,
      isTourbillion: item.effectType === 'tourbillion',
      isWhistle: item.effectType === 'whistle',
      isGirandola: item.effectType === 'girandola',
      isWaterShell: false,
      waterSkimmed: false,
      multiBreaksLeft: multiCount,
      customHex,
    });

    const ac = this.computeSpatialAudio(launchPos);
    this.audio.playMortarThump(item.caliberInches, ac.pan, ac.dist);
    this.audio.playLiftHiss(
      fuseTime,
      item.effectType === 'whistle' ||
        item.effectType === 'girandola' ||
        item.effectType === 'tourbillion' ||
        item.effectType === 'bees_hummers',
      ac.pan,
      ac.dist,
    );
  }

  public spawnInstantVolley(barges: BargeRack[]): void {
    const items = [
      'jp_kamuro',
      'jp_chrysanthemum',
      'cn_brocade_crown',
      'sp_water_bouquet',
      'jp_katamono_saturn',
      'sp_rainbow_slice',
    ];
    const salts: ChemicalSaltId[] = ['sodium', 'copper', 'strontium', 'potassium', 'barium', 'titanium'];
    const count = Math.min(barges.length, 8);
    for (let i = 0; i < count; i++) {
      const b = barges[i % barges.length];
      this.launchFirework(
        items[i % items.length],
        salts[i % salts.length],
        new THREE.Vector3(...b.position),
        b.angleOffset,
      );
    }
  }

  public startShow(
    cues: ShowCue[],
    bargeLookup: Record<string, { position: [number, number, number]; angleOffset?: number }>,
    totalDurationOverride: number | null,
    callbacks: {
      onProgress: (elapsed: number, cuesFired: number, liveSpectacle: number) => void;
      onComplete: (firedCues: ShowCue[]) => void;
    },
  ): number {
    const ICON_SHELL_TO_FAMILY: Record<string, DroneFormationId> = {
      ph_sunburst_16: 'philippine_sun',
      ph_three_stars_katamono: 'three_stars',
      ph_moonlight_crescent: 'moonlight_crescent',
      ph_hero_haribon: 'haribon',
      ph_hero_barong_salakot: 'barong_salakot',
      ph_hero_rizal: 'rizal',
      ph_hero_bonifacio: 'bonifacio',
      ph_pilipinas_tricolor_text: 'pilipinas_text',
    };

    const sortedCues = cues
      .slice()
      .sort((a, b) => (a.launchTime ?? a.timeSeconds) - (b.launchTime ?? b.timeSeconds));

    // Pass 1: Collect active DroneSwarmEmitter windows & enforce single-instance deduplication
    const droneWindows: Array<{ family: DroneFormationId; start: number; end: number }> = [];
    const lastDroneByForm: Partial<Record<DroneFormationId, number>> = {};
    const lastIconShellByItem: Record<string, number> = {};
    const dedupedCues: ShowCue[] = [];

    for (const cue of sortedCues) {
      const fw = FIREWORK_BY_ID[cue.itemId];
      const launchAt = cue.launchTime ?? cue.timeSeconds;
      const droneForm = cue.droneFormation ?? fw?.droneFormation;
      if (droneForm || fw?.effectType === 'drone_formation') {
        const resolvedForm: DroneFormationId = droneForm ?? 'dove';
        const prevT = lastDroneByForm[resolvedForm];
        if (resolvedForm !== 'off' && prevT !== undefined && Math.abs(launchAt - prevT) < 1.5) {
          continue; // Single-instance guard: drop duplicate overlapping drone formation
        }
        lastDroneByForm[resolvedForm] = launchAt;
        const holdDur = cue.droneDurationSec ?? fw?.duration ?? 10.0;
        if (resolvedForm !== 'off') {
          droneWindows.push({
            family: resolvedForm,
            start: launchAt - 1.2,
            end: launchAt + holdDur + 1.2,
          });
        }
        dedupedCues.push(cue);
        continue;
      }

      const iconFamily = ICON_SHELL_TO_FAMILY[cue.itemId];
      if (iconFamily) {
        const breakAt = cue.beatTime ?? launchAt + (cue.riseTime ?? 0);
        const prevShellT = lastIconShellByItem[cue.itemId];
        if (prevShellT !== undefined && Math.abs(breakAt - prevShellT) < 1.5) {
          continue; // Single-instance guard: drop duplicate text/silhouette shell at same timestamp
        }
        lastIconShellByItem[cue.itemId] = breakAt;
      }
      dedupedCues.push(cue);
    }

    // Pass 2: Hard Mutual Exclusion — suppress any Katamono/silhouette/text firework shell while its DroneSwarmEmitter family is active
    const filteredCues = dedupedCues.filter((cue) => {
      const iconFamily = ICON_SHELL_TO_FAMILY[cue.itemId];
      if (!iconFamily) return true;
      const breakAt = cue.beatTime ?? (cue.launchTime ?? cue.timeSeconds) + (cue.riseTime ?? 0);
      const overlapsDrone = droneWindows.some(
        (w) => w.family === iconFamily && breakAt >= w.start && breakAt <= w.end,
      );
      return !overlapsDrone;
    });

    this.activeDroneFamily = 'off';
    this.activeDroneUntilSec = -1;
    this.lastDroneTriggerClockByFormation = {};
    this.lastIconShellTriggerClockByItem = {};

    this.showQueue = filteredCues.map((cue) => {
      const barge = bargeLookup[cue.bargeId] ?? Object.values(bargeLookup)[0];
      return {
        cue,
        bargePos: new THREE.Vector3(...(barge ? barge.position : [0, 0.8, -64])),
        angleOffset: typeof cue.angleOffset === 'number' ? cue.angleOffset : (barge?.angleOffset ?? 0),
        fired: false,
      };
    });

    const lastCueTime = filteredCues.reduce((maxT, c) => Math.max(maxT, c.launchTime ?? c.timeSeconds), 0);
    this.showTotalDuration = totalDurationOverride ?? lastCueTime + 6.0;
    this.showElapsed = 0;
    this.showCuesFired = 0;
    this.showCueCursor = 0;
    this.lastTriggerClock = 0;
    this.showPaused = false;
    this.showSpeedMultiplier = 1;
    this.showRunning = true;
    this.onShowProgress = callbacks.onProgress;
    this.onShowComplete = callbacks.onComplete;
    return this.showTotalDuration;
  }

  public setShowPaused(paused: boolean): void {
    this.showPaused = paused;
  }

  public setShowSpeed(speed: 1 | 2 | 4): void {
    this.showSpeedMultiplier = speed;
  }

  public seekShow(targetSeconds: number): void {
    if (!this.showRunning) return;
    const clamped = Math.max(0, Math.min(this.showTotalDuration - 0.5, targetSeconds));
    this.showElapsed = clamped;
    // Clear in-flight shells & emitters on scrub so old projectiles never collide with the new timeline position
    this.shells.length = 0;
    this.emitters.length = 0;
    let firedCount = 0;
    let cursor = 0;
    let activeDroneFormation: DroneFormationId = 'off';
    let activeDroneRemaining = 0;
    for (let i = 0; i < this.showQueue.length; i++) {
      // Mark cues whose launch time has already passed (by > 0.1s) as fired so missed shells never blast all at once
      const cue = this.showQueue[i].cue;
      const launchAt = cue.launchTime ?? cue.timeSeconds;
      const isPast = launchAt < clamped - 0.1;
      this.showQueue[i].fired = isPast;
      if (isPast) {
        firedCount++;
        cursor = i + 1;
        const item = FIREWORK_BY_ID[cue.itemId];
        const df = cue.droneFormation ?? item?.droneFormation;
        if (df) {
          const holdDur = cue.droneDurationSec ?? item?.duration ?? 10.0;
          const endAt = launchAt + holdDur;
          if (df !== 'off' && clamped < endAt) {
            activeDroneFormation = df;
            activeDroneRemaining = endAt - clamped;
          } else {
            activeDroneFormation = 'off';
            activeDroneRemaining = 0;
          }
        }
      }
    }
    this.activeDroneFamily = activeDroneFormation;
    this.activeDroneUntilSec =
      activeDroneFormation === 'off' ? -1 : this.engineRuntimeClock + activeDroneRemaining + 0.85;
    this.lastDroneTriggerClockByFormation = {};
    this.lastIconShellTriggerClockByItem = {};
    this.onDroneCue?.(activeDroneFormation, activeDroneRemaining, true);
    this.showCueCursor = cursor;
    this.lastTriggerClock = clamped;
    this.showCuesFired = firedCount;
    this.onShowProgress?.(this.showElapsed, this.showCuesFired, this.activeSpectacleEnergy);
  }

  /**
   * Fast-forward the visual cue pointer to the current hardware AudioContext clock
   * when returning from a background browser tab — snaps visuals back into sync without
   * firing dozens of missed shells all at once.
   */
  public resyncShowClock(currentAudioClockSeconds: number): void {
    if (!this.showRunning) return;
    const clamped = Math.max(0, Math.min(this.showTotalDuration, currentAudioClockSeconds));
    this.showElapsed = clamped;
    this.lastTriggerClock = clamped;

    // Advance cue pointer past every stale launch timestamp (> 0.25s behind live audio)
    const staleThreshold = clamped - 0.25;
    while (this.showCueCursor < this.showQueue.length) {
      const entry = this.showQueue[this.showCueCursor];
      const launchAt = entry.cue.launchTime ?? entry.cue.timeSeconds;
      if (launchAt < staleThreshold) {
        if (!entry.fired) {
          entry.fired = true;
          this.showCuesFired++;
        }
        this.showCueCursor++;
      } else {
        break;
      }
    }
    this.onShowProgress?.(
      Math.min(this.showElapsed, this.showTotalDuration),
      this.showCuesFired,
      this.activeSpectacleEnergy,
    );
  }

  public stopShow(): void {
    this.showRunning = false;
    this.showPaused = false;
    this.showQueue = [];
    this.showCueCursor = 0;
    this.lastTriggerClock = 0;
    this.shells.length = 0;
    this.emitters.length = 0;
  }

  public isShowRunning(): boolean {
    return this.showRunning;
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    drag: number,
    gravityScale: number,
    size: number,
    trailStretch: number,
    saltId: ChemicalSaltId,
    flags: number,
    secondaryKind: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 0,
    extra?: SparkExtra,
  ): void {
    const salt = CHEMICAL_SALTS[saltId];
    const effectiveHex = extra?.overrideHex ?? this.activeBurstCustomHex;
    _tmpColor.set(effectiveHex ?? salt.hdrHex);
    _ignColor.set(extra?.overrideIgnitionHex ?? salt.ignitionHex);
    _embColor.set(extra?.overrideEmberHex ?? salt.emberHex);

    const s = this.allocSpark();
    s.active = true;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.age = 0;
    s.life = life;
    s.drag = drag;
    s.gravityScale = gravityScale;
    s.size = size;
    s.trailStretch = trailStretch * this.trailStretchScale;
    s.baseR = _tmpColor.r * salt.hdrGain;
    s.baseG = _tmpColor.g * salt.hdrGain;
    s.baseB = _tmpColor.b * salt.hdrGain;
    s.origR = s.baseR;
    s.origG = s.baseG;
    s.origB = s.baseB;
    s.saltId = saltId;
    const secSaltId = extra?.secondarySaltId ?? saltId;
    s.secondarySaltId = secSaltId;
    s.crossetteWays = extra?.crossetteWays ?? 4;
    s.spinDir = extra?.spinDir ?? 1;

    if (typeof extra?.colorWaveStart === 'number' && typeof extra?.colorWaveEnd === 'number') {
      const secSalt = CHEMICAL_SALTS[secSaltId];
      _tmpColor.set(secSalt.hdrHex);
      s.targetR = _tmpColor.r * secSalt.hdrGain;
      s.targetG = _tmpColor.g * secSalt.hdrGain;
      s.targetB = _tmpColor.b * secSalt.hdrGain;
      s.hasColorWave = true;
      s.colorWaveStart = extra.colorWaveStart;
      s.colorWaveEnd = extra.colorWaveEnd;
    } else {
      s.hasColorWave = false;
      s.targetR = s.baseR;
      s.targetG = s.baseG;
      s.targetB = s.baseB;
      s.colorWaveStart = 0.25;
      s.colorWaveEnd = 0.65;
    }

    s.ignR = _ignColor.r * 2.25;
    s.ignG = _ignColor.g * 2.25;
    s.ignB = _ignColor.b * 2.25;
    s.embR = _embColor.r * 1.3;
    s.embG = _embColor.g * 1.3;
    s.embB = _embColor.b * 1.3;
    s.flickerPhase = Math.random() * Math.PI * 2;
    s.flags = flags;
    s.secondaryKind = secondaryKind;
    s.secondaryFired = false;
    s.spinAngle = Math.random() * Math.PI * 2;
  }

  private spawnGroundMine(
    origin: THREE.Vector3,
    item: FireworkItem,
    chemicalId: ChemicalSaltId,
    angleOffset = 0,
    customHex?: string,
  ): void {
    const prevCustom = this.activeBurstCustomHex;
    this.activeBurstCustomHex = customHex;
    const count = item.hasCrackle ? 115 : 95;
    const secondary = item.secondaryColor ?? 'titanium';
    for (let i = 0; i < count; i++) {
      const fan = angleOffset * 0.6 + (Math.random() - 0.5) * 1.25;
      const depth = (Math.random() - 0.5) * 0.45;
      const speed = 25 + Math.random() * 25;
      const isCrackleStar = item.hasCrackle && i % 3 === 0;
      this.spawnSpark(
        origin.x,
        origin.y + 0.8,
        origin.z,
        Math.sin(fan) * speed,
        Math.cos(fan) * speed * 1.18,
        Math.sin(depth) * speed,
        1.4 + Math.random() * 0.95,
        0.32,
        1.02,
        isCrackleStar ? 0.66 : 0.58,
        0.13,
        i % 4 === 0 ? secondary : chemicalId,
        item.hasStrobe ? FLAG_STROBE : FLAG_GLITTER,
        isCrackleStar ? 2 : 0,
        { secondarySaltId: secondary },
      );
    }
    this.sceneManager.spawnBurstFlash(origin, CHEMICAL_SALTS[chemicalId].hdrHex, 4.5, 0.82);
    this.spawnSmoke(origin, 4, 0.7);
    if (item.hasCrackle) {
      const ac = this.computeSpatialAudio(origin);
      this.audio.playCrackleCluster(0.45, 44, ac.pan, ac.dist, 1.05);
    }
    this.activeBurstCustomHex = prevCustom;
  }

  private spawnCometSlice(
    origin: THREE.Vector3,
    item: FireworkItem,
    chemicalId: ChemicalSaltId,
    angleOffset: number,
    customHex?: string,
    emitterPattern?: CometEmitterPattern,
    patternColors?: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId],
  ): void {
    const prevCustom = this.activeBurstCustomHex;
    this.activeBurstCustomHex = customHex;
    const rainbow: ChemicalSaltId[] = ['strontium', 'sodium', 'barium', 'copper', 'potassium', 'titanium', 'sodium'];
    const isSpectrum = item.id === 'sp_rainbow_slice';
    const isWShape = emitterPattern === 'W_SHAPE' || item.effectType === 'w_shape';
    const isVShape = emitterPattern === 'V_SHAPE';
    const secondary = item.secondaryColor ?? 'sodium';
    const leftSalt = patternColors?.[0] ?? chemicalId;
    const centerSalt = patternColors?.[1] ?? secondary;
    const rightSalt = patternColors?.[2] ?? chemicalId;
    const degToRad = Math.PI / 180;

    if (isVShape) {
      // V_SHAPE (Framing Wings): fires ONLY outer angled tubes (-28°, +28°) together to frame a centered hero shell
      const wings = [
        { ang: -28 * degToRad, spd: 46, salt: leftSalt },
        { ang: 28 * degToRad, spd: 46, salt: rightSalt },
      ];
      for (const w of wings) {
        const ang = angleOffset * 0.35 + w.ang;
        for (let k = 0; k < 20; k++) {
          const lag = k * 0.035;
          this.spawnSpark(
            origin.x,
            origin.y + 0.9,
            origin.z,
            Math.sin(ang) * w.spd * (1 - lag * 0.4) + (Math.random() - 0.5) * 0.75,
            Math.cos(ang) * w.spd * (1 - lag * 0.4) + (Math.random() - 0.5) * 0.75,
            (Math.random() - 0.5) * 1.6,
            2.25 - lag * 1.25,
            0.34,
            0.94,
            k === 0 ? 1.22 : 0.55,
            0.22,
            w.salt,
            k === 0 ? FLAG_COMET : item.hasStrobe ? FLAG_STROBE : FLAG_GLITTER,
            k === 0 && item.hasCrackle ? 2 : 0,
            { secondarySaltId: centerSalt },
          );
        }
      }
      this.sceneManager.spawnBurstFlash(origin, customHex ?? CHEMICAL_SALTS[leftSalt].hdrHex, 4.6, 0.8);
      this.activeBurstCustomHex = prevCustom;
      return;
    }

    if (isWShape) {
      // W_SHAPE (Simultaneous Fan): exact fixed symmetric angles (-32°, -16°, 0°, +16°, +32°) firing 5 tight parallel streams
      const prongs = [
        { ang: -32 * degToRad, spd: 44, salt: leftSalt },
        { ang: -16 * degToRad, spd: 37, salt: leftSalt },
        { ang: 0, spd: 48, salt: centerSalt },
        { ang: 16 * degToRad, spd: 37, salt: rightSalt },
        { ang: 32 * degToRad, spd: 44, salt: rightSalt },
      ];
      for (const p of prongs) {
        const ang = angleOffset * 0.35 + p.ang;
        for (let k = 0; k < 18; k++) {
          const lag = k * 0.036;
          this.spawnSpark(
            origin.x,
            origin.y + 0.9,
            origin.z,
            Math.sin(ang) * p.spd * (1 - lag * 0.42) + (Math.random() - 0.5) * 0.7,
            Math.cos(ang) * p.spd * (1 - lag * 0.42) + (Math.random() - 0.5) * 0.7,
            (Math.random() - 0.5) * 1.6,
            2.18 - lag * 1.25,
            0.35,
            0.94,
            k === 0 ? 1.18 : 0.52,
            0.22,
            p.salt,
            k === 0 ? FLAG_COMET : item.hasStrobe ? FLAG_STROBE : FLAG_GLITTER,
            k === 0 && item.hasCrackle ? 2 : 0,
            { secondarySaltId: centerSalt },
          );
        }
      }
      this.sceneManager.spawnBurstFlash(origin, customHex ?? CHEMICAL_SALTS[centerSalt].hdrHex, 4.8, 0.82);
      this.activeBurstCustomHex = prevCustom;
      return;
    }

    const fanCount = 7;
    for (let f = 0; f < fanCount; f++) {
      const u = (f / (fanCount - 1)) * 2 - 1;
      const ang = angleOffset + u * 0.58;
      const speed = 35 + Math.abs(u) * 7;
      const salt = isSpectrum ? rainbow[f % rainbow.length] : f % 2 === 1 ? secondary : chemicalId;
      for (let k = 0; k < 14; k++) {
        const lag = k * 0.04;
        this.spawnSpark(
          origin.x,
          origin.y + 0.9,
          origin.z,
          Math.sin(ang) * speed * (1 - lag * 0.4) + (Math.random() - 0.5) * 1.2,
          Math.cos(ang) * speed * (1 - lag * 0.4) + (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 2.5,
          1.95 - lag * 1.2,
          0.38,
          0.95,
          k === 0 ? 1.08 : 0.48,
          0.19,
          salt,
          k === 0 ? FLAG_COMET : FLAG_GLITTER,
          k === 0 && item.hasCrackle ? 2 : 0,
        );
      }
    }
    this.sceneManager.spawnBurstFlash(origin, customHex ?? CHEMICAL_SALTS[chemicalId].hdrHex, 4, 0.75);
    this.activeBurstCustomHex = prevCustom;
  }

  private detonateShell(shell: AscendingShell): void {
    const { item, chemicalId } = shell;
    const salt = CHEMICAL_SALTS[chemicalId];
    const secondarySalt: ChemicalSaltId =
      item.secondaryColor && item.secondaryColor !== chemicalId
        ? item.secondaryColor
        : chemicalId === 'sodium'
          ? 'copper'
          : 'sodium';
    _burstPos.set(shell.x, shell.y, shell.z);
    this.onBurstScored?.(item, chemicalId, shell.x);

    const musicFlashScale = 1 + this.liveMusicLowEnergy * 0.35;
    const isSalute = item.geometryType === 'salute_report' || item.effectType === 'beraq';
    this.sceneManager.spawnBurstFlash(
      _burstPos,
      isSalute ? '#FFFFFF' : salt.hdrHex,
      item.caliberInches * musicFlashScale,
      isSalute ? 0.58 : item.effectType === 'yonshakudama' ? 2.1 : 1.4,
    );
    this.spawnSmoke(_burstPos, item.caliberInches, isSalute ? 1.45 : 1.0);

    // Dynamic crowd "ooh/ahh" + applause swells after dramatic large multi-break, Kamuro, Ghost, or Yonshakudama bursts!
    if (
      item.effectType === 'yonshakudama' ||
      item.effectType === 'multi_break_5' ||
      (item.geometryType === 'weeping_willow' && item.caliberInches >= 10)
    ) {
      this.audio.playCrowdReaction('applause');
    } else if (
      item.caliberInches >= 8 ||
      item.geometryType === 'multi_break_cylinder' ||
      item.geometryType === 'ghost_shell' ||
      item.geometryType === 'horsetail'
    ) {
      this.audio.playCrowdReaction('ooh');
    }

    const ac = this.computeSpatialAudio(_burstPos);
    const isSecondaryBreak =
      (item.effectType === 'multi_break' && shell.multiBreaksLeft < 2) ||
      (item.effectType === 'multi_break_5' && shell.multiBreaksLeft < 4);
    this.audio.playBurstBreak(ac.dist, item.caliberInches, item.effectType, ac.pan, isSecondaryBreak);

    this.activeSpectacleEnergy = Math.min(1.0, this.activeSpectacleEnergy + 0.16 + item.caliberInches * 0.032);

    this.activeBurstCustomHex = shell.customHex;
    const speedBase = item.spreadRadius * 1.38;
    const dur = item.burnDuration ?? item.duration;
    const count = item.starCount;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    // Special 400mm Yonshakudama triple-concentric canopy
    if (item.effectType === 'yonshakudama') {
      const outerCount = Math.floor(count * 0.56);
      const midCount = Math.floor(count * 0.28);
      const coreCount = count - outerCount - midCount;
      for (let i = 0; i < outerCount; i++) {
        const y = 1 - (i / Math.max(1, outerCount - 1)) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * i;
        const spd = speedBase * (0.94 + Math.random() * 0.14);
        this.spawnSpark(
          shell.x,
          shell.y,
          shell.z,
          Math.cos(theta) * rad * spd,
          y * spd * 0.94,
          Math.sin(theta) * rad * spd,
          Math.max(4.5, dur) * (0.9 + Math.random() * 0.2),
          0.14,
          1.18,
          0.86,
          0.3,
          chemicalId,
          FLAG_GLITTER,
        );
      }
      for (let i = 0; i < midCount; i++) {
        const y = 1 - (i / Math.max(1, midCount - 1)) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * i * 1.17;
        const spd = speedBase * 0.62;
        this.spawnSpark(
          shell.x,
          shell.y,
          shell.z,
          Math.cos(theta) * rad * spd,
          y * spd,
          Math.sin(theta) * rad * spd,
          dur * 0.72,
          0.2,
          0.78,
          0.76,
          0.14,
          secondarySalt,
          FLAG_NORMAL,
        );
      }
      for (let i = 0; i < coreCount; i++) {
        const y = 1 - (i / Math.max(1, coreCount - 1)) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * i * 1.6;
        const spd = speedBase * 0.34;
        this.spawnSpark(
          shell.x,
          shell.y,
          shell.z,
          Math.cos(theta) * rad * spd,
          y * spd,
          Math.sin(theta) * rad * spd,
          dur * 0.56,
          0.24,
          0.65,
          0.74,
          0.09,
          'magnesium',
          FLAG_STROBE,
        );
      }
      return;
    }

    switch (item.geometryType) {
      case 'weeping_willow': {
        // Heavy gravity droop: Kamuro, Weeping Willow, Strobe Willow, Brocade Crown, Spider Crown, Time-Rain Willow
        const isSpider = item.effectType === 'spider';
        const isBrocade = item.effectType === 'brocade_crown';
        const isTimeRain = item.effectType === 'time_rain' || item.hasCrackle;
        const isStrobeWillow = item.hasStrobe;
        const willowDur = Math.max(3.7, Math.min(5.8, dur));
        for (let i = 0; i < count; i++) {
          const y = 1 - (i / Math.max(1, count - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (isSpider ? 1.28 : 0.72 + Math.random() * 0.36);
          const useTip = isBrocade && i % 4 === 0;
          const useStrobeStar = isStrobeWillow && i % 3 === 0;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd * (isSpider ? 1.0 : 0.88),
            Math.sin(theta) * rad * spd,
            willowDur * (0.86 + Math.random() * 0.24),
            isSpider ? 0.32 : 0.135,
            isSpider ? 0.52 : 1.24,
            isBrocade || isSpider ? 0.76 : 0.62,
            isSpider ? 0.3 : 0.28,
            useTip ? secondarySalt : chemicalId,
            useStrobeStar ? FLAG_STROBE : FLAG_GLITTER,
            isTimeRain && i % 3 === 0 ? 2 : 0,
            { secondarySaltId: secondarySalt },
          );
        }
        if (isTimeRain) {
          this.audio.playCrackleCluster(willowDur * 0.44, 52, ac.pan, ac.dist, 1.45);
        }
        break;
      }

      case 'crossette': {
        // Primary heavy comet stars fly outward, then split mid-air into sharp 4-way or 6-way perpendicular bursts
        const primaryCount = Math.max(26, Math.min(56, Math.round(count * 0.32)));
        const ways: 4 | 6 = item.caliberInches >= 8 ? 6 : 4;
        for (let i = 0; i < primaryCount; i++) {
          const y = 1 - (i / Math.max(1, primaryCount - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.9 + Math.random() * 0.18);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd,
            1.15 + Math.random() * 0.2,
            0.26,
            0.62,
            0.96,
            0.18,
            chemicalId,
            FLAG_COMET,
            1,
            { secondarySaltId: secondarySalt, crossetteWays: ways },
          );
        }
        this.audio.playCrossetteSplit(0.58, ac.pan, ac.dist, ways === 6 ? 10 : 8);
        break;
      }

      case 'horsetail': {
        // Asymmetric drooping fan curtain pouring gracefully downward from one elevated sweeping arc
        const leanDir = shell.x >= 0 ? 1 : -1;
        const arcDur = Math.max(4.4, Math.min(6.4, dur));
        for (let i = 0; i < count; i++) {
          const frac = i / Math.max(1, count - 1);
          // Fan across one side (+leanDir) in a tight arched plume that droops into a vertical golden waterfall
          const arcAngle = (0.18 + frac * 0.85) * Math.PI * 0.48;
          const spd = speedBase * (0.38 + frac * 0.68) * (0.9 + Math.random() * 0.2);
          const vx = Math.cos(arcAngle) * spd * leanDir + (Math.random() - 0.5) * 4.2;
          const vy = Math.sin(arcAngle) * spd * 0.68 - frac * 6.5 + (Math.random() - 0.5) * 3.0;
          const vz = (Math.random() - 0.5) * 11;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            vx,
            vy,
            vz,
            arcDur * (0.82 + Math.random() * 0.28),
            0.14,
            1.26,
            0.66,
            0.31,
            i % 6 === 0 ? secondarySalt : chemicalId,
            FLAG_GLITTER,
            item.hasCrackle && i % 5 === 0 ? 2 : 0,
            { secondarySaltId: secondarySalt },
          );
        }
        this.audio.playWaterfallSizzle(Math.min(6.0, arcDur), ac.pan, ac.dist);
        break;
      }

      case 'falling_leaves': {
        // Irregular fluttering, slow-sinking glowing zig-zag embers with high air drag
        const leafPalette: ChemicalSaltId[] = [chemicalId, secondarySalt, 'strontium', 'sodium', 'barium'];
        for (let i = 0; i < count; i++) {
          const phi = Math.acos(1 - 2 * Math.random());
          const theta = Math.random() * Math.PI * 2;
          const spd = speedBase * (0.28 + Math.random() * 0.46);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.sin(phi) * Math.cos(theta) * spd,
            Math.cos(phi) * spd * 0.52 + 3.0,
            Math.sin(phi) * Math.sin(theta) * spd,
            Math.max(4.6, dur) * (0.85 + Math.random() * 0.3),
            0.075,
            0.19,
            0.84,
            0.06,
            leafPalette[i % leafPalette.length],
            FLAG_GLITTER,
            5,
            { spinDir: i % 2 === 0 ? 1 : -1 },
          );
        }
        break;
      }

      case 'strobe_glitter': {
        // High-contrast rapid blinking stars alternating blinding white and vivid color flashes
        for (let i = 0; i < count; i++) {
          const y = 1 - (i / Math.max(1, count - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const isInner = i % 4 === 0;
          const spd = speedBase * (isInner ? 0.58 : 0.92 + Math.random() * 0.22);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd,
            Math.max(3.6, dur) * (0.84 + Math.random() * 0.26),
            0.18,
            0.42,
            isInner ? 0.78 : 0.74,
            0.07,
            isInner ? secondarySalt : chemicalId,
            FLAG_STROBE,
          );
        }
        break;
      }

      case 'palm_tree': {
        // 6 heavy drooping curved coconut fronds at the apex with thick golden ribbons & bright tips
        const frondCount = 6;
        const sparksPerFrond = Math.max(22, Math.floor(count / frondCount));
        for (let f = 0; f < frondCount; f++) {
          const azim = (f / frondCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
          const elev = 0.28 + (f % 2) * 0.24 + Math.random() * 0.14;
          const dirX = Math.cos(azim) * Math.cos(elev);
          const dirY = Math.sin(elev);
          const dirZ = Math.sin(azim) * Math.cos(elev);

          for (let j = 0; j < sparksPerFrond; j++) {
            const frac = 0.28 + (j / sparksPerFrond) * 0.85;
            const isTip = j >= sparksPerFrond - 4;
            const spd = speedBase * 1.18 * frac;
            this.spawnSpark(
              shell.x,
              shell.y,
              shell.z,
              dirX * spd + (Math.random() - 0.5) * 1.8,
              dirY * spd + (Math.random() - 0.5) * 1.8,
              dirZ * spd + (Math.random() - 0.5) * 1.8,
              Math.max(3.8, dur) * (0.84 + frac * 0.22),
              0.17,
              1.26,
              isTip ? 0.96 : 0.76,
              0.28,
              isTip ? secondarySalt : chemicalId,
              isTip && item.hasStrobe ? FLAG_STROBE : FLAG_GLITTER,
              isTip && item.hasCrackle ? 2 : 0,
              { secondarySaltId: secondarySalt },
            );
          }
        }
        if (item.hasCrackle) this.audio.playCrackleCluster(dur * 0.52, 34, ac.pan, ac.dist, 1.0);
        break;
      }

      case 'ghost_shell': {
        // Outer wave-sweep color transition traveling smoothly from left (-X) to right (+X) across the sphere!
        for (let i = 0; i < count; i++) {
          const y = 1 - (i / Math.max(1, count - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const dirX = Math.cos(theta) * rad;
          const dirY = y;
          const dirZ = Math.sin(theta) * rad;
          // Wave sweeps cleanly from left side (-1) to right side (+1) over ageNorm 0.16..0.76
          const waveU = (dirX + 1) * 0.5;
          const waveStart = 0.14 + waveU * 0.44;
          const waveEnd = Math.min(0.88, waveStart + 0.18);
          const spd = speedBase * (0.94 + Math.random() * 0.14);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            dirX * spd,
            dirY * spd,
            dirZ * spd,
            Math.max(4.0, dur) * (0.9 + Math.random() * 0.16),
            0.2,
            0.52,
            0.78,
            0.12,
            chemicalId,
            item.hasStrobe ? FLAG_STROBE : FLAG_GLITTER,
            0,
            {
              secondarySaltId: secondarySalt,
              colorWaveStart: waveStart,
              colorWaveEnd: waveEnd,
            },
          );
        }
        break;
      }

      case 'multi_break_cylinder': {
        // Sequential stacked vertical Italian/Maltese cylinder breaks ending in a crisp titanium report flash
        const cycle: ChemicalSaltId[] = [chemicalId, secondarySalt, 'sodium', 'copper', 'strontium'];
        const isFinalReport =
          shell.multiBreaksLeft === 0 &&
          (item.effectType === 'color_report' || item.effectType === 'beraq' || item.effectType === 'multi_break' || item.effectType === 'multi_break_5');
        const burstSalt: ChemicalSaltId = isFinalReport
          ? 'magnesium'
          : cycle[shell.multiBreaksLeft % cycle.length];
        const n =
          item.effectType === 'multi_break_5'
            ? Math.floor(count * 0.48)
            : item.effectType === 'multi_break'
              ? Math.floor(count * 0.58)
              : count;
        for (let i = 0; i < n; i++) {
          const y = 1 - (i / Math.max(1, n - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          // Crisp cylindrical band + crisp report halo
          const bandStretch = isFinalReport ? 1.18 : 0.88 + (1 - Math.abs(y)) * 0.25;
          const spd = speedBase * bandStretch * (0.86 + Math.random() * 0.22);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd * (isFinalReport ? 1.0 : 0.78),
            Math.sin(theta) * rad * spd,
            isFinalReport ? 0.72 + Math.random() * 0.28 : dur * (0.58 + Math.random() * 0.2),
            0.2,
            0.72,
            isFinalReport ? 1.08 : 0.72,
            isFinalReport ? 0.1 : 0.15,
            burstSalt,
            isFinalReport || item.hasStrobe ? FLAG_STROBE : FLAG_GLITTER,
          );
        }
        if (item.effectType === 'beraq' || isFinalReport) {
          this.audio.playCrackleCluster(0.2, 34, ac.pan, ac.dist, 0.75);
        }
        break;
      }

      case 'farfalle_tourbillion': {
        // Twisting paired counter-rotating twin-wing corkscrews & swirling vortex ribbons
        const pairCount = Math.floor(count / 2);
        for (let i = 0; i < pairCount; i++) {
          const phi = Math.acos(1 - 2 * ((i + 0.5) / Math.max(1, pairCount)));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.62 + Math.random() * 0.42);
          const vx = Math.sin(phi) * Math.cos(theta) * spd;
          const vy = Math.cos(phi) * spd;
          const vz = Math.sin(phi) * Math.sin(theta) * spd;
          for (let wing = 0; wing < 2; wing++) {
            const dir: 1 | -1 = wing === 0 ? 1 : -1;
            this.spawnSpark(
              shell.x,
              shell.y,
              shell.z,
              vx + dir * 2.4,
              vy,
              vz - dir * 2.4,
              dur * (0.76 + Math.random() * 0.26),
              0.24,
              0.52,
              0.68,
              0.18,
              wing === 0 ? chemicalId : secondarySalt,
              FLAG_GLITTER,
              3,
              { spinDir: dir },
            );
          }
        }
        this.audio.playCrackleCluster(0.32, 32, ac.pan, ac.dist, 0.95);
        break;
      }

      case 'dragon_eggs': {
        // Stars fly outward cleanly then shatter into dense micro-pop crackle clusters on decay
        for (let i = 0; i < count; i++) {
          const y = 1 - (i / Math.max(1, count - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.72 + Math.random() * 0.36);
          const triggersEgg = i % 2 === 0;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd,
            dur * (0.62 + Math.random() * 0.24),
            0.18,
            0.94,
            0.62,
            0.17,
            i % 4 === 0 ? secondarySalt : chemicalId,
            FLAG_GLITTER,
            triggersEgg ? 2 : 0,
            { secondarySaltId: secondarySalt },
          );
        }
        this.audio.playCrackleCluster(dur * 0.34, 68, ac.pan, ac.dist, 1.55);
        break;
      }

      case 'bees_hummers': {
        // Erratic buzzing swirling swarm of darting corkscrew hummers / spinning crows / swimming fish
        for (let i = 0; i < count; i++) {
          const phi = Math.acos(1 - 2 * Math.random());
          const theta = Math.random() * Math.PI * 2;
          const spd = speedBase * (0.58 + Math.random() * 0.56);
          const isFish = item.effectType === 'swimming_fish';
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.sin(phi) * Math.cos(theta) * spd,
            Math.cos(phi) * spd * 0.65 + 4,
            Math.sin(phi) * Math.sin(theta) * spd,
            dur * (0.74 + Math.random() * 0.34),
            0.34,
            0.3,
            0.66,
            0.19,
            i % 3 === 0 ? secondarySalt : chemicalId,
            FLAG_GLITTER,
            isFish ? 4 : 6,
            { spinDir: i % 2 === 0 ? 1 : -1 },
          );
        }
        this.audio.playLiftHiss(1.1, true, ac.pan, ac.dist);
        if (item.hasCrackle) this.audio.playCrackleCluster(0.55, 36, ac.pan, ac.dist, 1.0);
        break;
      }

      case 'katamono_heart': {
        for (let i = 0; i < count; i++) {
          const t = (i / count) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
          const scale = speedBase * 0.068 * (0.95 + Math.random() * 0.08);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            hx * scale,
            hy * scale,
            (Math.random() - 0.5) * 3.0,
            dur * (0.9 + Math.random() * 0.14),
            0.22,
            0.38,
            0.74,
            0.08,
            chemicalId,
            FLAG_NORMAL,
          );
        }
        break;
      }

      case 'katamono_diamond': {
        // Faceted 4-point diamond outline + bright inner sparkle cross facing the promenade
        const outlineN = Math.floor(count * 0.72);
        const facetN = count - outlineN;
        const verts = [
          [0, 1.18],
          [0.86, 0],
          [0, -1.18],
          [-0.86, 0],
        ];
        for (let i = 0; i < outlineN; i++) {
          const segF = (i / outlineN) * 4;
          const seg = Math.floor(segF) % 4;
          const frac = segF - Math.floor(segF);
          const v0 = verts[seg];
          const v1 = verts[(seg + 1) % 4];
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            THREE.MathUtils.lerp(v0[0], v1[0], frac) * speedBase,
            THREE.MathUtils.lerp(v0[1], v1[1], frac) * speedBase,
            (Math.random() - 0.5) * 2.4,
            dur * (0.9 + Math.random() * 0.14),
            0.22,
            0.38,
            0.76,
            0.09,
            chemicalId,
            FLAG_GLITTER,
          );
        }
        for (let i = 0; i < facetN; i++) {
          const u = ((i % Math.max(1, Math.floor(facetN / 2))) / Math.max(1, Math.floor(facetN / 2) - 1)) * 2 - 1;
          const isHoriz = i < facetN / 2;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            isHoriz ? u * speedBase * 0.82 : 0,
            isHoriz ? 0 : u * speedBase * 1.05,
            (Math.random() - 0.5) * 2.0,
            dur * 0.88,
            0.22,
            0.38,
            0.72,
            0.075,
            secondarySalt,
            FLAG_STROBE,
          );
        }
        break;
      }

      case 'katamono_bowtie': {
        // Twin symmetrical triangular ribbon wings + glowing central knot
        const wingN = Math.floor(count * 0.84);
        const knotN = count - wingN;
        const leftTri = [
          [0, 0],
          [-1.08, 0.72],
          [-1.08, -0.72],
        ];
        const rightTri = [
          [0, 0],
          [1.08, 0.72],
          [1.08, -0.72],
        ];
        for (let i = 0; i < wingN; i++) {
          const tri = i % 2 === 0 ? leftTri : rightTri;
          const idx = Math.floor(i / 2);
          const halfN = Math.max(1, Math.floor(wingN / 2));
          const segF = (idx / halfN) * 3;
          const seg = Math.floor(segF) % 3;
          const frac = segF - Math.floor(segF);
          const v0 = tri[seg];
          const v1 = tri[(seg + 1) % 3];
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            THREE.MathUtils.lerp(v0[0], v1[0], frac) * speedBase,
            THREE.MathUtils.lerp(v0[1], v1[1], frac) * speedBase,
            (Math.random() - 0.5) * 2.6,
            dur * (0.9 + Math.random() * 0.14),
            0.22,
            0.38,
            0.74,
            0.085,
            chemicalId,
            FLAG_GLITTER,
          );
        }
        for (let i = 0; i < knotN; i++) {
          const a = (i / Math.max(1, knotN)) * Math.PI * 2;
          const r = speedBase * 0.2;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(a) * r,
            Math.sin(a) * r,
            0,
            dur * 0.92,
            0.22,
            0.38,
            0.84,
            0.07,
            secondarySalt,
            FLAG_STROBE,
          );
        }
        break;
      }

      case 'katamono_smiley': {
        const ringN = Math.floor(count * 0.62);
        const smileN = Math.floor(count * 0.22);
        const eyeN = Math.floor((count - ringN - smileN) / 2);
        for (let i = 0; i < ringN; i++) {
          const a = (i / ringN) * Math.PI * 2;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(a) * speedBase,
            Math.sin(a) * speedBase,
            (Math.random() - 0.5) * 2.5,
            dur,
            0.22,
            0.38,
            0.7,
            0.075,
            chemicalId,
            FLAG_NORMAL,
          );
        }
        for (let i = 0; i < smileN; i++) {
          const a = -Math.PI * 0.8 + (i / Math.max(1, smileN - 1)) * (Math.PI * 0.6);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(a) * speedBase * 0.58,
            Math.sin(a) * speedBase * 0.58 - speedBase * 0.05,
            0,
            dur,
            0.22,
            0.38,
            0.74,
            0.07,
            'strontium',
            FLAG_NORMAL,
          );
        }
        [-0.36, 0.36].forEach((ex) => {
          for (let i = 0; i < eyeN; i++) {
            const a = (i / Math.max(1, eyeN)) * Math.PI * 2;
            this.spawnSpark(
              shell.x,
              shell.y,
              shell.z,
              ex * speedBase + Math.cos(a) * speedBase * 0.1,
              0.32 * speedBase + Math.sin(a) * speedBase * 0.1,
              0,
              dur,
              0.22,
              0.38,
              0.8,
              0.06,
              'magnesium',
              FLAG_STROBE,
            );
          }
        });
        break;
      }

      case 'katamono_spiral': {
        for (let i = 0; i < count; i++) {
          const arm = i % 2;
          const frac = i / count;
          const angle = frac * Math.PI * 4.5 + arm * Math.PI;
          const r = speedBase * (0.18 + frac * 1.02);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(angle) * r,
            Math.sin(angle) * r,
            (Math.random() - 0.5) * 4.5,
            dur * (0.88 + Math.random() * 0.2),
            0.2,
            0.46,
            0.68,
            0.14,
            arm === 0 ? chemicalId : secondarySalt,
            FLAG_GLITTER,
          );
        }
        break;
      }

      case 'katamono_butterfly': {
        for (let i = 0; i < count; i++) {
          const t = (i / count) * Math.PI * 2;
          const r = Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t) - Math.pow(Math.sin(t / 12), 5);
          const scale = speedBase * 0.34;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.sin(t) * r * scale,
            Math.cos(t) * r * scale,
            (Math.random() - 0.5) * 3.8,
            dur * (0.88 + Math.random() * 0.18),
            0.2,
            0.4,
            0.7,
            0.1,
            i % 3 === 0 ? secondarySalt : chemicalId,
            FLAG_GLITTER,
          );
        }
        break;
      }

      case 'katamono_double_ring': {
        const half = Math.floor(count / 2);
        for (let i = 0; i < half; i++) {
          const a = (i / half) * Math.PI * 2;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(a) * speedBase,
            Math.sin(a) * speedBase * 0.82,
            Math.sin(a) * speedBase * 0.56,
            dur,
            0.2,
            0.5,
            0.7,
            0.1,
            chemicalId,
            FLAG_GLITTER,
          );
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(a) * speedBase * 0.56,
            Math.sin(a) * speedBase * 0.82,
            Math.cos(a) * speedBase,
            dur,
            0.2,
            0.5,
            0.7,
            0.1,
            secondarySalt,
            FLAG_GLITTER,
          );
        }
        break;
      }

      case 'katamono_crown': {
        const baseN = Math.floor(count * 0.35);
        const peakN = count - baseN;
        for (let i = 0; i < baseN; i++) {
          const u = (i / Math.max(1, baseN - 1)) * 2 - 1;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            u * speedBase * 0.85,
            -speedBase * 0.38,
            (Math.random() - 0.5) * 3.5,
            dur,
            0.2,
            0.44,
            0.72,
            0.11,
            chemicalId,
            FLAG_GLITTER,
          );
        }
        for (let i = 0; i < peakN; i++) {
          const u = (i / Math.max(1, peakN - 1)) * 2 - 1;
          const wave = Math.abs(Math.sin((u + 1) * Math.PI * 1.5));
          const isJewel = wave > 0.93;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            u * speedBase * (0.85 + wave * 0.18),
            -speedBase * 0.35 + wave * speedBase * 0.95,
            (Math.random() - 0.5) * 3.5,
            dur,
            0.2,
            0.44,
            isJewel ? 0.96 : 0.68,
            0.12,
            isJewel ? 'strontium' : chemicalId,
            isJewel ? FLAG_STROBE : FLAG_GLITTER,
          );
        }
        break;
      }

      case 'katamono_saturn': {
        const coreCount = Math.floor(count * 0.45);
        const ringSalt: ChemicalSaltId = chemicalId === 'sodium' ? 'titanium' : 'sodium';
        for (let i = 0; i < coreCount; i++) {
          const y = 1 - (i / Math.max(1, coreCount - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * 0.52;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd,
            dur * 0.85,
            0.22,
            0.55,
            0.64,
            0.075,
            chemicalId,
            FLAG_NORMAL,
          );
        }
        const ringCount = count - coreCount;
        const tiltX = 0.45;
        const tiltZ = 0.28;
        for (let i = 0; i < ringCount; i++) {
          const a = (i / ringCount) * Math.PI * 2;
          const rx = Math.cos(a) * speedBase * 1.15;
          const rz = Math.sin(a) * speedBase * 1.15;
          const y1 = -rz * Math.sin(tiltX);
          const z1 = rz * Math.cos(tiltX);
          const x2 = rx * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
          const y2 = rx * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            x2,
            y2,
            z1,
            dur * (0.9 + Math.random() * 0.14),
            0.2,
            0.5,
            0.66,
            0.1,
            ringSalt,
            FLAG_GLITTER,
          );
        }
        break;
      }

      case 'katamono_star': {
        const points = 5;
        for (let i = 0; i < count; i++) {
          const segF = (i / count) * points * 2;
          const seg = Math.floor(segF);
          const frac = segF - seg;
          const a0 = (seg / (points * 2)) * Math.PI * 2 + Math.PI / 2;
          const a1 = ((seg + 1) / (points * 2)) * Math.PI * 2 + Math.PI / 2;
          const r0 = seg % 2 === 0 ? speedBase * 1.06 : speedBase * 0.44;
          const r1 = (seg + 1) % 2 === 0 ? speedBase * 1.06 : speedBase * 0.44;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            THREE.MathUtils.lerp(Math.cos(a0) * r0, Math.cos(a1) * r1, frac),
            THREE.MathUtils.lerp(Math.sin(a0) * r0, Math.sin(a1) * r1, frac),
            (Math.random() - 0.5) * 3.0,
            dur * (0.88 + Math.random() * 0.14),
            0.22,
            0.4,
            0.7,
            0.09,
            chemicalId,
            FLAG_GLITTER,
          );
        }
        break;
      }

      case 'water_skimmer': {
        const burstY = Math.max(1.6, shell.y);
        for (let i = 0; i < count; i++) {
          const y = Math.abs(1 - (i / Math.max(1, count - 1)) * 2);
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.78 + Math.random() * 0.3);
          this.spawnSpark(
            shell.x,
            burstY,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd * 0.85 + 4,
            Math.sin(theta) * rad * spd,
            dur * (0.82 + Math.random() * 0.26),
            0.22,
            0.9,
            0.74,
            0.15,
            i % 4 === 0 ? 'titanium' : chemicalId,
            FLAG_GLITTER,
          );
        }
        break;
      }

      case 'chrysanthemum': {
        for (let i = 0; i < count; i++) {
          const y = 1 - (i / Math.max(1, count - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.88 + Math.random() * 0.22);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd,
            dur * (0.86 + Math.random() * 0.24),
            0.18,
            0.78,
            0.66,
            0.19,
            chemicalId,
            item.hasStrobe ? FLAG_STROBE : FLAG_GLITTER,
            item.hasCrackle && i % 4 === 0 ? 2 : 0,
          );
        }
        for (let i = 0; i < Math.floor(count * 0.34); i++) {
          const y = 1 - (i / Math.max(1, count * 0.34 - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i * 1.3;
          const spd = speedBase * 0.45;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd,
            dur * 0.65,
            0.22,
            0.65,
            0.58,
            0.1,
            secondarySalt,
            FLAG_NORMAL,
          );
        }
        if (item.hasCrackle) this.audio.playCrackleCluster(dur * 0.4, 40, ac.pan, ac.dist, 1.2);
        break;
      }

      case 'philippine_sunburst': {
        // Iconic 8-ray golden sun: luminous core + 8 razor-symmetric spear rays with crisp silver-white tips
        const coreCount = 46;
        for (let i = 0; i < coreCount; i++) {
          const y = 1 - (i / Math.max(1, coreCount - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.20 + Math.random() * 0.10);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd * 0.45,
            dur * (0.86 + Math.random() * 0.16),
            0.26,
            0.28,
            1.02,
            0.12,
            'sodium',
            FLAG_GLITTER,
            0,
            { overrideHex: PH_SUN_GOLD, overrideIgnitionHex: '#FFFCE6', overrideEmberHex: '#9C5A05' },
          );
        }
        // Bright inner sun disc ring
        const discRing = 64;
        for (let i = 0; i < discRing; i++) {
          const ang = (i / discRing) * Math.PI * 2;
          const spd = speedBase * (0.34 + (i % 2) * 0.04);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            (Math.random() - 0.5) * 3.0,
            dur * 0.92,
            0.22,
            0.30,
            0.88,
            0.12,
            'sodium',
            FLAG_NORMAL,
            0,
            { overrideHex: PH_SUN_GOLD, overrideIgnitionHex: '#FFFFFF', overrideEmberHex: '#B06208' },
          );
        }
        // 8 distinct symmetric golden-amber spear rays fanning outward cleanly (32 stars/ray)
        const rays = 8;
        const starsPerRay = 38;
        for (let r = 0; r < rays; r++) {
          const baseAng = (r / rays) * Math.PI * 2;
          for (let sIdx = 0; sIdx < starsPerRay; sIdx++) {
            const frac = sIdx / (starsPerRay - 1); // 0 = base, 1 = sharp tip
            const flank = sIdx % 3 === 0 ? 0 : sIdx % 3 === 1 ? -1 : 1;
            const spreadWidth = (1 - Math.abs(frac - 0.38)) * 0.085;
            const ang = baseAng + flank * spreadWidth * (frac > 0.72 ? 0.35 : 1.0);
            const spd = speedBase * (0.38 + frac * 0.84);
            const isTip = frac >= 0.84;
            this.spawnSpark(
              shell.x,
              shell.y,
              shell.z,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd,
              flank * 1.4 + (Math.random() - 0.5) * 2.2,
              dur * (isTip ? 0.96 : 0.88 + frac * 0.14),
              isTip ? 0.18 : 0.21,
              0.24,
              isTip ? 0.96 : 0.78 + (1 - frac) * 0.18,
              isTip ? 0.14 : 0.22,
              isTip ? 'titanium' : 'sodium',
              isTip ? FLAG_GLITTER : FLAG_NORMAL,
              0,
              isTip
                ? { overrideHex: '#FFFFFF', overrideIgnitionHex: '#FFFFFF', overrideEmberHex: '#D8E3F2' }
                : { overrideHex: frac < 0.45 ? PH_SUN_GOLD : '#FFAE14', overrideIgnitionHex: '#FFF8CE', overrideEmberHex: '#944704' },
            );
          }
        }
        break;
      }

      case 'three_stars_katamono': {
        // Tatlong Bituin — Luzon (left), Visayas (center-high), Mindanao (right)
        const starOffsets: Array<[number, number]> = [
          [-50, -6],
          [0, 22],
          [50, -6],
        ];
        const pts = 5;
        const perStar = Math.max(96, Math.floor(count / 3));
        const starRadius = speedBase * 0.44;
        for (const [ox, oy] of starOffsets) {
          for (let i = 0; i < perStar; i++) {
            const isCore = i < 16;
            if (isCore) {
              const ang = (i / 16) * Math.PI * 2;
              const spd = starRadius * (0.28 + Math.random() * 0.16);
              this.spawnSpark(
                shell.x + ox,
                shell.y + oy,
                shell.z,
                Math.cos(ang) * spd,
                Math.sin(ang) * spd,
                (Math.random() - 0.5) * 1.8,
                dur * 0.92,
                0.24,
                0.28,
                0.76,
                0.08,
                'titanium',
                FLAG_GLITTER,
                0,
                { overrideHex: '#FFF9D6', overrideIgnitionHex: '#FFFFFF', overrideEmberHex: '#B88718' },
              );
              continue;
            }
            const segF = ((i - 16) / (perStar - 16)) * pts * 2;
            const seg = Math.floor(segF);
            const frac = segF - seg;
            const a0 = (seg / (pts * 2)) * Math.PI * 2 + Math.PI / 2;
            const a1 = ((seg + 1) / (pts * 2)) * Math.PI * 2 + Math.PI / 2;
            const r0 = seg % 2 === 0 ? starRadius * 1.06 : starRadius * 0.42;
            const r1 = (seg + 1) % 2 === 0 ? starRadius * 1.06 : starRadius * 0.42;
            this.spawnSpark(
              shell.x + ox,
              shell.y + oy,
              shell.z,
              THREE.MathUtils.lerp(Math.cos(a0) * r0, Math.cos(a1) * r1, frac),
              THREE.MathUtils.lerp(Math.sin(a0) * r0, Math.sin(a1) * r1, frac),
              (Math.random() - 0.5) * 2.0,
              dur * (0.9 + Math.random() * 0.12),
              0.24,
              0.26,
              0.84,
              0.10,
              'sodium',
              i % 5 === 0 ? FLAG_GLITTER : FLAG_NORMAL,
              0,
              { overrideHex: PH_SUN_GOLD, overrideIgnitionHex: '#FFFBE6', overrideEmberHex: '#9C5B08' },
            );
          }
        }
        break;
      }

      case 'archipelago_wave': {
        // Low rolling emerald, ocean turquoise, and pure pearl-white crackling comet wave curtain
        const bands: Array<{ hex: string; salt: ChemicalSaltId; lift: number; spread: number }> = [
          { hex: PH_TURQUOISE, salt: 'copper', lift: 0.42, spread: 1.18 },
          { hex: PH_EMERALD, salt: 'barium', lift: 0.62, spread: 1.05 },
          { hex: PH_PEARL_WHITE, salt: 'titanium', lift: 0.80, spread: 0.92 },
        ];
        for (let i = 0; i < count; i++) {
          const band = bands[i % bands.length];
          const u = ((i / Math.max(1, count - 1)) - 0.5) * 2.0; // -1..1 across bay
          const wave = Math.sin(u * Math.PI * 2.2) * 0.18;
          const spd = speedBase * (0.68 + Math.random() * 0.28) * band.spread;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            u * spd * 1.15,
            (band.lift + wave) * spd * 0.72,
            (Math.random() - 0.5) * 14,
            dur * (0.82 + Math.random() * 0.24),
            0.22,
            0.62,
            i % 4 === 0 ? 0.82 : 0.70,
            0.24,
            band.salt,
            i % 3 === 0 ? FLAG_GLITTER : FLAG_NORMAL,
            0,
            { overrideHex: band.hex, overrideIgnitionHex: '#F4FFFF', overrideEmberHex: band.salt === 'copper' ? '#10495C' : band.salt === 'barium' ? '#0C4F32' : '#7C858E' },
          );
        }
        this.audio.playCrackleCluster(dur * 0.36, 26, ac.pan, ac.dist, 0.85);
        break;
      }

      case 'sampaguita_waterfall': {
        // Delicate slow-falling pure white pearl-strobe willow petals drifting gracefully downward
        const willowDur = Math.max(4.4, Math.min(5.8, dur));
        for (let i = 0; i < count; i++) {
          const y = 1 - (i / Math.max(1, count - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.58 + Math.random() * 0.38);
          const isBlossomTip = i % 3 === 0;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd * 0.72 + 4.5,
            Math.sin(theta) * rad * spd,
            willowDur * (0.86 + Math.random() * 0.22),
            0.34,
            0.78,
            isBlossomTip ? 0.80 : 0.64,
            0.28,
            isBlossomTip ? 'magnesium' : 'titanium',
            isBlossomTip ? FLAG_STROBE : FLAG_GLITTER,
            0,
            { overrideHex: isBlossomTip ? PH_PEARL_WHITE : '#F7EFE0', overrideIgnitionHex: '#FFFFFF', overrideEmberHex: '#9C9688' },
          );
        }
        break;
      }

      case 'parol_kaleidoscope': {
        // Concentric Pampanga Parol lantern burst: inner gold star + middle blue/crimson 8-petal ring + outer pearl halo
        const starN = Math.floor(count * 0.28);
        const petalN = Math.floor(count * 0.42);
        const haloN = Math.max(48, count - starN - petalN);
        const pts = 5;
        // Inner 5-point Sun Gold star
        for (let i = 0; i < starN; i++) {
          const segF = (i / Math.max(1, starN)) * pts * 2;
          const seg = Math.floor(segF);
          const frac = segF - seg;
          const a0 = (seg / (pts * 2)) * Math.PI * 2 + Math.PI / 2;
          const a1 = ((seg + 1) / (pts * 2)) * Math.PI * 2 + Math.PI / 2;
          const r0 = seg % 2 === 0 ? speedBase * 0.56 : speedBase * 0.24;
          const r1 = (seg + 1) % 2 === 0 ? speedBase * 0.56 : speedBase * 0.24;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            THREE.MathUtils.lerp(Math.cos(a0) * r0, Math.cos(a1) * r1, frac),
            THREE.MathUtils.lerp(Math.sin(a0) * r0, Math.sin(a1) * r1, frac),
            (Math.random() - 0.5) * 2.2,
            dur * 0.94,
            0.22,
            0.34,
            0.82,
            0.12,
            'sodium',
            FLAG_GLITTER,
            0,
            { overrideHex: PH_SUN_GOLD, overrideIgnitionHex: '#FFFCE6', overrideEmberHex: '#9C5B05' },
          );
        }
        // Middle 8-petal Royal Blue & Scarlet Crimson ring
        for (let i = 0; i < petalN; i++) {
          const ang = (i / petalN) * Math.PI * 2;
          const petalMod = 0.64 + 0.26 * Math.abs(Math.sin(ang * 4));
          const spd = speedBase * petalMod;
          const isBlue = Math.floor((ang / (Math.PI * 2)) * 8) % 2 === 0;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            Math.sin(ang * 4) * 3.5,
            dur * (0.90 + Math.random() * 0.14),
            0.20,
            0.38,
            0.86,
            0.14,
            isBlue ? 'copper' : 'strontium',
            FLAG_NORMAL,
            0,
            isBlue
              ? { overrideHex: PH_ROYAL_BLUE, overrideIgnitionHex: '#DCEBFF', overrideEmberHex: '#0B1C54' }
              : { overrideHex: PH_SCARLET_RED, overrideIgnitionHex: '#FFE9EC', overrideEmberHex: '#5C0A12' },
          );
        }
        // Outer pure pearl-white sparkling halo
        for (let i = 0; i < haloN; i++) {
          const ang = (i / haloN) * Math.PI * 2;
          const spd = speedBase * 1.14;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            (Math.random() - 0.5) * 4.5,
            dur * 0.98,
            0.18,
            0.36,
            0.76,
            0.12,
            'magnesium',
            FLAG_STROBE,
            0,
            { overrideHex: PH_PEARL_WHITE, overrideIgnitionHex: '#FFFFFF', overrideEmberHex: '#9DA5B0' },
          );
        }
        break;
      }

      case 'moonlight_crescent': {
        // Luminous silver crescent moon arc with tapered outer horn tips and cool pearl shimmer
        const outerArcN = Math.floor(count * 0.56);
        const innerArcN = Math.floor(count * 0.34);
        const mistN = Math.max(24, count - outerArcN - innerArcN);
        const arcStart = -Math.PI * 0.62;
        const arcEnd = Math.PI * 0.62;
        const tilt = -0.35; // gentle romantic tilted crescent
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);

        const pushRot = (lx: number, ly: number, zSpread: number, hex: string, size: number, flag: number, lifeMul: number) => {
          const rx = lx * cosT - ly * sinT;
          const ry = lx * sinT + ly * cosT;
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            rx,
            ry,
            (Math.random() - 0.5) * zSpread,
            dur * lifeMul,
            0.24,
            0.24,
            size,
            0.12,
            'titanium',
            flag,
            0,
            { overrideHex: hex, overrideIgnitionHex: '#FFFFFF', overrideEmberHex: '#7A8BA6' },
          );
        };

        // Crisp outer bright silver rim
        for (let i = 0; i < outerArcN; i++) {
          const t = i / Math.max(1, outerArcN - 1);
          const ang = THREE.MathUtils.lerp(arcStart, arcEnd, t);
          const r = speedBase * 0.92;
          const isTip = t < 0.08 || t > 0.92;
          pushRot(Math.cos(ang) * r, Math.sin(ang) * r, 2.2, isTip ? '#FFFFFF' : '#EEF6FF', isTip ? 0.92 : 0.80, FLAG_GLITTER, 0.94 + Math.random() * 0.08);
        }
        // Offset inner curve creating the unmistakable thick crescent belly tapering cleanly to both horns
        for (let i = 0; i < innerArcN; i++) {
          const t = i / Math.max(1, innerArcN - 1);
          const ang = THREE.MathUtils.lerp(arcStart, arcEnd, t);
          const belly = Math.sin(t * Math.PI);
          const r = speedBase * (0.92 - belly * 0.34);
          pushRot(Math.cos(ang) * r, Math.sin(ang) * r, 2.0, '#D4E9FF', 0.72, FLAG_NORMAL, 0.90 + Math.random() * 0.08);
        }
        // Delicate moonlit silver dust shimmering across the inner face
        for (let i = 0; i < mistN; i++) {
          const t = Math.random();
          const ang = THREE.MathUtils.lerp(arcStart + 0.16, arcEnd - 0.16, t);
          const belly = Math.sin(t * Math.PI);
          const r = speedBase * (0.92 - Math.random() * belly * 0.32);
          pushRot(Math.cos(ang) * r, Math.sin(ang) * r, 4.0, '#FFFFFF', 0.56, FLAG_STROBE, 0.96 + Math.random() * 0.14);
        }
        break;
      }

      case 'bahaghari_arch': {
        // 7 crisply separated curved rainbow comet bands sweeping cleanly overhead (zero muddy overlap)
        const rainbowBands: Array<{ hex: string; salt: ChemicalSaltId; radiusMul: number; ember: string }> = [
          { hex: '#8B2CFF', salt: 'potassium', radiusMul: 0.56, ember: '#3B0F6E' }, // violet
          { hex: PH_ROYAL_BLUE, salt: 'copper', radiusMul: 0.67, ember: '#0B1C54' }, // royal blue
          { hex: PH_TURQUOISE, salt: 'copper', radiusMul: 0.78, ember: '#0D4B5E' }, // cyan
          { hex: PH_EMERALD, salt: 'barium', radiusMul: 0.89, ember: '#0C4F32' }, // emerald
          { hex: PH_SUN_GOLD, salt: 'sodium', radiusMul: 1.00, ember: '#8C5205' }, // gold
          { hex: '#FF7A14', salt: 'sodium', radiusMul: 1.11, ember: '#7A3005' }, // orange
          { hex: PH_SCARLET_RED, salt: 'strontium', radiusMul: 1.22, ember: '#5C0A12' }, // crimson
        ];
        const starsPerBand = Math.max(44, Math.floor(count / rainbowBands.length));
        const aStart = Math.PI * 0.08;
        const aEnd = Math.PI * 0.92;
        for (let bIdx = 0; bIdx < rainbowBands.length; bIdx++) {
          const band = rainbowBands[bIdx];
          for (let i = 0; i < starsPerBand; i++) {
            const frac = i / Math.max(1, starsPerBand - 1);
            const ang = THREE.MathUtils.lerp(aStart, aEnd, frac);
            const r = speedBase * band.radiusMul;
            const isComet = i % 5 === 0;
            this.spawnSpark(
              shell.x,
              shell.y - speedBase * 0.25,
              shell.z,
              Math.cos(ang) * r * 1.18,
              Math.sin(ang) * r * 0.88,
              (Math.random() - 0.5) * 2.2,
              dur * (0.88 + Math.random() * 0.14),
              0.22,
              0.34,
              isComet ? 0.90 : 0.72,
              isComet ? 0.24 : 0.14,
              band.salt,
              isComet ? FLAG_GLITTER : FLAG_NORMAL,
              0,
              { overrideHex: band.hex, overrideIgnitionHex: '#FFFFFF', overrideEmberHex: band.ember },
            );
          }
        }
        break;
      }

      case 'pearl_of_the_orient': {
        // Huge iridescent silver-white Ghost Shell parting into upper/lower valves revealing a glowing warm golden pearl core
        const pearlCoreN = Math.floor(count * 0.36);
        const valveN = Math.floor((count - pearlCoreN) * 0.5);
        // Inner warm golden pearl ("perlas") slowly blinking and lingering dead-center
        for (let i = 0; i < pearlCoreN; i++) {
          const y = 1 - (i / Math.max(1, pearlCoreN - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.20 + Math.random() * 0.16);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd * 0.65,
            dur * (0.98 + Math.random() * 0.18),
            0.34,
            0.22,
            0.96,
            0.12,
            'sodium',
            i % 2 === 0 ? FLAG_STROBE : FLAG_GLITTER,
            0,
            { overrideHex: i % 3 === 0 ? '#FFE585' : PH_SUN_GOLD, overrideIgnitionHex: '#FFFCE6', overrideEmberHex: '#9C5C08' },
          );
        }
        // Two opening iridescent silver-white shell valves curving cleanly above and below the pearl
        for (let valve = 0; valve < 2; valve++) {
          const dirY = valve === 0 ? 1 : -1;
          for (let i = 0; i < valveN; i++) {
            const frac = i / Math.max(1, valveN - 1);
            const ang = THREE.MathUtils.lerp(-Math.PI * 0.44, Math.PI * 0.44, frac);
            const rad = speedBase * (0.72 + (i % 3) * 0.08);
            const vx = Math.sin(ang) * rad * 1.12;
            const vy = dirY * (Math.cos(ang) * rad * 0.64 + speedBase * 0.18);
            const isRim = i % 4 === 0;
            this.spawnSpark(
              shell.x,
              shell.y,
              shell.z,
              vx,
              vy,
              (Math.random() - 0.5) * 4.0,
              dur * (0.86 + Math.random() * 0.16),
              0.24,
              dirY > 0 ? 0.32 : 0.46,
              isRim ? 0.86 : 0.68,
              0.18,
              isRim ? 'titanium' : 'magnesium',
              isRim ? FLAG_GLITTER : FLAG_NORMAL,
              0,
              {
                overrideHex: isRim ? '#D4ECFF' : PH_PEARL_WHITE,
                overrideIgnitionHex: '#FFFFFF',
                overrideEmberHex: '#8C9AB0',
                secondarySaltId: 'sodium',
                colorWaveStart: 0.46,
                colorWaveEnd: 0.88,
              },
            );
          }
        }
        break;
      }

      case 'fiesta_bandera_streamers': {
        // High-velocity crisscrossing diagonal comet ribbons: Royal Blue (L->R), Scarlet Crimson (R->L), Sun Gold (Center Up)
        const perRibbon = Math.max(60, Math.floor(count / 3));
        // 1. Royal Blue sweeping diagonally up-right from left side
        for (let i = 0; i < perRibbon; i++) {
          const lane = (i % 3) - 1;
          const step = i / perRibbon;
          const spd = speedBase * (0.48 + step * 0.92);
          const ang = 0.72 + lane * 0.065; // ~41° diagonal right-upward
          this.spawnSpark(
            shell.x - 16,
            shell.y - 10,
            shell.z,
            Math.sin(ang) * spd,
            Math.cos(ang) * spd,
            (Math.random() - 0.5) * 3.0,
            dur * (0.76 + step * 0.24),
            0.20,
            0.40,
            step > 0.8 ? 0.96 : 0.72,
            0.30,
            'copper',
            step > 0.82 ? FLAG_COMET : FLAG_GLITTER,
            0,
            { overrideHex: PH_ROYAL_BLUE, overrideIgnitionHex: '#DCEBFF', overrideEmberHex: '#0B1C54' },
          );
        }
        // 2. Scarlet Crimson sweeping diagonally up-left from right side
        for (let i = 0; i < perRibbon; i++) {
          const lane = (i % 3) - 1;
          const step = i / perRibbon;
          const spd = speedBase * (0.48 + step * 0.92);
          const ang = -0.72 + lane * 0.065; // ~-41° diagonal left-upward
          this.spawnSpark(
            shell.x + 16,
            shell.y - 10,
            shell.z,
            Math.sin(ang) * spd,
            Math.cos(ang) * spd,
            (Math.random() - 0.5) * 3.0,
            dur * (0.76 + step * 0.24),
            0.20,
            0.40,
            step > 0.8 ? 0.96 : 0.72,
            0.30,
            'strontium',
            step > 0.82 ? FLAG_COMET : FLAG_GLITTER,
            0,
            { overrideHex: PH_SCARLET_RED, overrideIgnitionHex: '#FFE9EC', overrideEmberHex: '#5C0A12' },
          );
        }
        // 3. Sun Gold soaring straight upward dead-center
        for (let i = 0; i < perRibbon; i++) {
          const lane = (i % 3) - 1;
          const step = i / perRibbon;
          const spd = speedBase * (0.56 + step * 0.98);
          const ang = lane * 0.055;
          this.spawnSpark(
            shell.x,
            shell.y - 12,
            shell.z,
            Math.sin(ang) * spd,
            Math.cos(ang) * spd,
            (Math.random() - 0.5) * 2.5,
            dur * (0.80 + step * 0.26),
            0.21,
            0.36,
            step > 0.8 ? 1.02 : 0.76,
            0.32,
            'sodium',
            step > 0.82 ? FLAG_COMET : FLAG_GLITTER,
            0,
            { overrideHex: PH_SUN_GOLD, overrideIgnitionHex: '#FFFCE6', overrideEmberHex: '#9C5C08' },
          );
        }
        break;
      }

      case 'perlas_strobe_curtain': {
        // Dense horizontal wall of ultra-bright slow-falling magnesium white blinking strobe stars
        const curtainDur = Math.max(4.8, Math.min(6.2, dur));
        for (let i = 0; i < count; i++) {
          const u = ((i / Math.max(1, count - 1)) - 0.5) * 2.0; // wide horizontal fan
          const v = (Math.random() - 0.35) * 1.1;
          const vx = u * speedBase * (0.88 + Math.random() * 0.28);
          const vy = v * speedBase * 0.42 + 6.5;
          const vz = (Math.random() - 0.5) * 18;
          this.spawnSpark(
            shell.x + u * 8,
            shell.y,
            shell.z,
            vx,
            vy,
            vz,
            curtainDur * (0.82 + Math.random() * 0.24),
            0.38,
            0.62,
            i % 3 === 0 ? 0.94 : 0.74,
            0.16,
            'magnesium',
            FLAG_STROBE,
            0,
            { overrideHex: i % 5 === 0 ? '#FFFFFF' : PH_PEARL_WHITE, overrideIgnitionHex: '#FFFFFF', overrideEmberHex: '#A6B0BD' },
          );
        }
        break;
      }

      case 'pilipinas_tricolor_text': {
        // Towering crisp vector sky-writing spelling P I L (Royal Blue) · I P I (Sun Gold) · N A S (Scarlet Crimson)
        // Each segment is [x0, y0, x1, y1] in normalized glyph coordinates (0..1 width, 0..1 height)
        const GLYPHS: Record<string, Array<[number, number, number, number]>> = {
          P: [[0, 0, 0, 1], [0, 1, 0.85, 1], [0.85, 1, 0.85, 0.52], [0.85, 0.52, 0, 0.52]],
          I: [[0.5, 0, 0.5, 1], [0.15, 1, 0.85, 1], [0.15, 0, 0.85, 0]],
          L: [[0.1, 1, 0.1, 0], [0.1, 0, 0.9, 0]],
          N: [[0, 0, 0, 1], [0, 1, 0.9, 0], [0.9, 0, 0.9, 1]],
          A: [[0, 0, 0.45, 1], [0.45, 1, 0.9, 0], [0.18, 0.36, 0.72, 0.36]],
          S: [[0.85, 0.95, 0.15, 0.95], [0.15, 0.95, 0.15, 0.52], [0.15, 0.52, 0.85, 0.52], [0.85, 0.52, 0.85, 0.05], [0.85, 0.05, 0.15, 0.05]],
        };
        const letters = ['P', 'I', 'L', 'I', 'P', 'I', 'N', 'A', 'S'];
        const glyphW = 22;
        const glyphH = 44;
        const gap = 8.5;
        const totalW = letters.length * glyphW + (letters.length - 1) * gap;
        const startX = -totalW * 0.5;
        const holdDur = Math.max(6.2, Math.min(8.2, dur));

        letters.forEach((ch, li) => {
          const segs = GLYPHS[ch];
          if (!segs) return;
          const isBlue = li < 3; // PIL
          const isGold = li >= 3 && li < 6; // IPI
          const hex = isBlue ? PH_ROYAL_BLUE : isGold ? PH_SUN_GOLD : PH_SCARLET_RED;
          const ignHex = isBlue ? '#DCEBFF' : isGold ? '#FFFCE6' : '#FFE9EC';
          const embHex = isBlue ? '#0B1C54' : isGold ? '#9C5C08' : '#5C0A12';
          const salt: ChemicalSaltId = isBlue ? 'copper' : isGold ? 'sodium' : 'strontium';
          const ox = startX + li * (glyphW + gap);

          for (const [x0, y0, x1, y1] of segs) {
            const len = Math.hypot((x1 - x0) * glyphW, (y1 - y0) * glyphH);
            const steps = Math.max(6, Math.round(len / 3.6));
            for (let s = 0; s <= steps; s++) {
              const f = steps > 0 ? s / steps : 0;
              const px = shell.x + ox + THREE.MathUtils.lerp(x0, x1, f) * glyphW;
              const py = shell.y + (THREE.MathUtils.lerp(y0, y1, f) - 0.5) * glyphH;
              this.spawnSpark(
                px,
                py,
                shell.z + (Math.random() - 0.5) * 1.4,
                (Math.random() - 0.5) * 1.2,
                0.8 + (Math.random() - 0.5) * 1.0,
                (Math.random() - 0.5) * 0.8,
                holdDur * (0.94 + Math.random() * 0.08),
                0.82,
                0.04,
                1.08,
                0.06,
                salt,
                s % 3 === 0 ? FLAG_GLITTER : FLAG_NORMAL,
                0,
                { overrideHex: hex, overrideIgnitionHex: ignHex, overrideEmberHex: embHex },
              );
            }
          }
        });
        break;
      }

      case 'philippine_hero_silhouettes': {
        // Stylized gold-and-white line-art bursts for Haribon Eagle, José Rizal, and Andrés Bonifacio
        let polylines: Array<Array<[number, number]>>;
        if (item.id === 'ph_hero_rizal') {
          // José Rizal profile silhouette (coat lapel, hair wave, brow, nose, chin, collar)
          polylines = [
            [[-16, -24], [-14, -8], [-12, 8], [-6, 18], [4, 21], [11, 16], [10, 10], [14, 4], [10, 1], [12, -4], [7, -9], [2, -11], [-2, -24]],
            [[-14, 8], [-8, 15], [2, 16], [9, 12]], // hair wave accent
            [[-19, -24], [-12, -14], [0, -16], [10, -24]], // coat collar & lapel
            [[-22, -26], [18, -26]], // pedestal horizon line
          ];
        } else if (item.id === 'ph_hero_bonifacio') {
          // Andrés Bonifacio with raised bolo arc + billowing sash + Katipunan star
          polylines = [
            [[-12, -24], [-8, -6], [-4, 10], [2, 12], [6, 8], [10, -6], [14, -24]], // heroic stance torso
            [[-4, 10], [-2, 19], [4, 19], [5, 11]], // head silhouette
            [[4, 8], [16, 18], [26, 28], [28, 32], [22, 24], [12, 14]], // raised arm & bolo blade arc
            [[-8, 2], [-18, 10], [-24, 4], [-16, -4]], // billowing scarf / flag motion
            [[-20, -20], [18, -20]], // ground base
          ];
        } else if (item.id === 'ph_hero_barong_salakot') {
          // Iconic curved Salakot woven hat crown + finial spike + embroidered Barong Tagalog collar & placket
          polylines = [
            [[-36, 4], [-22, 10], [-10, 18], [0, 26], [10, 18], [22, 10], [36, 4]], // sweeping Salakot dome
            [[-36, 4], [-18, 1], [0, 0], [18, 1], [36, 4]], // lower Salakot brim arc
            [[0, 26], [0, 32]], // Salakot finial tip
            [[-16, -2], [-10, -8], [0, -10], [10, -8], [16, -2]], // Barong mandarin collar
            [[-18, -8], [-22, -26], [22, -26], [18, -8]], // Barong torso frame
            [[-6, -10], [-6, -23], [0, -25], [6, -23], [6, -10]], // embroidered Barong U-placket
          ];
        } else {
          // Authentic soaring Philippine Eagle (Pithecophaga jefferyi):
          // Broad rectangular wings + 6 splayed horizontal primary finger feathers + shaggy crown crest
          // + deep arched hooked beak + amber-gold eye + broad squared-off tail fan (zero bat scallops!)
          const haribonColoredLines: Array<{
            pts: Array<[number, number]>;
            hex: string;
            ign: string;
            emb: string;
            chem: ChemicalSaltId;
          }> = [
            // Broad straight horizontal upper wing leading edges (warm golden-brown)
            { pts: [[-38, 14], [-26, 15.5], [-15, 15], [-6, 13.5]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            { pts: [[6, 13.5], [15, 15], [26, 15.5], [38, 14]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            // Straight broad rectangular trailing edges & soft pure-white underwing/belly
            { pts: [[-36, -4], [-25, -4.5], [-15, -4], [-7.5, -5]], hex: '#F7FAFF', ign: '#FFFFFF', emb: '#9BB0C8', chem: 'titanium' },
            { pts: [[7.5, -5], [15, -4], [25, -4.5], [36, -4]], hex: '#F7FAFF', ign: '#FFFFFF', emb: '#9BB0C8', chem: 'titanium' },
            { pts: [[-32, 3.5], [-18, 4], [-7.5, 2.5]], hex: '#F7FAFF', ign: '#FFFFFF', emb: '#9BB0C8', chem: 'titanium' },
            { pts: [[7.5, 2.5], [18, 4], [32, 3.5]], hex: '#F7FAFF', ign: '#FFFFFF', emb: '#9BB0C8', chem: 'titanium' },
            { pts: [[-6, 13], [-7.5, 5], [-7, -5], [-6, -9]], hex: '#F7FAFF', ign: '#FFFFFF', emb: '#9BB0C8', chem: 'titanium' },
            { pts: [[6, 13], [7.5, 5], [7, -5], [6, -9]], hex: '#F7FAFF', ign: '#FFFFFF', emb: '#9BB0C8', chem: 'titanium' },
            // Six fanned horizontal primary "finger" feathers on left & right wingtips
            { pts: [[-37, 13.5], [-52, 17]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            { pts: [[-37, 10], [-53, 12]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            { pts: [[-37, 6.5], [-52.5, 7]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            { pts: [[-37, 3], [-50.5, 2]], hex: '#F4BD4E', ign: '#FFF8DC', emb: '#8A560C', chem: 'sodium' },
            { pts: [[-37, -0.5], [-47.5, -2.5]], hex: '#F4BD4E', ign: '#FFF8DC', emb: '#8A560C', chem: 'sodium' },
            { pts: [[-36.5, -4], [-43.5, -6]], hex: '#F4BD4E', ign: '#FFF8DC', emb: '#8A560C', chem: 'sodium' },
            { pts: [[37, 13.5], [52, 17]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            { pts: [[37, 10], [53, 12]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            { pts: [[37, 6.5], [52.5, 7]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            { pts: [[37, 3], [50.5, 2]], hex: '#F4BD4E', ign: '#FFF8DC', emb: '#8A560C', chem: 'sodium' },
            { pts: [[37, -0.5], [47.5, -2.5]], hex: '#F4BD4E', ign: '#FFF8DC', emb: '#8A560C', chem: 'sodium' },
            { pts: [[36.5, -4], [43.5, -6]], hex: '#F4BD4E', ign: '#FFF8DC', emb: '#8A560C', chem: 'sodium' },
            // Proud side-profile head rim + shaggy radiating crown crest
            { pts: [[-4.5, 13.5], [-5.5, 20], [-3, 24.5], [2, 25], [5, 22.5]], hex: '#FFF6DF', ign: '#FFFFFF', emb: '#9E7A32', chem: 'titanium' },
            { pts: [[-1, 24.5], [-2.5, 30.5]], hex: '#FFF6DF', ign: '#FFFFFF', emb: '#9E7A32', chem: 'titanium' },
            { pts: [[-3, 24], [-6.5, 30]], hex: '#FFF6DF', ign: '#FFFFFF', emb: '#9E7A32', chem: 'titanium' },
            { pts: [[-4, 22.5], [-9.5, 27.5]], hex: '#FFF6DF', ign: '#FFFFFF', emb: '#9E7A32', chem: 'titanium' },
            { pts: [[-5, 20.5], [-10.5, 23]], hex: '#FFF6DF', ign: '#FFFFFF', emb: '#9E7A32', chem: 'titanium' },
            { pts: [[1.5, 24.5], [2.5, 29.5]], hex: '#FFF6DF', ign: '#FFFFFF', emb: '#9E7A32', chem: 'titanium' },
            // Deep arched hooked beak + tiny bright amber-gold eye accent
            { pts: [[4.5, 22.5], [9.5, 23], [11.5, 20.5], [10, 16.5], [7.5, 18.5], [4.5, 18.5]], hex: '#FFE152', ign: '#FFFCE0', emb: '#A67208', chem: 'sodium' },
            { pts: [[1.5, 21.8], [3, 21.8], [2.2, 22.8], [1.5, 21.8]], hex: '#FFE152', ign: '#FFFFFF', emb: '#A67208', chem: 'sodium' },
            // Broad squared-off gently rounded tail fan beneath body
            { pts: [[-6, -9], [-10.5, -22.5], [-7.5, -25], [-2.5, -26], [2.5, -26], [7.5, -25], [10.5, -22.5], [6, -9]], hex: '#E09A34', ign: '#FFF4D0', emb: '#804B08', chem: 'sodium' },
            { pts: [[-8.5, -23], [-2.5, -24.5], [2.5, -24.5], [8.5, -23]], hex: '#F7FAFF', ign: '#FFFFFF', emb: '#9BB0C8', chem: 'titanium' },
          ];
          const hScale = speedBase * 0.016;
          const hHold = Math.max(4.6, Math.min(6.0, dur));
          for (const seg of haribonColoredLines) {
            for (let i = 0; i < seg.pts.length - 1; i++) {
              const [ax, ay] = seg.pts[i];
              const [bx, by] = seg.pts[i + 1];
              const steps = Math.max(4, Math.round(Math.hypot(bx - ax, by - ay) * 0.85));
              for (let s = 0; s <= steps; s++) {
                const f = steps > 0 ? s / steps : 0;
                this.spawnSpark(
                  shell.x + THREE.MathUtils.lerp(ax, bx, f) * hScale,
                  shell.y + THREE.MathUtils.lerp(ay, by, f) * hScale,
                  shell.z + (Math.random() - 0.5) * 1.4,
                  (Math.random() - 0.5) * 1.6,
                  (Math.random() - 0.5) * 1.3,
                  (Math.random() - 0.5) * 1.3,
                  hHold * (0.90 + Math.random() * 0.14),
                  0.76,
                  0.07,
                  0.86,
                  0.08,
                  seg.chem,
                  seg.chem === 'titanium' ? FLAG_GLITTER : FLAG_NORMAL,
                  0,
                  { overrideHex: seg.hex, overrideIgnitionHex: seg.ign, overrideEmberHex: seg.emb },
                );
              }
            }
          }
          break;
        }

        const scale = speedBase * 0.0165;
        const holdDur = Math.max(4.6, Math.min(6.0, dur));
        polylines.forEach((line, li) => {
          for (let i = 0; i < line.length - 1; i++) {
            const [ax, ay] = line[i];
            const [bx, by] = line[i + 1];
            const segLen = Math.hypot(bx - ax, by - ay);
            const steps = Math.max(6, Math.round(segLen * 0.95));
            for (let s = 0; s <= steps; s++) {
              const f = steps > 0 ? s / steps : 0;
              const isWhiteRim = (s + li) % 3 === 0;
              this.spawnSpark(
                shell.x + THREE.MathUtils.lerp(ax, bx, f) * scale,
                shell.y + THREE.MathUtils.lerp(ay, by, f) * scale,
                shell.z + (Math.random() - 0.5) * 1.8,
                (Math.random() - 0.5) * 2.0,
                (Math.random() - 0.5) * 1.6,
                (Math.random() - 0.5) * 1.6,
                holdDur * (0.90 + Math.random() * 0.14),
                0.76,
                0.08,
                isWhiteRim ? 0.92 : 0.80,
                0.09,
                isWhiteRim ? 'titanium' : 'sodium',
                isWhiteRim ? FLAG_GLITTER : FLAG_NORMAL,
                0,
                isWhiteRim
                  ? { overrideHex: '#FFFFFF', overrideIgnitionHex: '#FFFFFF', overrideEmberHex: '#B8C4D4' }
                  : { overrideHex: PH_SUN_GOLD, overrideIgnitionHex: '#FFFCE6', overrideEmberHex: '#9C5C08' },
              );
            }
          }
        });
        break;
      }

      case 'salute_report': {
        for (let i = 0; i < count; i++) {
          const phi = Math.acos(1 - 2 * Math.random());
          const theta = Math.random() * Math.PI * 2;
          const spd = speedBase * (0.72 + Math.random() * 0.8);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.sin(phi) * Math.cos(theta) * spd,
            Math.cos(phi) * spd,
            Math.sin(phi) * Math.sin(theta) * spd,
            0.55 + Math.random() * 0.35,
            0.16,
            0.5,
            1.16,
            0.095,
            'magnesium',
            FLAG_STROBE,
          );
        }
        break;
      }

      case 'dahlia_peony':
      default: {
        const isDahlia = item.effectType === 'dahlia';
        for (let i = 0; i < count; i++) {
          const y = 1 - (i / Math.max(1, count - 1)) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - y * y));
          const theta = goldenAngle * i;
          const spd = speedBase * (0.86 + Math.random() * 0.24) * (isDahlia ? 1.18 : 1.0);
          this.spawnSpark(
            shell.x,
            shell.y,
            shell.z,
            Math.cos(theta) * rad * spd,
            y * spd,
            Math.sin(theta) * rad * spd,
            dur * (0.82 + Math.random() * 0.28),
            isDahlia ? 0.26 : 0.2,
            0.66,
            isDahlia ? 0.96 : 0.62,
            isDahlia ? 0.12 : 0.072,
            i % 5 === 0 ? secondarySalt : chemicalId,
            item.hasStrobe ? FLAG_STROBE : FLAG_NORMAL,
          );
        }
        break;
      }
    }
    this.activeBurstCustomHex = undefined;
  }

  public update(
    dt: number,
    elapsedTime: number,
    masterClockSeconds: number | null = null,
    musicLowEnergy = 0,
    syncOffsetSeconds = 0,
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    this.engineRuntimeClock += clampedDt;
    this.uTime.value = elapsedTime;
    this.sceneManager.camera.getWorldDirection(_camFwdVec);
    this.liveMusicLowEnergy = Math.max(0, Math.min(1, musicLowEnergy));
    this.activeSpectacleEnergy = Math.max(0, this.activeSpectacleEnergy - clampedDt * 0.22);
    // Track live burst ceiling smoothly so auto-camera pulls back for tall Kamuro/Yonshakudama shells
    let framePeakAlt = 60;
    for (let i = 0; i < this.shells.length; i++) {
      const sh = this.shells[i];
      const projectedApex = Math.max(sh.y, sh.startY + sh.apexDeltaY) + 42;
      if (projectedApex > framePeakAlt) framePeakAlt = projectedApex;
    }
    for (let i = 0; i < this.sceneManager.lightPositions.length; i++) {
      if (this.sceneManager.lightIntensities[i] > 0.04) {
        const ly = this.sceneManager.lightPositions[i].y + 46;
        if (ly > framePeakAlt) framePeakAlt = ly;
      }
    }
    this.livePeakAlt = Math.max(60, Math.min(320, framePeakAlt));
    const altRate = this.livePeakAlt > this.maxActiveAltitude ? 2.4 : 0.45;
    this.maxActiveAltitude += (this.livePeakAlt - this.maxActiveAltitude) * (1 - Math.exp(-altRate * clampedDt));

    // 1. Advance choreographed Festival Show timeline (locked to master AudioContext clock + user Sync Offset!)
    if (this.showRunning && !this.showPaused) {
      if (masterClockSeconds !== null) {
        this.showElapsed = masterClockSeconds;
      } else {
        this.showElapsed += clampedDt * this.showSpeedMultiplier;
      }
      const effectiveTriggerClock =
        masterClockSeconds !== null ? masterClockSeconds + syncOffsetSeconds : this.showElapsed;

      // Guard against browser background-tab jumps: fast-forward cue cursor instead of firing missed cues all at once
      const clockJump = effectiveTriggerClock - this.lastTriggerClock;
      if (clockJump > 0.45) {
        const staleThreshold = effectiveTriggerClock - 0.28;
        while (this.showCueCursor < this.showQueue.length) {
          const entry = this.showQueue[this.showCueCursor];
          const launchAt = entry.cue.launchTime ?? entry.cue.timeSeconds;
          if (launchAt < staleThreshold) {
            if (!entry.fired) {
              entry.fired = true;
              this.showCuesFired++;
            }
            this.showCueCursor++;
          } else {
            break;
          }
        }
      }
      this.lastTriggerClock = effectiveTriggerClock;

      // O(1)-amortized chronological cue cursor scan
      while (this.showCueCursor < this.showQueue.length) {
        const entry = this.showQueue[this.showCueCursor];
        const launchAt = entry.cue.launchTime ?? entry.cue.timeSeconds;
        if (effectiveTriggerClock < launchAt) break;

        this.showCueCursor++;
        if (entry.fired) continue;
        entry.fired = true;
        this.showCuesFired++;

        const launchLatency = Math.max(0, effectiveTriggerClock - launchAt);
        // Never dump stale shells older than 0.35s even if a frame stalled momentarily
        if (launchLatency > 0.35) continue;

        // If cue fired slightly late by a few ms, trim exact rise time so apex STILL hits dead-on the beat!
        const adjustedRise =
          typeof entry.cue.riseTime === 'number'
            ? Math.max(0.16, entry.cue.riseTime - Math.min(0.25, launchLatency))
            : undefined;
        this.launchFirework(
          entry.cue.itemId,
          entry.cue.chemicalId,
          entry.bargePos,
          entry.angleOffset,
          adjustedRise,
          entry.cue.bargeId,
          entry.cue.customHex,
          entry.cue.emitterPattern,
          entry.cue.patternColors,
          entry.cue.zipperStepMs,
          entry.cue.droneFormation,
          entry.cue.droneDurationSec,
        );
      }
      this.onShowProgress?.(
        Math.min(this.showElapsed, this.showTotalDuration),
        this.showCuesFired,
        this.activeSpectacleEnergy,
      );

      if (this.showElapsed >= this.showTotalDuration) {
        const firedCues = this.showQueue.filter((e) => e.fired).map((e) => e.cue);
        this.showRunning = false;
        this.showPaused = false;
        this.showQueue = [];
        this.audio.playCrowdReaction('finale');
        this.onShowComplete?.(firedCues);
      }
    }

    // 2. Multi-shot / continuous emitters
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const em = this.emitters[i];
      em.age += clampedDt;

      if (em.item.effectType === 'fountain') {
        while (em.age >= em.nextShotTime && em.age < em.duration) {
          em.nextShotTime += 0.04;
          for (let k = 0; k < 5; k++) {
            this.spawnSpark(
              em.origin.x,
              em.origin.y + 0.8,
              em.origin.z,
              (Math.random() - 0.5) * 4.5,
              13 + Math.random() * 9,
              (Math.random() - 0.5) * 4.5,
              0.95 + Math.random() * 0.45,
              0.42,
              1.05,
              0.42,
              0.12,
              k % 2 === 0 ? em.chemicalId : 'sodium',
              FLAG_GLITTER,
            );
          }
        }
      } else {
        const isZipper = em.emitterPattern === 'Z_ZIPPER' || em.item.effectType === 'z_fan';
        const riggerCadenceScale = isZipper ? 1.0 : Math.max(0.6, 1 - this.riggerLevel * 0.08);
        const interval = isZipper
          ? Math.max(0.06, Math.min(0.12, (em.zipperStepMs ?? 85) / 1000))
          : (em.duration / Math.max(1, em.totalShots)) * riggerCadenceScale;
        const zipperAnglesDeg = [-35, -17, 0, 17, 35, 17, 0, -17, -35];
        while (em.shotsFired < em.totalShots && em.age >= em.nextShotTime) {
          em.nextShotTime += interval;
          const stepIdx = em.shotsFired;
          const fanPos = (stepIdx % 5) - 2;
          const angle = em.angleOffset + fanPos * 0.1;
          em.shotsFired++;

          if (isZipper) {
            // Z_ZIPPER (Rapid Sweeper): steps cleanly across -35 -> -17 -> 0 -> +17 -> +35 and back at 60-120ms
            const zDeg = zipperAnglesDeg[stepIdx % zipperAnglesDeg.length];
            const zAng = em.angleOffset * 0.35 + (zDeg * Math.PI) / 180;
            const zAc = this.computeSpatialAudio(em.origin);
            this.audio.playMortarThump(2.2, zAc.pan, zAc.dist);
            const zSalt = em.patternColors
              ? em.patternColors[zDeg < 0 ? 0 : zDeg === 0 ? 1 : 2]
              : stepIdx % 2 === 0
                ? em.chemicalId
                : (em.item.secondaryColor ?? 'sodium');
            for (let k = 0; k < 14; k++) {
              const lag = k * 0.036;
              this.spawnSpark(
                em.origin.x,
                em.origin.y + 0.9,
                em.origin.z,
                Math.sin(zAng) * 40 * (1 - lag * 0.4) + (Math.random() - 0.5) * 0.75,
                Math.cos(zAng) * 40 * (1 - lag * 0.4) + (Math.random() - 0.5) * 0.75,
                (Math.random() - 0.5) * 1.5,
                1.92 - lag * 1.15,
                0.36,
                0.94,
                k === 0 ? 1.16 : 0.5,
                0.2,
                zSalt,
                k === 0 ? FLAG_COMET : em.item.hasStrobe ? FLAG_STROBE : FLAG_GLITTER,
                k === 0 && em.item.hasCrackle ? 2 : 0,
              );
            }
          } else if (em.item.effectType === 'roman_candle') {
            const rcAc = this.computeSpatialAudio(em.origin);
            this.audio.playMortarThump(2, rcAc.pan, rcAc.dist);
            this.spawnSpark(
              em.origin.x,
              em.origin.y + 0.9,
              em.origin.z,
              Math.sin(angle) * 15 + (Math.random() - 0.5) * 3,
              26 + Math.random() * 6,
              (Math.random() - 0.5) * 3,
              2.1,
              0.45,
              0.95,
              0.92,
              0.16,
              em.chemicalId,
              FLAG_GLITTER,
            );
          } else if (em.item.effectType === 'whistle_rocket') {
            const rocketItem: FireworkItem = {
              ...em.item,
              effectType: 'whistle',
              geometryType: 'bees_hummers',
              starCount: 75,
              duration: 2.1,
            };
            this.launchAerialShell(rocketItem, em.chemicalId, em.origin, angle, 1.0);
          } else {
            const miniGeo =
              em.shotsFired % 5 === 0
                ? 'dragon_eggs'
                : em.shotsFired % 4 === 0
                  ? 'crossette'
                  : em.shotsFired % 3 === 0
                    ? 'strobe_glitter'
                    : 'chrysanthemum';
            const miniItem: FireworkItem = {
              ...em.item,
              effectType:
                miniGeo === 'dragon_eggs'
                  ? 'crackling_rain'
                  : miniGeo === 'crossette'
                    ? 'crossette'
                    : miniGeo === 'strobe_glitter'
                      ? 'strobe'
                      : 'chrysanthemum',
              geometryType: miniGeo,
              starCount: em.item.effectType === 'cake_200' ? 68 : 60,
              burstAltitude: em.item.burstAltitude * (0.85 + Math.random() * 0.35),
              spreadRadius: em.item.spreadRadius,
              duration: 2.1,
              burnDuration: 2.1,
            };
            const shotSalt =
              em.shotsFired % 2 === 0 ? em.chemicalId : (em.item.secondaryColor ?? 'sodium');
            this.launchAerialShell(miniItem, shotSalt, em.origin, angle, 1.0);
          }
        }
      }

      if (em.age >= em.duration) {
        this.emitters.splice(i, 1);
      }
    }

    // 3. Ascending shells (exact deterministic quadratic parabola for beat-synced cues!)
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.age += clampedDt;

      const wobble = Math.sin(sh.age * (sh.isWhistle ? 24 : 7.5) + sh.wobblePhase) * sh.wobbleAmp;
      if (sh.deterministicLift && !sh.isWaterShell) {
        const u = Math.min(1, sh.age / Math.max(0.05, sh.fuseTime));
        sh.x = sh.startX + sh.lateralDeltaX * u + wobble * (1 - u) * 0.14;
        sh.y = sh.startY + sh.apexDeltaY * (2 * u - u * u);
        sh.z = sh.startZ + sh.depthDeltaZ * u + (sh.isTourbillion ? Math.cos(sh.age * 16) * 0.8 : 0);
      } else {
        sh.vy += GRAVITY * clampedDt;
        sh.x += (sh.vx + wobble) * clampedDt;
        sh.y += sh.vy * clampedDt;
        sh.z += (sh.vz + (sh.isTourbillion ? Math.cos(sh.age * 16) * 8 : 0)) * clampedDt;
      }

      if (sh.isWaterShell && sh.y <= 0.65) {
        sh.y = 0.65;
        if (!sh.waterSkimmed) {
          sh.waterSkimmed = true;
          sh.vy = 4.2;
          for (let k = 0; k < 10; k++) {
            this.spawnSpark(
              sh.x,
              0.7,
              sh.z,
              (Math.random() - 0.5) * 9,
              3 + Math.random() * 5,
              (Math.random() - 0.5) * 9,
              0.45,
              0.3,
              1.0,
              0.45,
              0.08,
              'titanium',
              FLAG_GLITTER,
            );
          }
        } else {
          sh.vy = Math.max(0, sh.vy * 0.2);
        }
      }

      sh.trailTimer += clampedDt;
      const preApexDim = sh.age > sh.fuseTime * 0.86 ? 0.45 : 1.0;

      const trailIntervalBase = sh.item.geometryType === 'palm_tree' ? 0.009 : sh.isTourbillion ? 0.01 : 0.013;
      const shellLodOffscreen = this.isPointDistantOrOffscreen(sh.x, sh.y, sh.z);
      const effectiveTrailInterval = shellLodOffscreen
        ? trailIntervalBase * 2.8
        : this.qualityPreset === 'low'
          ? trailIntervalBase * 1.85
          : this.qualityPreset === 'medium'
            ? trailIntervalBase * 1.3
            : trailIntervalBase;

      if (sh.isGirandola && sh.trailTimer >= effectiveTrailInterval * 1.1) {
        sh.trailTimer = 0;
        const spinA = sh.age * 28;
        const arms = shellLodOffscreen ? 1 : 2;
        for (let arm = 0; arm < arms; arm++) {
          const a = spinA + arm * Math.PI;
          const jetSpd = 15;
          this.spawnSpark(
            sh.x + Math.cos(a) * 1.4,
            sh.y,
            sh.z + Math.sin(a) * 1.4,
            -Math.sin(a) * jetSpd,
            -2.5,
            Math.cos(a) * jetSpd,
            0.55,
            0.25,
            0.55,
            0.55,
            0.16,
            sh.chemicalId,
            FLAG_GLITTER,
          );
        }
      } else if (sh.trailTimer >= effectiveTrailInterval) {
        sh.trailTimer = 0;
        const isPalm = sh.item.geometryType === 'palm_tree';
        const cometSalt: ChemicalSaltId =
          isPalm || sh.item.effectType === 'kamuro' || sh.item.effectType === 'yonshakudama'
            ? 'sodium'
            : sh.isTourbillion
              ? 'titanium'
              : 'magnesium';

        // Palm trees leave a thick, unmistakable golden trunk rising all the way to the crown
        const trunkSparks = isPalm ? (shellLodOffscreen || this.qualityPreset === 'low' ? 1 : 3) : 1;
        for (let k = 0; k < trunkSparks; k++) {
          this.spawnSpark(
            sh.x + (isPalm ? (Math.random() - 0.5) * 0.7 : 0),
            sh.y,
            sh.z + (isPalm ? (Math.random() - 0.5) * 0.7 : 0),
            (Math.random() - 0.5) * (sh.isTourbillion ? 7 : isPalm ? 3.2 : 1.8),
            -4.2 + (Math.random() - 0.5) * 2.2,
            (Math.random() - 0.5) * (sh.isTourbillion ? 7 : isPalm ? 3.2 : 1.8),
            isPalm ? 1.55 : 0.54,
            isPalm ? 0.24 : 0.34,
            isPalm ? 0.38 : 0.52,
            (isPalm ? 0.92 : sh.item.effectType === 'yonshakudama' ? 0.68 : 0.44) * preApexDim,
            isPalm ? 0.32 : 0.22,
            cometSalt,
            isPalm ? FLAG_GLITTER : FLAG_COMET,
          );
        }
      }

      if (sh.age >= sh.fuseTime) {
        this.detonateShell(sh);
        if (sh.multiBreaksLeft > 0) {
          sh.multiBreaksLeft--;
          // Step multi-break cylinder shells crisply upward into stacked vertical bursts!
          sh.deterministicLift = false;
          sh.fuseTime =
            sh.age +
            (sh.item.effectType === 'salute' || sh.item.effectType === 'beraq'
              ? 0.28
              : sh.item.effectType === 'color_report'
                ? 0.45
                : 0.56);
          sh.vy = Math.max(sh.vy, 16.5);
        } else {
          this.shells.splice(i, 1);
        }
      }
    }

    // 4. Integrate spark physics & upload per-instance GPU attributes (4x lighter than quad vertex copies)
    const headSizeArr = this.headSizeAttr.array as Float32Array;
    const tailAgeArr = this.tailAgeAttr.array as Float32Array;
    const baseColPhaseArr = this.baseColPhaseAttr.array as Float32Array;
    const ignColFlagsArr = this.ignColFlagsAttr.array as Float32Array;
    const windAccelX = 0.35 + this.windStrength * 5.8;

    let activeSparksThisFrame = 0;

    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = this.sparks[i];
      const i4 = i * 4;

      if (!s.active) {
        headSizeArr[i4 + 3] = 0;
        continue;
      }

      s.age += clampedDt;
      const ageNorm = s.age / s.life;

      if (ageNorm >= 1.0 || s.y <= 0.1) {
        s.active = false;
        headSizeArr[i4 + 3] = 0;
        continue;
      }
      activeSparksThisFrame++;

      // Smooth Ghost Shell / Color-Wave transition across the sphere
      if (s.hasColorWave && ageNorm >= s.colorWaveStart) {
        const wT = Math.min(1, (ageNorm - s.colorWaveStart) / Math.max(0.05, s.colorWaveEnd - s.colorWaveStart));
        const smoothW = wT * wT * (3 - 2 * wT);
        s.baseR = s.origR + (s.targetR - s.origR) * smoothW;
        s.baseG = s.origG + (s.targetG - s.origG) * smoothW;
        s.baseB = s.origB + (s.targetB - s.origB) * smoothW;
      }

      if (s.secondaryKind === 1 && !s.secondaryFired && ageNorm >= 0.56) {
        // Crossette 4-way or 6-way perpendicular mid-air split preserving real shell colors!
        s.secondaryFired = true;
        s.active = false;
        headSizeArr[i4 + 3] = 0;
        if (!this.isPointDistantOrOffscreen(s.x, s.y, s.z)) {
          const subSpeed = 18.5;
          const dirs =
            s.crossetteWays === 6 && this.qualityPreset !== 'low'
              ? [
                  [1, 0, 0],
                  [-1, 0, 0],
                  [0, 1, 0],
                  [0, -1, 0],
                  [0, 0, 1],
                  [0, 0, -1],
                ]
              : [
                  [1, 0, 0],
                  [-1, 0, 0],
                  [0, 1, 0],
                  [0, -1, 0],
                ];
          for (let d = 0; d < dirs.length; d++) {
            this.spawnSpark(
              s.x,
              s.y,
              s.z,
              s.vx * 0.22 + dirs[d][0] * subSpeed,
              s.vy * 0.22 + dirs[d][1] * subSpeed,
              s.vz * 0.22 + dirs[d][2] * subSpeed,
              1.35,
              0.22,
              0.7,
              0.64,
              0.15,
              d % 2 === 0 ? s.saltId : s.secondarySaltId,
              FLAG_GLITTER,
            );
          }
        }
        continue;
      } else if (s.secondaryKind === 2 && !s.secondaryFired && ageNorm >= 0.68) {
        // Crackling Dragon Eggs / Time-Rain micro-pop cluster shatter
        s.secondaryFired = true;
        if (!this.isPointDistantOrOffscreen(s.x, s.y, s.z)) {
          const crackleCount = this.qualityPreset === 'low' ? 3 : this.qualityPreset === 'medium' ? 4 : 6;
          for (let k = 0; k < crackleCount; k++) {
            this.spawnSpark(
              s.x,
              s.y,
              s.z,
              (Math.random() - 0.5) * 21,
              (Math.random() - 0.5) * 21,
              (Math.random() - 0.5) * 21,
              0.24 + Math.random() * 0.16,
              0.16,
              0.52,
              0.82,
              0.055,
              k % 3 === 0 ? s.secondarySaltId : 'magnesium',
              FLAG_STROBE,
            );
          }
        }
      } else if (s.secondaryKind === 3) {
        // Paired counter-rotating Farfalle / Tourbillion corkscrew
        s.spinAngle += clampedDt * 22 * s.spinDir;
        s.vx += Math.cos(s.spinAngle) * 18 * clampedDt;
        s.vy += Math.sin(s.spinAngle * 0.7) * 9 * clampedDt;
        s.vz += Math.sin(s.spinAngle) * 18 * clampedDt;
      } else if (s.secondaryKind === 4) {
        // Swimming fish darting
        s.spinAngle += clampedDt * 24;
        s.vx += Math.sin(s.spinAngle + s.flickerPhase) * 28 * clampedDt;
        s.vy += Math.cos(s.spinAngle * 1.3) * 18 * clampedDt;
        s.vz += Math.cos(s.spinAngle) * 24 * clampedDt;
      } else if (s.secondaryKind === 5) {
        // Falling Leaves fluttering slow zig-zag descent
        s.spinAngle += clampedDt * 5.6 * s.spinDir;
        s.vx += (Math.sin(s.spinAngle) * 7.2 + windAccelX * 1.4) * clampedDt;
        s.vz += Math.cos(s.spinAngle * 0.85) * 4.0 * clampedDt;
      } else if (s.secondaryKind === 6) {
        // Spinning Bees / Hummers tight erratic helical buzzing swarm
        s.spinAngle += clampedDt * 34 * s.spinDir;
        s.vx += Math.cos(s.spinAngle + s.flickerPhase) * 34 * clampedDt;
        s.vy += Math.sin(s.spinAngle * 1.45) * 22 * clampedDt;
        s.vz += Math.sin(s.spinAngle) * 34 * clampedDt;
      }

      const dragFactor = Math.pow(s.drag, clampedDt);
      // Long-hanging Kamuro / Willow / Falling Leaves embers drift noticeably downwind across the skyline
      const isDroopingEmber = s.life > 2.6 || s.secondaryKind === 5;
      const windPush = isDroopingEmber ? windAccelX * 1.15 : windAccelX * 0.48;
      s.vx = s.vx * dragFactor + windPush * clampedDt;
      s.vy = s.vy * dragFactor + GRAVITY * s.gravityScale * clampedDt;
      s.vz = s.vz * dragFactor + windPush * 0.14 * clampedDt;

      s.x += s.vx * clampedDt;
      s.y += s.vy * clampedDt;
      s.z += s.vz * clampedDt;

      headSizeArr[i4] = s.x;
      headSizeArr[i4 + 1] = s.y;
      headSizeArr[i4 + 2] = s.z;
      headSizeArr[i4 + 3] = s.size;

      tailAgeArr[i4] = s.x - s.vx * s.trailStretch;
      tailAgeArr[i4 + 1] = s.y - s.vy * s.trailStretch;
      tailAgeArr[i4 + 2] = s.z - s.vz * s.trailStretch;
      tailAgeArr[i4 + 3] = ageNorm;

      baseColPhaseArr[i4] = s.baseR;
      baseColPhaseArr[i4 + 1] = s.baseG;
      baseColPhaseArr[i4 + 2] = s.baseB;
      baseColPhaseArr[i4 + 3] = s.flickerPhase;

      ignColFlagsArr[i4] = s.ignR;
      ignColFlagsArr[i4 + 1] = s.ignG;
      ignColFlagsArr[i4 + 2] = s.ignB;
      ignColFlagsArr[i4 + 3] = s.flags;
    }

    this.liveActiveSparkCount = activeSparksThisFrame;
    this.headSizeAttr.needsUpdate = true;
    this.tailAgeAttr.needsUpdate = true;
    this.baseColPhaseAttr.needsUpdate = true;
    this.ignColFlagsAttr.needsUpdate = true;

    // 5. Sync top 12 active bursts into GPU volumetric smoke scatter uniforms & drift plumes with curl turbulence
    const lPos = this.sceneManager.lightPositions;
    const lCol = this.sceneManager.lightColors;
    const lInt = this.sceneManager.lightIntensities;
    for (let li = 0; li < MAX_SHADER_BURST_LIGHTS; li++) {
      this.smokeBurstSlots[li].pos.value.copy(lPos[li]);
      this.smokeBurstSlots[li].col.value.copy(lCol[li]);
      this.smokeBurstSlots[li].inten.value = lInt[li];
    }

    const sPosScaleArr = this.smokePosScaleAttr.array as Float32Array;
    const sMetaArr = this.smokeMetaAttr.array as Float32Array;
    const baseWindX = this.windStrength * 4.6;
    const baseWindZ = this.windStrength * 0.72;
    let activeSmokeThisFrame = 0;

    for (let i = 0; i < MAX_SMOKE; i++) {
      const puff = this.smokePool[i];
      const i4 = i * 4;
      if (!puff.active) {
        sPosScaleArr[i4 + 3] = 0;
        sMetaArr[i4] = 0;
        continue;
      }

      puff.age += clampedDt;
      const t = puff.age / puff.life;
      if (t >= 1) {
        puff.active = false;
        sPosScaleArr[i4 + 3] = 0;
        sMetaArr[i4] = 0;
        continue;
      }
      activeSmokeThisFrame++;

      // Organic curl-like turbulence drift across the bay
      const curlX = Math.sin(puff.y * 0.045 + elapsedTime * 0.35 + puff.phase) * 0.95;
      const curlY = Math.cos(puff.x * 0.038 + elapsedTime * 0.25 + puff.phase) * 0.42;
      const curlZ = Math.sin(puff.x * 0.042 - elapsedTime * 0.31 + puff.phase * 1.4) * 0.75;

      puff.x += (puff.vx + baseWindX + curlX) * clampedDt;
      puff.y += (puff.vy + curlY) * clampedDt;
      puff.z += (puff.vz + baseWindZ + curlZ) * clampedDt;
      puff.rotation += (0.04 + (i % 2 === 0 ? 0.03 : -0.03)) * clampedDt;

      const scale = THREE.MathUtils.lerp(puff.startScale, puff.endScale, Math.pow(t, 0.62));
      const envOpacity = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.38);

      sPosScaleArr[i4] = puff.x;
      sPosScaleArr[i4 + 1] = puff.y;
      sPosScaleArr[i4 + 2] = puff.z;
      sPosScaleArr[i4 + 3] = scale;

      sMetaArr[i4] = puff.maxOpacity * envOpacity;
      sMetaArr[i4 + 1] = puff.phase;
      sMetaArr[i4 + 2] = puff.rotation;
      sMetaArr[i4 + 3] = t;
    }

    this.liveActiveSmokeCount = activeSmokeThisFrame;
    this.smokePosScaleAttr.needsUpdate = true;
    this.smokeMetaAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.sparkGeometry.dispose();
    this.sparkMaterial.dispose();
    this.smokeTexture.dispose();
    this.smokeGeometry.dispose();
    this.smokeMaterial.dispose();
  }
}
