import { BargeRack, CameraKeyframe, ChemicalSaltId, DroneFormationId, ShowCue, ShowPreset } from '../types/pyro';
import { FIREWORK_BY_ID } from './catalog';
import { SHOW_BLUEPRINTS } from './showBlueprints';

// Authentic Philippine Flag & Heritage Palette Hex Constants
const PH_ROYAL_BLUE = '#0038A8';
const PH_SCARLET_RED = '#CE1126';
const PH_SUN_GOLD = '#FCD116';
const PH_PEARL_WHITE = '#FFFDF6';
const PH_CHAMPAGNE = '#FFE6B0';
const PH_ICE_WHITE = '#EAF6FF';
const PH_TURQUOISE = '#1FD8E8';
const PH_EMERALD = '#10D678';
const PH_AMBER = '#FF7A14';
const PH_ROSE_GOLD = '#FF9EB0';
const PH_SILVER = '#DCEBFF';

const GROUND_INSTANT_TYPES = new Set([
  'ground_mine',
  'fountain',
  'comet_slice',
  'z_fan',
  'w_shape',
  'cake_25',
  'cake_49',
  'cake_100',
  'cake_200',
  'roman_candle',
  'drone_formation',
]);

/** Deterministic prefire lift time (seconds) so every aerial shell peaks dead-on its beatTime */
function computePrefireRise(itemId: string): number {
  const fw = FIREWORK_BY_ID[itemId];
  if (!fw || GROUND_INSTANT_TYPES.has(fw.effectType)) return 0;
  const ballistic = Math.sqrt((2 * Math.max(24, fw.burstAltitude)) / 9.8);
  return Number(Math.max(1.35, Math.min(3.75, ballistic * 0.58)).toFixed(3));
}

/**
 * Scripted per-act cinematic camera choreography synced directly to the 4:25 (265s) timeline.
 * Smoothstep damped inside PlayerController; manual drag/scroll/keys always override immediately.
 */
const PILIIN_MO_CAMERA_KEYFRAMES: CameraKeyframe[] = [
  // 0:00 – 0:20 | Low Waterline Reveal (~9m above water, looking slightly upward, slow 15m forward dolly)
  { timeSec: 0, offsetX: 0, heightY: 9.2, distScale: 0.94, targetY: 44, fov: 53, dampRate: 1.4 },
  { timeSec: 20, offsetX: 0, heightY: 9.4, distScale: 0.87, targetY: 48, fov: 52, dampRate: 1.4 },

  // 0:20 – 0:31 | Beat-Drop Pullback (glide up & back to Promenade wide right as 0:20 mine wall hits)
  { timeSec: 22.8, offsetX: 0, heightY: 22.5, distScale: 1.12, targetY: 54, fov: 54, dampRate: 2.1 },
  { timeSec: 31, offsetX: -32, heightY: 22.5, distScale: 1.14, targetY: 58, fov: 54, dampRate: 1.5 },

  // 0:31 – 1:02 | Gentle Left-to-Right Promenade Drift (following ArchipelagoWave & BahaghariArch)
  { timeSec: 62, offsetX: 46, heightY: 24.0, distScale: 1.16, targetY: 74, fov: 54, dampRate: 1.2 },

  // 1:02 – 1:24 | Centered Wide Flag Hero (Royal Blue L · Sun Gold C · Scarlet Crimson R)
  { timeSec: 65, offsetX: 0, heightY: 25.0, distScale: 1.22, targetY: 72, fov: 55, dampRate: 1.7 },
  { timeSec: 84, offsetX: 0, heightY: 25.0, distScale: 1.22, targetY: 72, fov: 55, dampRate: 1.7 },

  // 1:31 – 2:00 | Chorus 2 — Bayanihan & Festival Spirit (elevated L-to-R sweeping wide fiesta shot)
  { timeSec: 91, offsetX: -86, heightY: 42.0, distScale: 1.18, targetY: 70, fov: 53, dampRate: 1.4 },
  { timeSec: 118, offsetX: 74, heightY: 38.0, distScale: 1.20, targetY: 72, fov: 53, dampRate: 1.3 },

  // 2:00 – 2:33 | Verse 3 — Pag-asa at Tahanan (serene centered low-waterline reflection + high Drone/Katamono icons)
  { timeSec: 121.5, offsetX: 16, heightY: 13.5, distScale: 1.20, targetY: 94, fov: 55, dampRate: 1.3 },
  { timeSec: 136, offsetX: 0, heightY: 14.5, distScale: 1.24, targetY: 102, fov: 55, dampRate: 1.2 },
  { timeSec: 151, offsetX: -12, heightY: 16.5, distScale: 1.26, targetY: 106, fov: 55, dampRate: 1.3 },

  // 2:33 – 2:49 | Celestial Sky Tilt-Up (well above Ferris wheel & tallest towers for Araw, Buwan & Mga Tala + Drones)
  { timeSec: 155, offsetX: 0, heightY: 22.0, distScale: 1.28, targetY: 118, fov: 56, dampRate: 1.8 },
  { timeSec: 168, offsetX: 0, heightY: 22.0, distScale: 1.28, targetY: 118, fov: 56, dampRate: 1.8 },

  // 2:49 – 3:18 | Dynamic Fiesta Wide Drift (faster smooth right-to-left arc for rap/samba & Hero Silhouettes)
  { timeSec: 171, offsetX: 98, heightY: 28.0, distScale: 1.22, targetY: 88, fov: 55, dampRate: 1.8 },
  { timeSec: 197, offsetX: -92, heightY: 30.0, distScale: 1.22, targetY: 92, fov: 55, dampRate: 1.4 },

  // 3:18 – 4:02 | 4-Movement Final Chorus Framing
  //   3:18–3:29: Dead-center symmetric wide (Spinning Parol Matrix)
  { timeSec: 200, offsetX: 0, heightY: 24.0, distScale: 1.24, targetY: 76, fov: 55, dampRate: 2.0 },
  { timeSec: 209, offsetX: 0, heightY: 24.0, distScale: 1.24, targetY: 76, fov: 55, dampRate: 2.0 },
  //   3:29–3:40: Low upward hero angle past parting cyan waves up into soaring Haribon eagle + Drone Swarm
  { timeSec: 211.5, offsetX: 0, heightY: 10.5, distScale: 1.14, targetY: 112, fov: 55, dampRate: 1.8 },
  { timeSec: 220, offsetX: 0, heightY: 11.5, distScale: 1.16, targetY: 110, fov: 55, dampRate: 1.8 },
  //   3:40–3:51: Elevated panoramic sweep (opposing L->R Ghost Shell domino vs R->L water wave)
  { timeSec: 222.5, offsetX: -64, heightY: 48.0, distScale: 1.22, targetY: 68, fov: 54, dampRate: 1.6 },
  { timeSec: 231, offsetX: 64, heightY: 48.0, distScale: 1.22, targetY: 68, fov: 54, dampRate: 1.6 },
  //   3:51–4:02: Wide pullback capturing full height of staggered vertical Brocade cathedrals
  { timeSec: 234, offsetX: 0, heightY: 26.0, distScale: 1.32, targetY: 88, fov: 56, dampRate: 1.8 },
  { timeSec: 242, offsetX: 0, heightY: 26.0, distScale: 1.32, targetY: 88, fov: 56, dampRate: 1.8 },

  // 4:02 – 4:25 | Extended Kamuro Crescendo -> Monumental Poster Frame held rock-steady 4:15–4:25 for PILIPINAS!
  { timeSec: 253.8, offsetX: 0, heightY: 26.5, distScale: 1.36, targetY: 94, fov: 56, dampRate: 1.5 },
  { timeSec: 255.0, offsetX: 0, heightY: 28.0, distScale: 1.40, targetY: 100, fov: 56, dampRate: 2.0 },
  { timeSec: 265, offsetX: 0, heightY: 28.0, distScale: 1.40, targetY: 100, fov: 56, dampRate: 2.2 },
];

/**
 * Upgraded, prefire-compensated 4:25 (265s) choreography for:
 *   Angeline Quinto feat. Vincent Bueno — "Piliin Mo Ang Pilipinas"
 *
 * Features scripted per-act cinematic camera choreography, a fresh 4-beat ceremonial
 * intro (0:00–0:31), and 4 fresh non-redundant Grand Final Chorus movements (3:18–4:02)
 * building straight into the earlier 4:11 PILIPINAS sky-text reveal.
 */
function buildPiliinMoCues(barges: BargeRack[]): ShowCue[] {
  const safeBarges =
    barges.length > 0
      ? barges
      : [
          {
            id: 'barge_0',
            label: 'Center Barge',
            position: [0, 0.8, -68] as [number, number, number],
            angleOffset: 0,
            rackCount: 16,
          },
        ];

  const sorted = safeBarges.slice().sort((a, b) => a.position[0] - b.position[0]);
  const N = sorted.length;
  const mid = Math.floor(N / 2);
  const cues: ShowCue[] = [];
  let seq = 0;

  /**
   * Schedule a cue by its EXACT desired PEAK/BREAK time (`targetBreakTime`).
   * Subtracts deterministic `riseTime` for aerial shells so bursts land dead-on the beat.
   */
  const pushAtBreak = (
    bargeIdx: number,
    targetBreakTime: number,
    itemId: string,
    chemicalId: ChemicalSaltId,
    opts?: {
      angleOffset?: number;
      customHex?: string;
      riseTimeOverride?: number;
      emitterPattern?: 'W_SHAPE' | 'V_SHAPE' | 'Z_ZIPPER';
      patternColors?: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId];
      zipperStepMs?: number;
      droneFormation?: DroneFormationId;
      droneDurationSec?: number;
    },
  ) => {
    const b = sorted[Math.max(0, Math.min(N - 1, bargeIdx))];
    const fw = FIREWORK_BY_ID[itemId];
    const resolvedId = fw ? itemId : 'jp_peony';
    const clampedBreak = Math.max(0, Math.min(264.4, targetBreakTime));

    const baseRise =
      typeof opts?.riseTimeOverride === 'number'
        ? Math.max(0, opts.riseTimeOverride)
        : computePrefireRise(resolvedId);

    const isGround = baseRise <= 0.05;
    const effectiveRise = isGround
      ? 0
      : Math.min(baseRise, Math.max(0.35, clampedBreak - 0.1));
    const launchTime = isGround ? clampedBreak : Math.max(0, clampedBreak - effectiveRise);

    const inferredPattern =
      opts?.emitterPattern ??
      (resolvedId === 'us_w_shape_zipper'
        ? 'W_SHAPE'
        : resolvedId === 'us_z_fan_comet_zipper'
          ? 'Z_ZIPPER'
          : resolvedId === 'sp_stadium_comet_vwall'
            ? 'V_SHAPE'
            : undefined);

    cues.push({
      id: `ph_cine_${seq++}`,
      bargeId: b.id,
      timeSeconds: Number(launchTime.toFixed(3)),
      launchTime: Number(launchTime.toFixed(3)),
      beatTime: Number(clampedBreak.toFixed(3)),
      riseTime: isGround ? undefined : Number(effectiveRise.toFixed(3)),
      itemId: resolvedId,
      chemicalId,
      caliberInches: fw?.caliberInches ?? 4,
      angleOffset: opts?.angleOffset,
      customHex: opts?.customHex,
      emitterPattern: inferredPattern,
      patternColors:
        opts?.patternColors ??
        (inferredPattern ? ['copper', 'sodium', 'strontium'] : undefined),
      zipperStepMs:
        inferredPattern === 'Z_ZIPPER' ? (opts?.zipperStepMs ?? 78) : undefined,
      droneFormation: opts?.droneFormation ?? fw?.droneFormation,
      droneDurationSec: opts?.droneDurationSec,
    });
  };

  /** Fire symmetrically on outer or inner mirrored wings peaking dead-on `breakTime` */
  const fireMirroredWings = (
    breakTime: number,
    depthFromEdge: number,
    itemId: string,
    chemLeft: ChemicalSaltId,
    chemRight: ChemicalSaltId,
    tiltRad: number,
    hexLeft?: string,
    hexRight?: string,
  ) => {
    const lIdx = Math.min(N - 1, Math.max(0, depthFromEdge));
    const rIdx = Math.min(N - 1, Math.max(0, N - 1 - depthFromEdge));
    pushAtBreak(lIdx, breakTime, itemId, chemLeft, { angleOffset: -tiltRad, customHex: hexLeft });
    if (rIdx !== lIdx) {
      pushAtBreak(rIdx, breakTime, itemId, chemRight, { angleOffset: tiltRad, customHex: hexRight });
    }
  };

  /** Sweep left-to-right (or reverse) across every active barge */
  const fireSweep = (
    startBreakTime: number,
    stepSec: number,
    reverse: boolean,
    itemId: string,
    chemicalId: ChemicalSaltId,
    customHex?: string,
    tiltSpanRad = 0,
  ) => {
    for (let i = 0; i < N; i++) {
      const idx = reverse ? N - 1 - i : i;
      const u = N > 1 ? (idx / (N - 1)) * 2 - 1 : 0;
      pushAtBreak(idx, startBreakTime + i * stepSec, itemId, chemicalId, {
        angleOffset: u * tiltSpanRad,
        customHex,
      });
    }
  };

  /** Fire full-bay Philippine Flag Tricolor line: Left Blue | Center Gold | Right Crimson */
  const fireTricolorLine = (
    breakTime: number,
    leftItem: string,
    centerItem: string,
    rightItem: string,
    tiltSpanRad = 0.06,
  ) => {
    for (let i = 0; i < N; i++) {
      const isLeft = i < mid;
      const isCenter = i === mid;
      const itemId = isCenter ? centerItem : isLeft ? leftItem : rightItem;
      const chem: ChemicalSaltId = isCenter ? 'sodium' : isLeft ? 'copper' : 'strontium';
      const hex = isCenter ? PH_SUN_GOLD : isLeft ? PH_ROYAL_BLUE : PH_SCARLET_RED;
      pushAtBreak(i, breakTime, itemId, chem, {
        angleOffset: (i - mid) * tiltSpanRad,
        customHex: hex,
      });
    }
  };

  // =========================================================================
  // 1. GRANDIOSE CINEMATIC INTRO (0:00 – 0:31)
  // =========================================================================
  // 0:00 – 0:08 | Dawn Awakening: full-width low golden fountain wall across ALL active barges
  // flanking a towering dead-center SampaguitaWaterfall + two pure-white pearl strobe mines rising softly behind
  for (let i = 0; i < N; i++) {
    const u = N > 1 ? (i / (N - 1)) * 2 - 1 : 0;
    pushAtBreak(i, 0.3, 'us_fountain', 'sodium', {
      angleOffset: u * 0.06,
      customHex: i % 2 === 0 ? PH_SUN_GOLD : PH_AMBER,
    });
  }
  pushAtBreak(mid, 2.2, 'ph_sampaguita_waterfall', 'magnesium', { customHex: PH_PEARL_WHITE });
  fireMirroredWings(1.8, Math.max(0, mid - 1), 'us_ground_mine', 'magnesium', 'magnesium', 0.08, PH_PEARL_WHITE, PH_PEARL_WHITE);
  fireMirroredWings(4.8, Math.max(0, mid - 1), 'us_ground_mine', 'magnesium', 'magnesium', 0.10, PH_PEARL_WHITE, PH_PEARL_WHITE);

  // 0:08 – 0:15 | Island Call: sweeping outer-wing golden Falling Leaves + slow rising silver comet arcs fanning outward from center
  fireMirroredWings(8.2, 0, 'jp_falling_leaves_autumn', 'sodium', 'sodium', 0.18, PH_SUN_GOLD, PH_SUN_GOLD);
  fireMirroredWings(11.0, 1, 'jp_falling_leaves_autumn', 'sodium', 'sodium', 0.14, PH_CHAMPAGNE, PH_CHAMPAGNE);
  [8.6, 10.2, 11.8, 13.4].forEach((ct, ci) => {
    const depth = Math.min(Math.floor(N / 2), ci);
    fireMirroredWings(
      ct,
      Math.max(0, mid - depth),
      'sp_comet_slice',
      'titanium',
      'titanium',
      0.10 + depth * 0.08,
      PH_SILVER,
      PH_PEARL_WHITE,
    );
  });

  // 0:15 – 0:20 | The Incoming Tide (Riser): layered dual ArchipelagoWave
  // (deep turquoise low mines + electric cyan/white angled Z_ZIPPER comets accelerating smoothly into the drop)
  for (let i = 0; i < N; i++) {
    const frac = N > 1 ? i / (N - 1) : 0.5;
    const accelOffset = i * 0.60 - i * i * 0.020;
    const waveHex = frac < 0.35 ? '#0D8FB8' : frac < 0.72 ? PH_TURQUOISE : PH_PEARL_WHITE;
    const waveChem: ChemicalSaltId = frac < 0.72 ? 'copper' : 'magnesium';
    pushAtBreak(i, 15.0 + accelOffset, 'ph_archipelago_wave', waveChem, {
      angleOffset: (frac - 0.5) * 0.22,
      customHex: waveHex,
    });
  }
  pushAtBreak(Math.max(0, mid - 1), 15.4, 'us_z_fan_comet_zipper', 'copper', {
    emitterPattern: 'Z_ZIPPER',
    patternColors: ['copper', 'magnesium', 'copper'],
    zipperStepMs: 92,
    customHex: PH_TURQUOISE,
  });
  pushAtBreak(Math.min(N - 1, mid + 1), 17.1, 'us_z_fan_comet_zipper', 'copper', {
    emitterPattern: 'Z_ZIPPER',
    patternColors: ['copper', 'titanium', 'magnesium'],
    zipperStepMs: 74,
    customHex: PH_TURQUOISE,
  });
  pushAtBreak(mid, 18.6, 'us_z_fan_comet_zipper', 'magnesium', {
    emitterPattern: 'Z_ZIPPER',
    patternColors: ['copper', 'magnesium', 'titanium'],
    zipperStepMs: 56,
    customHex: PH_ICE_WHITE,
  });

  // 0:20 – 0:31 | Monumental Beat Drop: full-bay Royal Blue / Sun Gold / Scarlet Crimson mine wall
  // + triple-staggered 12" Titanium Salute + kick-locked W_SHAPE tricolor slices & 14" Gold Brocade Crown downbeats
  fireTricolorLine(20.0, 'es_crackling_ground_mine', 'es_crackling_ground_mine', 'es_crackling_ground_mine', 0.06);
  // Triple-staggered 12" Titanium Salute slamming 0:20
  pushAtBreak(0, 20.0, 'us_titanium_salute_rack_25', 'titanium', { angleOffset: -0.16, customHex: '#FFFFFF' });
  pushAtBreak(mid, 20.18, 'us_titanium_salute_rack_25', 'titanium', { angleOffset: 0, customHex: '#FFFFFF' });
  pushAtBreak(N - 1, 20.36, 'us_titanium_salute_rack_25', 'titanium', { angleOffset: 0.16, customHex: '#FFFFFF' });
  pushAtBreak(mid, 20.05, 'us_w_shape_zipper', 'sodium', {
    emitterPattern: 'W_SHAPE',
    patternColors: ['copper', 'sodium', 'strontium'],
  });

  // Punchy kick-locked W_SHAPE tricolor slices + towering 14" Gold Brocade Crown downbeats straight into 0:31
  const introKicks = [21.5, 23.0, 24.5, 26.0, 27.5, 29.0, 30.2];
  introKicks.forEach((kb, ki) => {
    const wBarge = ki % 3 === 0 ? mid : ki % 3 === 1 ? Math.max(0, mid - 1) : Math.min(N - 1, mid + 1);
    pushAtBreak(wBarge, kb, 'us_w_shape_zipper', 'sodium', {
      emitterPattern: 'W_SHAPE',
      patternColors: ki % 2 === 0 ? ['copper', 'sodium', 'strontium'] : ['strontium', 'sodium', 'copper'],
    });
    if (ki % 2 === 0) {
      pushAtBreak(mid, kb, 'cn_brocade_crown', 'sodium', { customHex: PH_SUN_GOLD });
      fireMirroredWings(kb + 0.1, 0, 'cn_brocade_crown', 'sodium', 'sodium', 0.18, PH_SUN_GOLD, PH_CHAMPAGNE);
    } else {
      fireMirroredWings(kb, 1, 'cn_brocade_crown', 'sodium', 'sodium', 0.16, PH_SUN_GOLD, PH_SUN_GOLD);
      fireMirroredWings(kb + 0.15, 0, 'es_crackling_ground_mine', 'copper', 'strontium', 0.14, PH_ROYAL_BLUE, PH_SCARLET_RED);
    }
  });

  // =========================================================================
  // 0:31 – 0:37 | OPENING VERSE ("Minsan natuwa ang May Likha / Pitong libong pulo")
  // =========================================================================
  pushAtBreak(mid, 31.6, 'ph_pearl_of_the_orient', 'magnesium', { customHex: PH_PEARL_WHITE });
  fireSweep(31.4, 0.62, false, 'ph_archipelago_wave', 'copper', PH_TURQUOISE, 0.16);

  // =========================================================================
  // 0:37 – 1:01 | VERSE 1 CONTINUATION (Clear 1:01 beat for crisp dark breath before 1:02 Flag Reveal!)
  // =========================================================================
  fireMirroredWings(38.0, 0, 'cn_horsetail_waterfall', 'copper', 'copper', 0.18, PH_TURQUOISE, PH_TURQUOISE);
  fireMirroredWings(42.5, 1, 'cn_horsetail_waterfall', 'copper', 'copper', 0.14, PH_TURQUOISE, PH_TURQUOISE);
  fireSweep(46.8, 0.88, false, 'es_nit_del_foc_crossette', 'magnesium', PH_PEARL_WHITE, 0.14);
  pushAtBreak(mid, 54.4, 'ph_bahaghari_arch', 'sodium', { angleOffset: 0 });
  fireMirroredWings(57.8, 1, 'ph_bahaghari_arch', 'copper', 'strontium', 0.12);
  fireMirroredWings(59.2, 0, 'us_ground_mine', 'copper', 'strontium', 0.18, PH_ROYAL_BLUE, PH_SCARLET_RED);
  // 1:00.5 – 1:01.9 intentionally dark breath before monumental 1:02 Chorus 1 Flag Reveal!

  // =========================================================================
  // 1:02 – 1:24 | CHORUS 1 ("Piliin mo rin ang Pilipinas / Kapuluang kwintas ng perlas")
  // 1:02 – 1:12: HUGE FLAG REVEAL CURTAIN + BRISK ALTERNATING TRICOLOR COMET CHASES
  // =========================================================================
  // 1:02.0 (62.0s) — Synchronized Full-Bay Flag Curtain:
  //   Left Wing: Royal Blue (#0038A8) W_SHAPE slices + Brocade/Crossette breaks
  //   Center: Towering 16" Gold Kamuro crowned by crisp pure-white pearl strobe peonies (kwintas ng perlas)
  //   Right Wing: Scarlet Crimson (#CE1126) W_SHAPE slices + Dahlia/Brocade breaks
  for (let i = 0; i < N; i++) {
    if (i < mid) {
      pushAtBreak(i, 62.0, 'us_w_shape_zipper', 'copper', {
        emitterPattern: 'W_SHAPE',
        patternColors: ['copper', 'copper', 'copper'],
        customHex: PH_ROYAL_BLUE,
      });
      pushAtBreak(i, 62.05, i === 0 ? 'cn_brocade_crown' : 'es_nit_del_foc_crossette', 'copper', {
        angleOffset: (i - mid) * 0.08,
        customHex: PH_ROYAL_BLUE,
      });
    } else if (i === mid) {
      pushAtBreak(mid, 62.0, 'jp_nishiki_kamuro', 'sodium', { customHex: PH_SUN_GOLD });
      pushAtBreak(mid, 62.35, 'it_strobe', 'magnesium', { customHex: PH_PEARL_WHITE });
      fireMirroredWings(62.45, Math.max(0, mid - 1), 'it_strobe', 'magnesium', 'magnesium', 0.10, PH_PEARL_WHITE, PH_PEARL_WHITE);
    } else {
      pushAtBreak(i, 62.0, 'us_w_shape_zipper', 'strontium', {
        emitterPattern: 'W_SHAPE',
        patternColors: ['strontium', 'strontium', 'strontium'],
        customHex: PH_SCARLET_RED,
      });
      pushAtBreak(i, 62.05, i === N - 1 ? 'cn_brocade_crown' : 'cn_dahlia', 'strontium', {
        angleOffset: (i - mid) * 0.08,
        customHex: PH_SCARLET_RED,
      });
    }
  }
  pushAtBreak(mid, 62.25, 'ph_fiesta_bandera_streamers', 'copper', { angleOffset: 0 });

  // 1:04 – 1:12 (64–72s) — Brisk alternating left-to-right tricolor comet chases for stadium scale
  fireSweep(64.0, 0.16, false, 'sp_comet_slice', 'copper', PH_ROYAL_BLUE, 0.18);
  fireSweep(65.6, 0.16, true, 'sp_comet_slice', 'strontium', PH_SCARLET_RED, 0.18);
  fireSweep(67.2, 0.16, false, 'sp_comet_slice', 'sodium', PH_SUN_GOLD, 0.18);
  fireTricolorLine(68.8, 'cn_brocade_crown', 'jp_kamuro', 'cn_dahlia', 0.07);
  fireSweep(69.8, 0.15, true, 'us_z_fan_comet_zipper', 'copper', PH_ROYAL_BLUE, 0.20);
  pushAtBreak(mid, 71.2, 'ph_perlas_strobe_curtain', 'magnesium', { customHex: PH_PEARL_WHITE });

  // 1:12 – 1:24 (72–84s) — Chorus 1 second phrase
  [74.4, 78.6, 82.0].forEach((bt, bi) => {
    if (bi % 2 === 0) {
      fireTricolorLine(bt, 'jp_chrysanthemum', 'jp_nishiki_kamuro', 'cn_brocade_crown', 0.065);
      pushAtBreak(mid, bt + 0.3, 'ph_fiesta_bandera_streamers', 'copper', { angleOffset: 0 });
      fireMirroredWings(bt + 1.5, 1, 'it_strobe', 'magnesium', 'magnesium', 0.22, PH_PEARL_WHITE, PH_PEARL_WHITE);
    } else {
      fireMirroredWings(bt, 0, 'cn_brocade_crown', 'copper', 'strontium', 0.26, PH_ROYAL_BLUE, PH_SCARLET_RED);
      pushAtBreak(mid, bt, 'jp_kamuro', 'sodium', { customHex: PH_SUN_GOLD });
      pushAtBreak(mid, bt + 1.4, 'ph_perlas_strobe_curtain', 'magnesium', { customHex: PH_PEARL_WHITE });
    }
  });

  // =========================================================================
  // 1:24 – 1:31 | SECOND VERSE ("Kasayahang 'di mapatid / Ramdam sa bawat awit")
  // =========================================================================
  pushAtBreak(mid, 84.4, 'it_farfalle', 'sodium', { customHex: PH_SUN_GOLD });
  for (let d = 1; d <= Math.floor(N / 2); d++) {
    fireMirroredWings(84.6 + d * 0.38, mid - d, 'it_farfalle', 'barium', 'sodium', 0.14 + d * 0.05, PH_EMERALD, PH_SUN_GOLD);
  }
  fireMirroredWings(87.2, 1, 'cn_dahlia', 'barium', 'sodium', 0.20, PH_EMERALD, PH_SUN_GOLD);
  pushAtBreak(mid, 89.2, 'ph_parol_kaleidoscope', 'sodium', { customHex: PH_SUN_GOLD });

  // =========================================================================
  // 1:31 – 2:00 (91–120s) | CHORUS 2 — BAYANIHAN & FESTIVAL SPIRIT (UNITY IN COLOR)
  // Joyful Pampanga parols + Sinulog / Ati-Atihan rhythm:
  // Alternating L/R call-and-response wide emerald, gold & crimson ParolKaleidoscope
  // paired with rhythmic W_SHAPE comet fans stepping inward (outer wings -> center),
  // backed by twinkling pearl-white ground strobes.
  // =========================================================================
  const bayanihanBeats = [91.4, 96.2, 101.0, 105.8, 110.6, 115.2];
  const parolTrio: Array<{ chem: ChemicalSaltId; hex: string }> = [
    { chem: 'barium', hex: PH_EMERALD },
    { chem: 'sodium', hex: PH_SUN_GOLD },
    { chem: 'strontium', hex: PH_SCARLET_RED },
  ];
  bayanihanBeats.forEach((bt, bi) => {
    const leftSide = bi % 2 === 0;
    const cA = parolTrio[bi % 3];
    const cB = parolTrio[(bi + 1) % 3];
    const cC = parolTrio[(bi + 2) % 3];

    // Alternating left-right call-and-response ParolKaleidoscope multi-ring shells
    const callIdx = leftSide ? Math.min(1, N - 1) : Math.max(0, N - 2);
    const respIdx = leftSide ? Math.max(0, N - 2) : Math.min(1, N - 1);
    pushAtBreak(callIdx, bt, 'ph_parol_kaleidoscope', cA.chem, {
      angleOffset: leftSide ? -0.14 : 0.14,
      customHex: cA.hex,
    });
    pushAtBreak(respIdx, bt + 1.35, 'ph_parol_kaleidoscope', cB.chem, {
      angleOffset: leftSide ? 0.14 : -0.14,
      customHex: cB.hex,
    });
    if (bi % 2 === 1) {
      pushAtBreak(mid, bt + 2.4, 'ph_parol_kaleidoscope', cC.chem, {
        angleOffset: 0,
        customHex: cC.hex,
      });
    }

    // Rhythmic W_SHAPE comet fans stepping inward (outer wings -> inner wings -> center)
    const maxStep = Math.max(1, mid);
    for (let step = 0; step <= maxStep; step++) {
      const stepTime = bt + 0.45 + step * 0.55;
      const lIdx = Math.min(mid, step);
      const rIdx = Math.max(mid, N - 1 - step);
      const fanCols: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId] =
        step % 2 === 0 ? ['barium', 'sodium', 'strontium'] : ['strontium', 'sodium', 'barium'];
      pushAtBreak(lIdx, stepTime, 'us_w_shape_zipper', 'sodium', {
        emitterPattern: 'W_SHAPE',
        patternColors: fanCols,
      });
      if (rIdx !== lIdx) {
        pushAtBreak(rIdx, stepTime, 'us_w_shape_zipper', 'sodium', {
          emitterPattern: 'W_SHAPE',
          patternColors: fanCols,
        });
      }
    }

    // Twinkling pearl-white ground strobes anchoring the bay waterline
    fireMirroredWings(bt + 0.2, 0, 'us_ground_mine', 'magnesium', 'magnesium', 0.12, PH_PEARL_WHITE, PH_PEARL_WHITE);
    fireMirroredWings(bt + 2.1, Math.max(0, mid - 1), 'it_strobe', 'magnesium', 'magnesium', 0.16, PH_PEARL_WHITE, PH_PEARL_WHITE);
  });

  // =========================================================================
  // 2:00 – 2:33 (120–153s) | VERSE 3 — PAG-ASA AT TAHANAN (WARMTH, HEARTH & HERITAGE)
  // HARD SINGLE-LAYER RULE: One clean DroneSwarmEmitter per icon with mandatory >=0.85s
  // clean fade-out handoff gaps between shapes. Physical shells stay strictly low & outer!
  //   Sampaguita (121.0–129.6s) -> fade 0.8s -> Barong/Salakot (131.4–140.0s) -> fade 0.8s -> Golden Dove (141.8–151.0s)
  // =========================================================================
  const PH_WARM_AMBER = '#FF9A3C';
  const outerLeft = 0;
  const outerRight = N - 1;

  // Icon 1 (2:01 – 2:09.6): Sampaguita Drone ALONE + low waterline SampaguitaWaterfall + outer Palm fronds
  pushAtBreak(mid, 121.0, 'drone_sampaguita', 'magnesium', {
    droneFormation: 'sampaguita',
    droneDurationSec: 8.6,
  });
  fireMirroredWings(121.8, 0, 'us_fountain', 'sodium', 'sodium', 0.06, PH_WARM_AMBER, PH_CHAMPAGNE);
  pushAtBreak(mid, 122.0, 'ph_sampaguita_waterfall', 'magnesium', { customHex: PH_CHAMPAGNE });
  pushAtBreak(outerLeft, 124.2, 'us_palm_tree', 'sodium', { angleOffset: -0.22, customHex: PH_WARM_AMBER });
  pushAtBreak(outerRight, 127.8, 'us_palm_tree', 'sodium', { angleOffset: 0.22, customHex: PH_CHAMPAGNE });

  // Icon 2 (2:11.4 – 2:20.0): Barong & Salakot Drone ALONE (zero duplicate pyrotechnic shell!) + low waterline glow
  pushAtBreak(mid, 131.4, 'drone_barong_salakot', 'sodium', {
    droneFormation: 'barong_salakot',
    droneDurationSec: 8.6,
  });
  fireMirroredWings(133.0, 0, 'ph_sampaguita_waterfall', 'magnesium', 'magnesium', 0.16, PH_PEARL_WHITE, PH_CHAMPAGNE);
  pushAtBreak(outerLeft, 136.4, 'us_palm_tree', 'sodium', { angleOffset: -0.24, customHex: PH_ROSE_GOLD });
  pushAtBreak(outerRight, 138.6, 'us_ground_mine', 'magnesium', { angleOffset: 0.14, customHex: PH_CHAMPAGNE });

  // Icon 3 (2:21.8 – 2:31.0): Rising Golden Dove of Peace Drone ALONE (fades cleanly to 0 before 2:33 Bridge!)
  pushAtBreak(mid, 141.8, 'drone_dove', 'sodium', {
    droneFormation: 'dove',
    droneDurationSec: 9.2,
  });
  pushAtBreak(outerRight, 143.4, 'us_palm_tree', 'sodium', { angleOffset: 0.22, customHex: PH_WARM_AMBER });
  fireMirroredWings(145.2, 0, 'ph_sampaguita_waterfall', 'magnesium', 'magnesium', 0.18, PH_CHAMPAGNE, PH_PEARL_WHITE);
  fireMirroredWings(148.2, 0, 'us_ground_mine', 'sodium', 'sodium', 0.20, PH_ROSE_GOLD, PH_CHAMPAGNE);
  pushAtBreak(outerLeft, 149.8, 'us_palm_tree', 'sodium', { angleOffset: -0.22, customHex: PH_CHAMPAGNE });

  // =========================================================================
  // 2:33 – 2:49 | CELESTIAL BRIDGE ("Dito ay itinadhana / Araw, buwan at mga tala")
  // HARD SINGLE-LAYER RULE: 8-Ray Sun -> clean fade -> Moonlight Crescent -> clean fade -> Three Stars
  // Zero pyrotechnic icon duplicates! Pitch-dark center sky framed only by outer low mines & Perlas strobes.
  // =========================================================================
  // 2:33.2 – 2:37.2: 8-Ray Philippine Sun Drone ALONE (fades cleanly 157.2–158.0s)
  pushAtBreak(mid, 153.2, 'drone_sun_8ray', 'sodium', {
    droneFormation: 'philippine_sun',
    droneDurationSec: 4.0,
  });
  fireMirroredWings(153.4, 0, 'us_ground_mine', 'sodium', 'sodium', 0.22, PH_SUN_GOLD, PH_SUN_GOLD);

  // 2:38.6 – 2:42.2: Moonlight Crescent Drone ALONE (fades cleanly 162.2–163.0s)
  pushAtBreak(mid, 158.6, 'drone_moonlight_crescent', 'titanium', {
    droneFormation: 'moonlight_crescent',
    droneDurationSec: 3.6,
  });
  fireMirroredWings(158.8, 0, 'us_ground_mine', 'titanium', 'titanium', 0.24, PH_SILVER, PH_SILVER);

  // 2:43.6 – 2:48.0: Three Stars Drone ALONE (fades cleanly 168.0–168.8s before 2:49 Rap Drop!)
  pushAtBreak(mid, 163.6, 'drone_three_stars', 'sodium', {
    droneFormation: 'three_stars',
    droneDurationSec: 4.4,
  });
  fireMirroredWings(163.8, 0, 'ph_perlas_strobe_curtain', 'titanium', 'titanium', 0.24, PH_ICE_WHITE, PH_ICE_WHITE);
  fireMirroredWings(166.2, 0, 'us_ground_mine', 'titanium', 'titanium', 0.24, '#FFFFFF', '#FFFFFF');

  // =========================================================================
  // 2:49 – 3:18 | ENGLISH RAP DROP & FIESTA BREAKDOWN
  // Clean single-layer Drone Hero Silhouettes (Haribon -> Rizal -> Bonifacio) with >=0.9s fade gaps!
  // =========================================================================
  for (let i = 0; i < N; i++) {
    pushAtBreak(i, 169.0, 'es_crackling_ground_mine', i % 2 === 0 ? 'sodium' : 'strontium', {
      angleOffset: (i - mid) * 0.05,
      customHex: i % 2 === 0 ? PH_SUN_GOLD : PH_SCARLET_RED,
    });
  }
  pushAtBreak(mid, 169.0, 'us_titanium_salute_rack_25', 'titanium', { customHex: '#FFFFFF' });
  fireSweep(169.6, 0.14, false, 'us_single_shot_gold_slice', 'sodium', PH_SUN_GOLD, 0.22);
  fireSweep(170.9, 0.14, true, 'us_single_shot_red_slice', 'strontium', PH_SCARLET_RED, 0.22);
  fireSweep(172.1, 0.14, false, 'us_single_shot_cyan_slice', 'copper', PH_ROYAL_BLUE, 0.22);

  // Hero 1: Soaring Philippine Eagle (Haribon) Drone ALONE (174.6 – 179.8s -> fades to 0 by 180.6s)
  pushAtBreak(mid, 174.6, 'drone_haribon', 'sodium', {
    droneFormation: 'haribon',
    droneDurationSec: 5.2,
  });
  fireMirroredWings(174.8, 0, 'us_ground_mine', 'copper', 'strontium', 0.24, PH_ROYAL_BLUE, PH_SCARLET_RED);
  fireMirroredWings(177.2, 0, 'sp_stadium_comet_vwall', 'sodium', 'sodium', 0.24, PH_SUN_GOLD, PH_SUN_GOLD);

  // Hero 2: Dr. José Rizal Drone ALONE (181.6 – 186.8s -> fades to 0 by 187.6s)
  pushAtBreak(mid, 181.6, 'drone_rizal', 'sodium', {
    droneFormation: 'rizal',
    droneDurationSec: 5.2,
  });
  fireMirroredWings(181.8, 0, 'us_ground_mine', 'sodium', 'sodium', 0.24, PH_SUN_GOLD, PH_CHAMPAGNE);
  fireMirroredWings(184.4, 0, 'sp_stadium_comet_vwall', 'strontium', 'copper', 0.26, PH_SCARLET_RED, PH_ROYAL_BLUE);

  // Hero 3: Gat Andrés Bonifacio Drone ALONE (188.6 – 193.6s -> fades to 0 by 194.4s)
  pushAtBreak(mid, 188.6, 'drone_bonifacio', 'sodium', {
    droneFormation: 'bonifacio',
    droneDurationSec: 5.0,
  });
  fireMirroredWings(188.8, 0, 'es_crackling_ground_mine', 'strontium', 'sodium', 0.24, PH_SCARLET_RED, PH_SUN_GOLD);
  fireMirroredWings(191.4, 0, 'us_ground_mine', 'barium', 'sodium', 0.26, PH_EMERALD, PH_AMBER);

  // Crisp 7-hit staggered comet ripple for "7,107 islands" (after Bonifacio fades cleanly)
  for (let k = 0; k < 7; k++) {
    const idx = k % N;
    const hex = k % 3 === 0 ? PH_SUN_GOLD : k % 3 === 1 ? PH_ROYAL_BLUE : PH_SCARLET_RED;
    const chem: ChemicalSaltId = k % 3 === 0 ? 'sodium' : k % 3 === 1 ? 'copper' : 'strontium';
    pushAtBreak(idx, 194.5 + k * 0.20, 'sp_comet_slice', chem, {
      angleOffset: (idx - mid) * 0.08,
      customHex: hex,
    });
  }
  fireSweep(196.2, 0.14, true, 'us_z_fan_comet_zipper', 'sodium', PH_AMBER, 0.22);

  // =========================================================================
  // 3. FRESH, NON-REDUNDANT 3:18 – 4:02 (4 DISTINCT MOVEMENTS)
  // =========================================================================
  // Movement 1: 3:18 – 3:29 (198–209s) | Spinning Parol Matrix
  const matrixTilt = 0.489; // exact ±28°
  [198.2, 201.4, 204.6, 207.2].forEach((mt) => {
    fireMirroredWings(mt, 0, 'us_ground_mine', 'titanium', 'titanium', 0.18, PH_SILVER, PH_SILVER);
    fireMirroredWings(mt, 1, 'ph_fiesta_bandera_streamers', 'copper', 'strontium', -matrixTilt, PH_ROYAL_BLUE, PH_SCARLET_RED);
    pushAtBreak(mid, mt + 0.5, 'ph_parol_kaleidoscope', 'sodium', { customHex: PH_SUN_GOLD });
  });

  // Movement 2: 3:29 – 3:40 (209–220s) | Haribon Ascent
  // HARD SINGLE-LAYER RULE: Crisp soaring Philippine Eagle Drone ALONE against pitch-dark center sky,
  // flanked strictly below and to the outer sides by parting Ocean Cyan & Pearl White Horsetail wings & V_SHAPE fans!
  pushAtBreak(mid, 209.8, 'drone_haribon', 'sodium', {
    droneFormation: 'haribon',
    droneDurationSec: 8.8,
  });
  fireMirroredWings(210.4, 0, 'sp_stadium_comet_vwall', 'copper', 'magnesium', 0.24, PH_TURQUOISE, PH_PEARL_WHITE);
  fireMirroredWings(211.2, 0, 'cn_horsetail_waterfall', 'copper', 'magnesium', 0.26, PH_TURQUOISE, PH_PEARL_WHITE);
  fireMirroredWings(213.6, 1, 'us_ground_mine', 'copper', 'magnesium', 0.22, PH_TURQUOISE, PH_PEARL_WHITE);
  fireMirroredWings(215.8, 0, 'cn_horsetail_waterfall', 'copper', 'copper', 0.28, PH_TURQUOISE, PH_TURQUOISE);
  fireMirroredWings(217.4, 0, 'us_ground_mine', 'magnesium', 'magnesium', 0.24, PH_PEARL_WHITE, PH_PEARL_WHITE);

  // Movement 3: 3:40 – 3:51 (220–231s) | Chromatic Morph Domino
  // Tight 1/4-note L->R domino (0 -> N-1) of color-changing Ghost Shell Chrysanthemums (White -> Royal Blue -> Sun Gold -> Crimson)
  // while a low ArchipelagoWave races R->L (N-1 -> 0) underneath!
  const morphPalette: Array<{ hex: string; chem: ChemicalSaltId }> = [
    { hex: PH_PEARL_WHITE, chem: 'magnesium' },
    { hex: PH_ROYAL_BLUE, chem: 'copper' },
    { hex: PH_SUN_GOLD, chem: 'sodium' },
    { hex: PH_SCARLET_RED, chem: 'strontium' },
  ];
  for (let wave = 0; wave < 2; wave++) {
    const wt = 220.4 + wave * 5.0;
    for (let i = 0; i < N; i++) {
      const m = morphPalette[(i + wave) % morphPalette.length];
      pushAtBreak(i, wt + i * 0.48, 'jp_ghost_half_split', m.chem, {
        angleOffset: (i - mid) * 0.06,
        customHex: m.hex,
      });
      // Opposing low ArchipelagoWave racing R -> L underneath
      const revIdx = N - 1 - i;
      pushAtBreak(revIdx, wt + i * 0.48, 'ph_archipelago_wave', 'copper', {
        angleOffset: (revIdx - mid) * 0.08,
        customHex: i % 2 === 0 ? PH_TURQUOISE : PH_PEARL_WHITE,
      });
    }
  }

  // Movement 4: 3:51 – 4:02 (231–242s) | Vertical Cathedrals
  // Staggered alternating 1-3-5-7 / 2-4-6 Gold Brocade Crown + Double-Break Cylinder pillars crowned by PerlasStrobeCurtain
  [231.2, 234.4, 237.4].forEach((ct, ci) => {
    const oddPhase = ci % 2 === 0;
    for (let i = 0; i < N; i++) {
      const isPillar = oddPhase ? i % 2 === 0 : i % 2 === 1;
      if (!isPillar) continue;
      pushAtBreak(i, ct, 'cn_brocade_crown', 'sodium', {
        angleOffset: 0,
        customHex: PH_SUN_GOLD,
      });
      pushAtBreak(i, ct + 0.35, 'it_multi_break', 'sodium', {
        angleOffset: 0,
        customHex: PH_CHAMPAGNE,
      });
    }
    pushAtBreak(mid, ct + 1.25, 'ph_perlas_strobe_curtain', 'magnesium', { customHex: '#FFFFFF' });
  });

  // Snap into a SINGLE massive 18° (0.314 rad) outward fan at 4:00 – 4:02 straight into the 4:02–4:10 crescendo!
  for (let i = 0; i < N; i++) {
    const u = N > 1 ? (i / (N - 1)) * 2 - 1 : 0;
    pushAtBreak(i, 240.2, 'cn_brocade_crown', i < mid ? 'copper' : i === mid ? 'sodium' : 'strontium', {
      angleOffset: u * 0.314,
      customHex: i < mid ? PH_ROYAL_BLUE : i === mid ? PH_SUN_GOLD : PH_SCARLET_RED,
    });
  }

  // =========================================================================
  // 4:02 – 4:14 (242–254s) | RELENTLESS DOUBLE-WAVE 16" GOLD KAMURO + WILLOW + Z_ZIPPER CRESCENDO
  // =========================================================================
  fireSweep(242.0, 0.22, false, 'jp_nishiki_kamuro', 'sodium', PH_SUN_GOLD, 0.14);
  fireSweep(243.6, 0.22, true, 'jp_willow', 'sodium', PH_CHAMPAGNE, 0.16);
  pushAtBreak(mid, 245.2, 'us_z_fan_comet_zipper', 'sodium', {
    emitterPattern: 'Z_ZIPPER',
    patternColors: ['copper', 'sodium', 'strontium'],
    zipperStepMs: 92,
  });
  fireSweep(246.0, 0.20, false, 'jp_nishiki_kamuro', 'sodium', PH_SUN_GOLD, 0.18);
  fireSweep(247.8, 0.20, true, 'jp_willow', 'sodium', PH_CHAMPAGNE, 0.18);
  fireMirroredWings(249.4, 1, 'us_z_fan_comet_zipper', 'sodium', 'sodium', 0.16, PH_SUN_GOLD, PH_SUN_GOLD);
  fireSweep(250.2, 0.18, false, 'jp_nishiki_kamuro', 'sodium', PH_SUN_GOLD, 0.20);
  pushAtBreak(mid, 252.0, 'us_z_fan_comet_zipper', 'sodium', {
    emitterPattern: 'Z_ZIPPER',
    patternColors: ['sodium', 'magnesium', 'sodium'],
    zipperStepMs: 62,
  });
  fireMirroredWings(252.6, 0, 'jp_willow', 'sodium', 'sodium', 0.22, PH_SUN_GOLD, PH_CHAMPAGNE);
  pushAtBreak(mid, 253.2, 'jp_nishiki_kamuro', 'sodium', { customHex: PH_SUN_GOLD });

  // =========================================================================
  // 4:14 – 4:15 (254–255s) | CRISP ~1.0s DARK BREATH + LONE RISING GOLDEN WHISTLE COMET
  // =========================================================================
  pushAtBreak(mid, 254.95, 'es_whistle', 'sodium', {
    angleOffset: 0,
    customHex: PH_SUN_GOLD,
    riseTimeOverride: 1.05,
  });

  // =========================================================================
  // 4:15 – 4:25 (255–265s) | CLEAN SINGLE PILIPINAS TRICOLOR DRONE FORMATION + MAXIMUM PAYOFF
  // HARD SINGLE-LAYER RULE: ONE single razor-sharp PILIPINAS drone formation ALONE (ZERO duplicate text shell!).
  // Framed strictly below and to the outer sides by full-bay tricolor mines, ±28° golden V_SHAPE wings,
  // 3 synchronized Titanium Salute chords (BOOM — BOOM — BOOM), and dense PerlasStrobeCurtain glitter rain!
  // =========================================================================
  pushAtBreak(mid, 255.0, 'drone_pilipinas', 'sodium', {
    droneFormation: 'pilipinas_text',
    droneDurationSec: 9.8,
  });

  // Massive full-bay tricolor mine wall strictly along the low bay horizon
  [255.2, 256.8, 258.4, 260.0].forEach((mt) => {
    fireTricolorLine(mt, 'us_ground_mine', 'us_ground_mine', 'us_ground_mine', 0.06);
  });

  // Wide ±28° golden V_SHAPE comet wings shooting outward from the outer edges (never crossing through the letters!)
  [255.4, 257.4, 259.4].forEach((vt) => {
    pushAtBreak(0, vt, 'sp_stadium_comet_vwall', 'sodium', {
      angleOffset: -0.14,
      emitterPattern: 'V_SHAPE',
      patternColors: ['sodium', 'sodium', 'sodium'],
      customHex: PH_SUN_GOLD,
    });
    if (N > 1) {
      pushAtBreak(N - 1, vt, 'sp_stadium_comet_vwall', 'sodium', {
        angleOffset: 0.14,
        emitterPattern: 'V_SHAPE',
        patternColors: ['sodium', 'sodium', 'sodium'],
        customHex: PH_SUN_GOLD,
      });
    }
  });

  // 3 synchronized Titanium Salute chords (BOOM — BOOM — BOOM) on outer/mid framing bays
  fireMirroredWings(260.6, 0, 'us_titanium_salute_rack_25', 'titanium', 'titanium', 0.26, '#FFFFFF', '#FFFFFF'); // BOOM 1
  fireMirroredWings(261.8, 1, 'us_titanium_salute_rack_25', 'titanium', 'titanium', 0.22, '#FFFFFF', '#FFFFFF'); // BOOM 2
  fireMirroredWings(263.0, 0, 'us_titanium_salute_rack_25', 'titanium', 'titanium', 0.26, '#FFFFFF', '#FFFFFF'); // BOOM 3

  // Dense pure-white PerlasStrobeCurtain glitter rain drifting gracefully down into Manila Bay through 4:25
  fireMirroredWings(261.6, 0, 'ph_perlas_strobe_curtain', 'magnesium', 'magnesium', 0.20, '#FFFFFF', '#FFFFFF');
  fireMirroredWings(262.6, 1, 'ph_perlas_strobe_curtain', 'magnesium', 'magnesium', 0.16, PH_PEARL_WHITE, PH_PEARL_WHITE);
  fireMirroredWings(263.2, 0, 'ph_sampaguita_waterfall', 'magnesium', 'magnesium', 0.16, PH_PEARL_WHITE, PH_PEARL_WHITE);

  return cues.sort((a, b) => (a.launchTime ?? a.timeSeconds) - (b.launchTime ?? b.timeSeconds));
}

export const PILIIN_MO_PRESET: ShowPreset = {
  id: 'piliin_mo_ang_pilipinas',
  name: 'Piliin Mo Ang Pilipinas — Kasaysayan at Liwanag',
  durationSeconds: 265,
  recommendedVenue: 'manila_bay',
  recommendedBarges: 7,
  formation: 'wide_panoramic',
  isFlagship: true,
  wideCameraLock: true,
  cameraKeyframes: PILIIN_MO_CAMERA_KEYFRAMES,
  pairAudioHint: 'Angeline Quinto feat. Vincent Bueno — Piliin Mo Ang Pilipinas (04:25)',
  tags: ['Flagship', 'Manila Bay', '04:25', 'Hybrid Drones', 'PILIPINAS 4:15'],
  description:
    'Scripted cinematic 4:25 Manila Bay showcase with Hybrid Drone Formations, distinct Chorus 2 Bayanihan Parols (1:31–2:00) and Verse 3 Pag-asa at Tahanan Hearth (2:00–2:33), four Final Chorus movements, and a rock-steady postcard PILIPINAS finale at 4:15.',
  musicTrack: {
    genre: 'pop',
    bpm: 122,
    suggestedTrackTitle: 'Angeline Quinto feat. Vincent Bueno — Piliin Mo Ang Pilipinas (04:25)',
    duration: 265,
    mood: 'Anthemic · Manila Bay Flagship',
    searchQuery: 'Piliin Mo Ang Pilipinas Angeline Quinto Vincent Bueno',
  },
  blueprint: SHOW_BLUEPRINTS.piliin_mo_ang_pilipinas,
  acts: [
    { name: 'Intro · Dawn, Call, Tide & Drop', startSec: 0, endSec: 31 },
    { name: 'Verse 1a · Perlas & Ocean Wave', startSec: 31, endSec: 37 },
    { name: 'Verse 1b · Horsetail & Bahaghari', startSec: 37, endSec: 62 },
    { name: 'Chorus 1 · Bandera Tricolor', startSec: 62, endSec: 84 },
    { name: 'Verse 2 · Fiesta & Parol', startSec: 84, endSec: 91 },
    { name: 'Chorus 2 · Bayanihan & Parols', startSec: 91, endSec: 120 },
    { name: 'Verse 3 · Pag-asa at Tahanan', startSec: 120, endSec: 153 },
    { name: 'Bridge · Araw, Buwan & Mga Tala', startSec: 153, endSec: 169 },
    { name: 'Rap · Zippers & Hero Silhouettes', startSec: 169, endSec: 198 },
    { name: 'Final Chorus · 4-Movement Finale', startSec: 198, endSec: 242 },
    { name: 'Crescendo · Kamuro & Z-Zippers', startSec: 242, endSec: 254 },
    { name: 'Finale · PILIPINAS (4:15) & Salute', startSec: 254, endSec: 265 },
  ],
  generateCues: buildPiliinMoCues,
};
