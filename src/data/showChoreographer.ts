import { FIREWORK_BY_ID, FIREWORK_CATALOG } from './catalog';
import {
  BargeRack,
  BurstGeometryType,
  ChemicalSaltId,
  FireworkItem,
  ShowAct,
  ShowBlueprint,
  ShowCue,
  ShowMotifKind,
} from '../types/pyro';

export interface ChoreoSpecInput {
  id: string;
  durationSeconds: number;
  bpm: number;
  palette: ChemicalSaltId[];
  openingItems: string[];
  themeItems: string[];
  artisticItems?: string[];
  lowLevelItems: string[];
  signatureItems: string[];
  finaleItems: string[];
  saluteItem?: string;
  closingHeroItem?: string;
}

const CATALOG_BY_GEOM: Partial<Record<BurstGeometryType, FireworkItem[]>> = {};
for (const item of FIREWORK_CATALOG) {
  const bucket = CATALOG_BY_GEOM[item.geometryType] ?? [];
  bucket.push(item);
  CATALOG_BY_GEOM[item.geometryType] = bucket;
}

// Keep curated / core items near the front of each bucket for higher visual polish.
for (const geom of Object.keys(CATALOG_BY_GEOM) as BurstGeometryType[]) {
  CATALOG_BY_GEOM[geom]?.sort((a, b) => {
    const aCore = a.id.split('_').length <= 4 ? 0 : 1;
    const bCore = b.id.split('_').length <= 4 ? 0 : 1;
    if (aCore !== bCore) return aCore - bCore;
    return b.caliberInches - a.caliberInches;
  });
}

function createSeededRand(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBlueprintActs(total: number, blueprint: ShowBlueprint): ShowAct[] {
  const density = blueprint.cueDensity;
  // Spacious shows (Tokyo, Clair de Lune) get longer contemplative openings and finales.
  const openEnd =
    density <= 0.6
      ? Math.min(22, Math.max(14, Math.round(total * 0.06)))
      : Math.min(15, Math.max(10, Math.round(total * 0.045)));
  const finaleSpan =
    blueprint.finaleSignature.kind === 'senrin_zaki_blossom' ||
    blueprint.finaleSignature.kind === 'drooping_waterfall_silence' ||
    blueprint.finaleSignature.kind === 'pearl_ghost_vanish'
      ? Math.min(34, Math.max(24, Math.round(total * 0.09)))
      : blueprint.finaleSignature.kind === 'double_wave_brocade' ||
          blueprint.finaleSignature.kind === 'grand_opera_crescendo' ||
          blueprint.finaleSignature.kind === 'titan_12_barge_pyramid'
        ? Math.min(30, Math.max(22, Math.round(total * 0.08)))
        : Math.min(26, Math.max(18, Math.round(total * 0.07)));

  const finaleStart = Math.max(openEnd + 45, total - finaleSpan);
  const bodySpan = finaleStart - openEnd;
  const n = blueprint.actNames;

  const p1 = openEnd + Math.round(bodySpan * 0.22);
  const p2 = openEnd + Math.round(bodySpan * 0.42);
  const p3 = openEnd + Math.round(bodySpan * 0.64);
  const p4 = openEnd + Math.round(bodySpan * 0.85);

  return [
    { name: n[0], startSec: 0, endSec: openEnd },
    { name: n[1], startSec: openEnd, endSec: p1 },
    { name: n[2], startSec: p1, endSec: p2 },
    { name: n[3], startSec: p2, endSec: p3 },
    { name: n[4], startSec: p3, endSec: p4 },
    { name: n[5], startSec: p4, endSec: finaleStart },
    { name: n[6], startSec: finaleStart, endSec: total },
  ];
}

function pickFromCatalogByGeometry(
  geom: BurstGeometryType,
  preferredIds: string[],
  rand: () => number,
  minCaliber = 0,
  maxCaliber = 24,
): string | null {
  for (const id of preferredIds) {
    const it = FIREWORK_BY_ID[id];
    if (it && it.geometryType === geom && it.caliberInches >= minCaliber && it.caliberInches <= maxCaliber) {
      return it.id;
    }
  }
  const bucket = (CATALOG_BY_GEOM[geom] ?? []).filter(
    (it) => it.caliberInches >= minCaliber && it.caliberInches <= maxCaliber,
  );
  if (bucket.length > 0) {
    const top = Math.min(bucket.length, 6);
    return bucket[Math.floor(rand() * top)].id;
  }
  const anyBucket = CATALOG_BY_GEOM[geom];
  if (anyBucket && anyBucket.length > 0) {
    return anyBucket[0].id;
  }
  return null;
}

export function generateBlueprintChoreography(
  spec: ChoreoSpecInput,
  blueprint: ShowBlueprint,
  barges: BargeRack[],
): ShowCue[] {
  const activeBarges =
    barges.length > 0
      ? barges
      : [
          {
            id: 'fallback_1',
            label: 'Center Barge',
            position: [0, 0.8, -64],
            angleOffset: 0,
            fanMode: 'straight',
            mountType: 'barge',
          },
        ];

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
  const beatSec = 60 / Math.max(60, Math.min(180, spec.bpm || 120));

  const rand = createSeededRand(`${spec.id}_${blueprint.openingStyle}_${blueprint.finaleSignature.kind}_${N}`);
  const acts = buildBlueprintActs(spec.durationSeconds, blueprint);
  const forbidden = new Set<BurstGeometryType>(blueprint.forbiddenGeometries);
  const primarySet = new Set<BurstGeometryType>(blueprint.primaryGeometries);

  const cues: ShowCue[] = [];
  let seq = 0;

  // Build strictly filtered preference pool from spec IDs
  const allSpecIds = Array.from(
    new Set([
      ...spec.openingItems,
      ...spec.themeItems,
      ...(spec.artisticItems ?? []),
      ...spec.lowLevelItems,
      ...spec.signatureItems,
      ...spec.finaleItems,
    ]),
  ).filter((id) => {
    const it = FIREWORK_BY_ID[id];
    return Boolean(it && !forbidden.has(it.geometryType));
  });

  const allowedPrimaryGeoms = blueprint.primaryGeometries.filter((g) => !forbidden.has(g));
  const fallbackPrimaryGeom: BurstGeometryType =
    allowedPrimaryGeoms[0] ?? 'chrysanthemum';

  const recentGeoms: BurstGeometryType[] = [];
  let cursor = 0;

  const pickByGeom = (
    geom: BurstGeometryType,
    minCaliber = 0,
    maxCaliber = 24,
  ): string => {
    const safeGeom = forbidden.has(geom) ? fallbackPrimaryGeom : geom;
    const found = pickFromCatalogByGeometry(safeGeom, allSpecIds, rand, minCaliber, maxCaliber);
    if (found) return found;
    const fb = pickFromCatalogByGeometry(fallbackPrimaryGeom, allSpecIds, rand, 0, 24);
    return fb ?? allSpecIds[0] ?? 'jp_chrysanthemum';
  };

  const pickAllowedFromPool = (poolIds: string[], preferPrimary = true): string => {
    const valid = poolIds.filter((id) => {
      const it = FIREWORK_BY_ID[id];
      return Boolean(it && !forbidden.has(it.geometryType));
    });
    const recent2 = new Set(recentGeoms.slice(-2));
    const ordered =
      valid.length > 0
        ? valid
        : allSpecIds.length > 0
          ? allSpecIds
          : [pickByGeom(fallbackPrimaryGeom)];

    const start = (cursor++ + Math.floor(rand() * ordered.length)) % ordered.length;
    if (preferPrimary) {
      for (let i = 0; i < ordered.length; i++) {
        const id = ordered[(start + i) % ordered.length];
        const it = FIREWORK_BY_ID[id];
        if (it && primarySet.has(it.geometryType) && !recent2.has(it.geometryType)) return id;
      }
    }
    for (let i = 0; i < ordered.length; i++) {
      const id = ordered[(start + i) % ordered.length];
      const it = FIREWORK_BY_ID[id];
      if (it && !recent2.has(it.geometryType)) return id;
    }
    return ordered[start];
  };

  const pickPrimaryRotating = (stepIdx: number, minCaliber = 0, maxCaliber = 24): string => {
    if (allowedPrimaryGeoms.length === 0) return pickAllowedFromPool(allSpecIds);
    const geom = allowedPrimaryGeoms[(stepIdx + Math.floor(rand() * 2)) % allowedPrimaryGeoms.length];
    return pickByGeom(geom, minCaliber, maxCaliber);
  };

  const pushCue = (
    bargeId: string,
    timeSeconds: number,
    itemId: string,
    chemicalId: ChemicalSaltId,
    angleOffset = 0,
    trackGeom = true,
  ) => {
    const item = FIREWORK_BY_ID[itemId];
    if (!item) return;
    const isExplicitVWing =
      item.id === 'sp_stadium_comet_vwall' && blueprint.cometPatterns?.includes('V_SHAPE');
    if (forbidden.has(item.geometryType) && !isExplicitVWing) return;
    const isCometSlice =
      item.effectType === 'z_fan' ||
      item.effectType === 'w_shape' ||
      item.id === 'sp_stadium_comet_vwall';
    if (isCometSlice && Array.isArray(blueprint.cometPatterns) && blueprint.cometPatterns.length === 0) {
      return; // Pure Hanabi stillness (e.g. Tokyo Sumidagawa): zero comet zipper barrages
    }
    const clampedT = Number(
      Math.max(0.25, Math.min(spec.durationSeconds - 2.1, timeSeconds)).toFixed(2),
    );
    const activePattern = isCometSlice
      ? blueprint.cometPatterns && blueprint.cometPatterns.length > 0
        ? blueprint.cometPatterns[seq % blueprint.cometPatterns.length]
        : item.effectType === 'w_shape'
          ? 'W_SHAPE'
          : item.id === 'sp_stadium_comet_vwall'
            ? 'V_SHAPE'
            : 'Z_ZIPPER'
      : undefined;
    const actPalette = blueprint.paletteSequence[seq % blueprint.paletteSequence.length] ?? [
      chemicalId,
      chemicalId,
      chemicalId,
    ];
    cues.push({
      id: `${spec.id}_c_${seq++}`,
      bargeId,
      timeSeconds: clampedT,
      itemId: item.id,
      chemicalId,
      caliberInches: item.caliberInches,
      angleOffset: Number(angleOffset.toFixed(3)),
      emitterPattern: activePattern,
      patternColors: activePattern ? [actPalette[0], actPalette[1], actPalette[2]] : undefined,
      zipperStepMs: activePattern === 'Z_ZIPPER' ? (blueprint.zipperStepMs ?? 85) : undefined,
    });
    if (trackGeom && recentGeoms[recentGeoms.length - 1] !== item.geometryType) {
      recentGeoms.push(item.geometryType);
      if (recentGeoms.length > 4) recentGeoms.shift();
    }
  };

  const fireElevated = (timeSec: number, itemId: string, salt: ChemicalSaltId, stagger = 0.14) => {
    if (elevatedBarges.length === 0) return;
    const item = FIREWORK_BY_ID[itemId];
    if (!item || forbidden.has(item.geometryType)) return;
    elevatedBarges.forEach((eb, ei) => {
      pushCue(eb.id, timeSec + ei * stagger, itemId, salt, 0, false);
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 6 DISTINCT SPATIAL MOTIF BUILDERS
  // ═══════════════════════════════════════════════════════════════════════════
  const fireSweep = (
    startSec: number,
    itemId: string,
    c1: ChemicalSaltId,
    c2: ChemicalSaltId,
    direction: 'lr' | 'rl',
    stepSec = 0.18,
    maxTilt = 0.28,
  ) => {
    for (let k = 0; k < N; k++) {
      const bIdx = direction === 'lr' ? k : N - 1 - k;
      const frac = N > 1 ? (bIdx / (N - 1)) * 2 - 1 : 0;
      pushCue(
        poolBarges[bIdx].id,
        startSec + k * stepSec,
        itemId,
        k % 2 === 0 ? c1 : c2,
        frac * maxTilt,
        k === 0,
      );
    }
  };

  const fireMirroredWings = (
    timeSec: number,
    ringIdx: number,
    itemId: string,
    salt: ChemicalSaltId,
    outwardTilt = 0.28,
  ) => {
    const r = Math.max(0, Math.min(ringCount - 1, ringIdx));
    const leftIdx = r;
    const rightIdx = N - 1 - r;
    const tilt = r === 0 ? outwardTilt : outwardTilt * 0.72;
    pushCue(poolBarges[leftIdx].id, timeSec, itemId, salt, -tilt, true);
    if (rightIdx !== leftIdx) {
      pushCue(poolBarges[rightIdx].id, timeSec, itemId, salt, +tilt, false);
    }
  };

  const fireCenterOutV = (
    startSec: number,
    itemId: string,
    c1: ChemicalSaltId,
    c2: ChemicalSaltId,
    stepSec = 0.22,
    maxTilt = 0.314,
  ) => {
    for (let d = 0; d <= Math.max(centerIdx, N - 1 - centerIdx); d++) {
      const leftIdx = centerIdx - d;
      const rightIdx = centerIdx + d;
      const tilt = d === 0 ? 0 : (d / Math.max(1, ringCount)) * maxTilt;
      const salt = d % 2 === 0 ? c1 : c2;
      if (leftIdx >= 0 && leftIdx < N) {
        pushCue(poolBarges[leftIdx].id, startSec + d * stepSec, itemId, salt, -tilt, d === 0);
      }
      if (rightIdx !== leftIdx && rightIdx >= 0 && rightIdx < N) {
        pushCue(poolBarges[rightIdx].id, startSec + d * stepSec, itemId, salt, +tilt, false);
      }
    }
  };

  const fireCallResponse = (
    startSec: number,
    leftItemId: string,
    rightItemId: string,
    leftSalt: ChemicalSaltId,
    rightSalt: ChemicalSaltId,
    responseDelaySec = 0.9,
  ) => {
    const mid = Math.max(1, Math.floor(N / 2));
    for (let i = 0; i < mid; i++) {
      pushCue(poolBarges[i].id, startSec + i * 0.14, leftItemId, leftSalt, -0.22, i === 0);
    }
    for (let i = mid; i < N; i++) {
      pushCue(poolBarges[i].id, startSec + responseDelaySec + (i - mid) * 0.14, rightItemId, rightSalt, +0.22, i === mid);
    }
  };

  const fireStaggeredCross = (
    startSec: number,
    itemId: string,
    leftSalt: ChemicalSaltId,
    rightSalt: ChemicalSaltId,
    stepSec = 0.16,
    crossTilt = 0.27,
  ) => {
    for (let r = 0; r < ringCount; r++) {
      const lIdx = r;
      const rIdx = N - 1 - r;
      pushCue(poolBarges[lIdx].id, startSec + r * stepSec, itemId, leftSalt, +crossTilt, r === 0);
      if (rIdx !== lIdx) {
        pushCue(poolBarges[rIdx].id, startSec + r * stepSec + stepSec * 0.5, itemId, rightSalt, -crossTilt, false);
      }
    }
  };

  const fireMotif = (
    motif: ShowMotifKind,
    t: number,
    itemA: string,
    itemB: string,
    c1: ChemicalSaltId,
    c2: ChemicalSaltId,
    c3: ChemicalSaltId,
    stepIdx: number,
  ) => {
    const isUltraWide = spec.id === 'sydney_midnight_classic';
    const maxTilt = isUltraWide ? 0.314 : 0.26;

    switch (motif) {
      case 'sweep_ltr':
        fireSweep(
          t,
          itemA,
          c1,
          c2,
          stepIdx % 2 === 0 ? 'lr' : 'rl',
          blueprint.cueDensity >= 1.2 ? 0.13 : 0.24,
          maxTilt,
        );
        break;
      case 'mirrored_wings':
        fireMirroredWings(t, stepIdx % ringCount, itemA, stepIdx % 2 === 0 ? c1 : c2, maxTilt);
        if (blueprint.cueDensity >= 1.0 && stepIdx % 2 === 1 && N >= 3) {
          pushCue(poolBarges[centerIdx].id, t + 0.55, itemB, c3, 0, true);
        }
        break;
      case 'center_focal':
        pushCue(poolBarges[centerIdx].id, t, itemA, stepIdx % 2 === 0 ? c1 : c2, 0, true);
        if (blueprint.cometPatterns?.includes('V_SHAPE') && stepIdx % 2 === 0) {
          pushCue(poolBarges[centerIdx].id, t, 'sp_stadium_comet_vwall', c2, 0, false);
        }
        if (N >= 3 && blueprint.cueDensity >= 0.85 && stepIdx % 3 === 1) {
          fireMirroredWings(t + 0.9, 0, itemB, c3, maxTilt * 0.85);
        }
        break;
      case 'center_out_v':
        fireCenterOutV(
          t,
          itemA,
          c1,
          c2,
          blueprint.cueDensity >= 1.2 ? 0.14 : 0.25,
          maxTilt,
        );
        break;
      case 'call_response':
        fireCallResponse(
          t,
          itemA,
          itemB,
          c1,
          c2,
          blueprint.cueDensity >= 1.15 ? 0.65 : 1.05,
        );
        break;
      case 'staggered_cross':
        fireStaggeredCross(
          t,
          itemA,
          c1,
          c2,
          blueprint.cueDensity >= 1.2 ? 0.12 : 0.2,
          maxTilt,
        );
        break;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT I — 29 DISTINCT OPENING CHOREOGRAPHIES
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const [c1, c2, c3] = blueprint.paletteSequence[0];
    const openEnd = acts[0].endSec;

    switch (blueprint.openingStyle) {
      case 'aggressive_mine_duel': {
        fireSweep(0.4, pickByGeom('z_fan_zipper'), c1, c2, 'lr', 0.11, 0.28);
        fireCallResponse(1.4, pickByGeom('crackling_mine'), pickByGeom('crackling_mine'), c1, c2, 0.55);
        pushCue(poolBarges[centerIdx].id, 3.0, pickByGeom('weeping_willow', 10), c2, 0, true);
        fireStaggeredCross(5.6, pickByGeom('crossette'), c1, c3, 0.15, 0.28);
        break;
      }
      case 'bridge_horizon_sweep': {
        fireCenterOutV(0.5, pickByGeom('z_fan_zipper'), c1, c2, 0.16, 0.314);
        fireElevated(0.9, pickByGeom('horsetail'), c2, 0.12);
        fireMirroredWings(4.2, 0, pickByGeom('strobe_glitter', 8), c1, 0.314);
        if (N >= 4) fireMirroredWings(5.1, 1, pickByGeom('katamono_star'), c2, 0.24);
        break;
      }
      case 'lone_yonshakudama': {
        // Reverent silence -> ONE towering 16" sphere -> gentle drifting leaves
        pushCue(poolBarges[centerIdx].id, 2.2, pickByGeom('weeping_willow', 14), c1, 0, true);
        pushCue(poolBarges[centerIdx].id, 9.4, pickByGeom('falling_leaves'), c2, 0, true);
        break;
      }
      case 'laser_eighth_zipper': {
        const z = pickByGeom('z_fan_zipper');
        const st = pickByGeom('strobe_glitter', 6);
        for (let b = 0; b < 8; b++) {
          const isEven = b % 2 === 0;
          for (let i = 0; i < N; i++) {
            if ((i % 2 === 0) === isEven) {
              pushCue(poolBarges[i].id, 0.4 + b * (beatSec * 0.5), isEven ? z : st, isEven ? c1 : c3, (i / Math.max(1, N - 1) - 0.5) * 0.45, b === 0 && i === 0);
            }
          }
        }
        fireCenterOutV(5.2, pickByGeom('multi_break_cylinder'), c1, c2, 0.12, 0.26);
        break;
      }
      case 'operatic_overture_chord': {
        fireSweep(0.6, pickByGeom('farfalle_tourbillion'), c1, c2, 'lr', 0.2, 0.24);
        const mb = pickByGeom('multi_break_cylinder', 8);
        [2.8, 5.1, 7.4].forEach((tt, idx) => {
          fireMirroredWings(tt, idx % ringCount, mb, idx === 1 ? c2 : c1, 0.22);
        });
        break;
      }
      case 'liquid_gold_curtain': {
        fireSweep(0.7, pickByGeom('fountain_curtain'), c1, c2, 'lr', 0.24, 0.18);
        fireCenterOutV(3.2, pickByGeom('horsetail', 8), c1, c2, 0.28, 0.22);
        break;
      }
      case 'dual_color_clash': {
        fireCallResponse(0.5, pickByGeom('crossette'), pickByGeom('crossette'), c1, c2, 0.8);
        fireCallResponse(3.8, pickByGeom('dahlia_peony'), pickByGeom('dahlia_peony'), c2, c1, 0.7);
        break;
      }
      case 'dragon_barrage_roll': {
        const z = pickByGeom('z_fan_zipper');
        fireSweep(0.35, z, c1, c2, 'lr', 0.1, 0.28);
        fireSweep(1.5, pickByGeom('bees_hummers'), c2, c3, 'rl', 0.1, 0.28);
        fireSweep(2.9, pickByGeom('dragon_eggs'), c1, c2, 'lr', 0.12, 0.26);
        break;
      }
      case 'maltese_beraq_triple': {
        const mb = pickByGeom('multi_break_cylinder', 8);
        pushCue(poolBarges[0].id, 0.8, mb, c1, -0.15, true);
        pushCue(poolBarges[N - 1].id, 3.1, mb, c2, +0.15, true);
        pushCue(poolBarges[centerIdx].id, 5.5, mb, c3, 0, true);
        break;
      }
      case 'neon_odd_even_pulse': {
        const st = pickByGeom('strobe_glitter', 6);
        for (let step = 0; step < 6; step++) {
          const even = step % 2 === 0;
          for (let i = 0; i < N; i++) {
            if ((i % 2 === 0) === even) {
              pushCue(poolBarges[i].id, 0.45 + step * 0.55, st, even ? c1 : c2, (i - centerIdx) * 0.08, step === 0 && i === 0);
            }
          }
        }
        break;
      }
      case 'whisper_heart_bloom': {
        fireMirroredWings(0.8, 0, pickByGeom('fountain_curtain'), c2, 0.16);
        pushCue(poolBarges[centerIdx].id, 3.8, pickByGeom('katamono_heart', 6), c1, 0, true);
        break;
      }
      case 'twelve_barge_countdown': {
        // Outer to inner 5-beat countdown converging at center
        for (let r = 0; r < Math.min(5, ringCount); r++) {
          fireMirroredWings(0.5 + r * 0.9, r, pickByGeom('z_fan_zipper'), r % 2 === 0 ? c1 : c2, 0.28);
        }
        pushCue(poolBarges[centerIdx].id, 5.6, pickByGeom('katamono_crown', 10), c2, 0, true);
        break;
      }
      case 'twinkling_star_field': {
        const star = pickByGeom('katamono_star', 6);
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, 0.6 + i * 0.65, star, i % 2 === 0 ? c1 : c3, (i - centerIdx) * 0.07, i === 0);
        }
        break;
      }
      case 'disco_funk_bounce': {
        fireMirroredWings(0.45, 0, pickByGeom('bees_hummers'), c1, 0.28);
        fireMirroredWings(1.2, Math.min(1, ringCount - 1), pickByGeom('farfalle_tourbillion'), c2, 0.2);
        fireCallResponse(3.2, pickByGeom('crossette'), pickByGeom('crossette'), c1, c3, 0.6);
        break;
      }
      case 'solo_falling_leaves': {
        pushCue(poolBarges[centerIdx].id, 1.4, pickByGeom('falling_leaves'), c2, 0, true);
        pushCue(poolBarges[centerIdx].id, 6.2, pickByGeom('weeping_willow', 8), c1, 0, true);
        break;
      }
      case 'bass_drop_fakeout': {
        pushCue(poolBarges[centerIdx].id, 0.8, pickByGeom('farfalle_tourbillion'), c1, 0, true);
        // Dramatic sudden full-bay strobe drop
        fireCenterOutV(4.2, pickByGeom('strobe_glitter', 8), c2, c3, 0.09, 0.3);
        fireSweep(4.5, pickByGeom('z_fan_zipper'), c1, c2, 'lr', 0.09, 0.28);
        break;
      }
      case 'amber_sunset_drift': {
        fireSweep(0.8, pickByGeom('palm_tree'), c1, c2, 'rl', 0.38, 0.2);
        fireCenterOutV(5.0, pickByGeom('horsetail', 8), c1, c3, 0.32, 0.2);
        break;
      }
      case 'cannon_salute_triplet': {
        const sal = pickByGeom('salute_report');
        [0.8, 3.0, 5.2].forEach((tt) => {
          fireMirroredWings(tt, 0, sal, c3, 0.22);
          pushCue(poolBarges[centerIdx].id, tt + 0.08, sal, c1, 0, false);
        });
        break;
      }
      case 'imperial_fan_salute': {
        fireCenterOutV(0.6, pickByGeom('chrysanthemum', 8), c1, c2, 0.24, 0.28);
        pushCue(poolBarges[centerIdx].id, 4.4, pickByGeom('katamono_crown', 10), c2, 0, true);
        break;
      }
      case 'lightning_crack_strike': {
        fireStaggeredCross(0.4, pickByGeom('crackling_mine'), c1, c2, 0.09, 0.3);
        fireSweep(1.3, pickByGeom('strobe_glitter', 8), c1, c3, 'lr', 0.08, 0.29);
        fireStaggeredCross(3.1, pickByGeom('bees_hummers'), c2, c1, 0.09, 0.28);
        break;
      }
      case 'waltz_swaying_arcs': {
        const f = pickByGeom('farfalle_tourbillion');
        const ws = pickByGeom('water_skimmer');
        pushCue(poolBarges[0].id, 0.7, ws, c1, -0.22, true);
        pushCue(poolBarges[centerIdx].id, 2.2, f, c2, 0, true);
        pushCue(poolBarges[N - 1].id, 3.7, ws, c3, +0.22, true);
        break;
      }
      case 'moonlit_water_shimmer': {
        fireMirroredWings(1.0, 0, pickByGeom('water_skimmer'), c1, 0.16);
        pushCue(poolBarges[centerIdx].id, 5.2, pickByGeom('ghost_shell', 10), c2, 0, true);
        break;
      }
      case 'feast_bell_call': {
        const mb = pickByGeom('multi_break_cylinder', 6);
        fireCallResponse(0.7, mb, mb, c1, c2, 1.3);
        fireMirroredWings(4.8, 0, pickByGeom('katamono_bowtie'), c3, 0.22);
        break;
      }
      case 'mascleta_ground_quake': {
        const m = pickByGeom('crackling_mine');
        const b = pickByGeom('bees_hummers');
        fireSweep(0.35, m, c1, c2, 'lr', 0.09, 0.26);
        fireSweep(1.1, b, c3, c1, 'rl', 0.09, 0.28);
        fireSweep(2.0, m, c2, c1, 'lr', 0.08, 0.26);
        fireCenterOutV(3.3, pickByGeom('salute_report'), c3, c1, 0.1, 0.22);
        break;
      }
      case 'floating_lantern_ascent': {
        fireCenterOutV(0.9, pickByGeom('horsetail', 6), c1, c2, 0.42, 0.16);
        pushCue(poolBarges[centerIdx].id, 5.4, pickByGeom('falling_leaves'), c2, 0, true);
        break;
      }
      case 'big_ben_chime_waves': {
        const ch = pickByGeom('chrysanthemum', 8);
        [0.8, 2.5, 4.2, 5.9].forEach((tt, idx) => {
          pushCue(poolBarges[idx % N].id, tt, ch, idx % 2 === 0 ? c1 : c3, (idx % 2 === 0 ? -0.15 : 0.15), idx === 0);
        });
        fireSweep(7.6, pickByGeom('z_fan_zipper'), c1, c2, 'lr', 0.13, 0.28);
        break;
      }
      case 'tricolor_flag_sweep': {
        // Simultaneous 3-band tricolor vertical flag wall!
        for (let i = 0; i < N; i++) {
          const band = i / Math.max(1, N);
          const col: ChemicalSaltId = band < 0.34 ? c1 : band < 0.67 ? c2 : c3;
          pushCue(poolBarges[i].id, 0.9, pickByGeom('fountain_curtain'), col, 0, i === 0);
          pushCue(poolBarges[i].id, 2.2, pickByGeom('chrysanthemum', 8), col, 0, i === 0);
        }
        break;
      }
      case 'ocean_wave_skimmers': {
        fireSweep(0.5, pickByGeom('water_skimmer'), c1, c3, 'lr', 0.17, 0.24);
        fireSweep(1.8, pickByGeom('water_skimmer'), c2, c1, 'rl', 0.17, 0.24);
        fireCenterOutV(3.8, pickByGeom('palm_tree', 8), c1, c2, 0.2, 0.26);
        break;
      }
      case 'stadium_cross_laser': {
        fireStaggeredCross(0.4, pickByGeom('z_fan_zipper'), c1, c2, 0.1, 0.31);
        fireStaggeredCross(1.6, pickByGeom('z_fan_zipper'), c2, c3, 0.1, 0.31);
        fireCenterOutV(3.4, pickByGeom('katamono_diamond'), c1, c2, 0.14, 0.24);
        break;
      }
    }

    // Optional mid-opening statement only if show has high density and openEnd allows
    if (openEnd >= 12 && blueprint.cueDensity >= 1.1) {
      fireMotif(
        blueprint.signatureMotifOrder[0],
        openEnd - 4.2,
        pickPrimaryRotating(0, 6),
        pickPrimaryRotating(1, 6),
        c1,
        c2,
        c3,
        1,
      );
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ACTS II – V: BLUEPRINT-DRIVEN MOTIF, COLOR & DENSITY CHOREOGRAPHY
  // ═══════════════════════════════════════════════════════════════════════════
  for (let actIdx = 1; actIdx <= 4; actIdx++) {
    const act = acts[actIdx];
    const [c1, c2, c3] = blueprint.paletteSequence[actIdx];
    const primaryMotif = blueprint.signatureMotifOrder[(actIdx - 1) % blueprint.signatureMotifOrder.length];
    const secondaryMotif = blueprint.signatureMotifOrder[actIdx % blueprint.signatureMotifOrder.length];

    // Spacing scales inversely with cueDensity (Tokyo ~5.5-7s calm; Dubai/Valencia ~1.8-2.6s rapid)
    const baseGap =
      actIdx === 2
        ? 4.6 / Math.max(0.42, blueprint.cueDensity) // Artistic middle act breathes slightly more
        : 3.45 / Math.max(0.42, blueprint.cueDensity);
    const stepGapMin = blueprint.cueDensity <= 0.6 ? 4.8 : blueprint.cueDensity >= 1.3 ? 1.55 : 2.3;
    const clampedBase = Math.max(stepGapMin, Math.min(7.2, baseGap));

    let t = act.startSec + (blueprint.cueDensity <= 0.6 ? 1.8 : 0.9);
    let step = 0;

    while (t < act.endSec - 2.4) {
      const useMotif = step % 3 === 2 ? secondaryMotif : primaryMotif;
      const poolA =
        actIdx === 1
          ? spec.themeItems
          : actIdx === 2
            ? spec.artisticItems ?? spec.themeItems
            : actIdx === 3
              ? spec.lowLevelItems
              : spec.signatureItems;

      const itemA =
        step % 2 === 0
          ? pickAllowedFromPool(poolA, true)
          : pickPrimaryRotating(step + actIdx, actIdx === 4 ? 8 : 5);
      const itemB = pickPrimaryRotating(step + actIdx + 2, 5);

      const rot: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId] =
        step % 3 === 0 ? [c1, c2, c3] : step % 3 === 1 ? [c2, c3, c1] : [c3, c1, c2];

      fireMotif(useMotif, t, itemA, itemB, rot[0], rot[1], rot[2], step);

      if (elevatedBarges.length > 0 && blueprint.cueDensity >= 0.95 && step % 3 === 1) {
        const elevGeom = forbidden.has('strobe_glitter') ? 'horsetail' : 'strobe_glitter';
        fireElevated(t + 0.25, pickByGeom(elevGeom), rot[1], 0.14);
      }

      t += clampedBase + rand() * (blueprint.cueDensity <= 0.6 ? 1.5 : 0.65);
      step++;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT VI: PRE-FINALE ESCALATION & EXACT BLUEPRINT SILENCE GAP
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const act = acts[5];
    const [c1, c2, c3] = blueprint.paletteSequence[5];
    const silenceGap = Math.max(0.4, Math.min(3.4, blueprint.finaleSignature.silenceGapSec));
    const silenceStart = act.endSec - silenceGap;
    const preMotif = blueprint.signatureMotifOrder[4 % blueprint.signatureMotifOrder.length];

    let t = act.startSec + 0.7;
    let wave = 0;

    while (t < silenceStart - 0.8) {
      const progress = (t - act.startSec) / Math.max(1, silenceStart - act.startSec);
      const itemA = pickPrimaryRotating(wave, progress > 0.5 ? 8 : 6);
      const itemB = pickAllowedFromPool(spec.finaleItems, true);

      fireMotif(
        wave % 2 === 0 ? preMotif : blueprint.signatureMotifOrder[5 % blueprint.signatureMotifOrder.length],
        t,
        itemA,
        itemB,
        c1,
        c2,
        c3,
        wave,
      );

      const gap = Math.max(
        blueprint.cueDensity <= 0.6 ? 3.2 : 1.05,
        (2.8 - progress * 1.4) / Math.max(0.55, blueprint.cueDensity * 0.9),
      );
      t += gap;
      wave++;
    }
    // Intentionally leave [silenceStart .. act.endSec] completely quiet for dramatic contrast!
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ACT VII — 29 UNIQUE, SIGNATURE FINALE CHOREOGRAPHIES
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const act = acts[6];
    const [fc1, fc2, fc3] = [
      blueprint.finaleSignature.colors[0] ?? blueprint.paletteSequence[6][0],
      blueprint.finaleSignature.colors[1] ?? blueprint.paletteSequence[6][1],
      blueprint.finaleSignature.colors[2] ?? blueprint.paletteSequence[6][2],
    ];
    const fStart = act.startSec;
    const fEnd = spec.durationSeconds - 3.8;
    const fSpan = Math.max(8, fEnd - fStart);

    switch (blueprint.finaleSignature.kind) {
      // ── 1. MANILA BAY: Double-Wave Escalation ──
      case 'double_wave_brocade': {
        const brocade = pickByGeom('weeping_willow', 10);
        const cross = pickByGeom('crossette', 6);
        const mine = pickByGeom('crackling_mine');
        const sal = pickByGeom('salute_report');
        // Wave 1: Rolling crimson/gold Brocade wave
        fireSweep(fStart + 0.2, mine, fc1, fc2, 'lr', 0.14, 0.26);
        fireSweep(fStart + 0.9, brocade, fc1, fc2, 'lr', 0.22, 0.24);
        fireSweep(fStart + 3.4, brocade, fc2, fc1, 'rl', 0.2, 0.24);
        // 1.8s HARD DARK PAUSE
        const wave2 = fStart + Math.min(fSpan * 0.45, 7.2);
        // Wave 2: Red/Gold/White Crossette + Kamuro canopy
        fireCenterOutV(wave2, cross, fc1, fc3, 0.14, 0.29);
        fireSweep(wave2 + 0.6, brocade, fc2, fc1, 'lr', 0.18, 0.24);
        fireSweep(wave2 + 2.4, cross, fc3, fc1, 'rl', 0.15, 0.28);
        // Rapid-fire multi-beat staggered Titanium Salutes
        const salStart = Math.max(wave2 + 4.4, fEnd - 4.2);
        for (let b = 0; b < 4; b++) {
          for (let i = 0; i < N; i++) {
            pushCue(poolBarges[i].id, salStart + b * 0.48 + (i % 2) * 0.16, sal, fc3, ((i / Math.max(1, N - 1)) - 0.5) * 0.45, false);
          }
        }
        break;
      }

      // ── 2. SYDNEY HARBOUR: Horizon Sweep Waterfall (NO gold Kamuro dump!) ──
      case 'horizon_sweep_waterfall': {
        const strobe = pickByGeom('strobe_glitter', 8);
        const horsetail = pickByGeom('horsetail', 8);
        const comet = pickByGeom('z_fan_zipper');
        // Wide 18° center-outward cascading Silver Strobe & Electric Cyan curtain
        for (let w = 0; w < 4; w++) {
          fireCenterOutV(fStart + w * 2.2, w % 2 === 0 ? comet : horsetail, fc2, fc1, 0.16, 0.314);
          fireElevated(fStart + w * 2.2 + 0.2, horsetail, fc1, 0.12);
          fireMirroredWings(fStart + w * 2.2 + 0.7, w % ringCount, strobe, fc1, 0.314);
        }
        // Final Hit: Sustained blinding Titanium White & Cyan Glitter sky-freeze
        const freezeT = fEnd - 2.6;
        for (let i = 0; i < N; i++) {
          const frac = N > 1 ? (i / (N - 1)) * 2 - 1 : 0;
          pushCue(poolBarges[i].id, freezeT, strobe, i % 2 === 0 ? fc1 : fc2, frac * 0.314, false);
          pushCue(poolBarges[i].id, freezeT + 0.25, horsetail, fc1, frac * 0.28, false);
        }
        fireElevated(freezeT, strobe, fc1, 0.08);
        break;
      }

      // ── 3. TOKYO SUMIDAGAWA: Grand Senrin-Zaki Blossom ──
      case 'senrin_zaki_blossom': {
        const peony = pickByGeom('dahlia_peony', 10);
        const chrys = pickByGeom('chrysanthemum', 12);
        const kamuro = pickByGeom('weeping_willow', 14);
        const sal = pickByGeom('salute_report');
        // Ascending single-center giant peony/chrysanthemum progression
        [0.4, 3.8, 7.2, 10.6].forEach((offset, idx) => {
          pushCue(poolBarges[centerIdx].id, fStart + offset, idx % 2 === 0 ? peony : chrys, idx % 2 === 0 ? fc1 : fc2, 0, true);
        });
        // 3 synchronized towering Gold & Silver Kamuro spheres drooping in silence
        const trioT = fStart + Math.min(fSpan - 6.8, 15.0);
        const leftB = poolBarges[Math.max(0, centerIdx - 1)];
        const rightB = poolBarges[Math.min(N - 1, centerIdx + 1)];
        pushCue(leftB.id, trioT, kamuro, fc2, -0.14, true);
        pushCue(poolBarges[centerIdx].id, trioT, kamuro, fc1, 0, false);
        if (rightB.id !== leftB.id) pushCue(rightB.id, trioT, kamuro, fc2, +0.14, false);
        // 1 lone delayed report echoing over stillness
        pushCue(poolBarges[centerIdx].id, trioT + 5.6, sal, fc3, 0, false);
        break;
      }

      // ── 4. DUBAI WATERFRONT: Laser-Grid Rapid Cascade (1/4 → 1/8 → 1/16) ──
      case 'laser_grid_cascade': {
        const strobe = pickByGeom('strobe_glitter', 8);
        const zip = pickByGeom('z_fan_zipper');
        const diamond = pickByGeom('katamono_diamond', 8);
        const cross = pickByGeom('crossette', 6);
        let tt = fStart + 0.2;
        const stages: Array<{ div: number; reps: number }> = [
          { div: 1.0, reps: 4 },   // 1/4 beat grid
          { div: 0.5, reps: 6 },   // 1/8 beat grid
          { div: 0.25, reps: 10 }, // 1/16 rapid laser grid
        ];
        let flip = 0;
        for (const st of stages) {
          for (let r = 0; r < st.reps && tt < fEnd - 2.6; r++) {
            const even = flip % 2 === 0;
            for (let i = 0; i < N; i++) {
              if ((i % 2 === 0) === even) {
                pushCue(poolBarges[i].id, tt, r % 3 === 0 ? zip : strobe, even ? fc1 : fc2, ((i - centerIdx) * 0.08), flip === 0 && i === 0);
              }
            }
            tt += beatSec * st.div;
            flip++;
          }
        }
        // Final Hit: Simultaneous Emerald & Pure White geometric starburst curtain
        const hitT = Math.min(fEnd - 0.6, tt + 0.35);
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, hitT, i % 2 === 0 ? diamond : cross, i % 2 === 0 ? fc1 : fc2, 0, i === 0);
        }
        fireElevated(hitT, strobe, fc2, 0.06);
        break;
      }

      // ── 5. MONTREAL OLD PORT: Grand Opera Crescendo ──
      case 'grand_opera_crescendo': {
        const mb = pickByGeom('multi_break_cylinder', 8);
        const willow = pickByGeom('weeping_willow', 10);
        const fount = pickByGeom('fountain_curtain');
        const mine = pickByGeom('crackling_mine');
        const sal = pickByGeom('salute_report');
        // Overlapping multi-break cylinders + purple/amber Weeping Willows + low fountain/mine arches
        for (let w = 0; w < 3; w++) {
          const wt = fStart + 0.3 + w * 3.1;
          fireMirroredWings(wt, w % ringCount, mb, w % 2 === 0 ? fc1 : fc2, 0.24);
          fireCenterOutV(wt + 0.4, w % 2 === 0 ? fount : mine, fc2, fc1, 0.16, 0.22);
          fireSweep(wt + 1.1, willow, w % 2 === 0 ? fc1 : fc2, fc1, w % 2 === 0 ? 'lr' : 'rl', 0.24, 0.2);
        }
        // 3 rhythmic synchronized Salute chords (BOOM — BOOM — BOOM)
        const chordStart = fEnd - 4.4;
        [0, 1.45, 2.9].forEach((offset) => {
          for (let i = 0; i < N; i++) {
            pushCue(poolBarges[i].id, chordStart + offset, sal, fc3, ((i / Math.max(1, N - 1)) - 0.5) * 0.34, false);
          }
        });
        break;
      }

      // ── 6. Golden Kamuro Dreams ──
      case 'drooping_waterfall_silence': {
        const ht = pickByGeom('horsetail', 10);
        const wil = pickByGeom('weeping_willow', 12);
        fireSweep(fStart + 0.3, ht, fc1, fc2, 'lr', 0.35, 0.18);
        fireCenterOutV(fStart + 4.2, wil, fc1, fc2, 0.42, 0.18);
        fireMirroredWings(fStart + 9.4, 0, ht, fc1, 0.16);
        pushCue(poolBarges[centerIdx].id, fEnd - 2.6, wil, fc1, 0, false);
        break;
      }

      // ── 7. Crimson & Emerald Horizon ──
      case 'crimson_emerald_crossfire': {
        const cr = pickByGeom('crossette', 8);
        for (let w = 0; w < 5; w++) {
          fireCallResponse(fStart + w * 2.0, cr, cr, fc1, fc2, 0.55);
        }
        fireStaggeredCross(fEnd - 2.2, cr, fc1, fc2, 0.08, 0.3);
        pushCue(poolBarges[centerIdx].id, fEnd - 1.5, pickByGeom('dahlia_peony', 10), fc3, 0, false);
        break;
      }

      // ── 8. Liuyang Thousand Cakes ──
      case 'dragon_crackle_storm': {
        const de = pickByGeom('dragon_eggs', 8);
        const bh = pickByGeom('bees_hummers');
        const sal = pickByGeom('salute_report');
        for (let w = 0; w < 5; w++) {
          fireSweep(fStart + w * 1.65, w % 2 === 0 ? de : bh, fc1, fc2, w % 2 === 0 ? 'lr' : 'rl', 0.1, 0.28);
        }
        fireSweep(fEnd - 2.2, sal, fc3, fc1, 'lr', 0.14, 0.22);
        fireSweep(fEnd - 1.1, sal, fc1, fc3, 'rl', 0.12, 0.24);
        break;
      }

      // ── 9. Italian Multi-Break Masterclass ──
      case 'italian_beraq_battery': {
        const mb = pickByGeom('multi_break_cylinder', 10);
        const st = pickByGeom('strobe_glitter', 8);
        for (let w = 0; w < 6; w++) {
          pushCue(poolBarges[w % N].id, fStart + w * 1.85, mb, w % 3 === 0 ? fc1 : w % 3 === 1 ? fc2 : fc3, (w % 2 === 0 ? -0.18 : 0.18), w === 0);
        }
        fireMirroredWings(fEnd - 2.0, 0, st, fc2, 0.26);
        fireCenterOutV(fEnd - 1.2, mb, fc3, fc1, 0.14, 0.22);
        break;
      }

      // ── 10. Neon Cyberpunk Pulse ──
      case 'sky_freeze_strobe': {
        const st = pickByGeom('strobe_glitter', 8);
        const dm = pickByGeom('katamono_diamond', 8);
        for (let w = 0; w < 6; w++) {
          fireStaggeredCross(fStart + w * Math.max(0.55, 1.3 - w * 0.12), st, fc1, fc2, 0.09, 0.28);
        }
        // Hard silence then blinding simultaneous freeze
        const hitT = fEnd - 1.4;
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, hitT, i % 2 === 0 ? dm : st, i % 3 === 0 ? fc1 : i % 3 === 1 ? fc2 : fc3, 0, false);
        }
        break;
      }

      // ── 11. Harbour Wedding Romance ──
      case 'twin_heart_gold_halo': {
        const ft = pickByGeom('fountain_curtain');
        const ht = pickByGeom('katamono_heart', 8);
        const wil = pickByGeom('weeping_willow', 10);
        fireSweep(fStart + 0.4, ft, fc3, fc2, 'lr', 0.28, 0.14);
        fireMirroredWings(fStart + 4.4, 0, ht, fc1, 0.2);
        fireMirroredWings(fStart + 8.6, 0, ht, fc1, 0.18);
        pushCue(poolBarges[centerIdx].id, fEnd - 2.4, wil, fc2, 0, false);
        break;
      }

      // ── 12. Ultimate 12-Barge World Finale ──
      case 'titan_12_barge_pyramid': {
        const mb = pickByGeom('multi_break_cylinder', 10);
        const cr = pickByGeom('katamono_crown', 10);
        const wil = pickByGeom('weeping_willow', 14);
        const zip = pickByGeom('z_fan_zipper');
        const sal = pickByGeom('salute_report');
        for (let r = 0; r < ringCount; r++) {
          fireMirroredWings(fStart + r * 0.65, r, zip, r % 2 === 0 ? fc1 : fc2, 0.29);
          fireMirroredWings(fStart + 3.8 + r * 0.7, r, mb, r % 3 === 0 ? fc1 : r % 3 === 1 ? fc2 : fc3, 0.24);
        }
        fireCenterOutV(fEnd - 4.0, wil, fc2, fc1, 0.16, 0.26);
        pushCue(poolBarges[centerIdx].id, fEnd - 2.6, cr, fc2, 0, false);
        fireMirroredWings(fEnd - 1.4, 0, sal, fc3, 0.28);
        break;
      }

      // ── 13. Sky Full of Stars ──
      case 'constellation_star_bloom': {
        const star = pickByGeom('katamono_star', 8);
        const st = pickByGeom('strobe_glitter', 8);
        for (let w = 0; w < 3; w++) {
          for (let i = 0; i < N; i++) {
            pushCue(poolBarges[i].id, fStart + w * 3.1 + i * 0.32, star, (i + w) % 2 === 0 ? fc1 : fc2, ((i - centerIdx) * 0.08), w === 0 && i === 0);
          }
        }
        fireCenterOutV(fEnd - 2.2, st, fc3, fc1, 0.18, 0.26);
        break;
      }

      // ── 14. Midnight Dynamite ──
      case 'confetti_farfalle_encore': {
        const ff = pickByGeom('farfalle_tourbillion');
        const cr = pickByGeom('crossette');
        const zip = pickByGeom('z_fan_zipper');
        for (let w = 0; w < 4; w++) {
          fireSweep(fStart + w * 2.0, zip, fc1, fc2, w % 2 === 0 ? 'lr' : 'rl', 0.12, 0.28);
          fireMirroredWings(fStart + w * 2.0 + 0.5, w % ringCount, w % 2 === 0 ? ff : cr, fc3, 0.26);
        }
        [fEnd - 2.4, fEnd - 1.6, fEnd - 0.8].forEach((tt, idx) => {
          fireMirroredWings(tt, 0, cr, idx === 1 ? fc3 : fc2, 0.26);
        });
        break;
      }

      // ── 15. Neon Heartbreak Ballad ──
      case 'lone_delayed_report': {
        const wil = pickByGeom('weeping_willow', 10);
        const sal = pickByGeom('salute_report');
        fireMirroredWings(fStart + 0.6, 0, wil, fc1, 0.2);
        pushCue(poolBarges[centerIdx].id, fStart + 4.4, wil, fc2, 0, true);
        // 2.4s dark hush -> ONE lone resonant report
        pushCue(poolBarges[centerIdx].id, fEnd - 1.1, sal, fc3, 0, false);
        break;
      }

      // ── 16. Electric Summer Countdown ──
      case 'edm_triple_drop_shatter': {
        const st = pickByGeom('strobe_glitter', 8);
        const zip = pickByGeom('z_fan_zipper');
        const de = pickByGeom('dragon_eggs', 8);
        for (let w = 0; w < 3; w++) {
          const dropT = fStart + 1.2 + w * 3.0;
          fireCenterOutV(dropT, zip, fc1, fc2, 0.08, 0.3);
          fireMirroredWings(dropT + 0.25, 0, de, fc2, 0.28);
        }
        // Final white strobe blackout wall
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, fEnd - 1.2, st, fc3, 0, false);
        }
        break;
      }

      // ── 17. Golden Hour Encore ──
      case 'sunset_amber_horizon': {
        const palm = pickByGeom('palm_tree', 8);
        const ht = pickByGeom('horsetail', 10);
        fireSweep(fStart + 0.4, palm, fc1, fc2, 'lr', 0.42, 0.2);
        fireSweep(fStart + 4.8, ht, fc1, fc3, 'lr', 0.48, 0.18);
        pushCue(poolBarges[N - 1].id, fEnd - 1.6, ht, fc1, 0.22, false);
        break;
      }

      // ── 18. 1812 Overture Finale ──
      case 'three_chord_salute': {
        const mine = pickByGeom('crackling_mine');
        const ch = pickByGeom('chrysanthemum', 12);
        const sal = pickByGeom('salute_report');
        fireSweep(fStart + 0.2, mine, fc1, fc2, 'lr', 0.14, 0.24);
        fireCenterOutV(fStart + 2.2, ch, fc1, fc2, 0.2, 0.24);
        [fEnd - 4.2, fEnd - 2.6, fEnd - 1.0].forEach((tt) => {
          for (let i = 0; i < N; i++) {
            pushCue(poolBarges[i].id, tt, sal, fc3, ((i - centerIdx) * 0.06), false);
          }
        });
        break;
      }

      // ── 19. Ode to Joy ──
      case 'symphonic_diamond_crown': {
        const ch = pickByGeom('chrysanthemum', 12);
        const dm = pickByGeom('katamono_diamond', 8);
        const cr = pickByGeom('katamono_crown', 12);
        fireCenterOutV(fStart + 0.4, ch, fc1, fc2, 0.22, 0.26);
        fireMirroredWings(fStart + 4.6, 0, dm, fc2, 0.24);
        fireCenterOutV(fEnd - 2.2, dm, fc3, fc1, 0.16, 0.22);
        pushCue(poolBarges[centerIdx].id, fEnd - 1.6, cr, fc1, 0, false);
        break;
      }

      // ── 20. Vivaldi Summer Storm ──
      case 'storm_lightning_burst': {
        const cr = pickByGeom('crossette');
        const bh = pickByGeom('bees_hummers');
        const sal = pickByGeom('salute_report');
        for (let w = 0; w < 5; w++) {
          fireStaggeredCross(fStart + w * 1.4, w % 2 === 0 ? cr : bh, fc1, fc2, 0.08, 0.31);
        }
        fireMirroredWings(fEnd - 1.6, 0, sal, fc1, 0.28);
        fireMirroredWings(fEnd - 1.1, Math.min(1, ringCount - 1), sal, fc3, 0.22);
        break;
      }

      // ── 21. Blue Danube Waltz ──
      case 'river_waltz_spiral': {
        const sp = pickByGeom('katamono_spiral', 8);
        const ws = pickByGeom('water_skimmer');
        const fl = pickByGeom('falling_leaves');
        for (let w = 0; w < 3; w++) {
          fireSweep(fStart + w * 2.8, w % 2 === 0 ? sp : ws, fc1, fc2, w % 2 === 0 ? 'lr' : 'rl', 0.28, 0.22);
        }
        fireCenterOutV(fEnd - 2.8, fl, fc3, fc1, 0.32, 0.18);
        break;
      }

      // ── 22. Clair de Lune Nocturne ──
      case 'pearl_ghost_vanish': {
        const gh = pickByGeom('ghost_shell', 10);
        const fl = pickByGeom('falling_leaves');
        pushCue(poolBarges[centerIdx].id, fStart + 1.0, gh, fc1, 0, true);
        pushCue(poolBarges[centerIdx].id, fStart + 6.4, fl, fc2, 0, true);
        pushCue(poolBarges[centerIdx].id, fEnd - 2.8, gh, fc3, 0, false);
        break;
      }

      // ── 23. Malta St. Catherine Beraq ──
      case 'maltese_wheel_crescendo': {
        const ff = pickByGeom('farfalle_tourbillion', 8);
        const mb = pickByGeom('multi_break_cylinder', 8);
        const sal = pickByGeom('salute_report');
        fireMirroredWings(fStart + 0.5, 0, ff, fc1, 0.24);
        for (let w = 0; w < 4; w++) {
          pushCue(poolBarges[w % N].id, fStart + 2.8 + w * 1.4, mb, w % 2 === 0 ? fc2 : fc1, 0, false);
        }
        fireMirroredWings(fEnd - 1.8, 0, sal, fc3, 0.24);
        fireMirroredWings(fEnd - 1.15, 0, sal, fc3, 0.2);
        break;
      }

      // ── 24. Valencia Fallas Whistle & Report ──
      case 'mascleta_earthquake': {
        const mine = pickByGeom('crackling_mine');
        const bh = pickByGeom('bees_hummers');
        const sal = pickByGeom('salute_report');
        for (let w = 0; w < 6; w++) {
          fireSweep(fStart + w * Math.max(0.65, 1.35 - w * 0.12), w % 2 === 0 ? mine : bh, fc1, fc2, w % 2 === 0 ? 'lr' : 'rl', 0.08, 0.26);
        }
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, fEnd - 1.0, sal, fc3, 0, false);
        }
        break;
      }

      // ── 25. Liuyang River Thousand Lanterns ──
      case 'lantern_sky_fade': {
        const fl = pickByGeom('falling_leaves');
        const wil = pickByGeom('weeping_willow', 8);
        fireCenterOutV(fStart + 0.5, fl, fc1, fc2, 0.4, 0.18);
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, fStart + 5.2 + i * 1.05, wil, i % 2 === 0 ? fc1 : fc3, (i - centerIdx) * 0.06, i === 0);
        }
        break;
      }

      // ── 26. London Eye Riverside Countdown ──
      case 'rainbow_fan_curtain': {
        const zip = pickByGeom('z_fan_zipper');
        const st = pickByGeom('strobe_glitter', 8);
        for (let w = 0; w < 4; w++) {
          fireSweep(fStart + w * 1.85, zip, w % 2 === 0 ? fc1 : fc3, fc2, w % 2 === 0 ? 'lr' : 'rl', 0.11, 0.3);
        }
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, fEnd - 1.3, st, 'magnesium', ((i / Math.max(1, N - 1)) - 0.5) * 0.3, false);
        }
        break;
      }

      // ── 27. Paris Bastille Symphonie ──
      case 'tricolor_anthem_wall': {
        const ch = pickByGeom('chrysanthemum', 10);
        const wil = pickByGeom('weeping_willow', 12);
        for (let i = 0; i < N; i++) {
          const band = i / Math.max(1, N);
          const col: ChemicalSaltId = band < 0.34 ? fc1 : band < 0.67 ? fc2 : fc3;
          pushCue(poolBarges[i].id, fStart + 0.8, ch, col, 0, i === 0);
          pushCue(poolBarges[i].id, fStart + 4.4, ch, col, 0, false);
        }
        fireCenterOutV(fEnd - 2.6, wil, 'titanium', fc2, 0.22, 0.22);
        break;
      }

      // ── 28. Rio Copacabana Beachfront ──
      case 'emerald_palm_wave': {
        const palm = pickByGeom('palm_tree', 8);
        const cross = pickByGeom('crossette');
        fireSweep(fStart + 0.3, palm, fc1, fc2, 'lr', 0.22, 0.26);
        fireSweep(fStart + 3.1, cross, fc2, fc1, 'rl', 0.18, 0.26);
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, fEnd - 1.8, palm, i % 2 === 0 ? fc1 : fc2, ((i - centerIdx) * 0.06), false);
        }
        break;
      }

      // ── 29. Seoul Han River World Cup Finale ──
      case 'cross_laser_checkmate': {
        const zip = pickByGeom('z_fan_zipper');
        const dm = pickByGeom('katamono_diamond', 8);
        for (let w = 0; w < 4; w++) {
          fireStaggeredCross(fStart + w * 1.4, zip, fc1, fc2, 0.09, 0.31);
        }
        for (let i = 0; i < N; i++) {
          pushCue(poolBarges[i].id, fEnd - 1.0, dm, i % 2 === 0 ? fc1 : fc3, 0, false);
        }
        break;
      }
    }
  }

  cues.sort((a, b) => a.timeSeconds - b.timeSeconds);
  return cues;
}
