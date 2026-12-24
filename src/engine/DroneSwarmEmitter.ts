import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  clamp,
  cross,
  exp,
  float,
  instancedBufferAttribute,
  length,
  mrt,
  normalize,
  positionLocal,
  select,
  sin,
  step,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import { DroneFormationId } from '../types/pyro';

export const DRONE_SWARM_COUNT = 360;

export interface DroneTargetPoint {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
}

interface PolySegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  hex: string;
}

const _colTmp = new THREE.Color();

function sampleSegmentsToTargets(
  segments: PolySegment[],
  count: number,
  centerX: number,
  centerY: number,
  centerZ: number,
  scaleX: number,
  scaleY: number,
  depthJitter = 1.6,
): DroneTargetPoint[] {
  const out: DroneTargetPoint[] = [];
  if (segments.length === 0) {
    for (let i = 0; i < count; i++) {
      out.push({ x: centerX, y: centerY + 30, z: centerZ, r: 0, g: 0, b: 0, alpha: 0 });
    }
    return out;
  }

  const lengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const len = Math.max(0.001, Math.hypot((s.x1 - s.x0) * scaleX, (s.y1 - s.y0) * scaleY));
    lengths.push(len);
    totalLen += len;
  }

  // Distribute count points proportionally across segments by arc length
  const alloc: number[] = [];
  let assigned = 0;
  for (let i = 0; i < segments.length; i++) {
    const n = Math.max(2, Math.floor((lengths[i] / totalLen) * count));
    alloc.push(n);
    assigned += n;
  }
  while (assigned > count) {
    let maxIdx = 0;
    for (let i = 1; i < alloc.length; i++) {
      if (alloc[i] > alloc[maxIdx]) maxIdx = i;
    }
    if (alloc[maxIdx] > 1) {
      alloc[maxIdx]--;
      assigned--;
    } else {
      break;
    }
  }
  let addIdx = 0;
  while (assigned < count) {
    alloc[addIdx % alloc.length]++;
    assigned++;
    addIdx++;
  }

  let idxCounter = 0;
  for (let si = 0; si < segments.length; si++) {
    const seg = segments[si];
    const n = alloc[si];
    _colTmp.set(seg.hex);
    for (let k = 0; k < n && out.length < count; k++) {
      const f = n <= 1 ? 0.5 : k / (n - 1);
      const px = centerX + (seg.x0 + (seg.x1 - seg.x0) * f) * scaleX;
      const py = centerY + (seg.y0 + (seg.y1 - seg.y0) * f) * scaleY;
      // Deterministic gentle depth layering so the swarm looks volumetric from angled cameras
      const pz = centerZ + Math.sin(idxCounter * 1.6180339) * depthJitter;
      out.push({
        x: px,
        y: py,
        z: pz,
        r: _colTmp.r,
        g: _colTmp.g,
        b: _colTmp.b,
        alpha: 1,
      });
      idxCounter++;
    }
  }

  while (out.length < count) {
    const src = out[out.length % Math.max(1, out.length)] ?? {
      x: centerX,
      y: centerY,
      z: centerZ,
      r: 1,
      g: 0.85,
      b: 0.35,
      alpha: 1,
    };
    out.push({ ...src });
  }
  return out;
}

function addPolyline(
  list: PolySegment[],
  pts: Array<[number, number]>,
  hex: string,
  closed = false,
): void {
  for (let i = 0; i < pts.length - 1; i++) {
    list.push({ x0: pts[i][0], y0: pts[i][1], x1: pts[i + 1][0], y1: pts[i + 1][1], hex });
  }
  if (closed && pts.length > 2) {
    const last = pts[pts.length - 1];
    const first = pts[0];
    list.push({ x0: last[0], y0: last[1], x1: first[0], y1: first[1], hex });
  }
}

function addStarPolyline(
  list: PolySegment[],
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  hex: string,
): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI * 0.5 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
  }
  addPolyline(list, pts, hex, true);
}

/**
 * Generates deterministic, non-NaN 3D coordinates and emissive colors for all 360 drones.
 * Positioned behind and above firework bursts (default y ~ 154m, z ~ -118m) so silhouettes stay razor-sharp.
 */
export function buildDroneFormationTargets(
  formation: DroneFormationId,
  centerX = 0,
  centerY = 154,
  centerZ = -118,
  count = DRONE_SWARM_COUNT,
): DroneTargetPoint[] {
  if (formation === 'off') {
    const out: DroneTargetPoint[] = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const rad = 32 + (i % 9) * 9;
      out.push({
        x: centerX + Math.cos(ang) * rad,
        y: centerY + 42 + Math.sin(i * 0.7) * 10,
        z: centerZ - 14,
        r: 0.2,
        g: 0.2,
        b: 0.25,
        alpha: 0,
      });
    }
    return out;
  }

  const segs: PolySegment[] = [];

  switch (formation) {
    case 'dove': {
      // Rising Golden Dove of Peace with soaring swept wings, olive twig & luminous pearl wingtips
      const gold = '#FFD76A';
      const champagne = '#FFEBC2';
      const pearl = '#FFFDF6';
      const olive = '#6EF2A4';

      // Body & graceful upturned neck + beak
      addPolyline(
        segs,
        [
          [-0.42, -0.30],
          [-0.22, -0.18],
          [-0.02, -0.06],
          [0.18, 0.08],
          [0.34, 0.24],
          [0.44, 0.30],
          [0.54, 0.28], // beak tip
          [0.44, 0.21],
          [0.32, 0.08],
          [0.14, -0.12],
          [-0.08, -0.22],
          [-0.30, -0.26],
          [-0.42, -0.30],
        ],
        gold,
      );
      // Sweeping left upper wing (heroic rise)
      addPolyline(
        segs,
        [
          [-0.06, 0.02],
          [-0.24, 0.30],
          [-0.50, 0.56],
          [-0.78, 0.68],
          [-0.92, 0.56],
          [-0.70, 0.36],
          [-0.48, 0.22],
          [-0.24, 0.06],
        ],
        pearl,
      );
      // Inner left wing feather contour
      addPolyline(
        segs,
        [
          [-0.14, 0.08],
          [-0.42, 0.38],
          [-0.72, 0.52],
        ],
        champagne,
      );
      // Sweeping right back wing
      addPolyline(
        segs,
        [
          [0.08, 0.06],
          [-0.02, 0.36],
          [-0.14, 0.66],
          [-0.30, 0.78],
          [-0.36, 0.60],
          [-0.24, 0.38],
          [-0.10, 0.16],
        ],
        pearl,
      );
      // Fanned tail feathers
      addPolyline(
        segs,
        [
          [-0.34, -0.24],
          [-0.68, -0.36],
          [-0.78, -0.52],
          [-0.56, -0.54],
          [-0.42, -0.44],
          [-0.26, -0.26],
        ],
        champagne,
      );
      // Delicate olive sprig held in beak
      addPolyline(
        segs,
        [
          [0.52, 0.27],
          [0.68, 0.35],
          [0.80, 0.30],
        ],
        olive,
      );
      addPolyline(
        segs,
        [
          [0.64, 0.33],
          [0.72, 0.43],
        ],
        olive,
      );
      return sampleSegmentsToTargets(segs, count, centerX, centerY, centerZ, 54, 46, 2.0);
    }

    case 'sampaguita': {
      // Five-petal luminous Sampaguita blossom with golden nectar heart & two subtle leaves
      const pearl = '#FFFDF8';
      const softRose = '#FFE4EC';
      const gold = '#FCD116';
      const leaf = '#3CE692';

      for (let p = 0; p < 5; p++) {
        const baseA = Math.PI * 0.5 + (p * Math.PI * 2) / 5;
        const pts: Array<[number, number]> = [];
        const steps = 12;
        for (let s = 0; s <= steps; s++) {
          const t = (s / steps) * Math.PI * 2;
          // Rounded teardrop petal in local frame
          const lx = Math.sin(t) * 0.27 * (0.65 + 0.35 * Math.sin(t * 0.5));
          const ly = 0.24 + (1 - Math.cos(t)) * 0.34;
          const rx = lx * Math.cos(baseA - Math.PI * 0.5) - ly * Math.sin(baseA - Math.PI * 0.5);
          const ry = lx * Math.sin(baseA - Math.PI * 0.5) + ly * Math.cos(baseA - Math.PI * 0.5);
          pts.push([rx, ry]);
        }
        addPolyline(segs, pts, p % 2 === 0 ? pearl : softRose, false);
      }

      // Golden inner stamen ring
      const ringPts: Array<[number, number]> = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ringPts.push([Math.cos(a) * 0.16, Math.sin(a) * 0.16]);
      }
      addPolyline(segs, ringPts, gold, false);

      // Pair of delicate lower Sampaguita leaves
      addPolyline(segs, [[-0.12, -0.58], [-0.46, -0.74], [-0.66, -0.62], [-0.36, -0.50], [-0.12, -0.58]], leaf);
      addPolyline(segs, [[0.12, -0.58], [0.46, -0.74], [0.66, -0.62], [0.36, -0.50], [0.12, -0.58]], leaf);

      return sampleSegmentsToTargets(segs, count, centerX, centerY, centerZ, 48, 46, 1.6);
    }

    case 'barong_salakot': {
      // Peaked woven Salakot hat dome + finial + embroidered Barong Tagalog collar & U-placket
      const gold = '#FFCA57';
      const champagne = '#FFF0CC';
      const roseGold = '#FFB5A0';

      // Sweeping Salakot dome + finial
      addPolyline(
        segs,
        [
          [-0.95, 0.14],
          [-0.60, 0.32],
          [-0.26, 0.54],
          [0.0, 0.78],
          [0.26, 0.54],
          [0.60, 0.32],
          [0.95, 0.14],
        ],
        gold,
      );
      addPolyline(
        segs,
        [
          [-0.95, 0.14],
          [-0.46, 0.04],
          [0.0, 0.02],
          [0.46, 0.04],
          [0.95, 0.14],
        ],
        champagne,
      );
      // Finial spike & woven ribs
      addPolyline(segs, [[0.0, 0.78], [0.0, 0.96]], champagne);
      addPolyline(segs, [[0.0, 0.76], [-0.40, 0.08]], roseGold);
      addPolyline(segs, [[0.0, 0.76], [0.40, 0.08]], roseGold);

      // Barong Tagalog mandarin collar & embroidered torso frame
      addPolyline(
        segs,
        [
          [-0.36, -0.06],
          [-0.20, -0.20],
          [0.0, -0.24],
          [0.20, -0.20],
          [0.36, -0.06],
        ],
        champagne,
      );
      addPolyline(
        segs,
        [
          [-0.42, -0.18],
          [-0.56, -0.82],
          [0.56, -0.82],
          [0.42, -0.18],
        ],
        gold,
      );
      // Embroidered U-shaped calado placket
      addPolyline(
        segs,
        [
          [-0.17, -0.22],
          [-0.17, -0.66],
          [0.0, -0.74],
          [0.17, -0.66],
          [0.17, -0.22],
        ],
        roseGold,
      );
      return sampleSegmentsToTargets(segs, count, centerX, centerY, centerZ, 48, 44, 1.5);
    }

    case 'haribon': {
      // Authentic soaring Philippine Eagle (Pithecophaga jefferyi):
      // - Broad, rectangular soaring wings with straight horizontal leading edge & deep chord (zero bat scallops)
      // - 6 distinct fanned primary "finger" feathers splayed horizontally at both wingtips
      // - Proud side-profile head with shaggy radiating crown crest, deep arched hooked beak & amber-gold eye accent
      // - Broad, gently rounded/squared-off tail fan beneath the body (no pointed V/diamond tail)
      // - Color separation: soft pure-white belly/underwing, warm golden-brown upper wing edges & primary tips, bright amber eye/beak
      const upperBrownGold = '#E09A34'; // Warm golden-brown upper wing edges & primary feather tips
      const wingMantleGold = '#F4BD4E'; // Illuminated golden-amber upper ridge
      const bellyWhite = '#F7FAFF';     // Soft pure-white belly & underwing coverts
      const crestRim = '#FFF6DF';       // Clean golden-white shaggy crest rim
      const beakAmber = '#FFE152';      // Crisp bright amber-gold hooked beak & eye accent

      // 1. Wide, straight horizontal upper leading edges of broad rectangular wings
      addPolyline(
        segs,
        [
          [-0.92, 0.34],
          [-0.64, 0.37],
          [-0.36, 0.36],
          [-0.14, 0.33],
        ],
        upperBrownGold,
      );
      addPolyline(
        segs,
        [
          [0.14, 0.33],
          [0.36, 0.36],
          [0.64, 0.37],
          [0.92, 0.34],
        ],
        upperBrownGold,
      );
      // Secondary sunlit upper-wing mantle line just below leading edge
      addPolyline(
        segs,
        [
          [-0.88, 0.27],
          [-0.56, 0.29],
          [-0.22, 0.26],
        ],
        wingMantleGold,
      );
      addPolyline(
        segs,
        [
          [0.22, 0.26],
          [0.56, 0.29],
          [0.88, 0.27],
        ],
        wingMantleGold,
      );

      // 2. Deep, broad rectangular trailing wing edges (straight broad chord, NO downward bat scallops)
      addPolyline(
        segs,
        [
          [-0.88, -0.10],
          [-0.62, -0.11],
          [-0.38, -0.10],
          [-0.18, -0.12],
        ],
        bellyWhite,
      );
      addPolyline(
        segs,
        [
          [0.18, -0.12],
          [0.38, -0.10],
          [0.62, -0.11],
          [0.88, -0.10],
        ],
        bellyWhite,
      );
      // Soft pure-white underwing covert band & proud white breast/belly contour
      addPolyline(
        segs,
        [
          [-0.78, 0.08],
          [-0.48, 0.09],
          [-0.19, 0.06],
        ],
        bellyWhite,
      );
      addPolyline(
        segs,
        [
          [0.19, 0.06],
          [0.48, 0.09],
          [0.78, 0.08],
        ],
        bellyWhite,
      );
      // Sturdy white eagle torso / belly sides (leaving clean dark interior contrast inside shoulders)
      addPolyline(
        segs,
        [
          [-0.14, 0.32],
          [-0.18, 0.14],
          [-0.17, -0.12],
          [-0.15, -0.22],
        ],
        bellyWhite,
      );
      addPolyline(
        segs,
        [
          [0.14, 0.32],
          [0.18, 0.14],
          [0.17, -0.12],
          [0.15, -0.22],
        ],
        bellyWhite,
      );
      // Subtle white breast feather chevron
      addPolyline(
        segs,
        [
          [-0.11, 0.14],
          [0.0, 0.08],
          [0.11, 0.14],
        ],
        bellyWhite,
      );

      // 3. Six distinct fanned primary "finger" feathers splayed horizontally at BOTH wingtips
      const primaryFingers: Array<{ rootY: number; tipX: number; tipY: number }> = [
        { rootY: 0.33, tipX: 1.24, tipY: 0.42 },
        { rootY: 0.25, tipX: 1.27, tipY: 0.30 },
        { rootY: 0.16, tipX: 1.26, tipY: 0.18 },
        { rootY: 0.08, tipX: 1.22, tipY: 0.06 },
        { rootY: -0.01, tipX: 1.15, tipY: -0.05 },
        { rootY: -0.09, tipX: 1.05, tipY: -0.14 },
      ];
      for (let fi = 0; fi < primaryFingers.length; fi++) {
        const pf = primaryFingers[fi];
        const col = fi < 3 ? upperBrownGold : wingMantleGold;
        // Left wingtip primary finger
        addPolyline(
          segs,
          [
            [-0.90, pf.rootY],
            [-pf.tipX, pf.tipY],
          ],
          col,
        );
        // Right wingtip primary finger
        addPolyline(
          segs,
          [
            [0.90, pf.rootY],
            [pf.tipX, pf.tipY],
          ],
          col,
        );
      }

      // 4. Proud side-profile head with distinctive shaggy crown crest & deep arched hooked beak
      // Neck & clean golden-white head rim
      addPolyline(
        segs,
        [
          [-0.11, 0.33],
          [-0.13, 0.48],
          [-0.08, 0.59],
          [0.04, 0.61],
          [0.12, 0.55],
        ],
        crestRim,
      );
      // Lower throat contour
      addPolyline(
        segs,
        [
          [0.11, 0.42],
          [0.13, 0.33],
        ],
        bellyWhite,
      );
      // Iconic shaggy Pithecophaga jefferyi crown crest plumes fanning back & up
      const crestPlumes: Array<[number, number, number, number]> = [
        [-0.02, 0.60, -0.05, 0.74],
        [-0.06, 0.59, -0.14, 0.73],
        [-0.09, 0.56, -0.21, 0.67],
        [-0.12, 0.52, -0.24, 0.58],
        [-0.13, 0.46, -0.23, 0.49],
        [0.03, 0.60, 0.05, 0.71],
      ];
      for (const [x0, y0, x1, y1] of crestPlumes) {
        addPolyline(segs, [[x0, y0], [x1, y1]], crestRim);
      }
      // Deep arched hooked Philippine Eagle beak (bright amber-gold)
      addPolyline(
        segs,
        [
          [0.11, 0.55],
          [0.22, 0.56],
          [0.27, 0.50],
          [0.24, 0.41], // sharp downward raptor hook
          [0.19, 0.46],
          [0.11, 0.45],
        ],
        beakAmber,
      );
      // Crisp bright amber-gold eye accent dot
      addPolyline(
        segs,
        [
          [0.04, 0.53],
          [0.07, 0.53],
          [0.055, 0.55],
          [0.04, 0.53],
        ],
        beakAmber,
      );

      // 5. Broad, squared-off gently rounded tail fan balanced cleanly beneath the body
      addPolyline(
        segs,
        [
          [-0.15, -0.22],
          [-0.25, -0.54],
          [-0.18, -0.60],
          [-0.06, -0.62],
          [0.06, -0.62],
          [0.18, -0.60],
          [0.25, -0.54],
          [0.15, -0.22],
        ],
        upperBrownGold,
      );
      // Clean white terminal tail band & radial feather shafts
      addPolyline(
        segs,
        [
          [-0.20, -0.55],
          [-0.07, -0.58],
          [0.07, -0.58],
          [0.20, -0.55],
        ],
        bellyWhite,
      );
      addPolyline(segs, [[-0.07, -0.24], [-0.11, -0.56]], wingMantleGold);
      addPolyline(segs, [[0.0, -0.24], [0.0, -0.58]], wingMantleGold);
      addPolyline(segs, [[0.07, -0.24], [0.11, -0.56]], wingMantleGold);

      return sampleSegmentsToTargets(segs, count, centerX, centerY + 2, centerZ, 62, 48, 1.4);
    }

    case 'rizal': {
      // Dr. José Rizal noble profile silhouette in clean golden-white rim
      const gold = '#FCD116';
      const pearl = '#FFFDF6';
      const amber = '#FFBE4D';

      addPolyline(
        segs,
        [
          [-0.44, -0.70],
          [-0.38, -0.24],
          [-0.33, 0.22],
          [-0.16, 0.54],
          [0.12, 0.62],
          [0.32, 0.46],
          [0.28, 0.28],
          [0.42, 0.12], // brow & nose bridge
          [0.28, 0.02],
          [0.35, -0.12], // lips
          [0.20, -0.28], // chin
          [0.06, -0.34],
          [-0.06, -0.70],
        ],
        gold,
      );
      addPolyline(segs, [[-0.38, 0.24], [-0.22, 0.46], [0.06, 0.48], [0.26, 0.36]], pearl);
      addPolyline(segs, [[-0.56, -0.70], [-0.34, -0.40], [0.0, -0.46], [0.30, -0.70]], pearl);
      addPolyline(segs, [[-0.66, -0.76], [0.54, -0.76]], amber);
      return sampleSegmentsToTargets(segs, count, centerX, centerY + 2, centerZ, 44, 46, 1.4);
    }

    case 'bonifacio': {
      // Gat Andrés Bonifacio heroic stance with raised bolo arc & billowing Katipunan sash
      const gold = '#FCD116';
      const pearl = '#FFFDF6';
      const crimson = '#FF384C';

      // Heroic torso & shoulders
      addPolyline(
        segs,
        [
          [-0.34, -0.68],
          [-0.22, -0.18],
          [-0.12, 0.26],
          [0.06, 0.32],
          [0.18, 0.20],
          [0.28, -0.18],
          [0.38, -0.68],
        ],
        gold,
      );
      // Head
      addPolyline(segs, [[-0.12, 0.26], [-0.06, 0.54], [0.12, 0.54], [0.16, 0.28]], pearl);
      // Raised right arm & gleaming bolo blade arc
      addPolyline(segs, [[0.14, 0.22], [0.46, 0.50], [0.76, 0.78], [0.84, 0.88], [0.64, 0.66], [0.34, 0.38]], pearl);
      // Billowing red revolutionary neckerchief / flag sash
      addPolyline(segs, [[-0.20, 0.06], [-0.52, 0.28], [-0.72, 0.10], [-0.46, -0.12]], crimson);
      // Ground base line
      addPolyline(segs, [[-0.58, -0.72], [0.54, -0.72]], gold);
      return sampleSegmentsToTargets(segs, count, centerX, centerY + 2, centerZ, 48, 46, 1.5);
    }

    case 'moonlight_crescent': {
      // Luminous silver-ice crescent moon with delicate companion twilight star
      const silver = '#E8F4FF';
      const iceBlue = '#9CCBFF';
      const starGold = '#FFF3B0';

      const outerArc: Array<[number, number]> = [];
      const innerArc: Array<[number, number]> = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const t = -Math.PI * 0.68 + (i / steps) * Math.PI * 1.36;
        outerArc.push([-0.08 + Math.cos(t) * 0.68, Math.sin(t) * 0.68]);
        innerArc.push([0.16 + Math.cos(t) * 0.52, Math.sin(t) * 0.52]);
      }
      addPolyline(segs, outerArc, silver);
      addPolyline(segs, innerArc, iceBlue);
      // Connect crescent horn tips cleanly
      addPolyline(segs, [outerArc[0], innerArc[0]], silver);
      addPolyline(segs, [outerArc[steps], innerArc[steps]], silver);
      // Delicate gleaming star nestled beside the crescent
      addStarPolyline(segs, 0.52, 0.16, 0.16, 0.065, starGold);
      return sampleSegmentsToTargets(segs, count, centerX, centerY + 2, centerZ, 48, 48, 1.4);
    }

    case 'philippine_sun': {
      // Crisp 8-ray Philippine Sun with inner ring + 8 main tapered spears + 8 slender secondary rays
      const gold = '#FCD116';
      const tip = '#FFFDF2';
      const amber = '#FFB02E';

      const discPts: Array<[number, number]> = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        discPts.push([Math.cos(a) * 0.28, Math.sin(a) * 0.28]);
      }
      addPolyline(segs, discPts, gold, false);

      for (let r = 0; r < 8; r++) {
        const a = (r * Math.PI) / 4;
        const leftA = a - 0.11;
        const rightA = a + 0.11;
        // Main spear ray triangle
        addPolyline(
          segs,
          [
            [Math.cos(leftA) * 0.32, Math.sin(leftA) * 0.32],
            [Math.cos(a) * 0.96, Math.sin(a) * 0.96],
            [Math.cos(rightA) * 0.32, Math.sin(rightA) * 0.32],
          ],
          r % 2 === 0 ? gold : amber,
        );
        // Bright silver-gold center spine tip
        addPolyline(
          segs,
          [
            [Math.cos(a) * 0.52, Math.sin(a) * 0.52],
            [Math.cos(a) * 1.0, Math.sin(a) * 1.0],
          ],
          tip,
        );
      }
      return sampleSegmentsToTargets(segs, count, centerX, centerY, centerZ, 50, 50, 1.6);
    }

    case 'three_stars': {
      // Three crisp 5-point golden stars (Luzon, Visayas, Mindanao) spanning high sky
      const gold = '#FCD116';
      const pearl = '#FFFDF5';
      addStarPolyline(segs, -0.78, -0.06, 0.36, 0.15, gold);
      addStarPolyline(segs, -0.78, -0.06, 0.17, 0.08, pearl);
      addStarPolyline(segs, 0.0, 0.26, 0.42, 0.17, gold);
      addStarPolyline(segs, 0.0, 0.26, 0.20, 0.09, pearl);
      addStarPolyline(segs, 0.78, -0.06, 0.36, 0.15, gold);
      addStarPolyline(segs, 0.78, -0.06, 0.17, 0.08, pearl);
      return sampleSegmentsToTargets(segs, count, centerX, centerY, centerZ, 64, 44, 1.8);
    }

    case 'pilipinas_text': {
      // Razor-sharp tricolor sky typography: PIL (#0038A8 Royal Blue), IPI (#FCD116 Sun Gold), NAS (#CE1126 Crimson)
      const GLYPHS: Record<string, Array<[number, number, number, number]>> = {
        P: [
          [0, 0, 0, 1],
          [0, 1, 0.85, 1],
          [0.85, 1, 0.85, 0.52],
          [0.85, 0.52, 0, 0.52],
        ],
        I: [
          [0.5, 0, 0.5, 1],
          [0.14, 1, 0.86, 1],
          [0.14, 0, 0.86, 0],
        ],
        L: [
          [0.1, 1, 0.1, 0],
          [0.1, 0, 0.9, 0],
        ],
        N: [
          [0, 0, 0, 1],
          [0, 1, 0.9, 0],
          [0.9, 0, 0.9, 1],
        ],
        A: [
          [0, 0, 0.45, 1],
          [0.45, 1, 0.9, 0],
          [0.18, 0.36, 0.72, 0.36],
        ],
        S: [
          [0.85, 0.95, 0.15, 0.95],
          [0.15, 0.95, 0.15, 0.52],
          [0.15, 0.52, 0.85, 0.52],
          [0.85, 0.52, 0.85, 0.05],
          [0.85, 0.05, 0.15, 0.05],
        ],
      };
      const letters = ['P', 'I', 'L', 'I', 'P', 'I', 'N', 'A', 'S'];
      const glyphW = 0.24;
      const gap = 0.095;
      const totalW = letters.length * glyphW + (letters.length - 1) * gap;
      const startX = -totalW * 0.5;

      // Boosted emissive-safe tricolor tones faithful to Philippine Flag (#0038A8 / #FCD116 / #CE1126)
      const royalBlue = '#2E72FF';
      const sunGold = '#FCD116';
      const scarletRed = '#FF2A42';

      letters.forEach((ch, li) => {
        const g = GLYPHS[ch];
        if (!g) return;
        const hex = li < 3 ? royalBlue : li < 6 ? sunGold : scarletRed;
        const ox = startX + li * (glyphW + gap);
        for (const [x0, y0, x1, y1] of g) {
          segs.push({
            x0: ox + x0 * glyphW,
            y0: y0 - 0.5,
            x1: ox + x1 * glyphW,
            y1: y1 - 0.5,
            hex,
          });
        }
      });

      return sampleSegmentsToTargets(segs, count, centerX, centerY + 6, centerZ, 78, 42, 1.0);
    }
  }
}

export class DroneSwarmEmitter {
  public readonly group = new THREE.Group();

  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.MeshBasicNodeMaterial;
  private readonly mesh: THREE.InstancedMesh;
  private readonly uTime = uniform(0);

  private readonly posScaleAttr: THREE.InstancedBufferAttribute;
  private readonly colAlphaAttr: THREE.InstancedBufferAttribute;

  // Pre-allocated typed buffers for zero-GC smooth swarm morphing
  private readonly curX = new Float32Array(DRONE_SWARM_COUNT);
  private readonly curY = new Float32Array(DRONE_SWARM_COUNT);
  private readonly curZ = new Float32Array(DRONE_SWARM_COUNT);
  private readonly curR = new Float32Array(DRONE_SWARM_COUNT);
  private readonly curG = new Float32Array(DRONE_SWARM_COUNT);
  private readonly curB = new Float32Array(DRONE_SWARM_COUNT);
  private readonly curA = new Float32Array(DRONE_SWARM_COUNT);

  private readonly startX = new Float32Array(DRONE_SWARM_COUNT);
  private readonly startY = new Float32Array(DRONE_SWARM_COUNT);
  private readonly startZ = new Float32Array(DRONE_SWARM_COUNT);
  private readonly startR = new Float32Array(DRONE_SWARM_COUNT);
  private readonly startG = new Float32Array(DRONE_SWARM_COUNT);
  private readonly startB = new Float32Array(DRONE_SWARM_COUNT);
  private readonly startA = new Float32Array(DRONE_SWARM_COUNT);

  private readonly targetX = new Float32Array(DRONE_SWARM_COUNT);
  private readonly targetY = new Float32Array(DRONE_SWARM_COUNT);
  private readonly targetZ = new Float32Array(DRONE_SWARM_COUNT);
  private readonly targetR = new Float32Array(DRONE_SWARM_COUNT);
  private readonly targetG = new Float32Array(DRONE_SWARM_COUNT);
  private readonly targetB = new Float32Array(DRONE_SWARM_COUNT);
  private readonly targetA = new Float32Array(DRONE_SWARM_COUNT);

  private readonly phase = new Float32Array(DRONE_SWARM_COUNT);
  private readonly stagger = new Float32Array(DRONE_SWARM_COUNT);

  private activeFormation: DroneFormationId = 'off';
  private pendingFormation: {
    formation: DroneFormationId;
    holdDurationSec: number;
    fadeInSec: number;
  } | null = null;
  private handoffPhase: 'idle' | 'fading_out' | 'fading_in' | 'holding' = 'idle';
  private morphElapsed = 0;
  private morphDuration = 0.9;
  private holdRemainingSec = 0;
  private lastTriggerFormation: DroneFormationId = 'off';
  private lastTriggerElapsed = -999;
  private internalClock = 0;
  private anchorX = 0;
  private anchorY = 156;
  private anchorZ = -118;

  constructor() {
    this.posScaleAttr = new THREE.InstancedBufferAttribute(new Float32Array(DRONE_SWARM_COUNT * 4), 4);
    this.colAlphaAttr = new THREE.InstancedBufferAttribute(new Float32Array(DRONE_SWARM_COUNT * 4), 4);
    this.posScaleAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAlphaAttr.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
      this.phase[i] = (i * 2.399963) % (Math.PI * 2);
      this.stagger[i] = ((i * 37) % 100) / 100;
      this.curY[i] = -500;
      this.startY[i] = -500;
      this.targetY[i] = -500;
    }

    this.geometry = new THREE.PlaneGeometry(1, 1);
    this.geometry.deleteAttribute('normal');

    const aPosScale = instancedBufferAttribute<'vec4'>(this.posScaleAttr);
    const aColAlpha = instancedBufferAttribute<'vec4'>(this.colAlphaAttr);

    const worldCenter = aPosScale.xyz;
    const droneScale = aPosScale.w;
    const baseColor = aColAlpha.xyz;
    const alpha = aColAlpha.w;

    const alive = step(float(0.01), alpha).mul(step(float(0.01), droneScale));

    // Camera-facing billboard quad for each glowing drone LED node
    const viewDir = normalize(cameraPosition.sub(worldCenter));
    const camRight = normalize(cross(vec3(0.0, 1.0, 0.0), viewDir).add(vec3(0.0001, 0.0, 0.0)));
    const camUp = normalize(cross(viewDir, camRight));

    const offsetWorld = camRight
      .mul(positionLocal.x.mul(droneScale))
      .add(camUp.mul(positionLocal.y.mul(droneScale)));
    const finalPos = select(
      alive.greaterThan(float(0.5)),
      worldCenter.add(offsetWorld),
      vec3(0.0, -9999.0, 0.0),
    );

    // Crisp pinpoint drone LED core + vibrant circular halo (+30% emissive glow for razor-sharp night readability)
    const centeredUv = uv().mul(2.0).sub(1.0);
    const r2 = length(centeredUv);
    const core = exp(r2.mul(r2).mul(12.8).negate());
    const halo = exp(r2.mul(r2).mul(3.2).negate());

    // Gentle synchronized breathing shimmer
    const shimmer = float(0.91).add(sin(this.uTime.mul(3.1).add(worldCenter.x.mul(0.08))).mul(0.09));
    const coreRgb = vec3(1.0, 0.99, 0.96).mul(core.mul(2.40));
    const haloRgb = baseColor.mul(halo.mul(2.15));
    const finalRgb = haloRgb.add(coreRgb).mul(shimmer).mul(alpha);
    const finalAlpha = clamp(core.mul(1.25).add(halo.mul(0.76)).mul(alpha), 0.0, 1.0);

    this.material = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.material.positionNode = finalPos;
    this.material.colorNode = finalRgb;
    this.material.opacityNode = finalAlpha;
    // +30% emissive MRT output so single-layer drone icons & PILIPINAS text read razor-sharp against pitch-black sky
    this.material.mrtNode = mrt({ emissive: finalRgb.mul(1.12) });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, DRONE_SWARM_COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    const ident = new THREE.Matrix4();
    for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
      this.mesh.setMatrixAt(i, ident);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.mesh);
  }

  public setAnchor(centerX: number, centerZ: number, centerY = 154): void {
    this.anchorX = centerX;
    this.anchorY = centerY;
    this.anchorZ = centerZ;
  }

  public getActiveFormation(): DroneFormationId {
    return this.activeFormation;
  }

  private getMaxCurrentAlpha(): number {
    let maxA = 0;
    for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
      if (this.curA[i] > maxA) maxA = this.curA[i];
    }
    return maxA;
  }

  /** Begin fading every currently active drone cleanly to alpha = 0 over fadeOutSec (default 0.8s) */
  private beginFadeOut(fadeOutSec = 0.8): void {
    this.handoffPhase = 'fading_out';
    this.morphElapsed = 0;
    this.morphDuration = Math.max(0.25, fadeOutSec);
    this.holdRemainingSec = 0;

    for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
      this.startX[i] = this.curX[i];
      this.startY[i] = this.curY[i];
      this.startZ[i] = this.curZ[i];
      this.startR[i] = this.curR[i];
      this.startG[i] = this.curG[i];
      this.startB[i] = this.curB[i];
      this.startA[i] = this.curA[i];

      // Subtle upward dispersion while dimming cleanly to zero
      this.targetX[i] = this.curX[i];
      this.targetY[i] = this.curY[i] + 6;
      this.targetZ[i] = this.curZ[i] - 4;
      this.targetR[i] = this.curR[i];
      this.targetG[i] = this.curG[i];
      this.targetB[i] = this.curB[i];
      this.targetA[i] = 0;
    }
  }

  /** Materialize a fresh formation from pitch-dark sky (alpha 0 -> 1) with zero ghost overlap from previous icons */
  private beginCleanFadeIn(
    formation: DroneFormationId,
    holdDurationSec: number,
    fadeInSec = 0.9,
  ): void {
    this.activeFormation = formation;
    this.handoffPhase = formation === 'off' ? 'idle' : 'fading_in';
    this.morphElapsed = 0;
    this.morphDuration = Math.max(0.4, fadeInSec);
    this.holdRemainingSec = formation === 'off' ? 0 : Math.max(1.5, holdDurationSec);

    const targets = buildDroneFormationTargets(
      formation,
      this.anchorX,
      this.anchorY,
      this.anchorZ,
      DRONE_SWARM_COUNT,
    );

    for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
      const t = targets[i];
      const ang = this.phase[i];
      const rad = 14 + (i % 10) * 2.4;
      this.startX[i] = t.x + Math.cos(ang) * rad * 0.35;
      this.startY[i] = t.y + 8 + Math.sin(ang * 1.7) * 4;
      this.startZ[i] = t.z - 8;
      this.startR[i] = t.r;
      this.startG[i] = t.g;
      this.startB[i] = t.b;
      this.startA[i] = 0;

      this.curX[i] = this.startX[i];
      this.curY[i] = this.startY[i];
      this.curZ[i] = this.startZ[i];
      this.curR[i] = t.r;
      this.curG[i] = t.g;
      this.curB[i] = t.b;
      this.curA[i] = 0;

      this.targetX[i] = t.x;
      this.targetY[i] = t.y;
      this.targetZ[i] = t.z;
      this.targetR[i] = t.r;
      this.targetG[i] = t.g;
      this.targetB[i] = t.b;
      this.targetA[i] = t.alpha;
    }
  }

  public setFormation(
    formation: DroneFormationId,
    holdDurationSec = 10.5,
    fadeInDurationSec = 0.9,
  ): void {
    // Single-instance deduplication guard: ignore identical re-triggers within 1.8s
    if (
      formation !== 'off' &&
      formation === this.lastTriggerFormation &&
      this.internalClock - this.lastTriggerElapsed < 1.8 &&
      (this.activeFormation === formation || this.pendingFormation?.formation === formation)
    ) {
      return;
    }
    this.lastTriggerFormation = formation;
    this.lastTriggerElapsed = this.internalClock;

    if (formation === 'off') {
      this.pendingFormation = null;
      if (this.getMaxCurrentAlpha() > 0.015) {
        this.beginFadeOut(0.8);
      } else {
        this.activeFormation = 'off';
        this.handoffPhase = 'idle';
      }
      return;
    }

    // Mandatory Clean Handoff: if ANY previous formation is still visible, fade alpha -> 0 over 0.8s BEFORE spawning next shape!
    const currentlyVisible = this.getMaxCurrentAlpha() > 0.02;
    if (currentlyVisible) {
      this.pendingFormation = {
        formation,
        holdDurationSec: Math.max(1.5, holdDurationSec),
        fadeInSec: Math.max(0.45, fadeInDurationSec),
      };
      if (this.handoffPhase !== 'fading_out') {
        this.beginFadeOut(0.8);
      }
      return;
    }

    this.pendingFormation = null;
    this.beginCleanFadeIn(formation, holdDurationSec, fadeInDurationSec);
  }

  /** Instant snap used when scrubbing timeline playhead directly into an active drone formation */
  public snapFormation(formation: DroneFormationId, holdRemainingSec = 8.0): void {
    this.pendingFormation = null;
    this.activeFormation = formation;
    this.handoffPhase = formation === 'off' ? 'idle' : 'holding';
    this.morphDuration = 0.9;
    this.morphElapsed = 1.2;
    this.holdRemainingSec = formation === 'off' ? 0 : Math.max(0.5, holdRemainingSec);
    this.lastTriggerFormation = formation;
    this.lastTriggerElapsed = this.internalClock;

    const targets = buildDroneFormationTargets(
      formation,
      this.anchorX,
      this.anchorY,
      this.anchorZ,
      DRONE_SWARM_COUNT,
    );
    for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
      const t = targets[i];
      this.startX[i] = this.curX[i] = this.targetX[i] = t.x;
      this.startY[i] = this.curY[i] = this.targetY[i] = t.y;
      this.startZ[i] = this.curZ[i] = this.targetZ[i] = t.z;
      this.startR[i] = this.curR[i] = this.targetR[i] = t.r;
      this.startG[i] = this.curG[i] = this.targetG[i] = t.g;
      this.startB[i] = this.curB[i] = this.targetB[i] = t.b;
      this.startA[i] = this.curA[i] = this.targetA[i] = t.alpha;
    }
  }

  public clear(): void {
    this.snapFormation('off', 0);
  }

  public update(dt: number, elapsedTime: number): void {
    const clampedDt = Math.min(dt, 0.05);
    this.internalClock += clampedDt;
    this.uTime.value = elapsedTime;

    if (this.handoffPhase === 'fading_in' || this.handoffPhase === 'holding') {
      this.holdRemainingSec -= clampedDt;
      if (this.holdRemainingSec <= 0) {
        this.pendingFormation = null;
        this.beginFadeOut(0.8);
      }
    }

    if (this.handoffPhase !== 'idle') {
      if (this.morphElapsed < this.morphDuration + 0.25) {
        this.morphElapsed += clampedDt;
      }

      if (this.handoffPhase === 'fading_out' && this.morphElapsed >= this.morphDuration + 0.04) {
        // Complete clear to alpha = 0 before spawning queued formation
        for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
          this.curA[i] = 0;
        }
        if (this.pendingFormation) {
          const next = this.pendingFormation;
          this.pendingFormation = null;
          this.beginCleanFadeIn(next.formation, next.holdDurationSec, next.fadeInSec);
        } else {
          this.activeFormation = 'off';
          this.handoffPhase = 'idle';
        }
      } else if (this.handoffPhase === 'fading_in' && this.morphElapsed >= this.morphDuration + 0.16) {
        this.handoffPhase = 'holding';
      }
    }

    const posScaleArr = this.posScaleAttr.array as Float32Array;
    const colAlphaArr = this.colAlphaAttr.array as Float32Array;
    const isText = this.activeFormation === 'pilipinas_text';
    const baseSize = isText ? 2.75 : 2.50;
    const staggerSpan = this.handoffPhase === 'fading_out' ? 0.08 : 0.16;

    for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
      const delay = this.stagger[i] * staggerSpan;
      const rawT =
        this.handoffPhase === 'idle'
          ? 1
          : Math.max(0, Math.min(1, (this.morphElapsed - delay) / this.morphDuration));
      // Smooth cubic ease-in-out
      const ease = rawT * rawT * (3 - 2 * rawT);

      const x = this.startX[i] + (this.targetX[i] - this.startX[i]) * ease;
      const y = this.startY[i] + (this.targetY[i] - this.startY[i]) * ease;
      const z = this.startZ[i] + (this.targetZ[i] - this.startZ[i]) * ease;
      const r = this.startR[i] + (this.targetR[i] - this.startR[i]) * ease;
      const g = this.startG[i] + (this.targetG[i] - this.startG[i]) * ease;
      const b = this.startB[i] + (this.targetB[i] - this.startB[i]) * ease;
      const a = this.startA[i] + (this.targetA[i] - this.startA[i]) * ease;

      this.curX[i] = x;
      this.curY[i] = y;
      this.curZ[i] = z;
      this.curR[i] = r;
      this.curG[i] = g;
      this.curB[i] = b;
      this.curA[i] = a;

      const i4 = i * 4;
      if (a <= 0.008) {
        posScaleArr[i4 + 3] = 0;
        colAlphaArr[i4 + 3] = 0;
        continue;
      }

      // Subtle organic drone hover micro-drift (never wobbles text readability)
      const ph = this.phase[i];
      const hoverAmp = isText ? 0.18 : 0.36;
      const hx = Math.sin(elapsedTime * 1.15 + ph) * hoverAmp;
      const hy = Math.cos(elapsedTime * 1.45 + ph * 1.3) * hoverAmp;

      posScaleArr[i4] = x + hx;
      posScaleArr[i4 + 1] = y + hy;
      posScaleArr[i4 + 2] = z;
      posScaleArr[i4 + 3] = baseSize * (0.88 + 0.12 * a);

      colAlphaArr[i4] = r;
      colAlphaArr[i4 + 1] = g;
      colAlphaArr[i4 + 2] = b;
      colAlphaArr[i4 + 3] = a;
    }

    this.posScaleAttr.needsUpdate = true;
    this.colAlphaAttr.needsUpdate = true;
  }

  public getActiveDroneCount(): number {
    if (this.handoffPhase === 'idle' && this.activeFormation === 'off') return 0;
    let active = 0;
    for (let i = 0; i < DRONE_SWARM_COUNT; i++) {
      if (this.curA[i] > 0.02) active++;
    }
    return active;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
