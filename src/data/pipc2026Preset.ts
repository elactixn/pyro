import { FIREWORK_BY_ID } from './catalog';
import { estimateShellRiseTime } from '../engine/PyroMusicSync';
import {
  BargeRack,
  CameraKeyframe,
  ChemicalSaltId,
  CometEmitterPattern,
  ShowAct,
  ShowBlueprint,
  ShowCue,
  ShowPreset,
} from '../types/pyro';

const PIPC_DURATION = 1111; // Exact 18:31 (1111 seconds)
export const PIPC_RISE_TONIGHT_SEC = 361; // Exact 6:01 ("sky. We rise tonight.")

// Exact signature hues
const HEX_CRIMSON_FLARE = '#FF1A2A';
const HEX_EMBER_AMBER = '#FF7A18';
const HEX_SUN_GOLD = '#FFD24D';
const HEX_CHAMPAGNE = '#FFE8B6';
const HEX_PEARL_WHITE = '#FFFDF6';
const HEX_ELECTRIC_CYAN = '#38E8FF';
const HEX_ROYAL_BLUE = '#1F6BFF';
const HEX_SILVER = '#E8F2FF';

const PIPC_ACTS: ShowAct[] = [
  { name: 'Act I · Countdown & Opening Ignition', startSec: 0, endSec: 90 },
  { name: 'Act II · Wonder & Orchestral Sweep ("When You Wish Upon a Star")', startSec: 90, endSec: 285 },
  { name: 'Act III · Pop/EDM Ignition ("The Magic Above Us" · 6:01 Anchor)', startSec: 285, endSec: 495 },
  { name: 'Act IV · Theatrical Rock & Pop Climax ("I Will Survive" / "Golden")', startSec: 495, endSec: 750 },
  { name: 'Act V · Operatic Grandeur & Relentless Salute Finale ("Con te partirò")', startSec: 750, endSec: PIPC_DURATION },
];

export const PIPC_2026_BLUEPRINT: ShowBlueprint = {
  themeTitle: '2026 PIPC Closing Exhibition — Platinum Fireworks',
  storyArc: '18:31 theatrical championship closing exhibition: 10→1 Z_ZIPPER countdown, wondrous orchestral negative space, 6:01 red-horizon "We rise tonight." ignition, crimson/amber rock duels, and operatic 3-tier gold Kamuro into a relentless Titanium Salute storm.',
  openingStyle: 'twelve_barge_countdown',
  paletteSequence: [
    ['titanium', 'sodium', 'strontium'],
    ['magnesium', 'sodium', 'copper'],
    ['strontium', 'sodium', 'copper'],
    ['strontium', 'sodium', 'titanium'],
    ['copper', 'titanium', 'sodium'],
    ['sodium', 'strontium', 'magnesium'],
    ['sodium', 'titanium', 'strontium'],
  ],
  signatureMotifOrder: ['sweep_ltr', 'center_focal', 'mirrored_wings', 'call_response', 'center_out_v', 'staggered_cross'],
  primaryGeometries: [
    'z_fan_zipper',
    'weeping_willow',
    'katamono_saturn',
    'multi_break_cylinder',
    'strobe_glitter',
    'salute_report',
  ],
  forbiddenGeometries: ['katamono_smiley'],
  cometPatterns: ['Z_ZIPPER', 'V_SHAPE', 'W_SHAPE'],
  zipperStepMs: 80,
  cueDensity: 1.18,
  actNames: [
    'Act I · Countdown & Ignition',
    'Act II · Wish Upon a Star',
    'Act III · Magic Above Us (6:01)',
    'Act IV · Golden Rock Duel',
    'Act V · A Million Dreams',
    'Act V · Con te partirò',
    'Finale · Relentless Salute Storm',
  ],
  finaleSignature: {
    kind: 'double_wave_brocade',
    label: 'Platinum Relentless Salute Finale',
    rhythmDescription: 'Stacked 3-tier Gold Kamuro + Brocade Crown + W_SHAPE tricolor walls → brief dark breath → relentless Titanium Salute & blinding white strobe barrage rolling across every barge to 18:31',
    colors: ['sodium', 'strontium', 'titanium'],
    silenceGapSec: 2.4,
    finalHit: 'Championship-grade relentless Titanium Salute + blinding white strobe curtain',
  },
};

const PIPC_CAMERA_KEYFRAMES: CameraKeyframe[] = [
  // Act I — Countdown & Ignition (0:00 – 1:30)
  { timeSec: 0, offsetX: -12, heightY: 16, distScale: 1.05, targetY: 54, fov: 56, dampRate: 0.7 },
  { timeSec: 18, offsetX: 0, heightY: 18, distScale: 1.14, targetY: 66, fov: 56, dampRate: 0.9 },
  { timeSec: 90, offsetX: 8, heightY: 22, distScale: 1.2, targetY: 74, fov: 54, dampRate: 0.75 },
  // Act II — Orchestral Negative Space (1:30 – 4:45)
  { timeSec: 160, offsetX: -22, heightY: 24, distScale: 1.26, targetY: 88, fov: 54, dampRate: 0.65 },
  { timeSec: 285, offsetX: 16, heightY: 22, distScale: 1.22, targetY: 82, fov: 54, dampRate: 0.7 },
  // Act III — 6:01 (361s) Horizon Anchor ("sky. We rise tonight.")
  { timeSec: 348, offsetX: 0, heightY: 11, distScale: 1.18, targetY: 38, fov: 58, dampRate: 0.95 },
  { timeSec: 361, offsetX: 0, heightY: 12, distScale: 1.24, targetY: 42, fov: 58, dampRate: 1.6 },
  { timeSec: 374, offsetX: 0, heightY: 20, distScale: 1.28, targetY: 72, fov: 56, dampRate: 0.85 },
  { timeSec: 495, offsetX: -18, heightY: 24, distScale: 1.24, targetY: 76, fov: 54, dampRate: 0.85 },
  // Act IV — Rock & Pop Duels (8:15 – 12:30)
  { timeSec: 590, offsetX: 26, heightY: 26, distScale: 1.26, targetY: 84, fov: 54, dampRate: 0.9 },
  { timeSec: 690, offsetX: -24, heightY: 24, distScale: 1.26, targetY: 86, fov: 54, dampRate: 0.9 },
  { timeSec: 750, offsetX: 0, heightY: 26, distScale: 1.3, targetY: 88, fov: 56, dampRate: 0.8 },
  // Act V — Operatic Grandeur & Relentless Salute Finale (12:30 – 18:31)
  { timeSec: 890, offsetX: 16, heightY: 28, distScale: 1.32, targetY: 90, fov: 56, dampRate: 0.75 },
  { timeSec: 1020, offsetX: 0, heightY: 30, distScale: 1.36, targetY: 94, fov: 56, dampRate: 0.8 },
  { timeSec: 1091, offsetX: 0, heightY: 28, distScale: 1.38, targetY: 92, fov: 58, dampRate: 1.1 },
  { timeSec: 1111, offsetX: 0, heightY: 28, distScale: 1.38, targetY: 92, fov: 58, dampRate: 1.4 },
];

export function buildPipc2026Cues(barges: BargeRack[]): ShowCue[] {
  const safeBarges =
    barges.length > 0
      ? barges
      : [
          {
            id: 'fallback_pipc',
            label: 'Center Barge',
            position: [0, 0.8, -64] as [number, number, number],
            angleOffset: 0,
            fanMode: 'straight' as const,
            mountType: 'barge' as const,
          },
        ];
  const sorted = safeBarges.slice().sort((a, b) => a.position[0] - b.position[0]);
  const N = sorted.length;
  const mid = Math.floor(N / 2);
  const cues: ShowCue[] = [];
  let seq = 1;

  // Deterministic prefire lift-delay compensation: launchTime = targetBreakTime - riseTime
  const pushAtBreak = (
    bargeIdx: number,
    targetBreakTime: number,
    itemId: string,
    chemicalId: ChemicalSaltId,
    options?: {
      angleOffset?: number;
      customHex?: string;
      emitterPattern?: CometEmitterPattern;
      patternColors?: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId];
      zipperStepMs?: number;
    },
  ) => {
    const item = FIREWORK_BY_ID[itemId];
    const barge = sorted[Math.max(0, Math.min(N - 1, bargeIdx))];
    if (!item || !barge) return;
    const isInstant =
      item.effectType === 'ground_mine' ||
      item.effectType === 'fountain' ||
      item.effectType === 'comet_slice' ||
      item.effectType === 'z_fan' ||
      item.effectType === 'w_shape' ||
      Boolean(options?.emitterPattern);
    const rise = isInstant ? 0.08 : estimateShellRiseTime(item);
    const launchTime = Number(Math.max(0, Math.min(PIPC_DURATION - 0.15, targetBreakTime - rise)).toFixed(3));
    const exactRise = Number(Math.max(0.08, targetBreakTime - launchTime).toFixed(3));
    cues.push({
      id: `pipc26_${seq++}`,
      bargeId: barge.id,
      timeSeconds: launchTime,
      launchTime,
      beatTime: Number(targetBreakTime.toFixed(3)),
      riseTime: exactRise,
      itemId: item.id,
      chemicalId,
      caliberInches: item.caliberInches,
      angleOffset: options?.angleOffset !== undefined ? Number(options.angleOffset.toFixed(3)) : 0,
      customHex: options?.customHex,
      emitterPattern: options?.emitterPattern,
      patternColors: options?.patternColors,
      zipperStepMs: options?.zipperStepMs,
    });
  };

  const fireMirroredWings = (
    targetBreakTime: number,
    ringIdx: number,
    itemId: string,
    leftSalt: ChemicalSaltId,
    rightSalt: ChemicalSaltId,
    outwardTiltRad = 0.24,
    leftHex?: string,
    rightHex?: string,
    emitterOpts?: {
      emitterPattern?: CometEmitterPattern;
      patternColors?: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId];
      zipperStepMs?: number;
    },
  ) => {
    const r = Math.max(0, Math.min(Math.floor((N - 1) / 2), ringIdx));
    const lIdx = r;
    const rIdx = N - 1 - r;
    pushAtBreak(lIdx, targetBreakTime, itemId, leftSalt, {
      angleOffset: -outwardTiltRad,
      customHex: leftHex,
      ...emitterOpts,
    });
    if (rIdx !== lIdx) {
      pushAtBreak(rIdx, targetBreakTime, itemId, rightSalt, {
        angleOffset: outwardTiltRad,
        customHex: rightHex,
        ...emitterOpts,
      });
    }
  };

  const fireFullBayMineRow = (
    targetBreakTime: number,
    itemId: string,
    salt: ChemicalSaltId,
    customHex?: string,
    staggerSec = 0,
  ) => {
    for (let i = 0; i < N; i++) {
      pushAtBreak(i, targetBreakTime + i * staggerSec, itemId, salt, { customHex });
    }
  };

  const fireSweepZipper = (
    startSec: number,
    direction: 'lr' | 'rl',
    bargeStepSec: number,
    stepMs: number,
    colors: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId],
  ) => {
    for (let k = 0; k < N; k++) {
      const idx = direction === 'lr' ? k : N - 1 - k;
      pushAtBreak(idx, startSec + k * bargeStepSec, 'us_z_fan_comet_zipper', colors[0], {
        emitterPattern: 'Z_ZIPPER',
        patternColors: colors,
        zipperStepMs: stepMs,
      });
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT I (0:00 – 1:30 | 0–90s) — COUNTDOWN & OPENING IGNITION
  // 10 → 1 staggered single-shot Z_ZIPPER comets escalating faster toward 1,
  // slamming into a massive full-bay gold/white mine wall + 12" Titanium Salute
  // ═══════════════════════════════════════════════════════════════════════════
  // 10 → 1 Countdown (10 crisp accelerating beats from 2.0s to 18.0s)
  const countdownMarks = [2.0, 4.0, 6.0, 8.0, 9.9, 11.7, 13.4, 15.0, 16.5, 17.8];
  countdownMarks.forEach((ct, ci) => {
    const stepMs = Math.max(60, 115 - ci * 6);
    const bIdx = ci % 2 === 0 ? Math.floor((ci / 10) * N) % N : N - 1 - (Math.floor((ci / 10) * N) % N);
    pushAtBreak(bIdx, ct, 'us_z_fan_comet_zipper', ci >= 7 ? 'strontium' : 'sodium', {
      emitterPattern: 'Z_ZIPPER',
      patternColors: ci >= 7 ? ['strontium', 'titanium', 'strontium'] : ['sodium', 'magnesium', 'sodium'],
      zipperStepMs: stepMs,
    });
  });

  // 18.5s LAUNCH IMPACT: Full-bay gold & white mine wall + 12" Titanium Salute!
  fireFullBayMineRow(18.5, 'es_crackling_ground_mine', 'sodium', HEX_SUN_GOLD);
  fireFullBayMineRow(18.62, 'us_ground_mine', 'magnesium', HEX_PEARL_WHITE);
  pushAtBreak(mid, 18.5, 'us_titanium_salute_rack_25', 'titanium', { customHex: '#FFFFFF' });
  fireMirroredWings(18.55, 0, 'us_w_shape_zipper', 'sodium', 'sodium', 0.14, undefined, undefined, {
    emitterPattern: 'W_SHAPE',
    patternColors: ['sodium', 'magnesium', 'sodium'],
  });

  // Opening fanfare (24s – 88s): crisp alternating Z_ZIPPER sweeps + triumphant golden/white bursts
  for (let t = 24; t < 88; t += 8.0) {
    const idx = Math.round((t - 24) / 8);
    fireSweepZipper(t, idx % 2 === 0 ? 'lr' : 'rl', 0.24, 78, ['sodium', 'titanium', 'strontium']);
    pushAtBreak(mid, t + 1.8, idx % 2 === 0 ? 'cn_brocade_crown' : 'jp_double_petal_chrys', idx % 2 === 0 ? 'sodium' : 'titanium', {
      customHex: idx % 2 === 0 ? HEX_SUN_GOLD : HEX_PEARL_WHITE,
    });
    if (idx % 2 === 1) {
      pushAtBreak(mid, t + 1.8, 'sp_stadium_comet_vwall', 'sodium', {
        emitterPattern: 'V_SHAPE',
        patternColors: ['sodium', 'magnesium', 'sodium'],
      });
    }
    fireMirroredWings(t + 4.4, idx % 2, 'es_nit_del_foc_crossette', 'strontium', 'sodium', 0.25, HEX_CRIMSON_FLARE, HEX_SUN_GOLD);
    if (t + 6.4 < 88) {
      fireMirroredWings(t + 6.4, 0, 'us_ground_mine', 'magnesium', 'titanium', 0.18, HEX_PEARL_WHITE, HEX_SILVER);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT II (1:30 – 4:45 | 90–285s) — WONDER & ORCHESTRAL SWEEP
  // ("When You Wish Upon a Star") — Deep negative space, SampaguitaWaterfall,
  // Weeping Willows, soft cyan PearlOfTheOrient, gentle V_SHAPE wings framing
  // single huge 16" Brocade Crowns (ZERO strobe chaos!)
  // ═══════════════════════════════════════════════════════════════════════════
  for (let t = 94; t < 278; t += 14.0) {
    const p = Math.round((t - 94) / 14);
    if (p % 3 === 0) {
      // Pure-white & champagne-gold Sampaguita waterfall + low gentle amber glint
      pushAtBreak(mid, t, 'ph_sampaguita_waterfall', 'magnesium', { customHex: HEX_PEARL_WHITE });
      fireMirroredWings(t + 3.5, 1, 'jp_falling_leaves_autumn', 'sodium', 'magnesium', 0.16, HEX_CHAMPAGNE, HEX_PEARL_WHITE);
      fireMirroredWings(t + 7.5, 0, 'jp_poka_mono_willow', 'sodium', 'sodium', 0.14, HEX_CHAMPAGNE, HEX_SUN_GOLD);
    } else if (p % 3 === 1) {
      // Soft cyan PearlOfTheOrient + gentle V_SHAPE framing wings on a single towering 16" Brocade Crown
      pushAtBreak(mid, t, 'ph_pearl_of_the_orient', 'copper', { customHex: HEX_ELECTRIC_CYAN });
      pushAtBreak(mid, t + 5.8, 'cn_brocade_crown', 'sodium', { customHex: HEX_SUN_GOLD });
      pushAtBreak(mid, t + 5.8, 'sp_stadium_comet_vwall', 'magnesium', {
        emitterPattern: 'V_SHAPE',
        patternColors: ['copper', 'magnesium', 'copper'],
      });
      pushAtBreak(mid, t + 9.2, 'cn_horsetail_waterfall', 'copper', { customHex: HEX_ELECTRIC_CYAN });
    } else {
      // Single centered giant Yonshakudama / Willow breath framed delicately
      pushAtBreak(mid, t, 'jp_yonshakudama_16', 'sodium', { customHex: HEX_CHAMPAGNE });
      fireMirroredWings(t + 1.0, 0, 'sp_stadium_comet_vwall', 'sodium', 'magnesium', 0.12, HEX_CHAMPAGNE, HEX_PEARL_WHITE, {
        emitterPattern: 'V_SHAPE',
        patternColors: ['sodium', 'magnesium', 'sodium'],
      });
      fireMirroredWings(t + 7.2, 1, 'jp_double_petal_chrys', 'copper', 'magnesium', 0.2, HEX_ELECTRIC_CYAN, HEX_PEARL_WHITE);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT III (4:45 – 8:15 | 285–495s) — POP/EDM IGNITION ("The Magic Above Us")
  // LOCKED AROUND EXACT 6:01 (361.0s — "sky. We rise tonight.")
  // ═══════════════════════════════════════════════════════════════════════════
  // Pre-build 4:45 – 5:58 (285–358s)
  for (let t = 288; t < 354; t += 7.5) {
    const k = Math.round((t - 288) / 7.5);
    if (k % 2 === 0) {
      fireMirroredWings(t, 0, 'us_w_shape_zipper', 'copper', 'copper', 0.12, undefined, undefined, {
        emitterPattern: 'W_SHAPE',
        patternColors: ['copper', 'magnesium', 'copper'],
      });
      pushAtBreak(mid, t + 1.6, 'jp_katamono_saturn', 'copper', { customHex: HEX_ELECTRIC_CYAN });
    } else {
      fireSweepZipper(t, 'lr', 0.2, 72, ['copper', 'titanium', 'copper']);
      fireMirroredWings(t + 2.4, 1, 'it_strobe', 'magnesium', 'copper', 0.24, HEX_PEARL_WHITE, HEX_ELECTRIC_CYAN);
    }
    if (k % 3 === 2) {
      pushAtBreak(mid, t + 4.0, 'ph_perlas_strobe_curtain', 'magnesium', { customHex: HEX_SILVER });
    }
  }

  // Dark breathing gap right before 6:01 ("...sky.")
  // Rising single low whisper comet at 358.8s
  pushAtBreak(mid, 359.0, 'us_single_shot_red_slice', 'strontium', { customHex: HEX_CRIMSON_FLARE });

  // ★★★ EXACT 6:01 (361.0s) ANCHOR — "sky. We rise tonight." ★★★
  // 1) Low, wide row of blinding crimson/red strobe flares & horizontal barge mines evenly spaced across ALL barges
  for (let i = 0; i < N; i++) {
    pushAtBreak(i, PIPC_RISE_TONIGHT_SEC, 'us_ground_mine', 'strontium', { customHex: HEX_CRIMSON_FLARE });
    pushAtBreak(i, PIPC_RISE_TONIGHT_SEC + 0.05, 'us_fountain', 'strontium', { customHex: HEX_CRIMSON_FLARE });
    // Sustained pulsing red horizon glow dots along the waterline
    pushAtBreak(i, PIPC_RISE_TONIGHT_SEC + 2.6, 'us_ground_mine', 'strontium', { customHex: HEX_CRIMSON_FLARE });
    pushAtBreak(i, PIPC_RISE_TONIGHT_SEC + 5.2, 'us_ground_mine', 'strontium', { customHex: HEX_CRIMSON_FLARE });
  }
  // 2) Simultaneously launch angled golden comet tails (±28° V_SHAPE wings) cutting cleanly up into the dark sky above the red line
  for (let i = 0; i < N; i++) {
    if (i === 0 || i === N - 1 || i === mid || i % 2 === 0) {
      pushAtBreak(i, PIPC_RISE_TONIGHT_SEC, 'sp_stadium_comet_vwall', 'sodium', {
        customHex: HEX_SUN_GOLD,
        emitterPattern: 'V_SHAPE',
        patternColors: ['sodium', 'magnesium', 'sodium'],
      });
    }
  }
  pushAtBreak(mid, PIPC_RISE_TONIGHT_SEC + 0.05, 'cn_brocade_crown', 'sodium', { customHex: HEX_SUN_GOLD });
  // 3) Crisp low silver/white crackle bursts between barge gaps (odd-offset staggered timing) so waterline stays textured
  for (let i = 0; i < N - 1; i++) {
    const gapTime = PIPC_RISE_TONIGHT_SEC + 0.9 + (i % 2) * 0.35;
    pushAtBreak(i, gapTime, 'es_crackling_ground_mine', 'titanium', {
      angleOffset: 0.14,
      customHex: '#FFFFFF',
    });
    pushAtBreak(i + 1, gapTime + 2.4, 'es_crackling_ground_mine', 'titanium', {
      angleOffset: -0.14,
      customHex: '#FFFFFF',
    });
  }

  // Post-6:01 high-energy EDM/Pop drive (369s – 492s)
  for (let t = 370; t < 490; t += 8.0) {
    const k = Math.round((t - 370) / 8);
    // Crisp W_SHAPE slices (Cyan / Electric Blue / Pure White)
    fireMirroredWings(t, k % 2, 'us_w_shape_zipper', 'copper', 'copper', 0.1, undefined, undefined, {
      emitterPattern: 'W_SHAPE',
      patternColors: ['copper', 'magnesium', 'copper'],
    });
    // Rapid 1/8-note Z_ZIPPER sweeps across barges
    fireSweepZipper(t + 1.6, k % 2 === 0 ? 'lr' : 'rl', 0.16, 68, ['copper', 'magnesium', 'titanium']);
    // Alternating red/white barge strobes & Saturn rings
    if (k % 2 === 0) {
      for (let i = 0; i < N; i++) {
        pushAtBreak(i, t + 3.4, 'it_strobe', i % 2 === 0 ? 'strontium' : 'magnesium', {
          customHex: i % 2 === 0 ? HEX_CRIMSON_FLARE : HEX_PEARL_WHITE,
        });
      }
      pushAtBreak(mid, t + 4.8, 'jp_katamono_saturn', 'copper', { customHex: HEX_ELECTRIC_CYAN });
    } else {
      pushAtBreak(mid, t + 3.6, 'ph_perlas_strobe_curtain', 'magnesium', { customHex: HEX_SILVER });
      fireMirroredWings(t + 5.2, 0, 'it_sicilian_strobe_report', 'strontium', 'titanium', 0.22, HEX_CRIMSON_FLARE, HEX_SILVER);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT IV (8:15 – 12:30 | 495–750s) — THEATRICAL ROCK & POP CLIMAX
  // ("I Will Survive" / "Golden") — Crimson / Ember Amber / Gold L-vs-R wing duels,
  // high-altitude Double/Triple-Break Cylinders, sharp red/gold V_SHAPE arches
  // framing soaring vertical Kamuro pillars
  // ═══════════════════════════════════════════════════════════════════════════
  for (let t = 498; t < 744; t += 10.5) {
    const k = Math.round((t - 498) / 10.5);
    // Alternating Left Crimson vs Right Ember Amber/Gold wing duel
    const leftCount = Math.max(1, Math.floor(N / 2));
    for (let i = 0; i < leftCount; i++) {
      pushAtBreak(i, t + i * 0.18, k % 2 === 0 ? 'es_nit_del_foc_crossette' : 'jp_strobe_willow_10', 'strontium', {
        angleOffset: -0.22,
        customHex: HEX_CRIMSON_FLARE,
      });
    }
    for (let i = N - leftCount; i < N; i++) {
      pushAtBreak(i, t + 0.9 + (N - 1 - i) * 0.18, k % 2 === 0 ? 'es_nit_del_foc_crossette' : 'jp_strobe_willow_10', 'sodium', {
        angleOffset: 0.22,
        customHex: k % 2 === 0 ? HEX_EMBER_AMBER : HEX_SUN_GOLD,
      });
    }
    // High-altitude Multi-Break Cylinders + Kamuro pillar framed by sharp red/gold V_SHAPE arches
    pushAtBreak(mid, t + 3.4, k % 2 === 0 ? 'it_triple_break_cylinder' : 'it_multibreak_7', 'sodium', {
      customHex: HEX_EMBER_AMBER,
    });
    pushAtBreak(mid, t + 6.2, 'jp_nishiki_kamuro', 'sodium', { customHex: HEX_SUN_GOLD });
    fireMirroredWings(t + 6.2, 0, 'sp_stadium_comet_vwall', 'strontium', 'sodium', 0.14, HEX_CRIMSON_FLARE, HEX_SUN_GOLD, {
      emitterPattern: 'V_SHAPE',
      patternColors: ['strontium', 'sodium', 'strontium'],
    });
    if (k % 3 === 2) {
      fireSweepZipper(t + 8.1, 'rl', 0.16, 65, ['strontium', 'sodium', 'strontium']);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT V (12:30 – 18:31 | 750–1111s) — OPERATIC GRANDEUR & RELENTLESS SALUTE FINALE
  // ("A Million Dreams" → "Con te partirò")
  // ═══════════════════════════════════════════════════════════════════════════
  // 12:30 – 14:40 (750–880s): Hushed royal-blue & silver Horsetails sweeping outward
  for (let t = 754; t < 878; t += 14.0) {
    const k = Math.round((t - 754) / 14);
    for (let i = 0; i < N; i++) {
      const dist = Math.abs(i - mid);
      pushAtBreak(i, t + dist * 0.45, 'cn_horsetail_waterfall', i % 2 === 0 ? 'copper' : 'titanium', {
        angleOffset: (i - mid) * 0.06,
        customHex: i % 2 === 0 ? HEX_ROYAL_BLUE : HEX_SILVER,
      });
    }
    pushAtBreak(mid, t + 5.8, k % 2 === 0 ? 'jp_poka_mono_willow' : 'ph_pearl_of_the_orient', 'magnesium', {
      customHex: HEX_PEARL_WHITE,
    });
    fireMirroredWings(t + 9.2, 1, 'jp_strobe_willow_10', 'copper', 'sodium', 0.2, HEX_ROYAL_BLUE, HEX_CHAMPAGNE);
  }

  // 14:40 – 18:11 (880–1091s): Escalating 3-tier Gold Kamuro + Brocade Crown + W_SHAPE tricolor walls
  for (let t = 882; t < 1090; t += 11.5) {
    const k = Math.round((t - 882) / 11.5);
    const tierHigh = t >= 1000;
    // Tier 1 (Waterline): Tricolor W_SHAPE slices (Crimson / Gold / Royal Blue)
    fireMirroredWings(t, tierHigh ? 1 : 0, 'us_w_shape_zipper', 'strontium', 'copper', 0.14, undefined, undefined, {
      emitterPattern: 'W_SHAPE',
      patternColors: ['strontium', 'sodium', 'copper'],
    });
    if (tierHigh) {
      pushAtBreak(mid, t + 0.1, 'us_w_shape_zipper', 'sodium', {
        emitterPattern: 'W_SHAPE',
        patternColors: ['copper', 'sodium', 'strontium'],
      });
    }
    // Tier 2 (Mid): Brocade Crowns sweeping across barges
    for (let i = 0; i < N; i++) {
      if (tierHigh || i % 2 === k % 2) {
        pushAtBreak(i, t + 1.8 + Math.abs(i - mid) * 0.14, 'cn_brocade_crown', 'sodium', {
          angleOffset: (i - mid) * 0.05,
          customHex: HEX_SUN_GOLD,
        });
      }
    }
    // Tier 3 (High): Towering Gold Kamuro canopies
    pushAtBreak(mid, t + 3.6, 'jp_nishiki_kamuro', 'sodium', { customHex: HEX_SUN_GOLD });
    if (tierHigh) {
      fireMirroredWings(t + 4.4, 0, 'jp_nishiki_kamuro', 'sodium', 'magnesium', 0.22, HEX_SUN_GOLD, HEX_PEARL_WHITE);
      fireSweepZipper(t + 7.2, k % 2 === 0 ? 'lr' : 'rl', 0.12, 62, ['strontium', 'sodium', 'copper']);
    }
  }

  // BRIEF DARK BREATH: 18:11 – 18:13.6 (1091.0s – 1093.6s) — Total pitch-black tension before the storm!

  // 18:13.8 – 18:31 (1093.8s – 1111.0s): CHAMPIONSHIP RELENTLESS TITANIUM SALUTE + BLINDING WHITE STROBE FINALE
  for (let st = 1093.8; st <= 1106.2; st += 0.95) {
    const waveIdx = Math.round((st - 1093.8) / 0.95);
    const leftIdx = waveIdx % N;
    const rightIdx = N - 1 - leftIdx;
    pushAtBreak(leftIdx, st, 'us_titanium_salute_rack_25', 'titanium', { customHex: '#FFFFFF' });
    if (rightIdx !== leftIdx) {
      pushAtBreak(rightIdx, st + 0.12, 'us_titanium_salute_rack_25', 'titanium', { customHex: '#FFFFFF' });
    }
    // White strobe backing across odd/even barges
    for (let i = 0; i < N; i++) {
      if ((i + waveIdx) % 2 === 0) {
        pushAtBreak(i, st + 0.06, 'it_strobe', 'magnesium', { customHex: '#FFFFFF' });
      }
    }
    if (waveIdx % 3 === 0) {
      fireFullBayMineRow(st, 'us_ground_mine', 'magnesium', '#FFFFFF', 0.03);
    }
  }

  // FINAL GRAND FULL-BAY SALUTE WALL (1107.2s – 1109.4s), resolving cleanly at 18:31 (1111s)
  fireFullBayMineRow(1107.2, 'us_w_shape_zipper', 'titanium', '#FFFFFF', 0.02);
  for (let i = 0; i < N; i++) {
    pushAtBreak(i, 1107.8 + Math.abs(i - mid) * 0.06, 'us_titanium_salute_rack_25', 'titanium', { customHex: '#FFFFFF' });
    pushAtBreak(i, 1109.0, 'us_titanium_salute_rack_25', 'titanium', { customHex: '#FFFFFF' });
  }
  pushAtBreak(mid, 1109.2, 'jp_yonshakudama_16', 'magnesium', { customHex: '#FFFFFF' });

  return cues.sort((a, b) => (a.launchTime ?? a.timeSeconds) - (b.launchTime ?? b.timeSeconds));
}

export const PIPC_2026_PRESET: ShowPreset = {
  id: 'manila_grand_fiesta',
  name: '2026 PIPC Closing Exhibition — Platinum Fireworks',
  durationSeconds: PIPC_DURATION, // 18:31 (1111s)
  recommendedVenue: 'manila_bay',
  recommendedBarges: 8,
  formation: 'w_shape',
  isFlagship: true,
  wideCameraLock: true,
  cameraKeyframes: PIPC_CAMERA_KEYFRAMES,
  pairAudioHint: 'Pair your 18:31 PIPC Platinum Fireworks audio file — anchored on 6:01 ("sky. We rise tonight.").',
  tags: ['18:31', 'PIPC 2026', 'Platinum Fireworks', '6:01 Anchor'],
  description:
    'Full 18:31 closing exhibition modeled on Platinum Fireworks: 10→1 Z_ZIPPER countdown, orchestral negative space, 6:01 red-horizon flare line with ±28° golden V_SHAPE wings, crimson/amber rock duels, and stacked gold Kamuro into a relentless Titanium Salute storm.',
  musicTrack: {
    genre: 'pop',
    bpm: 122,
    suggestedTrackTitle: '2026 PIPC Closing Exhibition (Platinum Fireworks)',
    duration: PIPC_DURATION,
    mood: 'Theatrical · Championship',
    searchQuery: 'pipc 2026 platinum fireworks closing exhibition',
  },
  blueprint: PIPC_2026_BLUEPRINT,
  acts: PIPC_ACTS,
  generateCues: buildPipc2026Cues,
};
