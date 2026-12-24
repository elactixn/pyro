import { CHEMICAL_SALTS } from '../data/chemicals';
import { buildDroneFormationTargets } from '../engine/DroneSwarmEmitter';
import { FireworkItem } from '../types/pyro';

const THUMB_W = 160;
const THUMB_H = 120;
const MAX_THUMB_CACHE_ENTRIES = 180;

const thumbCache = new Map<string, string>();
const bakedThumbRegistry = new Map<string, string>();

/** Tier 2 upgrade hook: register a live 3D WebGPU burst capture or pre-rendered WebP URL for an item */
export function registerBakedCatalogThumb(itemId: string, url: string): void {
  bakedThumbRegistry.set(itemId, url);
}

export function getBakedCatalogThumb(itemId: string): string | null {
  return bakedThumbRegistry.get(itemId) ?? null;
}

/** Dispose cached procedural thumbnail data URLs when switching venues or freeing memory */
export function clearCatalogThumbCache(): void {
  thumbCache.clear();
}

export function getItemCategoryShortLabel(item: FireworkItem): string {
  if (item.effectType === 'drone_formation' || item.geometryType === 'drone_swarm') return 'Drone';
  if (
    item.effectType === 'comet_slice' ||
    item.effectType === 'w_shape' ||
    item.effectType === 'z_fan' ||
    item.id === 'sp_stadium_comet_vwall'
  ) {
    return 'Slice';
  }
  if (item.effectType === 'fountain') return 'Fountain';
  if (item.effectType === 'ground_mine') return 'Mine';
  if (item.effectType.startsWith('cake_') || item.effectType === 'roman_candle') return 'Cake';
  if (item.effectType === 'water_shell') return 'Water';
  if (item.id.startsWith('ph_')) return 'Custom';
  return 'Shell';
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let s = seed || 1234567;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawGlowDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  colorHex: string,
  coreHex = '#FFFDF8',
  alpha = 1,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.1);
  g.addColorStop(0, coreHex);
  g.addColorStop(0.28, colorHex);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRayStreak(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  colorHex: string,
  tipHex = '#FFFFFF',
  alpha = 0.9,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, colorHex);
  grad.addColorStop(1, tipHex);
  ctx.strokeStyle = grad;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

function drawDroopingArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  vx: number,
  vy: number,
  grav: number,
  width: number,
  colorHex: string,
  alpha = 0.85,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  const steps = 10;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const px = cx + vx * t;
    const py = cy + vy * t + 0.5 * grav * t * t;
    ctx.lineTo(px, py);
  }
  ctx.stroke();
  const ex = cx + vx;
  const ey = cy + vy + 0.5 * grav;
  drawGlowDot(ctx, ex, ey, width * 1.15, colorHex, '#FFFDF5', alpha * 0.95);
  ctx.restore();
}

function drawStarOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  hex: string,
  dots = 25,
): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const segDots = Math.max(2, Math.round(dots / 10));
    for (let s = 0; s < segDots; s++) {
      const f = s / segDots;
      drawGlowDot(ctx, ax + (bx - ax) * f, ay + (by - ay) * f, 1.35, hex, '#FFFDF6', 0.92);
    }
  }
}

/**
 * Tier 1 procedural cached 160x120 dark-sky burst thumbnail generator.
 * Purely deterministic and cached per item ID so scrolling 1,000+ catalog items stays 60fps.
 */
export function generateCatalogThumb(item: FireworkItem): string {
  const baked = bakedThumbRegistry.get(item.id);
  if (baked) return baked;

  const cached = thumbCache.get(item.id);
  if (cached) return cached;

  if (typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  canvas.width = THUMB_W;
  canvas.height = THUMB_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const rng = makeRng(hashStr(item.id));
  const salt1 = CHEMICAL_SALTS[item.primaryColor ?? item.defaultChemical] ?? CHEMICAL_SALTS.sodium;
  const salt2 = CHEMICAL_SALTS[item.secondaryColor ?? 'titanium'] ?? CHEMICAL_SALTS.titanium;
  const col1 = salt1.hdrHex;
  const col2 = salt2.hdrHex;
  const calNorm = Math.max(0.55, Math.min(1.22, 0.55 + (item.caliberInches / 16) * 0.68));

  // Deep Manila Bay midnight sky + subtle water horizon strip at bottom
  const skyGrad = ctx.createLinearGradient(0, 0, 0, THUMB_H);
  skyGrad.addColorStop(0, '#040814');
  skyGrad.addColorStop(0.68, '#091226');
  skyGrad.addColorStop(0.84, '#0E1C36');
  skyGrad.addColorStop(1, '#060D1E');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);

  // Faint twilight stars
  ctx.fillStyle = 'rgba(215, 232, 255, 0.35)';
  for (let i = 0; i < 16; i++) {
    ctx.fillRect(rng() * THUMB_W, rng() * (THUMB_H * 0.72), 1, 1);
  }

  // Subtle bay horizon line & atmospheric halo behind burst
  const cx = THUMB_W * 0.5;
  const cy = THUMB_H * 0.45;
  const horizonY = THUMB_H * 0.84;

  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 52 * calNorm);
  halo.addColorStop(0, col1 + '38');
  halo.addColorStop(0.55, col2 + '14');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);
  ctx.restore();

  // Subtle water reflection shimmer along bottom strip
  ctx.save();
  const waterGlow = ctx.createRadialGradient(cx, horizonY + 10, 4, cx, horizonY + 10, 62);
  waterGlow.addColorStop(0, col1 + '44');
  waterGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = waterGlow;
  ctx.fillRect(0, horizonY, THUMB_W, THUMB_H - horizonY);
  ctx.strokeStyle = 'rgba(130, 170, 225, 0.16)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(THUMB_W, horizonY);
  ctx.stroke();
  ctx.restore();

  const geo = item.geometryType;
  const eff = item.effectType;

  if (geo === 'drone_swarm' || eff === 'drone_formation') {
    // Render crisp glowing dot-matrix silhouette from actual DroneSwarmEmitter target generator!
    const formation = item.droneFormation ?? 'dove';
    const targets = buildDroneFormationTargets(formation, 0, 0, 0, 150);
    let maxAbsX = 1;
    let maxAbsY = 1;
    for (const p of targets) {
      if (Math.abs(p.x) > maxAbsX) maxAbsX = Math.abs(p.x);
      if (Math.abs(p.y) > maxAbsY) maxAbsY = Math.abs(p.y);
    }
    const scale = Math.min(62 / maxAbsX, 38 / maxAbsY);
    for (let i = 0; i < targets.length; i++) {
      const p = targets[i];
      const sx = cx + p.x * scale;
      const sy = cy - p.y * scale;
      const r = Math.min(255, Math.round(p.r * 255));
      const g = Math.min(255, Math.round(p.g * 255));
      const b = Math.min(255, Math.round(p.b * 255));
      const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
      drawGlowDot(ctx, sx, sy, 1.3, hex, '#FFFFFF', 0.92);
    }
  } else if (geo === 'philippine_sunburst') {
    drawGlowDot(ctx, cx, cy, 8, '#FCD116', '#FFFFFF', 1);
    for (let r = 0; r < 8; r++) {
      const a = (r * Math.PI) / 4;
      const ex = cx + Math.cos(a) * 44;
      const ey = cy + Math.sin(a) * 44;
      drawRayStreak(ctx, cx, cy, ex, ey, 3.0, '#FCD116', '#FFFFFF', 0.96);
      drawRayStreak(ctx, cx, cy, cx + Math.cos(a - 0.14) * 32, cy + Math.sin(a - 0.14) * 32, 1.2, '#FF9E22', '#FFE899', 0.72);
      drawRayStreak(ctx, cx, cy, cx + Math.cos(a + 0.14) * 32, cy + Math.sin(a + 0.14) * 32, 1.2, '#FF9E22', '#FFE899', 0.72);
      drawGlowDot(ctx, ex, ey, 2.2, '#FFFFFF', '#FFFFFF', 1);
    }
  } else if (geo === 'three_stars_katamono') {
    drawStarOutline(ctx, cx - 40, cy + 6, 17, 7, '#FCD116', 20);
    drawStarOutline(ctx, cx, cy - 12, 20, 8.5, '#FCD116', 24);
    drawStarOutline(ctx, cx + 40, cy + 6, 17, 7, '#FCD116', 20);
  } else if (geo === 'pilipinas_tricolor_text') {
    const chunks: Array<{ txt: string; hex: string; x: number }> = [
      { txt: 'PIL', hex: '#2E72FF', x: 34 },
      { txt: 'IPI', hex: '#FCD116', x: 80 },
      { txt: 'NAS', hex: '#FF2A42', x: 126 },
    ];
    ctx.save();
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const c of chunks) {
      ctx.shadowColor = c.hex;
      ctx.shadowBlur = 12;
      ctx.fillStyle = c.hex;
      ctx.fillText(c.txt, c.x, cy);
      ctx.fillStyle = '#FFFDF5';
      ctx.globalAlpha = 0.55;
      ctx.fillText(c.txt, c.x, cy);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  } else if (geo === 'bahaghari_arch') {
    const rainbow = ['#CE1126', '#FF8424', '#FCD116', '#10D678', '#1FD8E8', '#0038A8', '#A855F7'];
    rainbow.forEach((hex, idx) => {
      const r = 24 + idx * 5.2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hex;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, horizonY - 6, r, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.restore();
    });
  } else if (geo === 'moonlight_crescent') {
    for (let i = 0; i < 34; i++) {
      const t = (i / 33) * Math.PI * 1.38 - Math.PI * 0.69;
      const x1 = cx - 4 + Math.cos(t) * 32;
      const y1 = cy + Math.sin(t) * 32;
      drawGlowDot(ctx, x1, y1, 2.0, '#DCEBFF', '#FFFFFF', 0.95);
      if (i > 4 && i < 29) {
        const x2 = cx + 8 + Math.cos(t) * 24;
        const y2 = cy + Math.sin(t) * 24;
        drawGlowDot(ctx, x2, y2, 1.2, '#9DC5FF', '#FFFFFF', 0.72);
      }
    }
  } else if (geo === 'parol_kaleidoscope') {
    drawStarOutline(ctx, cx, cy, 18, 8, '#FCD116', 22);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const hex = i % 3 === 0 ? '#10D678' : i % 3 === 1 ? '#CE1126' : '#0038A8';
      drawGlowDot(ctx, cx + Math.cos(a) * 30, cy + Math.sin(a) * 30, 1.9, hex, '#FFFFFF', 0.92);
      drawGlowDot(ctx, cx + Math.cos(a + 0.12) * 42, cy + Math.sin(a + 0.12) * 42, 1.4, '#FFFDF6', '#FFFFFF', 0.78);
    }
  } else if (geo === 'pearl_of_the_orient') {
    drawGlowDot(ctx, cx, cy, 9.5, '#FCD116', '#FFFDF4', 1);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const r = 34 + Math.sin(a * 2) * 5;
      drawGlowDot(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.8, '#E8F2FF', '#FFFFFF', 0.9);
    }
  } else if (geo === 'archipelago_wave') {
    for (let i = 0; i < 28; i++) {
      const u = i / 27;
      const x = 14 + u * (THUMB_W - 28);
      const y = horizonY - 12 - Math.sin(u * Math.PI * 2.5) * 14 - Math.sin(u * Math.PI) * 12;
      const hex = i % 3 === 0 ? '#1FD8E8' : i % 3 === 1 ? '#10D678' : '#FFFDF6';
      drawRayStreak(ctx, x, horizonY - 2, x, y, 2.0, hex, '#FFFFFF', 0.85);
      drawGlowDot(ctx, x, y, 1.8, hex, '#FFFFFF', 0.95);
    }
  } else if (geo === 'sampaguita_waterfall' || geo === 'perlas_strobe_curtain') {
    const isCurtain = geo === 'perlas_strobe_curtain';
    const count = isCurtain ? 38 : 26;
    for (let i = 0; i < count; i++) {
      const u = (i / (count - 1)) * 2 - 1;
      const sx = cx + u * (isCurtain ? 62 : 44);
      const sy = cy - 18 + Math.abs(u) * 12;
      drawDroopingArc(ctx, sx, sy, u * 10, 12 + rng() * 14, 34, isCurtain ? 1.1 : 1.5, '#FFFDF6', 0.88);
    }
  } else if (geo === 'fiesta_bandera_streamers') {
    for (let i = -2; i <= 2; i++) {
      drawRayStreak(ctx, 20, horizonY - 4, 132, 22 + i * 8, 2.4, '#0038A8', '#DCEBFF', 0.9);
      drawRayStreak(ctx, 140, horizonY - 4, 28, 22 + i * 8, 2.4, '#CE1126', '#FFE5E8', 0.9);
    }
    for (let i = -1; i <= 1; i++) {
      drawRayStreak(ctx, cx + i * 4, horizonY - 4, cx + i * 14, 16, 2.6, '#FCD116', '#FFFDE0', 0.95);
    }
  } else if (geo === 'philippine_hero_silhouettes') {
    const form =
      item.id === 'ph_hero_barong_salakot'
        ? 'barong_salakot'
        : item.id === 'ph_hero_rizal'
          ? 'rizal'
          : item.id === 'ph_hero_bonifacio'
            ? 'bonifacio'
            : 'haribon';
    const pts = buildDroneFormationTargets(form, 0, 0, 0, 140);
    let mx = 1;
    let my = 1;
    for (const p of pts) {
      if (Math.abs(p.x) > mx) mx = Math.abs(p.x);
      if (Math.abs(p.y) > my) my = Math.abs(p.y);
    }
    const sc = Math.min(60 / mx, 38 / my);
    for (const p of pts) {
      const r = Math.min(255, Math.round(p.r * 255));
      const g = Math.min(255, Math.round(p.g * 255));
      const b = Math.min(255, Math.round(p.b * 255));
      const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
      drawGlowDot(ctx, cx + p.x * sc, cy - p.y * sc, 1.35, hex, '#FFFFFF', 0.92);
    }
  } else if (eff === 'w_shape' || item.id === 'us_w_shape_zipper') {
    const angles = [-32, -16, 0, 16, 32];
    const cols = ['#CE1126', '#FCD116', '#FCD116', '#0038A8', '#0038A8'];
    angles.forEach((deg, idx) => {
      const rad = (deg * Math.PI) / 180;
      const ex = cx + Math.sin(rad) * 68;
      const ey = horizonY - Math.cos(rad) * 76;
      drawRayStreak(ctx, cx, horizonY - 2, ex, ey, 2.8, cols[idx], '#FFFFFF', 0.95);
      drawGlowDot(ctx, ex, ey, 2.5, cols[idx], '#FFFFFF', 1);
    });
  } else if (item.id === 'sp_stadium_comet_vwall') {
    [-28, 28].forEach((deg, idx) => {
      const rad = (deg * Math.PI) / 180;
      const c = idx === 0 ? col1 : col2;
      for (let k = -1; k <= 1; k++) {
        const r2 = rad + k * 0.08;
        const ex = cx + Math.sin(r2) * 70;
        const ey = horizonY - Math.cos(r2) * 76;
        drawRayStreak(ctx, cx, horizonY - 2, ex, ey, 2.6, c, '#FFFFFF', 0.92);
        drawGlowDot(ctx, ex, ey, 2.3, c, '#FFFFFF', 0.95);
      }
    });
  } else if (geo === 'z_fan_zipper' || eff === 'comet_slice' || eff === 'z_fan') {
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      const frac = i / (steps - 1);
      const rad = ((frac - 0.5) * 70 * Math.PI) / 180;
      const len = 54 + Math.sin(frac * Math.PI) * 20;
      const ex = cx + Math.sin(rad) * len;
      const ey = horizonY - Math.cos(rad) * len;
      const hex = i % 2 === 0 ? col1 : col2;
      drawRayStreak(ctx, cx, horizonY - 2, ex, ey, 2.2, hex, '#FFFFFF', 0.92);
      drawGlowDot(ctx, ex, ey, 1.9, hex, '#FFFFFF', 0.95);
    }
  } else if (geo === 'fountain_curtain') {
    for (let i = 0; i < 30; i++) {
      const spread = (rng() - 0.5) * 32;
      const h = 24 + rng() * 54;
      drawRayStreak(ctx, cx, horizonY - 1, cx + spread, horizonY - h, 1.5, i % 3 === 0 ? col2 : col1, '#FFFDF5', 0.85);
    }
    drawGlowDot(ctx, cx, horizonY - 6, 6, col1, '#FFFFFF', 0.95);
  } else if (geo === 'crackling_mine') {
    for (let i = 0; i < 24; i++) {
      const ang = -Math.PI * 0.5 + (rng() - 0.5) * 0.95;
      const len = 30 + rng() * 44;
      const ex = cx + Math.cos(ang) * len;
      const ey = horizonY - 2 + Math.sin(ang) * len;
      drawRayStreak(ctx, cx, horizonY - 2, ex, ey, 1.8, i % 2 === 0 ? col1 : col2, '#FFFFFF', 0.88);
      drawGlowDot(ctx, ex, ey, 1.6, col1, '#FFFFFF', 0.92);
    }
  } else if (geo === 'water_skimmer') {
    for (let i = 0; i < 26; i++) {
      const a = Math.PI + (i / 25) * Math.PI;
      const r = 24 + rng() * 20;
      const ex = cx + Math.cos(a) * r;
      const ey = horizonY - 2 + Math.sin(a) * r * 0.72;
      drawRayStreak(ctx, cx, horizonY - 2, ex, ey, 1.8, i % 3 === 0 ? col2 : col1, '#FFFFFF', 0.9);
      // Mirror glow in bay water below horizon
      drawGlowDot(ctx, ex, horizonY + (horizonY - ey) * 0.35, 1.4, col1, col1, 0.42);
    }
  } else if (geo === 'weeping_willow' || geo === 'horsetail') {
    const rays = geo === 'horsetail' ? 22 : 34;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const r = (24 + rng() * 18) * calNorm;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r * (geo === 'horsetail' ? 0.55 : 0.85) - 6;
      drawDroopingArc(ctx, cx, cy - 8, vx, vy, geo === 'horsetail' ? 42 : 30, 1.4, i % 4 === 0 ? col2 : col1, 0.88);
    }
    drawGlowDot(ctx, cx, cy - 8, 5, col1, '#FFFFFF', 0.9);
  } else if (geo === 'palm_tree') {
    drawRayStreak(ctx, cx, horizonY - 2, cx, cy - 4, 3.0, col1, '#FFFDF0', 0.95);
    for (let f = 0; f < 6; f++) {
      const a = -Math.PI + (f / 5) * Math.PI;
      const vx = Math.cos(a) * 38;
      const vy = Math.sin(a) * 26 - 8;
      drawDroopingArc(ctx, cx, cy - 4, vx, vy, 34, 2.4, col1, 0.95);
    }
  } else if (geo === 'crossette') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mx = cx + Math.cos(a) * 24 * calNorm;
      const my = cy + Math.sin(a) * 24 * calNorm;
      drawRayStreak(ctx, cx, cy, mx, my, 1.8, col1, '#FFFFFF', 0.85);
      // 4-way crisp crossette split at tip
      const split = 10;
      drawRayStreak(ctx, mx, my, mx + split, my, 1.3, col2, '#FFFFFF', 0.9);
      drawRayStreak(ctx, mx, my, mx - split, my, 1.3, col2, '#FFFFFF', 0.9);
      drawRayStreak(ctx, mx, my, mx, my + split, 1.3, col1, '#FFFFFF', 0.9);
      drawRayStreak(ctx, mx, my, mx, my - split, 1.3, col1, '#FFFFFF', 0.9);
    }
  } else if (geo === 'katamono_saturn') {
    drawGlowDot(ctx, cx, cy, 8, col1, '#FFFFFF', 1);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const rx = Math.cos(a) * 40;
      const ry = Math.sin(a) * 13;
      const rot = -0.32;
      const sx = cx + rx * Math.cos(rot) - ry * Math.sin(rot);
      const sy = cy + rx * Math.sin(rot) + ry * Math.cos(rot);
      drawGlowDot(ctx, sx, sy, 1.7, col2, '#FFFFFF', 0.92);
    }
  } else if (geo === 'katamono_heart') {
    for (let i = 0; i < 34; i++) {
      const t = (i / 34) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      drawGlowDot(ctx, cx + hx * 2.1, cy + hy * 2.1, 1.8, col1, '#FFFFFF', 0.94);
    }
  } else if (geo === 'katamono_star') {
    drawStarOutline(ctx, cx, cy, 36, 15, col1, 36);
    drawStarOutline(ctx, cx, cy, 18, 8, col2, 18);
  } else if (geo === 'katamono_double_ring') {
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      drawGlowDot(ctx, cx + Math.cos(a) * 36, cy + Math.sin(a) * 36, 1.8, col1, '#FFFFFF', 0.95);
      drawGlowDot(ctx, cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, 1.5, col2, '#FFFFFF', 0.9);
    }
  } else if (geo === 'ghost_shell') {
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const isLeft = Math.cos(a) < 0;
      const hex = isLeft ? col1 : col2;
      const r = 34 * calNorm;
      drawGlowDot(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.0, hex, '#FFFFFF', 0.95);
    }
  } else if (geo === 'multi_break_cylinder') {
    const centers: Array<[number, number, string]> = [
      [cx, cy + 16, col1],
      [cx, cy - 2, col2],
      [cx, cy - 20, '#FFFFFF'],
    ];
    for (const [bx, by, c] of centers) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        drawRayStreak(ctx, bx, by, bx + Math.cos(a) * 22, by + Math.sin(a) * 14, 1.5, c, '#FFFFFF', 0.88);
      }
      drawGlowDot(ctx, bx, by, 4, c, '#FFFFFF', 0.95);
    }
  } else if (geo === 'salute_report') {
    drawGlowDot(ctx, cx, cy, 16, '#E8F2FF', '#FFFFFF', 1);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const len = 26 + rng() * 18;
      drawRayStreak(ctx, cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 1.9, '#DCEBFF', '#FFFFFF', 0.92);
    }
  } else if (geo === 'strobe_glitter' || geo === 'falling_leaves' || geo === 'dragon_eggs') {
    for (let i = 0; i < 42; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 38 * calNorm;
      const hex = i % 3 === 0 ? col2 : col1;
      drawGlowDot(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.4 + rng() * 1.1, hex, '#FFFFFF', 0.9);
    }
  } else {
    // Classic Chrysanthemum / Dahlia / Peony radial HDR burst
    const isChrys = geo === 'chrysanthemum';
    const rays = Math.round(28 + calNorm * 14);
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + (rng() - 0.5) * 0.12;
      const r = (24 + rng() * 18) * calNorm;
      const ex = cx + Math.cos(a) * r;
      const ey = cy + Math.sin(a) * r;
      const hex = i % 4 === 0 ? col2 : col1;
      if (isChrys) {
        drawRayStreak(ctx, cx, cy, ex, ey, 1.7, hex, '#FFFFFF', 0.9);
      } else {
        drawRayStreak(ctx, cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45, ex, ey, 2.0, hex, '#FFFFFF', 0.9);
      }
      drawGlowDot(ctx, ex, ey, 1.8, hex, '#FFFFFF', 0.95);
    }
    drawGlowDot(ctx, cx, cy, 5.5, col2, '#FFFFFF', 0.95);
  }

  // Subtle crackle spark accent dots if item.hasCrackle
  if (item.hasCrackle) {
    for (let i = 0; i < 12; i++) {
      const a = rng() * Math.PI * 2;
      const r = 18 + rng() * 24;
      drawGlowDot(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.95, '#FFE0A3', '#FFFFFF', 0.85);
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  if (thumbCache.size >= MAX_THUMB_CACHE_ENTRIES) {
    const oldestKey = thumbCache.keys().next().value;
    if (oldestKey !== undefined) {
      thumbCache.delete(oldestKey);
    }
  }
  thumbCache.set(item.id, dataUrl);
  return dataUrl;
}
