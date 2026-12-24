import * as THREE from 'three/webgpu';
import {
  abs,
  clamp,
  color,
  cos,
  float,
  floor,
  fract,
  instanceIndex,
  max,
  mix,
  normalWorld,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  step,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import { BargeRack, VenueDefinition, VenueId } from '../types/pyro';

interface RoadCarLane {
  axis: 'x' | 'z';
  fixedCoord: number;
  y: number;
  laneOffset: number;
  dir: 1 | -1;
  min: number;
  max: number;
  pos: number;
  speed: number;
}

interface SubdividedLot {
  x: number;
  z: number;
  w: number;
  d: number;
  rotY: number;
  isPlaza: boolean;
}

export interface LocalGeoJsonFeature {
  type: 'Feature';
  properties?: Record<string, unknown> | null;
  geometry: {
    type: 'Polygon' | 'MultiPolygon' | 'LineString' | 'MultiLineString' | string;
    coordinates: unknown;
  } | null;
}

export interface LocalGeoJsonCollection {
  type: 'FeatureCollection';
  features: LocalGeoJsonFeature[];
}

/** Recursively splits a city block into realistic narrow & wide lots (35%–65% cuts) with setbacks and plazas */
function subdivideBlockLots(
  x: number,
  z: number,
  w: number,
  d: number,
  depth: number,
  rand: () => number,
  out: SubdividedLot[],
): void {
  const minDim = Math.min(w, d);
  if (depth <= 0 || minDim < 24) {
    const setback = 2.0 + rand() * 3.0;
    const lw = w - setback * 2;
    const ld = d - setback * 2;
    if (lw < 10 || ld < 10) return;
    out.push({
      x,
      z,
      w: lw,
      d: ld,
      rotY: 0,
      isPlaza: rand() < 0.12,
    });
    return;
  }

  // Split along longer axis at a random ratio between 35% and 65%
  const splitAlongX = w >= d ? rand() < 0.85 : rand() < 0.15;
  const ratio = 0.35 + rand() * 0.3;
  const alley = 3.2 + rand() * 2.4;

  if (splitAlongX) {
    const wA = w * ratio - alley * 0.5;
    const wB = w * (1 - ratio) - alley * 0.5;
    const xA = x - w * 0.5 + wA * 0.5;
    const xB = x + w * 0.5 - wB * 0.5;
    subdivideBlockLots(xA, z, wA, d, depth - 1, rand, out);
    subdivideBlockLots(xB, z, wB, d, depth - 1, rand, out);
  } else {
    const dA = d * ratio - alley * 0.5;
    const dB = d * (1 - ratio) - alley * 0.5;
    const zA = z - d * 0.5 + dA * 0.5;
    const zB = z + d * 0.5 - dB * 0.5;
    subdivideBlockLots(x, zA, w, dA, depth - 1, rand, out);
    subdivideBlockLots(x, zB, w, dB, depth - 1, rand, out);
  }
}

/** Per-venue downtown CBD Gaussian peaks so skyline rises organically and tapers across 5km */
function getVenueCbdPeaks(venueId: VenueId): Array<{ x: number; z: number; peakH: number; sigma: number }> {
  switch (venueId) {
    case 'manila_bay':
      return [
        { x: 560, z: 320, peakH: 175, sigma: 380 }, // Makati / BGC style peak
        { x: -460, z: 420, peakH: 118, sigma: 320 }, // Bay City / Pasay cluster
        { x: 820, z: -560, peakH: 108, sigma: 340 },
      ];
    case 'sydney_harbour':
      return [
        { x: -520, z: -560, peakH: 165, sigma: 340 }, // Circular Quay CBD
        { x: 560, z: 380, peakH: 115, sigma: 350 },
        { x: -780, z: 260, peakH: 132, sigma: 320 },
      ];
    case 'tokyo_sumidagawa':
      return [
        { x: 520, z: -520, peakH: 158, sigma: 390 }, // Oshiage / Kinshicho
        { x: -540, z: 360, peakH: 168, sigma: 420 }, // Marunouchi / Chiyoda direction
        { x: 760, z: 540, peakH: 120, sigma: 360 },
      ];
    case 'dubai_waterfront':
      return [
        { x: 0, z: -720, peakH: 235, sigma: 360 }, // Downtown Burj cluster
        { x: -620, z: 340, peakH: 185, sigma: 380 }, // Marina / Business Bay
        { x: 640, z: 380, peakH: 165, sigma: 360 },
      ];
    case 'montreal_old_port':
      return [
        { x: 540, z: -480, peakH: 142, sigma: 340 }, // Ville-Marie skyline
        { x: -520, z: 380, peakH: 112, sigma: 360 },
        { x: 480, z: 580, peakH: 95, sigma: 380 },
      ];
  }
}

/** Evaluates Gaussian CBD height curve + subtle noise, snapped cleanly to 3m floor increments */
function sampleGaussianFloorHeight(
  x: number,
  z: number,
  peaks: Array<{ x: number; z: number; peakH: number; sigma: number }>,
  rand: () => number,
): number {
  let h = 9.0 + rand() * 15.0;
  for (let i = 0; i < peaks.length; i++) {
    const p = peaks[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const d2 = dx * dx + dz * dz;
    const denom = 2 * p.sigma * p.sigma;
    h += p.peakH * Math.exp(-d2 / denom) * (0.72 + rand() * 0.56);
  }
  // Subtle neighborhood undulation wave across the 5km horizon
  const wave = (Math.sin(x * 0.0032) * Math.cos(z * 0.0029) + 1) * 9.0;
  h += wave;
  // Snap cleanly to realistic 3m architectural floor increments
  return Math.max(6, Math.round(h / 3) * 3);
}

/**
 * Procedural TSL Night Facade Shader (zero image texture overhead).
 * Carves crisp 3m × 2.5m window grids on every vertical wall via fract(worldPos / baySize)
 * combined with a per-building random seed for warm amber, cool corporate cyan/white,
 * dark unoccupied mechanical bands, and rooftop crown strips.
 */
function createProceduralFacadeMaterial(
  kind: 'glass' | 'concrete',
  useInstanceSeed: boolean,
  uSkyBounceColor: ReturnType<typeof uniform<'color'>>,
  uSkyBounceIntensity: ReturnType<typeof uniform<'float'>>,
): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    roughness: kind === 'glass' ? 0.34 : 0.78,
    metalness: kind === 'glass' ? 0.62 : 0.16,
  });

  const wp = positionWorld;
  const nw = normalWorld;

  // Pick horizontal wall axis dynamically based on face normal (eliminates stretched side walls)
  const useZAxis = step(float(0.5), abs(nw.x));
  const wallU = mix(wp.x, wp.z, useZAxis);
  const wallV = wp.y;

  // Crisp 3.0m wide × 2.5m tall architectural window bay grid
  const bayW = float(3.0);
  const bayH = float(2.5);
  const cellUV = vec2(wallU.div(bayW), wallV.div(bayH));
  const cellId = floor(cellUV);
  const cellLocal = fract(cellUV);

  // Per-building seed from instanceIndex (for InstancedMesh) or world-block hash (for extruded GeoJSON)
  const rawSeed = useInstanceSeed
    ? fract(sin(float(instanceIndex).mul(12.9898).add(78.233)).mul(43758.5453))
    : fract(sin(floor(wp.x.div(26.0)).mul(127.1).add(floor(wp.z.div(26.0)).mul(311.7))).mul(43758.5453));
  const bldgSeed = varying(rawSeed, useInstanceSeed ? `vBldgSeedInst_${kind}` : `vBldgSeedGeo_${kind}`);

  // Per-window pseudo-random hash & per-floor occupancy band hash
  const winHash = fract(
    sin(cellId.x.mul(127.1).add(cellId.y.mul(311.7)).add(bldgSeed.mul(571.3))).mul(43758.5453),
  );
  const floorHash = fract(sin(cellId.y.mul(91.7).add(bldgSeed.mul(213.9))).mul(43758.5453));

  // Window frame margins (glass mullions vs deeper masonry piers)
  const padX = float(kind === 'glass' ? 0.14 : 0.22);
  const padY = float(kind === 'glass' ? 0.18 : 0.26);
  const insideWindow = step(padX, cellLocal.x)
    .mul(step(cellLocal.x, float(1.0).sub(padX)))
    .mul(step(padY, cellLocal.y))
    .mul(step(cellLocal.y, float(1.0).sub(padY)));

  // Vertical walls only (never draw windows on horizontal roofs/floors)
  const isWall = step(abs(nw.y), float(0.45));

  // Periodic dark mechanical floor band every 14 floors (~35m)
  const mechBand = step(float(0.08), fract(cellId.y.div(14.0)));

  // Occupancy density varies cleanly per building (0.18–0.58)
  const density = float(kind === 'glass' ? 0.24 : 0.18).add(bldgSeed.mul(0.36));
  const floorActive = step(float(0.28), floorHash);
  const litMask = step(float(1.0).sub(density), winHash)
    .mul(insideWindow)
    .mul(isWall)
    .mul(mechBand)
    .mul(mix(float(0.35), float(1.0), floorActive));

  // Ground-floor warm retail/lobby ribbon
  const lobbyBand = smoothstep(float(5.5), float(2.5), wp.y).mul(isWall).mul(insideWindow).mul(0.42);

  // Crown LED accent strip near upper edge of tall glass towers
  const crownWave = smoothstep(float(0.92), float(0.99), fract(wp.y.div(36.0)));
  const isTall = smoothstep(float(48.0), float(78.0), wp.y);
  const crownMask =
    kind === 'glass' ? crownWave.mul(isTall).mul(isWall).mul(step(float(0.55), bldgSeed)).mul(0.55) : float(0.0);

  // Realistic mixed lighting temperatures: warm residential amber vs cool corporate cyan/white
  const warmAmber = color('#FFCE84');
  const warmSoft = color('#FFE8BF');
  const coolCyan = color('#9DD3FF');
  const coolWhite = color('#E2EEFF');

  const bldgWarmBias = step(float(kind === 'glass' ? 0.65 : 0.30), bldgSeed);
  const roomWarmCol = mix(warmSoft, warmAmber, winHash);
  const roomCoolCol = mix(coolWhite, coolCyan, winHash);
  const windowColor = mix(roomCoolCol, roomWarmCol, mix(step(float(0.62), winHash), float(1.0), bldgWarmBias));

  const brightness = float(0.32).add(fract(winHash.mul(7.3)).mul(0.48));
  const baseWall = kind === 'glass' ? color('#0C1628') : color('#1B212E');
  const baseRoof = color('#121620');

  // Dynamic colored sky-bounce wash from overhead firework bursts onto glass & bay-facing facades
  const skyExposure = clamp(
    nw.y.mul(0.52).add(max(float(0.0), nw.z).mul(0.48)).add(abs(nw.x).mul(0.22)).add(0.2),
    0.0,
    1.0,
  );
  const heightCatch = smoothstep(float(2.0), float(34.0), wp.y).mul(0.52).add(0.48);
  const skyBounce = uSkyBounceColor
    .mul(uSkyBounceIntensity)
    .mul(skyExposure)
    .mul(heightCatch)
    .mul(kind === 'glass' ? 0.24 : 0.14);

  mat.colorNode = mix(baseRoof, baseWall, isWall);
  const facadeEmissive = windowColor
    .mul(litMask.mul(brightness).add(lobbyBand))
    .mul(kind === 'glass' ? 0.68 : 0.58)
    .add(mix(coolCyan, warmAmber, bldgWarmBias).mul(crownMask).mul(1.38))
    .add(skyBounce);
  mat.emissiveNode = facadeEmissive;

  return mat;
}

/** Projects WGS84 (lon, lat) delta into local right-handed meters (East = +X, South = +Z) */
function projectLonLatToMeters(
  lon: number,
  lat: number,
  centerLon: number,
  centerLat: number,
): [number, number] {
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const x = (lon - centerLon) * 111320 * cosLat;
  const z = -(lat - centerLat) * 110540;
  return [x, z];
}

interface HarborVessel {
  root: THREE.Group;
  speed: number;
  dir: number;
  xMin: number;
  xMax: number;
  baseY: number;
  phase: number;
}

interface TrafficStreak {
  mesh: THREE.Mesh;
  speed: number;
  dir: number;
  xMin: number;
  xMax: number;
}

/** Procedural overhead highway direction gantry signboard (zero external URLs) */
function createHighwayGantrySignTexture(
  primaryLine: string,
  secondaryLine: string,
  routeCode: string,
  bgHex = '#0B5A3C',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);

  // Route shield badge on left
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(42, 46, 136, 164);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 6;
  ctx.strokeRect(48, 52, 124, 152);
  ctx.fillStyle = '#111827';
  ctx.font = '900 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(routeCode, 110, 128);

  // Primary & secondary destination lines
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.font = '800 56px sans-serif';
  ctx.fillText(primaryLine, 212, 92);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 34px sans-serif';
  ctx.fillText(secondaryLine, 212, 158);

  // Lane down-arrows on right
  ctx.fillStyle = '#FDE047';
  ctx.textAlign = 'center';
  ctx.font = '900 52px sans-serif';
  ctx.fillText('↓   ↓', 908, 198);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 26px sans-serif';
  ctx.fillText('EXIT 1.2 KM', 908, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Procedural warm backlit concessionaire / food-truck menu board (high-contrast legible night-market layout) */
function createConcessionMenuTexture(
  title: string,
  subtitle: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, 192);
  bgGrad.addColorStop(0, '#1B1416');
  bgGrad.addColorStop(1, '#0F0C10');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 192);

  // Subtle recessed inner frame + warm top lightbox strip
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(7, 7, 498, 178);

  ctx.fillStyle = accentHex;
  ctx.fillRect(14, 14, 484, 54);

  ctx.fillStyle = '#0D0E14';
  ctx.font = '900 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 42);

  // Divider accent & structured two-line menu rows
  ctx.fillStyle = 'rgba(255, 214, 142, 0.24)';
  ctx.fillRect(36, 136, 440, 2);

  ctx.fillStyle = '#FFF7E2';
  ctx.font = '700 21px monospace';
  ctx.fillText(subtitle, 256, 102);

  ctx.fillStyle = '#FCD34D';
  ctx.font = '700 15px sans-serif';
  ctx.fillText('HOT & FRESH · ORDER AT COUNTER · OPEN LATE', 256, 159);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPromenadeTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2B3038';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural stone paver grid with staggered joints
  const rowH = 64;
  for (let r = 0; r < 8; r++) {
    const offset = (r % 2) * 48;
    for (let c = -1; c < 6; c++) {
      const shade = 40 + (((r * 13 + c * 29) & 15));
      ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 8})`;
      ctx.fillRect(c * 96 + offset + 2, r * rowH + 2, 92, rowH - 4);
    }
  }
  for (let i = 0; i < 800; i++) {
    const v = 32 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.25)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 10);
  return tex;
}

function createWindowAtlasTexture(
  primaryTint: string,
  secondaryTint: string,
  density = 0.42,
  style: 'residential' | 'corporate' | 'latenight' | 'media' = 'residential',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Dark curtain-wall glass facade base
  ctx.fillStyle = style === 'corporate' ? '#08101E' : style === 'media' ? '#0A0D1C' : '#090C16';
  ctx.fillRect(0, 0, 512, 1024);

  // Subtle vertical mullion columns
  ctx.fillStyle = style === 'corporate' ? '#121E32' : '#121826';
  for (let x = 0; x < 512; x += 32) {
    ctx.fillRect(x, 0, 3, 1024);
  }

  const cols = style === 'corporate' ? 20 : 16;
  const rows = style === 'corporate' ? 64 : 56;
  const cw = 512 / cols;
  const rh = 1024 / rows;

  for (let r = 2; r < rows - 2; r++) {
    // Mechanical dark floor band
    if (r % 14 === 0) {
      ctx.fillStyle = '#05080F';
      ctx.fillRect(0, r * rh, 512, rh);
      continue;
    }
    // Late-night style leaves dark horizontal blocks between lit office floors
    if (style === 'latenight' && (r % 7 === 0 || r % 7 === 1 || r % 11 === 4)) continue;

    // Balcony shadow divider for residential towers
    if (style === 'residential' && r % 2 === 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(0, r * rh + rh - 2, 512, 2);
    }

    if (style === 'corporate') {
      // Continuous horizontal office strip glow with dark column mullions
      const stripProb = density * (0.6 + Math.random() * 0.8);
      if (Math.random() < stripProb) {
        const bright = 0.35 + Math.random() * 0.55;
        ctx.fillStyle = Math.random() < 0.72 ? primaryTint : secondaryTint;
        ctx.globalAlpha = bright;
        ctx.fillRect(8, r * rh + 4, 496, rh - 8);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#0B1424';
        for (let c = 1; c < cols; c++) {
          ctx.fillRect(c * cw - 1, r * rh + 2, 4, rh - 4);
        }
      }
      continue;
    }

    const floorLitProb = density * (0.6 + Math.random() * 0.75);
    for (let c = 1; c < cols - 1; c++) {
      if (Math.random() < floorLitProb) {
        const bright = 0.4 + Math.random() * 0.58;
        ctx.fillStyle = Math.random() < 0.68 ? primaryTint : secondaryTint;
        ctx.globalAlpha = bright;
        ctx.fillRect(c * cw + 4, r * rh + 3, cw - 8, rh - 6);
      }
    }
  }
  ctx.globalAlpha = 1;

  // Vertical LED media accent ribbons on media towers
  if (style === 'media') {
    const gradA = ctx.createLinearGradient(0, 0, 0, 1024);
    gradA.addColorStop(0, '#38BDF8');
    gradA.addColorStop(0.5, '#A78BFA');
    gradA.addColorStop(1, '#F5A623');
    ctx.fillStyle = gradA;
    ctx.fillRect(10, 16, 14, 992);
    ctx.fillRect(488, 16, 14, 992);
    ctx.fillStyle = 'rgba(56,189,248,0.65)';
    ctx.fillRect(250, 24, 10, 976);
  }

  // Ground-floor warm retail/lobby band at bottom of texture
  ctx.fillStyle = 'rgba(255,210,130,0.68)';
  ctx.fillRect(0, 992, 512, 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createFestivalScreenTexture(title: string, sub: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#091124');
  grad.addColorStop(0.5, '#13203E');
  grad.addColorStop(1, '#1C142B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#F5A623';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = '#FFB84D';
  ctx.font = '800 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 112);
  ctx.fillStyle = '#93C5FD';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(sub, 256, 168);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNeonSignTexture(accent: string, text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0C1020';
  ctx.fillRect(0, 0, 128, 512);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 112, 496);
  ctx.fillStyle = accent;
  ctx.font = '700 46px sans-serif';
  ctx.textAlign = 'center';
  const chars = text.split('');
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, 64, 72 + idx * 66);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial amber glow texture for promenade food-stall ground light pools & harbor boat water reflections */
function createWarmPoolGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 226, 170, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 184, 96, 0.45)');
  grad.addColorStop(0.68, 'rgba(255, 148, 56, 0.12)');
  grad.addColorStop(1.0, 'rgba(255, 120, 30, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Multi-part articulated low-poly human silhouette (shoes, tapered legs with realistic stance,
 * hips, tapered torso/broadened shoulders/jacket hem, neck, rounded head & hair/cap crown,
 * upper/lower relaxed arms; bottom-center pivot Y = 0, ~1.72m nominal height).
 * Merged into a single non-indexed BufferGeometry with ONLY position + normal for single-draw InstancedMesh.
 */
function createSpectatorSilhouetteGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; x: number; y: number; z: number; rx?: number; rz?: number }> = [
    // Shoes grounded flush on Y = 0
    { geo: new THREE.BoxGeometry(0.11, 0.065, 0.21), x: -0.11, y: 0.032, z: -0.025 },
    { geo: new THREE.BoxGeometry(0.11, 0.065, 0.21), x: 0.11, y: 0.032, z: -0.025 },
    // Tapered lower legs & upper thighs (natural slight stance width)
    { geo: new THREE.CylinderGeometry(0.066, 0.052, 0.41, 6), x: -0.11, y: 0.26, z: 0 },
    { geo: new THREE.CylinderGeometry(0.066, 0.052, 0.41, 6), x: 0.11, y: 0.26, z: 0 },
    { geo: new THREE.CylinderGeometry(0.088, 0.068, 0.39, 6), x: -0.102, y: 0.65, z: 0, rz: -0.04 },
    { geo: new THREE.CylinderGeometry(0.088, 0.068, 0.39, 6), x: 0.102, y: 0.65, z: 0, rz: 0.04 },
    // Pelvis / jacket hem flare
    { geo: new THREE.CylinderGeometry(0.175, 0.19, 0.16, 8), x: 0, y: 0.87, z: 0 },
    // Tapered torso (waist -> broadened shoulders)
    { geo: new THREE.CylinderGeometry(0.225, 0.165, 0.46, 8), x: 0, y: 1.15, z: 0 },
    // Shoulder cap / collar yoke
    { geo: new THREE.CylinderGeometry(0.16, 0.23, 0.11, 8), x: 0, y: 1.39, z: 0 },
    // Relaxed left & right arms slightly angled away from torso
    { geo: new THREE.CylinderGeometry(0.056, 0.044, 0.54, 6), x: -0.245, y: 1.12, z: -0.01, rz: 0.09 },
    { geo: new THREE.CylinderGeometry(0.056, 0.044, 0.54, 6), x: 0.245, y: 1.12, z: -0.01, rz: -0.09 },
    // Neck
    { geo: new THREE.CylinderGeometry(0.052, 0.062, 0.09, 6), x: 0, y: 1.47, z: 0 },
    // Rounded head (smoothly faceted low-poly)
    { geo: new THREE.SphereGeometry(0.118, 8, 6), x: 0, y: 1.60, z: -0.01 },
    // Hair / cap crown silhouette slightly tilted forward
    { geo: new THREE.SphereGeometry(0.125, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56), x: 0, y: 1.62, z: 0.005, rx: -0.18 },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const normMat = new THREE.Matrix3();

  for (const part of parts) {
    euler.set(part.rx ?? 0, 0, part.rz ?? 0);
    q.setFromEuler(euler);
    pos.set(part.x, part.y, part.z);
    mat.compose(pos, q, scale);
    normMat.getNormalMatrix(mat);

    const nonIdx = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    const posAttr = nonIdx.getAttribute('position');
    const normAttr = nonIdx.getAttribute('normal');
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mat);
      n.fromBufferAttribute(normAttr, i).applyMatrix3(normMat).normalize();
      positions.push(v.x, v.y, v.z);
      normals.push(n.x, n.y, n.z);
    }
    if (nonIdx !== part.geo) nonIdx.dispose();
    part.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  return merged;
}

export class VenueBuilder {
  public readonly group = new THREE.Group();

  private readonly staticPromenadeGroup = new THREE.Group();
  private venueLandmarksGroup: THREE.Group | null = null;
  private bargeGroup: THREE.Group | null = null;
  private trajectoryGroup: THREE.Group | null = null;
  private trajectoryGuidesVisible = false;

  private rotatingWheel: THREE.Object3D | null = null;
  private wheelSpokeGlowMat: THREE.MeshStandardMaterial | null = null;
  private wheelRimGlowMat: THREE.MeshStandardMaterial | null = null;
  private moaGlobeMat: THREE.MeshStandardMaterial | null = null;
  private beaconMaterials: THREE.MeshStandardMaterial[] = [];
  private skylineBeaconMaterials: THREE.MeshStandardMaterial[] = [];
  private ledBandMaterials: THREE.MeshStandardMaterial[] = [];
  private bargeLedMap = new Map<string, { mat: THREE.MeshStandardMaterial; flash: number }>();
  private promenadeGlowMaterial: THREE.MeshStandardMaterial | null = null;
  private floatingBarges: Array<{ obj: THREE.Object3D; baseY: number; phase: number }> = [];
  private vessels: HarborVessel[] = [];
  private trafficStreaks: TrafficStreak[] = [];
  private roadCars: RoadCarLane[] = [];
  private carHeadlightInst: THREE.InstancedMesh | null = null;
  private carTaillightInst: THREE.InstancedMesh | null = null;
  private readonly carDummy = new THREE.Object3D();
  private geoJsonGroup: THREE.Group | null = null;
  private readonly glassFacadeMat: THREE.MeshStandardNodeMaterial;
  private readonly concreteFacadeMat: THREE.MeshStandardNodeMaterial;
  private readonly geoJsonFacadeMat: THREE.MeshStandardNodeMaterial;
  private readonly uTime = uniform(0);
  private readonly uMusicLow = uniform(0);
  private readonly uBurstReaction = uniform(0);
  private readonly uSkyBounceColor = uniform(new THREE.Color('#000000'));
  private readonly uSkyBounceIntensity = uniform(0);
  private crowdReactionEnergy = 0;

  private fountainJets: Array<{ mesh: THREE.Mesh; baseH: number; phase: number }> = [];
  private anchoredBoats: Array<{ obj: THREE.Group; baseY: number; phase: number }> = [];
  private skytreeDeckMat: THREE.MeshStandardMaterial | null = null;

  private readonly sharedTileTex: THREE.CanvasTexture;
  private readonly warmLightPoolTex: THREE.CanvasTexture;
  private readonly windowWarmTex: THREE.CanvasTexture;
  private readonly windowCoolTex: THREE.CanvasTexture;
  private readonly windowLateTex: THREE.CanvasTexture;
  private readonly windowMediaTex: THREE.CanvasTexture;
  private readonly neonCyanTex: THREE.CanvasTexture;
  private readonly neonRoseTex: THREE.CanvasTexture;
  private readonly festivalScreenTex: THREE.CanvasTexture;

  constructor() {
    this.sharedTileTex = createPromenadeTileTexture();
    this.warmLightPoolTex = createWarmPoolGlowTexture();
    this.windowWarmTex = createWindowAtlasTexture('#FFD89B', '#FFEEC9', 0.46, 'residential');
    this.windowCoolTex = createWindowAtlasTexture('#B8DBFF', '#E8F4FF', 0.56, 'corporate');
    this.windowLateTex = createWindowAtlasTexture('#FFE4B8', '#A5D8FF', 0.28, 'latenight');
    this.windowMediaTex = createWindowAtlasTexture('#C4B5FD', '#7DD3FC', 0.34, 'media');
    this.neonCyanTex = createNeonSignTexture('#38BDF8', '東京花火祭');
    this.neonRoseTex = createNeonSignTexture('#F472B6', '隅田川展望');
    this.festivalScreenTex = createFestivalScreenTexture('PYRO EMPIRE', 'LIVE FESTIVAL TONIGHT');

    this.glassFacadeMat = createProceduralFacadeMaterial(
      'glass',
      true,
      this.uSkyBounceColor,
      this.uSkyBounceIntensity,
    );
    this.concreteFacadeMat = createProceduralFacadeMaterial(
      'concrete',
      true,
      this.uSkyBounceColor,
      this.uSkyBounceIntensity,
    );
    this.geoJsonFacadeMat = createProceduralFacadeMaterial(
      'glass',
      false,
      this.uSkyBounceColor,
      this.uSkyBounceIntensity,
    );

    this.buildSharedPromenade();
    this.group.add(this.staticPromenadeGroup);
  }

  private buildSharedPromenade(): void {
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.sharedTileTex,
      roughness: 0.82,
      metalness: 0.06,
    });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#212630', roughness: 0.9, metalness: 0.06 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#242A33', roughness: 0.36, metalness: 0.82 });
    const woodBenchMat = new THREE.MeshStandardMaterial({ color: '#61432C', roughness: 0.72, metalness: 0.04 });
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#1E232B', roughness: 0.45, metalness: 0.75 });
    const warmGlowMat = new THREE.MeshStandardMaterial({
      color: '#FFF6E0',
      emissive: '#FFBE6B',
      emissiveIntensity: 2.1,
      roughness: 0.2,
    });
    this.promenadeGlowMaterial = warmGlowMat;
    const hinterlandMat = new THREE.MeshStandardMaterial({ color: '#171B23', roughness: 0.94, metalness: 0.03 });

    // 1. Main bayfront promenade deck (X: -140..+140, Z: 0..+38)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(280, 2.2, 38), stoneMat);
    deck.position.set(0, 0.5, 19);
    deck.receiveShadow = true;
    this.staticPromenadeGroup.add(deck);

    // Curved concrete seawall apron descending gracefully into the water
    const seawallCurve = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.45, 280, 12, 1, false, 0, Math.PI * 0.5),
      concreteMat,
    );
    seawallCurve.rotation.z = Math.PI / 2;
    seawallCurve.rotation.x = Math.PI;
    seawallCurve.position.set(0, 1.5, 0.2);
    this.staticPromenadeGroup.add(seawallCurve);

    // Granite seawall coping lip
    const coping = new THREE.Mesh(new THREE.BoxGeometry(280, 0.24, 0.82), concreteMat);
    coping.position.set(0, 1.72, 0.4);
    this.staticPromenadeGroup.add(coping);

    // Extended metropolitan coastal landmass & bay flanks (~5km radius) so zero void edge appears from any angle
    const rearCityGround = new THREE.Mesh(new THREE.BoxGeometry(10200, 2.0, 5200), hinterlandMat);
    rearCityGround.position.set(0, 0.45, 2636);
    this.staticPromenadeGroup.add(rearCityGround);

    const westCoastGround = new THREE.Mesh(new THREE.BoxGeometry(4750, 2.0, 10200), hinterlandMat);
    westCoastGround.position.set(-2680, 0.42, -2600);
    const eastCoastGround = new THREE.Mesh(new THREE.BoxGeometry(4750, 2.0, 10200), hinterlandMat);
    eastCoastGround.position.set(2680, 0.42, -2600);
    this.staticPromenadeGroup.add(westCoastGround, eastCoastGround);

    // Distant headland ridge silhouettes framing the harbor flanks at macro scale
    const headlandMat = new THREE.MeshStandardMaterial({ color: '#0B101C', roughness: 0.96 });
    const ridgeSpecs: Array<[number, number, number, number]> = [
      [-620, -480, 220, 72],
      [-460, -780, 260, 88],
      [640, -520, 235, 76],
      [480, -820, 280, 94],
    ];
    ridgeSpecs.forEach(([rx, rz, rad, h]) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 10), headlandMat);
      hill.scale.set(1.8, 1, 0.9);
      hill.position.set(rx, h * 0.45 - 2, rz);
      this.staticPromenadeGroup.add(hill);
    });

    // 2. Cast-iron waterfront railing along Z = 0.55 + continuous concrete curb + tactile warning strip
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(170, 0.06, 0.08), railMat);
    topRail.position.set(0, 2.64, 0.55);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(170, 0.04, 0.05), railMat);
    midRail.position.set(0, 2.16, 0.55);
    this.staticPromenadeGroup.add(topRail, midRail);

    // Continuous concrete seawall curb & rear boulevard curb
    const seawallCurb = new THREE.Mesh(new THREE.BoxGeometry(280, 0.14, 0.42), concreteMat);
    seawallCurb.position.set(0, 1.67, 0.88);
    const rearCurb = new THREE.Mesh(new THREE.BoxGeometry(280, 0.16, 0.36), concreteMat);
    rearCurb.position.set(0, 1.68, 37.8);
    // Yellow tactile warning paving strips running along seawall safety edge & stall row edge
    const tactileMat = new THREE.MeshStandardMaterial({ color: '#B89432', roughness: 0.86, metalness: 0.02 });
    const seawallTactile = new THREE.Mesh(new THREE.BoxGeometry(276, 0.025, 0.44), tactileMat);
    seawallTactile.position.set(0, 1.615, 1.28);
    const marketTactile = new THREE.Mesh(new THREE.BoxGeometry(118, 0.025, 0.38), tactileMat);
    marketTactile.position.set(0, 1.615, 18.85);
    this.staticPromenadeGroup.add(seawallCurb, rearCurb, seawallTactile, marketTactile);

    const postGeo = new THREE.CylinderGeometry(0.036, 0.046, 1.05, 8);
    const postCount = 69;
    const postInst = new THREE.InstancedMesh(postGeo, railMat, postCount);
    const mat4 = new THREE.Matrix4();
    for (let i = 0; i < postCount; i++) {
      mat4.makeTranslation(-85 + i * 2.5, 2.13, 0.55);
      postInst.setMatrixAt(i, mat4);
    }
    postInst.computeBoundingSphere();
    this.staticPromenadeGroup.add(postInst);

    // 3. Marine mooring bollards + warm illuminated architectural light bollards along the promenade
    const bollardBaseGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.58, 10);
    const bollardCapGeo = new THREE.CylinderGeometry(0.19, 0.14, 0.12, 10);
    const lightBollardGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.78, 10);
    const lightBandGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10);

    for (let bx = -56; bx <= 56; bx += 14) {
      if (Math.abs(bx) < 3) continue;
      // Heavy iron mooring bollard near seawall
      const mooring = new THREE.Group();
      mooring.position.set(bx, 1.6, 0.12);
      const body = new THREE.Mesh(bollardBaseGeo, bollardMat);
      body.position.y = 0.29;
      const cap = new THREE.Mesh(bollardCapGeo, bollardMat);
      cap.position.y = 0.6;
      mooring.add(body, cap);
      this.staticPromenadeGroup.add(mooring);

      // Glowing architectural pedestrian light bollard
      const lBol = new THREE.Group();
      lBol.position.set(bx + 7, 1.6, 3.6);
      const col = new THREE.Mesh(lightBollardGeo, bollardMat);
      col.position.y = 0.39;
      const band = new THREE.Mesh(lightBandGeo, warmGlowMat);
      band.position.y = 0.66;
      lBol.add(col, band);
      this.staticPromenadeGroup.add(lBol);
    }

    // 4. Waterfront Park Benches & Architectural Trash Bins
    const benchXs = [-32, -20, -9, 9, 20, 32];
    benchXs.forEach((bx) => {
      const bench = new THREE.Group();
      bench.position.set(bx, 1.6, 6.4);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.52), woodBenchMat);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.07), woodBenchMat);
      back.position.set(0, 0.74, 0.24);
      back.rotation.x = -0.14;
      [-0.85, 0.85].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.46), railMat);
        leg.position.set(lx, 0.23, 0);
        bench.add(leg);
      });
      bench.add(seat, back);
      this.staticPromenadeGroup.add(bench);

      // Architectural slatted cylindrical trash bin beside bench
      const bin = new THREE.Group();
      bin.position.set(bx + 1.55, 1.6, 6.4);
      const binBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.78, 12), bollardMat);
      binBody.position.y = 0.39;
      const binRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 6, 14), railMat);
      binRim.rotation.x = Math.PI / 2;
      binRim.position.y = 0.78;
      bin.add(binBody, binRim);
      this.staticPromenadeGroup.add(bin);
    });

    // 5. Architectural Street Lamps casting pools of warm light across the stone quay
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.1, 4.6, 8);
    const armGeo = new THREE.BoxGeometry(0.06, 0.06, 0.75);
    const headGeo = new THREE.CylinderGeometry(0.24, 0.14, 0.24, 12);
    const lampXs = [-46, -34, -22, -12, -5.5, 5.5, 12, 22, 34, 46];
    lampXs.forEach((lx, idx) => {
      const lamp = new THREE.Group();
      lamp.position.set(lx, 1.6, 1.25);
      const pole = new THREE.Mesh(poleGeo, railMat);
      pole.position.y = 2.3;
      const arm = new THREE.Mesh(armGeo, railMat);
      arm.position.set(0, 4.55, -0.25);
      const housing = new THREE.Mesh(headGeo, railMat);
      housing.position.set(0, 4.5, -0.55);
      const diffuser = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), warmGlowMat);
      diffuser.position.set(0, 4.38, -0.55);
      lamp.add(pole, arm, housing, diffuser);
      this.staticPromenadeGroup.add(lamp);

      if (idx === 1 || idx === 3 || idx === 6 || idx === 8) {
        const pt = new THREE.PointLight('#FFB76B', 26, 26, 1.65);
        pt.position.set(lx, 5.7, 1.25);
        this.staticPromenadeGroup.add(pt);
      }
    });
  }

  public buildVenue(venue: VenueDefinition, customBarges?: BargeRack[]): void {
    if (this.venueLandmarksGroup) {
      this.group.remove(this.venueLandmarksGroup);
      this.disposeObjectTree(this.venueLandmarksGroup);
      this.venueLandmarksGroup = null;
    }

    this.rotatingWheel = null;
    this.wheelSpokeGlowMat = null;
    this.wheelRimGlowMat = null;
    this.moaGlobeMat = null;
    this.skylineBeaconMaterials = [];
    this.ledBandMaterials = [];
    this.vessels = [];
    this.trafficStreaks = [];
    this.roadCars = [];
    this.carHeadlightInst = null;
    this.carTaillightInst = null;
    this.fountainJets = [];
    this.anchoredBoats = [];
    this.skytreeDeckMat = null;

    if (this.geoJsonGroup) {
      this.group.remove(this.geoJsonGroup);
      this.disposeObjectTree(this.geoJsonGroup);
      this.geoJsonGroup = null;
    }

    const dyn = new THREE.Group();
    this.venueLandmarksGroup = dyn;

    this.buildCityLandmarks(dyn, venue.id);
    this.buildMassiveMetropolitanWorld(dyn, venue.id);
    this.buildCityProps(dyn, venue.id);
    this.buildWarmPromenadeAndShorelineMist(dyn, venue.id);
    this.buildReactiveWaterfrontCrowd(dyn, venue.id);
    this.buildHarborTrafficAndBoats(dyn, venue.id);
    this.group.add(dyn);

    this.rebuildBarges(customBarges ?? venue.barges);
  }

  /** Fast live barge rebuilding for 1–14+ barges & custom drag positions without tearing down city landmarks */
  public rebuildBarges(barges: BargeRack[]): void {
    if (this.bargeGroup) {
      this.group.remove(this.bargeGroup);
      this.disposeObjectTree(this.bargeGroup);
      this.bargeGroup = null;
    }
    if (this.trajectoryGroup) {
      this.group.remove(this.trajectoryGroup);
      this.disposeObjectTree(this.trajectoryGroup);
      this.trajectoryGroup = null;
    }
    this.beaconMaterials = [];
    this.floatingBarges = [];
    this.bargeLedMap.clear();

    const bg = new THREE.Group();
    this.bargeGroup = bg;
    const tg = new THREE.Group();
    tg.visible = this.trajectoryGuidesVisible;
    this.trajectoryGroup = tg;

    for (let i = 0; i < barges.length; i++) {
      this.buildBargeOrMount(bg, barges[i], i);
      this.buildTrajectoryGuide(tg, barges[i], i);
    }
    this.group.add(bg, tg);
  }

  public setTrajectoryGuidesVisible(visible: boolean): void {
    this.trajectoryGuidesVisible = visible;
    if (this.trajectoryGroup) {
      this.trajectoryGroup.visible = visible;
    }
  }

  public pulseBargeLed(bargeId: string): void {
    const slot = this.bargeLedMap.get(bargeId);
    if (slot) {
      slot.flash = 1.0;
    }
  }

  /** Subtle colored parabolic trajectory preview arcs for Pre-Show Setup / Director mode */
  private buildTrajectoryGuide(parent: THREE.Group, rack: BargeRack, index: number): void {
    const guidePalette = ['#F5A623', '#38BDF8', '#FB7185', '#34D399', '#C084FC', '#FBBF24'];
    const colorHex = guidePalette[index % guidePalette.length];

    const fanSpread =
      rack.fanMode === 'fan_out' ? 0.17 : rack.fanMode === 'cross_in' ? -0.17 : 0.04;
    const angles =
      rack.fanMode === 'straight'
        ? [rack.angleOffset]
        : [rack.angleOffset - fanSpread, rack.angleOffset, rack.angleOffset + fanSpread];

    const lineMat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const startX = rack.position[0];
    const startY = rack.position[1] + 1.5;
    const startZ = rack.position[2];
    const previewApexH = 44 + (index % 3) * 6;

    angles.forEach((ang, aIdx) => {
      const pts: THREE.Vector3[] = [];
      const steps = 18;
      const latReach = Math.sin(ang) * 56;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const px = startX + latReach * u;
        const py = startY + previewApexH * (2 * u - u * u);
        const pz = startZ;
        pts.push(new THREE.Vector3(px, py, pz));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geo, lineMat);
      parent.add(line);

      // Apex burst zone ring preview on primary center arc
      if (aIdx === Math.floor(angles.length / 2)) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.05, 20), ringMat);
        ring.position.set(startX + latReach, startY + previewApexH, startZ);
        parent.add(ring);
      }
    });
  }

  private buildBargeOrMount(parent: THREE.Group, rack: BargeRack, index: number): void {
    const steelHullMat = new THREE.MeshStandardMaterial({ color: '#1F2630', roughness: 0.56, metalness: 0.78 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#2F3640', roughness: 0.72, metalness: 0.42 });
    const woodRackMat = new THREE.MeshStandardMaterial({ color: '#785636', roughness: 0.82, metalness: 0.06 });
    const mortarMat = new THREE.MeshStandardMaterial({ color: '#46505E', roughness: 0.32, metalness: 0.88 });
    const wireMat = new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.7, metalness: 0.2 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: '#C2591A', roughness: 0.56, metalness: 0.24 });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#FF3B30',
      emissive: '#FF2D20',
      emissiveIntensity: 2.4,
      roughness: 0.2,
    });
    const ledRailMat = new THREE.MeshStandardMaterial({
      color: '#34D399',
      emissive: '#10B981',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    this.beaconMaterials.push(beaconMat);
    this.bargeLedMap.set(rack.id, { mat: ledRailMat, flash: 0 });

    const g = new THREE.Group();
    g.position.set(rack.position[0], rack.position[1], rack.position[2]);

    const fanSpread = rack.fanMode === 'fan_out' ? 0.17 : rack.fanMode === 'cross_in' ? -0.17 : 0.035;

    const addSteelWoodMortarRack = (rx: number, rz: number, baseY: number) => {
      const rackGrp = new THREE.Group();
      rackGrp.position.set(rx, baseY, rz);

      // Wooden timber rack sideboards & base sill
      const basePlank = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.14, 1.25), woodRackMat);
      basePlank.position.y = 0.07;
      const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.54, 0.08), woodRackMat);
      frontBoard.position.set(0, 0.42, 0.56);
      const backBoard = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.54, 0.08), woodRackMat);
      backBoard.position.set(0, 0.42, -0.56);
      rackGrp.add(basePlank, frontBoard, backBoard);

      // Steel angle-iron corner uprights & top retaining cross-bars
      const postGeo = new THREE.BoxGeometry(0.09, 0.82, 0.09);
      [
        [-1.92, -0.58],
        [1.92, -0.58],
        [-1.92, 0.58],
        [1.92, 0.58],
      ].forEach(([px, pz]) => {
        const post = new THREE.Mesh(postGeo, steelHullMat);
        post.position.set(px, 0.41, pz);
        rackGrp.add(post);
      });
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.06, 0.07), steelHullMat);
      railBar.position.set(0, 0.78, 0.58);
      const railBarBack = railBar.clone();
      railBarBack.position.z = -0.58;
      rackGrp.add(railBar, railBarBack);

      // Glowing LED firing rail status strip facing spectators
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.06, 0.05), ledRailMat);
      ledStrip.position.set(0, 0.72, 0.62);
      rackGrp.add(ledStrip);

      // Angled fan HDPE / steel mortar tubes (2 rows of 6 tubes for rich V / W / cross-fire silhouette)
      const tubeGeo = new THREE.CylinderGeometry(0.115, 0.125, 1.24, 10);
      const boreGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.06, 8);
      const boreMat = new THREE.MeshStandardMaterial({ color: '#090C12', roughness: 0.9 });
      for (let t = 0; t < 6; t++) {
        const tx = -1.32 + t * 0.525;
        const tilt = -(rack.angleOffset + (t - 2.5) * fanSpread * 0.58);
        [-0.24, 0.24].forEach((tz) => {
          const tubeHolder = new THREE.Group();
          tubeHolder.position.set(tx, 0.14, tz);
          tubeHolder.rotation.z = tilt;
          const tube = new THREE.Mesh(tubeGeo, mortarMat);
          tube.position.y = 0.62;
          const bore = new THREE.Mesh(boreGeo, boreMat);
          bore.position.y = 1.23;
          tubeHolder.add(tube, bore);
          rackGrp.add(tubeHolder);
        });
      }

      // Firing wire conduit running from rack into deck junction box
      const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.4, 6), wireMat);
      conduit.rotation.z = Math.PI / 2;
      conduit.position.set(rx < 0 ? 2.4 : -2.4, 0.12, 0);
      rackGrp.add(conduit);

      g.add(rackGrp);
    };

    if (rack.mountType === 'barge') {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.4, 5.4), steelHullMat);
      hull.position.y = -0.25;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.14, 5.0), deckMat);
      deck.position.y = 0.48;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.22, 5.56), hazardMat);
      trim.position.y = 0.26;
      g.add(hull, deck, trim);

      // Twin angled steel-framed wooden mortar racks
      addSteelWoodMortarRack(-2.95, 0, 0.55);
      addSteelWoodMortarRack(2.95, 0, 0.55);

      // Center digital DMX firing module & wiring manifold between racks
      const dmxBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.72), steelHullMat);
      dmxBox.position.set(0, 0.86, 0);
      const dmxLed = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 0.05), ledRailMat);
      dmxLed.position.set(0, 0.98, 0.37);
      g.add(dmxBox, dmxLed);

      // Corner safety mooring bollards & blinking red marine warning beacons
      const mastGeo = new THREE.CylinderGeometry(0.04, 0.05, 1.55, 6);
      const bulbGeo = new THREE.SphereGeometry(0.14, 10, 8);
      [-5.55, 5.55].forEach((bx) => {
        const mast = new THREE.Mesh(mastGeo, steelHullMat);
        mast.position.set(bx, 1.28, 2.0);
        const bulb = new THREE.Mesh(bulbGeo, beaconMat);
        bulb.position.set(bx, 2.08, 2.0);
        g.add(mast, bulb);
      });

      this.floatingBarges.push({ obj: g, baseY: rack.position[1], phase: index * 1.4 });
    } else {
      const platform = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.45, 2.8), steelHullMat);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), beaconMat);
      beacon.position.set(-3.2, 1.35, 0.95);
      g.add(platform, beacon);
      addSteelWoodMortarRack(0, 0, 0.22);
    }

    parent.add(g);
  }

  private buildHarborTrafficAndBoats(parent: THREE.Group, venueId: VenueId): void {
    const hullMat = new THREE.MeshStandardMaterial({ color: '#1F2633', roughness: 0.55, metalness: 0.4 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: '#E5E1D8', roughness: 0.5 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#FFF4D6',
      emissive: '#FFBE68',
      emissiveIntensity: 1.65,
    });
    const portRedMat = new THREE.MeshStandardMaterial({
      color: '#FF3B30',
      emissive: '#FF2D20',
      emissiveIntensity: 2.6,
    });
    const starboardGreenMat = new THREE.MeshStandardMaterial({
      color: '#34D399',
      emissive: '#10B981',
      emissiveIntensity: 2.6,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#FFE4C4',
      emissive: '#FF6B4A',
      emissiveIntensity: 2.2,
    });

    const isTokyo = venueId === 'tokyo_sumidagawa';
    const boatConfigs = [
      { z: -32, xStart: -95, dir: 1, speed: 3.6 },
      { z: -102, xStart: 85, dir: -1, speed: 4.4 },
      { z: -136, xStart: -45, dir: 1, speed: 2.8 },
    ];

    boatConfigs.forEach((cfg, idx) => {
      const boat = new THREE.Group();
      boat.position.set(cfg.xStart, 0.35, cfg.z);
      if (cfg.dir < 0) boat.rotation.y = Math.PI;

      // Tapered boat hull + bow
      const hull = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.1, 2.8), hullMat);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.6, 4), hullMat);
      bow.rotation.z = -Math.PI / 2;
      bow.rotation.x = Math.PI / 4;
      bow.position.set(5.4, 0.05, 0);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.15, 2.2), cabinMat);
      cabin.position.set(-0.4, 1.1, 0);
      const winStrip = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.45, 2.26), windowGlowMat);
      winStrip.position.set(-0.4, 1.15, 0);
      boat.add(hull, bow, cabin, winStrip);

      // Authentic maritime Port (red) and Starboard (green) navigation running lights
      const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), portRedMat);
      portLight.position.set(3.2, 1.0, -1.35);
      const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), starboardGreenMat);
      stbdLight.position.set(3.2, 1.0, 1.35);
      const waterReflectMat = new THREE.MeshBasicMaterial({
        map: this.warmLightPoolTex,
        color: '#FFC070',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const waterReflectGeo = new THREE.PlaneGeometry(12.5, 5.2);
      waterReflectGeo.rotateX(-Math.PI / 2);
      const waterReflect = new THREE.Mesh(waterReflectGeo, waterReflectMat);
      waterReflect.position.set(0, -0.26, 0);
      boat.add(portLight, stbdLight, waterReflect);

      // Traditional Japanese Yakatabune paper lanterns along eaves in Tokyo!
      if (isTokyo) {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.18, 2.8), hullMat);
        roof.position.set(-0.4, 1.82, 0);
        boat.add(roof);
        for (let l = -2.4; l <= 1.8; l += 1.05) {
          const lanternF = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lanternMat);
          lanternF.position.set(l, 1.56, 1.35);
          const lanternB = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lanternMat);
          lanternB.position.set(l, 1.56, -1.35);
          boat.add(lanternF, lanternB);
        }
      }

      parent.add(boat);
      this.vessels.push({
        root: boat,
        speed: cfg.speed,
        dir: cfg.dir,
        xMin: -155,
        xMax: 155,
        baseY: 0.35,
        phase: idx * 2.1,
      });
    });

    // Distant waterfront expressway / bridge continuous moving traffic headlights & taillights
    const headLightMat = new THREE.MeshBasicMaterial({ color: '#FFF6D8' });
    const tailLightMat = new THREE.MeshBasicMaterial({ color: '#FF3B30' });
    const streakGeo = new THREE.BoxGeometry(2.8, 0.34, 0.36);
    const hasBridge =
      venueId === 'sydney_harbour' || venueId === 'tokyo_sumidagawa' || venueId === 'montreal_old_port';
    const trafficY = venueId === 'sydney_harbour' ? 24.85 : venueId === 'tokyo_sumidagawa' ? 12.8 : venueId === 'montreal_old_port' ? 24.85 : 4.2;
    const trafficZ =
      venueId === 'sydney_harbour'
        ? -124
        : venueId === 'tokyo_sumidagawa'
          ? -126
          : venueId === 'montreal_old_port'
            ? -182
            : -186;
    const spanHalf = hasBridge ? 680 : 185;
    const count = hasBridge ? 42 : 18;
    const laneOffset = venueId === 'sydney_harbour' ? 4.2 : 2.5;

    for (let i = 0; i < count; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const mesh = new THREE.Mesh(streakGeo, dir > 0 ? headLightMat : tailLightMat);
      const startX = -spanHalf + ((i + 0.5) / count) * (spanHalf * 2);
      mesh.position.set(startX, trafficY, trafficZ + (dir > 0 ? laneOffset : -laneOffset));
      parent.add(mesh);
      this.trafficStreaks.push({
        mesh,
        speed: 18 + (i % 5) * 4.5,
        dir,
        xMin: -spanHalf,
        xMax: spanHalf,
      });
    }
    // Add matching continuous traffic on Tokyo's second Sumidagawa bridge (Z = -184)
    if (venueId === 'tokyo_sumidagawa') {
      for (let i = 0; i < 32; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const mesh = new THREE.Mesh(streakGeo, dir > 0 ? headLightMat : tailLightMat);
        const startX = -680 + ((i + 0.5) / 32) * 1360;
        mesh.position.set(startX, 12.8, -184 + (dir > 0 ? 2.4 : -2.4));
        parent.add(mesh);
        this.trafficStreaks.push({
          mesh,
          speed: 17 + (i % 4) * 5,
          dir,
          xMin: -680,
          xMax: 680,
        });
      }
    }
  }

  /** Architectural multi-part skyline generator with podiums, setbacks, fins, sky-bridges, crowns, beacons & shopfronts */
  private addArchitecturalSkyline(
    parent: THREE.Group,
    xStart: number,
    xEnd: number,
    zBase: number,
    count: number,
    minH: number,
    maxH: number,
    seed: number,
    includeNeon = false,
    layer: 'front' | 'mid' | 'back' = 'mid',
  ): void {
    const emissiveScale = layer === 'front' ? 0.92 : layer === 'mid' ? 0.78 : 0.42;
    const warmTowerMat = new THREE.MeshStandardMaterial({
      color: layer === 'back' ? '#0C1220' : '#121826',
      map: this.windowWarmTex,
      emissiveMap: this.windowWarmTex,
      emissive: new THREE.Color('#FFD28E'),
      emissiveIntensity: emissiveScale,
      roughness: 0.5,
      metalness: 0.32,
    });
    const coolTowerMat = new THREE.MeshStandardMaterial({
      color: layer === 'back' ? '#0B1322' : '#0F182A',
      map: this.windowCoolTex,
      emissiveMap: this.windowCoolTex,
      emissive: new THREE.Color('#96C9FF'),
      emissiveIntensity: emissiveScale * 0.95,
      roughness: 0.36,
      metalness: 0.56,
    });
    const lateTowerMat = new THREE.MeshStandardMaterial({
      color: '#0D1320',
      map: this.windowLateTex,
      emissiveMap: this.windowLateTex,
      emissive: new THREE.Color('#FDE6B8'),
      emissiveIntensity: emissiveScale * 0.85,
      roughness: 0.48,
      metalness: 0.42,
    });
    const mediaTowerMat = new THREE.MeshStandardMaterial({
      color: '#0E1526',
      map: this.windowMediaTex,
      emissiveMap: this.windowMediaTex,
      emissive: new THREE.Color('#93C5FD'),
      emissiveIntensity: emissiveScale * 1.15,
      roughness: 0.32,
      metalness: 0.62,
    });
    const towerMats = [warmTowerMat, coolTowerMat, lateTowerMat, mediaTowerMat];

    const parapetMat = new THREE.MeshStandardMaterial({ color: '#1B2230', roughness: 0.7, metalness: 0.4 });
    const groundSlabMat = new THREE.MeshStandardMaterial({ color: '#101520', roughness: 0.92, metalness: 0.08 });
    const shopfrontMat = new THREE.MeshStandardMaterial({
      color: '#FFECC7',
      emissive: '#FFBE6B',
      emissiveIntensity: layer === 'front' ? 1.5 : 0.95,
    });
    const crownGlowMatA = new THREE.MeshStandardMaterial({
      color: '#FFF4DE',
      emissive: '#F5A623',
      emissiveIntensity: 1.65,
    });
    const crownGlowMatB = new THREE.MeshStandardMaterial({
      color: '#E0F7FF',
      emissive: '#38BDF8',
      emissiveIntensity: 1.55,
    });
    const spireMat = new THREE.MeshStandardMaterial({ color: '#586475', roughness: 0.35, metalness: 0.85 });
    const redBeaconMat = new THREE.MeshStandardMaterial({
      color: '#FF3B30',
      emissive: '#FF2D20',
      emissiveIntensity: 2.6,
    });
    this.skylineBeaconMaterials.push(redBeaconMat);
    const neonMats = [
      new THREE.MeshStandardMaterial({
        map: this.neonCyanTex,
        emissiveMap: this.neonCyanTex,
        emissive: '#38BDF8',
        emissiveIntensity: 1.45,
      }),
      new THREE.MeshStandardMaterial({
        map: this.neonRoseTex,
        emissiveMap: this.neonRoseTex,
        emissive: '#F472B6',
        emissiveIntensity: 1.45,
      }),
    ];

    // Grounded urban block slab beneath towers so buildings never float over water
    const spanW = Math.abs(xEnd - xStart) + 34;
    const slabDepth = layer === 'front' ? 28 : layer === 'mid' ? 42 : 52;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(spanW, 3.2, slabDepth), groundSlabMat);
    slab.position.set((xStart + xEnd) * 0.5, -0.4, zBase);
    parent.add(slab);

    const towerPositions: Array<{ x: number; y: number; z: number; w: number; h: number }> = [];

    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count - 1);
      const bx = THREE.MathUtils.lerp(xStart, xEnd, frac) + Math.sin(i * 6.7 + seed) * 3.8;
      const bz = zBase + Math.cos(i * 3.9 + seed) * (layer === 'front' ? 8 : layer === 'mid' ? 14 : 18);
      const bw = (layer === 'front' ? 8.5 : 10.0) + ((i * 11 + Math.floor(seed * 10)) % 9);
      const bd = (layer === 'front' ? 8.0 : 9.5) + ((i * 7 + Math.floor(seed * 7)) % 8);
      const bh = minH + Math.abs(Math.sin(i * 2.7 + seed)) * (maxH - minH);
      const matIdx = (i + Math.floor(seed)) % (layer === 'back' ? 3 : 4);
      const mat = towerMats[matIdx];

      const bGroup = new THREE.Group();
      bGroup.position.set(bx, 0.2, bz);

      // Stepped podium + warm street-level retail/shopfront strip on front & mid layers
      const podH = layer === 'front' ? 4.2 : 5.2;
      if (layer !== 'back') {
        const podium = new THREE.Mesh(new THREE.BoxGeometry(bw * 1.18, podH, bd * 1.12), parapetMat);
        podium.position.y = podH * 0.5;
        const shopStrip = new THREE.Mesh(new THREE.BoxGeometry(bw * 1.14, 1.5, bd * 1.16), shopfrontMat);
        shopStrip.position.y = 1.6;
        bGroup.add(podium, shopStrip);
      }

      // Primary tower mass
      const mainH = bh * 0.72;
      const main = new THREE.Mesh(new THREE.BoxGeometry(bw, mainH, bd), mat);
      main.position.y = mainH * 0.5;
      bGroup.add(main);

      // Architectural upper setback crown + parapet rim
      const crownH = bh * 0.28;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, crownH, bd * 0.72), mat);
      crown.position.y = mainH + crownH * 0.5;
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.76, 1.0, bd * 0.76), parapetMat);
      parapet.position.y = mainH + crownH + 0.45;
      bGroup.add(crown, parapet);

      // Glowing corporate crown strip & vertical architectural fins on tall mid/front towers
      if (layer !== 'back' && i % 2 === 0 && bh > minH + (maxH - minH) * 0.35) {
        const crownBand = new THREE.Mesh(
          new THREE.BoxGeometry(bw * 0.78, 0.75, bd * 0.78),
          i % 4 === 0 ? crownGlowMatA : crownGlowMatB,
        );
        crownBand.position.y = mainH + crownH - 0.6;
        bGroup.add(crownBand);

        if (i % 3 === 0) {
          const finMat = i % 6 === 0 ? crownGlowMatB : crownGlowMatA;
          const finL = new THREE.Mesh(new THREE.BoxGeometry(0.28, mainH * 0.92, 0.35), finMat);
          finL.position.set(-bw * 0.46, mainH * 0.52, bd * 0.51);
          const finR = finL.clone();
          finR.position.x = bw * 0.46;
          bGroup.add(finL, finR);
        }
      }

      // Tall buildings get roof mechanical penthouse + spire mast + pulsing red aviation beacon
      if (bh > (minH + maxH) * 0.56) {
        const mech = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.36, 3.2, bd * 0.36), parapetMat);
        mech.position.y = bh + 1.6;
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 9.5, 6), spireMat);
        antenna.position.y = bh + 7.5;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), redBeaconMat);
        dot.position.y = bh + 12.3;
        bGroup.add(mech, antenna, dot);
      }

      // Vertical Tokyo / neon signage strips
      if (includeNeon && i % 2 === 0 && layer !== 'back') {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 14), neonMats[i % 2]);
        sign.position.set(bw * 0.52, mainH * 0.55, bd * 0.52);
        bGroup.add(sign);
      }

      parent.add(bGroup);
      towerPositions.push({ x: bx, y: 0.2, z: bz, w: bw, h: bh });
    }

    // Sky-bridges connecting occasional adjacent tall towers for rich modern city silhouettes
    if (layer === 'mid') {
      for (let i = 0; i < towerPositions.length - 1; i += 5) {
        const a = towerPositions[i];
        const b = towerPositions[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 10 && dist < 34) {
          const bridgeY = Math.min(a.h, b.h) * 0.58;
          const skyBridge = new THREE.Mesh(new THREE.BoxGeometry(dist, 1.8, 3.2), crownGlowMatB);
          skyBridge.position.set((a.x + b.x) * 0.5, bridgeY, (a.z + b.z) * 0.5);
          skyBridge.rotation.y = -Math.atan2(dz, dx);
          parent.add(skyBridge);
        }
      }
    }
  }

  /** Builds a 3-depth-layer metropolitan skyline (foreground waterfront → mid-rise core → distant silhouettes) */
  private addLayeredCitySkyline(
    parent: THREE.Group,
    xStart: number,
    xEnd: number,
    zBase: number,
    count: number,
    minH: number,
    maxH: number,
    seed: number,
    includeNeon = false,
  ): void {
    // 1. Foreground waterfront low-rise commercial blocks with warm shopfronts
    this.addArchitecturalSkyline(
      parent,
      xStart + 8,
      xEnd - 8,
      zBase + 22,
      Math.max(4, Math.floor(count * 0.55)),
      Math.max(10, minH * 0.42),
      Math.max(20, maxH * 0.34),
      seed + 0.9,
      includeNeon,
      'front',
    );
    // 2. Dense mid-rise urban core with crowns, fins & sky-bridges
    this.addArchitecturalSkyline(parent, xStart, xEnd, zBase, count, minH, maxH, seed, includeNeon, 'mid');
    // 3. Distant silhouetted supertall backdrop fading gently into night haze
    this.addArchitecturalSkyline(
      parent,
      xStart - 16,
      xEnd + 16,
      zBase - 34,
      Math.max(5, Math.floor(count * 0.72)),
      minH * 1.18,
      maxH * 1.28,
      seed + 4.1,
      false,
      'back',
    );
  }

  /** Waterfront festival props: food stalls, digital countdown screens, safety barricades & anchored flotilla boats */
  private buildCityProps(parent: THREE.Group, venueId: VenueId): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#2B3342', roughness: 0.45, metalness: 0.72 });
    const tentMatA = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.75 });
    const tentMatB = new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.75 });
    const tentMatC = new THREE.MeshStandardMaterial({ color: '#BE123C', roughness: 0.75 });
    const warmCounterMat = new THREE.MeshStandardMaterial({
      color: '#FFF4D8',
      emissive: '#FFBE6B',
      emissiveIntensity: 1.55,
    });
    const barricadeMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#D97706',
      emissiveIntensity: 0.32,
      roughness: 0.55,
    });
    const screenMat = new THREE.MeshStandardMaterial({
      map: this.festivalScreenTex,
      emissiveMap: this.festivalScreenTex,
      emissive: '#FFF4DE',
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });

    // 1. Detailed Multi-Part Concessionaire Row & Festival Food-Truck Market (Z = 20.5, cleanly clear of shop X: -13..+13)
    const concessionConfigs: Array<{
      x: number;
      isTruck: boolean;
      title: string;
      subtitle: string;
      accent: string;
      awningHex: string;
    }> = [
      { x: -74, isTruck: true, title: 'SMOKEHOUSE BBQ', subtitle: 'SKEWERS $6 · RIBS $12 · CORN $4', accent: '#F59E0B', awningHex: '#B45309' },
      { x: -62, isTruck: false, title: 'MIDNIGHT RAMEN', subtitle: 'TONKOTSU $11 · GYOZA $6 · TEA $3', accent: '#EF4444', awningHex: '#991B1B' },
      { x: -50, isTruck: true, title: 'HARBOR TACOS', subtitle: 'CARNE ASADA $8 · ELOTE $5 · SODA $3', accent: '#10B981', awningHex: '#047857' },
      { x: -38, isTruck: false, title: 'BAY COLD DRINKS', subtitle: 'LEMONADE $4 · BOBA $6 · WATER $2', accent: '#38BDF8', awningHex: '#0369A1' },
      { x: -26, isTruck: false, title: 'FESTIVAL SWEETS', subtitle: 'CHURROS $5 · CREPES $7 · COTTON $4', accent: '#F472B6', awningHex: '#9D174D' },
      { x: 26, isTruck: false, title: 'NIGHT YAKITORI', subtitle: 'CHICKEN $5 · WAGYU $11 · SODA $3', accent: '#F59E0B', awningHex: '#B45309' },
      { x: 38, isTruck: true, title: 'PIER BURGERS', subtitle: 'SMASH $9 · FRIES $4 · SHAKE $6', accent: '#FB7185', awningHex: '#BE123C' },
      { x: 50, isTruck: false, title: 'CITRUS BAR', subtitle: 'ICED TEA $4 · MANGO $5 · COOLER $6', accent: '#22D3EE', awningHex: '#0E7490' },
      { x: 62, isTruck: true, title: 'NOODLE EXPRESS', subtitle: 'PAD THAI $10 · ROLLS $5 · TEA $3', accent: '#FBBF24', awningHex: '#92400E' },
      { x: 74, isTruck: false, title: 'GELATO & WAFFLE', subtitle: 'CONES $5 · WAFFLE $7 · COFFEE $4', accent: '#C084FC', awningHex: '#6B21A8' },
    ];

    const poolMat = new THREE.MeshBasicMaterial({
      map: this.warmLightPoolTex,
      color: '#FFB45A',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const poolGeo = new THREE.PlaneGeometry(10.6, 10.6);
    poolGeo.rotateX(-Math.PI / 2);
    const stainlessMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.28, metalness: 0.85 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#262F3F', roughness: 0.42, metalness: 0.72 });
    const warmWoodTrimMat = new THREE.MeshStandardMaterial({ color: '#6F492C', roughness: 0.74, metalness: 0.06 });
    const shutterMat = new THREE.MeshStandardMaterial({ color: '#3E4858', roughness: 0.38, metalness: 0.78 });
    const gasTankMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.36, metalness: 0.68 });
    const condimentRedMat = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.52 });
    const condimentGoldMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.52 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#11161F', roughness: 0.92, metalness: 0.04 });
    const creamStripeMat = new THREE.MeshStandardMaterial({ color: '#F5EFE0', roughness: 0.82 });
    const crateWoodMat = new THREE.MeshStandardMaterial({ color: '#8C6239', roughness: 0.86 });
    const edisonBulbMat = new THREE.MeshStandardMaterial({
      color: '#FFF6D8',
      emissive: '#FFBE55',
      emissiveIntensity: 2.35,
      roughness: 0.2,
    });
    const darkInteriorMat = new THREE.MeshStandardMaterial({
      color: '#2A1F18',
      emissive: '#FFAC4A',
      emissiveIntensity: 0.48,
      roughness: 0.85,
    });
    const cordMat = new THREE.MeshBasicMaterial({ color: '#181E2B' });

    concessionConfigs.forEach((cfg, idx) => {
      const unit = new THREE.Group();
      unit.position.set(cfg.x, 1.6, 20.5);

      const menuTex = createConcessionMenuTexture(cfg.title, cfg.subtitle, cfg.accent);
      const menuMat = new THREE.MeshStandardMaterial({
        map: menuTex,
        emissiveMap: menuTex,
        emissive: '#FFE4AC',
        emissiveIntensity: 0.88,
        roughness: 0.3,
      });
      const awningColorMat = new THREE.MeshStandardMaterial({ color: cfg.awningHex, roughness: 0.78 });

      if (cfg.isTruck) {
        // Multi-part Festival Food Truck (chassis, cab, wheels, serving window, propped striped hatch, shutter housing, menu marquee)
        const body = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.35, 2.35), steelMat);
        body.position.set(0.3, 1.68, 0);
        const trimBand = new THREE.Mesh(new THREE.BoxGeometry(5.66, 0.24, 2.4), awningColorMat);
        trimBand.position.set(0.3, 0.96, 0);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.65, 2.2), awningColorMat);
        cab.position.set(-3.15, 1.32, 0);
        const windshield = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.72, 1.85),
          new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.15, metalness: 0.6 }),
        );
        windshield.position.set(-3.88, 1.64, 0);

        // 4 Rubber Wheels with metallic hubcaps
        const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
        wheelGeo.rotateX(Math.PI / 2);
        const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10);
        hubGeo.rotateX(Math.PI / 2);
        [
          [-2.9, -1.12],
          [-2.9, 1.12],
          [1.85, -1.12],
          [1.85, 1.12],
        ].forEach(([wx, wz]) => {
          const w = new THREE.Mesh(wheelGeo, tireMat);
          w.position.set(wx, 0.42, wz);
          const hub = new THREE.Mesh(hubGeo, stainlessMat);
          hub.position.set(wx, 0.42, wz);
          unit.add(w, hub);
        });

        // Glowing recessed serving interior + brushed steel/wood service ledge facing promenade (-Z)
        const recess = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.14, 0.22), darkInteriorMat);
        recess.position.set(0.55, 1.74, -1.12);
        const counterLedge = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.1, 0.62), stainlessMat);
        counterLedge.position.set(0.55, 1.16, -1.38);
        const counterFascia = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.08), warmWoodTrimMat);
        counterFascia.position.set(0.55, 1.04, -1.62);

        // Rolling shutter housing above serving window
        const shutterBox = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.26, 0.26), shutterMat);
        shutterBox.position.set(0.55, 2.38, -1.16);

        // Propped serving hatch awning + angled support struts + backlit menu marquee
        const hatch = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.08, 1.32), awningColorMat);
        hatch.position.set(0.55, 2.54, -1.7);
        hatch.rotation.x = 0.26;
        const valance = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.22, 0.06), creamStripeMat);
        valance.position.set(0.55, 2.32, -2.32);
        [-1.18, 2.28].forEach((sx) => {
          const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 6), stainlessMat);
          strut.position.set(sx, 1.98, -1.85);
          strut.rotation.x = -0.34;
          unit.add(strut);
        });
        const marquee = new THREE.Mesh(new THREE.BoxGeometry(4.45, 1.12, 0.16), menuMat);
        marquee.position.set(0.35, 3.44, -1.12);
        const roofVent = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 0.9), stainlessMat);
        roofVent.position.set(1.6, 3.02, 0.2);

        unit.add(body, trimBand, cab, windshield, recess, counterLedge, counterFascia, shutterBox, hatch, valance, marquee, roofVent);
      } else {
        // Layered Night-Market Concessionaire Booth (wood/steel counter, rolling shutter box, curved striped awning, scalloped valance, menu)
        const baseBooth = new THREE.Mesh(new THREE.BoxGeometry(4.64, 1.05, 2.2), darkSteelMat);
        baseBooth.position.set(0, 0.525, 0);
        const frontWoodClad = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.9, 0.08), warmWoodTrimMat);
        frontWoodClad.position.set(0, 0.52, -1.12);
        const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.92, 0.1, 0.84), stainlessMat);
        counterTop.position.set(0, 1.08, -1.08);
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.68, 0.18), darkInteriorMat);
        backWall.position.set(0, 1.34, 1.04);
        const sideWallL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 2.1), darkSteelMat);
        sideWallL.position.set(-2.24, 1.8, 0);
        const sideWallR = sideWallL.clone();
        sideWallR.position.x = 2.24;

        // Overhead rolling shutter housing
        const shutterHousing = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.28, 0.28), shutterMat);
        shutterHousing.position.set(0, 2.52, -0.96);

        // Structural corner steel posts with base plates
        [
          [-2.24, -1.04],
          [2.24, -1.04],
          [-2.24, 1.04],
          [2.24, 1.04],
        ].forEach(([px, pz]) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.88, 6), steelMat);
          post.position.set(px, 1.44, pz);
          const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.22), darkSteelMat);
          basePlate.position.set(px, 0.025, pz);
          unit.add(post, basePlate);
        });

        // Curved/pitched alternating striped canvas awning + front scalloped valance
        for (let s = 0; s < 8; s++) {
          const sx = -2.1 + s * 0.6;
          const stripeMat = s % 2 === 0 ? awningColorMat : creamStripeMat;
          const upper = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 1.65), stripeMat);
          upper.position.set(sx, 3.04, 0.26);
          upper.rotation.x = 0.14;
          const lower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 1.55), stripeMat);
          lower.position.set(sx, 2.74, -1.24);
          lower.rotation.x = 0.32;
          const dropTab = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.05), stripeMat);
          dropTab.position.set(sx, 2.38, -1.96);
          unit.add(upper, lower, dropTab);
        }

        // Backlit procedural CanvasTexture menu board mounted cleanly above counter
        const menuBoard = new THREE.Mesh(new THREE.BoxGeometry(3.85, 1.1, 0.14), menuMat);
        menuBoard.position.set(0, 2.48, -0.78);
        unit.add(baseBooth, frontWoodClad, counterTop, backWall, sideWallL, sideWallR, shutterHousing, menuBoard);
      }

      // Hanging Edison/festoon bulb strand draping gently beneath front awning lip
      const festoonPts: THREE.Vector3[] = [];
      for (let b = -1.9; b <= 1.92; b += 0.54) {
        const sag = Math.cos((b / 1.9) * Math.PI * 0.5) * 0.16;
        const by = 2.28 - sag;
        festoonPts.push(new THREE.Vector3(b, by + 0.08, -1.86));
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.062, 6, 5), edisonBulbMat);
        bulb.position.set(b, by, -1.86);
        unit.add(bulb);
      }
      if (festoonPts.length >= 2) {
        const cord = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(festoonPts), 12, 0.012, 4, false),
          cordMat,
        );
        unit.add(cord);
      }

      // Stacked wooden supply crates & tucked propane gas cylinder beside each stall
      const sideSign = idx % 2 === 0 ? -1 : 1;
      const sideX = sideSign * 2.98;
      const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.54, 0.62), crateWoodMat);
      crateA.position.set(sideX, 0.27, 0.45);
      const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.56), crateWoodMat);
      crateB.position.set(sideX + 0.04, 0.78, 0.42);
      crateB.rotation.y = 0.24;
      const gasTank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.74, 10), gasTankMat);
      gasTank.position.set(sideX, 0.37, -0.35);
      const gasCollar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 10), stainlessMat);
      gasCollar.rotation.x = Math.PI / 2;
      gasCollar.position.set(sideX, 0.76, -0.35);
      unit.add(crateA, crateB, gasTank, gasCollar);

      // Standing condiment counter facing the patron queue (-Z) on alternating stalls
      if (idx % 2 === 0) {
        const condX = -sideSign * 2.95;
        const condBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.46), darkSteelMat);
        condBase.position.set(condX, 0.46, -1.75);
        const condTop = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.54), warmWoodTrimMat);
        condTop.position.set(condX, 0.94, -1.75);
        const bottleA = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.18, 6), condimentRedMat);
        bottleA.position.set(condX - 0.18, 1.06, -1.75);
        const bottleB = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.18, 6), condimentGoldMat);
        bottleB.position.set(condX - 0.04, 1.06, -1.75);
        const napkins = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.16), stainlessMat);
        napkins.position.set(condX + 0.22, 1.05, -1.75);
        unit.add(condBase, condTop, bottleA, bottleB, napkins);
      }

      // Warm 2700K-3200K downward amber ground light pool onto the concrete promenade queue
      const groundPool = new THREE.Mesh(poolGeo, poolMat);
      groundPool.position.set(0, 0.04, -2.25);
      unit.add(groundPool);

      if (idx % 2 === 1) {
        const stallLight = new THREE.PointLight('#FFB45E', 18, 18, 1.75);
        stallLight.position.set(0, 2.35, -2.0);
        unit.add(stallLight);
      }

      parent.add(unit);
    });
    void tentMatA;
    void tentMatB;
    void tentMatC;
    void warmCounterMat;

    // 2. Dual Illuminated Digital Countdown / Festival Event Screens framing far flanks
    [-62, 62].forEach((sx) => {
      const kiosk = new THREE.Group();
      kiosk.position.set(sx, 1.6, 7.6);
      kiosk.rotation.y = sx < 0 ? 0.35 : -0.35;
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.8, 8), steelMat);
      postL.position.set(-2.6, 2.4, 0);
      const postR = postL.clone();
      postR.position.x = 2.6;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 0.35), steelMat);
      frame.position.y = 5.2;
      const screenF = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3.1), screenMat);
      screenF.position.set(0, 5.2, 0.2);
      const screenB = screenF.clone();
      screenB.position.z = -0.2;
      screenB.rotation.y = Math.PI;
      kiosk.add(postL, postR, frame, screenF, screenB);
      parent.add(kiosk);
    });

    // 2b. Illuminated Directional Wayfinding Totems along main plaza crossings
    const totemStripMat = new THREE.MeshStandardMaterial({
      color: '#FFECC2',
      emissive: '#FFBE64',
      emissiveIntensity: 1.65,
      roughness: 0.25,
    });
    [-44, -18, 18, 44].forEach((tx) => {
      const totem = new THREE.Group();
      totem.position.set(tx, 1.6, 13.8);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, 0.42), darkSteelMat);
      plinth.position.y = 0.13;
      const monolith = new THREE.Mesh(new THREE.BoxGeometry(0.66, 2.65, 0.18), darkSteelMat);
      monolith.position.y = 1.56;
      const lightEdgeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 0.2), totemStripMat);
      lightEdgeL.position.set(-0.34, 1.56, 0);
      const lightEdgeR = lightEdgeL.clone();
      lightEdgeR.position.x = 0.34;
      const capBand = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.22), totemStripMat);
      capBand.position.set(0, 2.74, 0);
      totem.add(plinth, monolith, lightEdgeL, lightEdgeR, capBand);
      parent.add(totem);
    });

    // 3. Waterfront Metal Crowd-Control Barricades along the seawall & launch-zone access gates
    const barricadeXs = [-66, -63, -60, -57, -54, -51, -24, -21, 21, 24, 51, 54, 57, 60, 63, 66];
    barricadeXs.forEach((bx) => {
      const bar = new THREE.Group();
      bar.position.set(bx, 1.6, 1.08);
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.09, 0.08), stainlessMat);
      railTop.position.y = 0.96;
      const railMid = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.08), barricadeMat);
      railMid.position.y = 0.68;
      for (let p = -0.9; p <= 0.92; p += 0.45) {
        const picket = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), stainlessMat);
        picket.position.set(p, 0.54, 0);
        bar.add(picket);
      }
      [-1.08, 1.08].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.98, 0.46), darkSteelMat);
        leg.position.set(lx, 0.49, 0);
        bar.add(leg);
      });
      bar.add(railTop, railMid);
      parent.add(bar);
    });

    // 4. Expanded Anchored Spectator Flotilla (22 yachts, ferries & cruisers safely outside launch barge exclusion zone)
    const hullMat = new THREE.MeshStandardMaterial({ color: '#1E2532', roughness: 0.48, metalness: 0.45 });
    const navyHullMat = new THREE.MeshStandardMaterial({ color: '#182438', roughness: 0.44, metalness: 0.5 });
    const whiteSuperMat = new THREE.MeshStandardMaterial({ color: '#EAE6DF', roughness: 0.42 });
    const cabinGlowMat = new THREE.MeshStandardMaterial({
      color: '#FFF6DC',
      emissive: '#FFBE68',
      emissiveIntensity: 1.95,
    });
    const mastGlowMat = new THREE.MeshStandardMaterial({
      color: '#FFFBEB',
      emissive: '#FDE68A',
      emissiveIntensity: 2.8,
    });
    const boatWaterGlowMat = new THREE.MeshBasicMaterial({
      map: this.warmLightPoolTex,
      color: '#FFC070',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const boatWaterGlowGeo = new THREE.PlaneGeometry(13.5, 6.2);
    boatWaterGlowGeo.rotateX(-Math.PI / 2);

    // [x, z, rotY, scale, isFerry] — strictly outside center launch barges (|X| >= 64 or Z <= -114)
    const flotillaSpecs: Array<[number, number, number, number, boolean]> = [
      // Left harbor spectator anchorage
      [-70, -40, 0.34, 0.92, false],
      [-86, -48, 0.22, 1.15, true],
      [-74, -76, -0.18, 0.88, false],
      [-104, -64, 0.28, 1.05, false],
      [-118, -88, 0.12, 1.24, true],
      [-92, -104, 0.36, 0.96, false],
      [-136, -54, 0.18, 1.12, false],
      [-152, -78, 0.08, 1.28, true],
      [-128, -118, 0.24, 0.94, false],
      [-166, -102, 0.15, 1.08, false],
      // Right harbor spectator anchorage
      [68, -42, -0.32, 0.9, false],
      [82, -52, -0.24, 1.18, true],
      [76, -78, 0.18, 0.92, false],
      [104, -78, -0.16, 1.22, true],
      [118, -56, -0.28, 0.98, false],
      [130, -42, -0.12, 0.94, false],
      [144, -72, -0.2, 1.16, false],
      [158, -96, -0.1, 1.26, true],
      [98, -108, -0.35, 0.88, false],
      [134, -114, -0.22, 1.02, false],
    ];
    if (venueId === 'manila_bay' || venueId === 'dubai_waterfront') {
      flotillaSpecs.push([-64, -118, 0.32, 1.12, true], [64, -116, -0.34, 1.14, true]);
    } else {
      flotillaSpecs.push([-184, -66, 0.14, 1.06, false], [182, -68, -0.16, 1.08, false]);
    }

    flotillaSpecs.forEach(([fx, fz, rotY, sc, isFerry], idx) => {
      const boat = new THREE.Group();
      boat.position.set(fx, 0.34, fz);
      boat.rotation.y = rotY;
      boat.scale.setScalar(sc);

      const bHullMat = idx % 2 === 0 ? hullMat : navyHullMat;
      const hullLen = isFerry ? 10.6 : 7.6;
      const hullW = isFerry ? 3.4 : 2.7;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(hullLen, 1.15, hullW), bHullMat);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(hullW * 0.54, isFerry ? 2.9 : 2.5, 4), bHullMat);
      bow.rotation.z = -Math.PI / 2;
      bow.rotation.x = Math.PI / 4;
      bow.position.set(hullLen * 0.5 + 1.1, 0.05, 0);

      const deck1 = new THREE.Mesh(new THREE.BoxGeometry(hullLen * 0.66, 1.15, hullW * 0.82), whiteSuperMat);
      deck1.position.set(-0.3, 1.08, 0);
      const win1 = new THREE.Mesh(new THREE.BoxGeometry(hullLen * 0.58, 0.44, hullW * 0.85), cabinGlowMat);
      win1.position.set(-0.3, 1.14, 0);
      boat.add(hull, bow, deck1, win1);

      if (isFerry) {
        const deck2 = new THREE.Mesh(new THREE.BoxGeometry(hullLen * 0.48, 0.95, hullW * 0.68), whiteSuperMat);
        deck2.position.set(-0.4, 2.08, 0);
        const win2 = new THREE.Mesh(new THREE.BoxGeometry(hullLen * 0.42, 0.36, hullW * 0.72), cabinGlowMat);
        win2.position.set(-0.4, 2.12, 0);
        boat.add(deck2, win2);
      }

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, isFerry ? 3.8 : 3.1, 6), steelMat);
      mast.position.set(0.6, isFerry ? 3.6 : 2.55, 0);
      const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mastGlowMat);
      mastLight.position.set(0.6, isFerry ? 5.55 : 4.15, 0);

      // Subtle glowing warm water reflection shimmer pad right below the vessel
      const waterGlow = new THREE.Mesh(boatWaterGlowGeo, boatWaterGlowMat);
      waterGlow.position.set(0, -0.26, 0);

      boat.add(mast, mastLight, waterGlow);
      parent.add(boat);
      this.anchoredBoats.push({ obj: boat, baseY: 0.34, phase: idx * 1.17 });
    });
  }

  /**
   * Warm Promenade Atmosphere & Gentle Shoreline Mist:
   * - Catenary festoon string-light garlands draping along the seawall & rear promenade
   * - Warm amber ground light pools beneath waterfront lamps
   * - Soft drifting shoreline mist ribbons catching colored overhead firework sky-bounce
   */
  private buildWarmPromenadeAndShorelineMist(parent: THREE.Group, _venueId: VenueId): void {
    const cableMat = new THREE.MeshBasicMaterial({ color: '#181E2B' });
    const festoonBulbMat = new THREE.MeshStandardMaterial({
      color: '#FFF4D4',
      emissive: '#FFBA5A',
      emissiveIntensity: 2.35,
      roughness: 0.25,
    });
    const lampPoolMat = new THREE.MeshBasicMaterial({
      map: this.warmLightPoolTex,
      color: '#FFBA66',
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lampPoolGeo = new THREE.PlaneGeometry(7.2, 7.2);
    lampPoolGeo.rotateX(-Math.PI / 2);

    // 1. Festoon string light catenaries along the seawall (Z = 1.4) & rear walkway (Z = 8.4)
    const bulbPositions: THREE.Vector3[] = [];
    const spanStep = 16;
    const zRows = [
      { z: 1.45, yEnd: 5.55, sag: 0.72, xMin: -128, xMax: 128 },
      { z: 8.45, yEnd: 5.25, sag: 0.62, xMin: -112, xMax: 112 },
    ];

    const poleMat = new THREE.MeshStandardMaterial({ color: '#1F2633', roughness: 0.42, metalness: 0.78 });
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 4.0, 6);

    for (const row of zRows) {
      for (let x0 = row.xMin; x0 < row.xMax; x0 += spanStep) {
        const x1 = x0 + spanStep;
        // Skip blocking the boutique front entrance on the rear row, instead raise it into an inviting overhead arch
        const overBoutique = row.z > 5 && Math.abs((x0 + x1) * 0.5) < 12;
        const yAnchor = overBoutique ? row.yEnd + 1.15 : row.yEnd;
        const sag = overBoutique ? 0.35 : row.sag;

        const pts: THREE.Vector3[] = [];
        const segs = 10;
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const px = THREE.MathUtils.lerp(x0, x1, u);
          const py = yAnchor - Math.sin(u * Math.PI) * sag;
          pts.push(new THREE.Vector3(px, py, row.z));
          if (s > 0 && s < segs) {
            bulbPositions.push(new THREE.Vector3(px, py - 0.12, row.z));
          }
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.018, 4, false), cableMat);
        parent.add(wire);

        // Support poles along the outer flanks & rear festoon row
        if (row.z > 5 || Math.abs(x0) > 58) {
          const pole = new THREE.Mesh(poleGeo, poleMat);
          pole.position.set(x0, 1.6 + 2.0, row.z);
          parent.add(pole);
        }
      }
    }

    if (bulbPositions.length > 0) {
      const bulbInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.075, 6, 5),
        festoonBulbMat,
        bulbPositions.length,
      );
      const dummy = new THREE.Object3D();
      for (let i = 0; i < bulbPositions.length; i++) {
        dummy.position.copy(bulbPositions[i]);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        bulbInst.setMatrixAt(i, dummy.matrix);
      }
      bulbInst.instanceMatrix.needsUpdate = true;
      bulbInst.computeBoundingSphere();
      parent.add(bulbInst);
    }

    // 2. Warm amber ground pools along waterfront light standards
    const lampXs: number[] = [];
    for (let lx = -120; lx <= 120; lx += 16) {
      lampXs.push(lx);
    }
    const poolInst = new THREE.InstancedMesh(lampPoolGeo, lampPoolMat, lampXs.length);
    const dummy = new THREE.Object3D();
    lampXs.forEach((lx, i) => {
      dummy.position.set(lx, 1.635, 2.2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poolInst.setMatrixAt(i, dummy.matrix);
    });
    poolInst.instanceMatrix.needsUpdate = true;
    poolInst.computeBoundingSphere();
    parent.add(poolInst);

    // 3. Gentle drifting shoreline mist ribbons hovering low over the water-seawall edge
    const mistMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const uvCoord = uv();
    const wp = positionWorld;
    const edgeFadeX = smoothstep(float(0.0), float(0.24), uvCoord.x).mul(
      smoothstep(float(1.0), float(0.76), uvCoord.x),
    );
    const edgeFadeY = smoothstep(float(0.0), float(0.32), uvCoord.y).mul(
      smoothstep(float(1.0), float(0.18), uvCoord.y),
    );
    const wispA = sin(wp.x.mul(0.036).add(this.uTime.mul(0.22)).add(wp.z.mul(0.05))).mul(0.5).add(0.5);
    const wispB = cos(wp.x.mul(0.072).sub(this.uTime.mul(0.16)).add(uvCoord.y.mul(2.4))).mul(0.5).add(0.5);
    const mistAlpha = edgeFadeX
      .mul(edgeFadeY)
      .mul(wispA.mul(0.65).add(wispB.mul(0.35)))
      .mul(0.11);
    const baseMistCol = vec3(0.36, 0.47, 0.65);
    mistMat.colorNode = baseMistCol.add(this.uSkyBounceColor.mul(this.uSkyBounceIntensity).mul(0.55));
    mistMat.opacityNode = mistAlpha;

    const mistSpecs: Array<[number, number, number, number, number]> = [
      [0, 1.55, -5.5, 290, 3.6],
      [-45, 1.9, -15.0, 260, 4.4],
      [52, 2.0, -24.0, 270, 4.6],
    ];
    mistSpecs.forEach(([mx, my, mz, mw, mh]) => {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), mistMat);
      plane.position.set(mx, my, mz);
      parent.add(plane);
    });
  }

  /**
   * Massive Single-Draw Instanced Crowd (~4,600 spectators) + Live Reactive Smartphone/Lightstick Sea (~2,100)
   * Packed along the waterfront promenade, seawall railing, flank aprons, plazas, and iconic venue decks.
   */
  private buildReactiveWaterfrontCrowd(parent: THREE.Group, venueId: VenueId): void {
    let seed =
      venueId === 'manila_bay'
        ? 1013
        : venueId === 'sydney_harbour'
          ? 2027
          : venueId === 'tokyo_sumidagawa'
            ? 3041
            : venueId === 'dubai_waterfront'
              ? 4057
              : 5077;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    interface CrowdSpot {
      x: number;
      y: number;
      z: number;
      rotY: number;
      scaleH: number;
      scaleW: number;
      hasPhone: boolean;
    }

    const spots: CrowdSpot[] = [];
    const pushSpot = (
      x: number,
      y: number,
      z: number,
      baseFacing = Math.PI,
      phoneChance = 0.44,
    ) => {
      // Realistic human heights (1.55m - 1.88m normalized against 1.72m base geometry)
      const scaleH = 0.90 + rand() * 0.19;
      // Distinct shoulder width variation independent of height
      const scaleW = 0.86 + rand() * 0.28;
      spots.push({
        x,
        y,
        z,
        rotY: baseFacing + (rand() - 0.5) * 0.52,
        scaleH,
        scaleW,
        hasPhone: rand() < phoneChance,
      });
    };

    // Strict walkable-zone validator for main promenade (ZERO water clipping, ZERO shop/stall/road overlap!)
    const isValidMainPromenadeSpot = (x: number, z: number): boolean => {
      // Strictly behind seawall railing (Z >= 1.45) and strictly before waterfront boulevard curb (Z <= 36.2)
      if (z < 1.45 || z > 36.2) return false;
      // Exclude shop footprint + immediate porch + rear storage bay
      if (Math.abs(x) < 13.6 && z >= 9.6 && z <= 28.4) return false;
      // Exclude concessionaire food-truck & market stall footprints (Z = 20.5, X = ±26..±74)
      if (z >= 17.8 && z <= 23.4 && Math.abs(x) >= 21.5 && Math.abs(x) <= 79.5) return false;
      // Exclude dual festival digital screen kiosks (X = ±62, Z = 7.6)
      if (Math.abs(Math.abs(x) - 62) < 4.4 && Math.abs(z - 7.6) < 2.0) return false;
      // Leave open breathing walkway aisles so crowd clusters organically instead of forming a grid
      if (Math.abs(x) < 2.2 && z > 2.2 && z < 11.2) return false;
      if (Math.abs(Math.abs(x) - 18) < 1.6 && z > 4.2 && z < 15.0) return false;
      if (Math.abs(Math.abs(x) - 44) < 1.6 && z > 4.2 && z < 15.0) return false;
      return true;
    };

    // 1. Organic Couples & Small Groups leaning along the seawall railing (X: -134..+134)
    for (let x = -132; x <= 132; x += 2.6) {
      if (rand() < 0.14) continue; // Breathing gaps along rail
      const groupSize = 2 + Math.floor(rand() * 3); // Couples (2) to small families/friends (4)
      const gCenterX = x + (rand() - 0.5) * 0.9;
      for (let m = 0; m < groupSize; m++) {
        const px = gCenterX + (m - (groupSize - 1) * 0.5) * (0.58 + rand() * 0.18);
        const pz = 1.58 + rand() * 0.62 + (m >= 2 ? 0.68 : 0);
        if (!isValidMainPromenadeSpot(px, pz)) continue;
        // Couples gently angle slightly inward toward one another while facing the bay
        const angleBias = groupSize === 2 ? (m === 0 ? -0.18 : 0.18) : (rand() - 0.5) * 0.3;
        pushSpot(px, 1.6, pz, Math.PI + angleBias, 0.52);
      }
    }

    // Secondary standing clusters behind the seawall with clear open walkway breathing pockets
    for (let cx = -126; cx <= 126; cx += 4.2) {
      if (rand() < 0.24) continue;
      const gSize = 2 + Math.floor(rand() * 4);
      const cz = 3.2 + rand() * 3.1;
      for (let m = 0; m < gSize; m++) {
        const px = cx + (rand() - 0.5) * 1.9;
        const pz = cz + (rand() - 0.5) * 1.3;
        if (!isValidMainPromenadeSpot(px, pz)) continue;
        pushSpot(px, 1.6, pz, Math.PI, 0.42);
      }
    }

    // 2. Staggered Patron Queues lined up facing each lit concessionaire window (+Z)
    const stallQueueXs = [-74, -62, -50, -38, -26, 26, 38, 50, 62, 74];
    for (const sx of stallQueueXs) {
      const queueLen = 7 + Math.floor(rand() * 6);
      for (let q = 0; q < queueLen; q++) {
        const laneOffset = q < 3 ? (q - 1) * 0.72 : Math.sin(q * 0.85) * 0.42;
        const px = sx + laneOffset + (rand() - 0.5) * 0.22;
        const pz = 17.5 - Math.floor(q * 0.85) * 0.78 - (rand() * 0.22);
        if (!isValidMainPromenadeSpot(px, pz)) continue;
        // Patrons face the glowing stall window (+Z, rotY ≈ 0)
        pushSpot(px, 1.6, pz, (rand() - 0.5) * 0.34, 0.16);
      }
    }

    // 3. Organic Mid & Rear Promenade mingling clusters (Z: 7.4..35.6, clear walkway pockets)
    for (let g = 0; g < 210; g++) {
      const cx = (rand() - 0.5) * 260;
      const cz = 7.6 + rand() * 27.2;
      const members = 2 + Math.floor(rand() * 4);
      for (let m = 0; m < members; m++) {
        const ang = rand() * Math.PI * 2;
        const rad = 0.45 + rand() * 1.15;
        const px = cx + Math.cos(ang) * rad;
        const pz = cz + Math.sin(ang) * rad;
        if (!isValidMainPromenadeSpot(px, pz)) continue;
        pushSpot(px, 1.6, pz, Math.PI + (rand() - 0.5) * 0.9, 0.35);
      }
    }

    // 4. Outer waterfront flank promenades extending cleanly along landward edges (X: ±142..±275, Z: 2.2..20.5)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 400; i++) {
        const x = side * (142 + rand() * 130);
        const z = 2.4 + Math.pow(rand(), 1.35) * 18.0;
        pushSpot(x, 1.48, z, Math.PI, 0.4);
      }
    }

    // 5. Venue-specific piers, viewing decks, terraces & bridge pedestrian walkways
    if (venueId === 'sydney_harbour') {
      // Sydney Opera House podium forecourt
      for (let i = 0; i < 280; i++) {
        const x = 68 + rand() * 52;
        const z = -108 + rand() * 28;
        pushSpot(x, 4.55, z, -0.35, 0.52);
      }
      // Harbour Bridge pedestrian walkway spectators
      for (let i = 0; i < 140; i++) {
        const x = -115 + rand() * 230;
        pushSpot(x, 25.0, -118.2 + (rand() - 0.5) * 0.7, 0, 0.58);
      }
    } else if (venueId === 'manila_bay') {
      // Manila Bay Ferris Wheel waterfront pier terrace
      for (let i = 0; i < 260; i++) {
        const x = 66 + rand() * 32;
        const z = -150 + rand() * 16;
        pushSpot(x, 3.75, z, -0.25, 0.52);
      }
    } else if (venueId === 'dubai_waterfront') {
      // Palm Lagoon viewing islands flanking the fountain bay
      for (const ix of [-74, 74]) {
        for (let i = 0; i < 140; i++) {
          const ang = rand() * Math.PI * 2;
          const r = 4 + rand() * 14.0;
          pushSpot(ix + Math.cos(ang) * r, 1.5, -124 + Math.sin(ang) * r, ix < 0 ? 0.55 : -0.55, 0.52);
        }
      }
    } else if (venueId === 'montreal_old_port') {
      // Clock Tower Pier, St. Lawrence Island terrace & Jacques-Cartier Bridge sidewalk
      for (let i = 0; i < 150; i++) {
        pushSpot(71 + rand() * 22, 3.5, -116 + rand() * 24, -0.4, 0.48);
      }
      for (let i = 0; i < 140; i++) {
        pushSpot(-66 + rand() * 36, 3.6, -168 + rand() * 18, 0.35, 0.48);
      }
      for (let i = 0; i < 110; i++) {
        pushSpot(-120 + rand() * 240, 25.0, -176.8 + (rand() - 0.5) * 0.6, 0, 0.55);
      }
    } else if (venueId === 'tokyo_sumidagawa') {
      // Hanabi riverbank upper viewing rows & Sumida bridge pedestrian walkway
      for (let i = 0; i < 240; i++) {
        const x = (rand() - 0.5) * 240;
        const z = 26.0 + rand() * 9.0;
        if (!isValidMainPromenadeSpot(x, z)) continue;
        pushSpot(x, 1.6, z, Math.PI, 0.5);
      }
      for (let i = 0; i < 120; i++) {
        pushSpot(-105 + rand() * 210, 12.9, -121.6 + (rand() - 0.5) * 0.5, 0, 0.58);
      }
    }

    // Keep total cohesive crowd right inside the crisp 3,500–4,600 single-draw target
    if (spots.length > 4400) {
      spots.length = 4400;
    }

    if (spots.length === 0) return;

    // Single-draw InstancedMesh for all spectators using pure TSL sway/cheer + sky-bounce catch
    const bodyGeo = createSpectatorSilhouetteGeometry();
    const crowdMat = new THREE.MeshStandardNodeMaterial({
      roughness: 0.86,
      metalness: 0.04,
    });

    const pIdx = float(instanceIndex);
    const pHashA = fract(sin(pIdx.mul(12.9898).add(78.233)).mul(43758.5453));
    const pHashB = fract(sin(pIdx.mul(39.346).add(11.135)).mul(24634.6345));
    const heightFrac = smoothstep(float(0.0), float(1.72), positionLocal.y);
    const headFrac = smoothstep(float(1.42), float(1.72), positionLocal.y);
    const shoulderFrac = smoothstep(float(0.88), float(1.42), positionLocal.y);

    // Gentle asynchronous weight shift / body sway
    const sway = sin(this.uTime.mul(float(1.05).add(pHashA.mul(1.05))).add(pHashB.mul(6.283)))
      .mul(0.032)
      .mul(heightFrac);
    // Subtle shoulder shift orthogonal to sway
    const shoulderShiftZ = cos(this.uTime.mul(float(0.82).add(pHashB.mul(0.9))).add(pHashA.mul(6.283)))
      .mul(0.018)
      .mul(shoulderFrac);
    // Subtle head tilt back toward the sky watching high-altitude breaks
    const skyTiltZ = headFrac.mul(float(0.038).add(this.uBurstReaction.mul(0.048)));
    const beatBob = sin(this.uTime.mul(4.0).add(pHashA.mul(6.283)))
      .mul(0.5)
      .add(0.5)
      .mul(this.uMusicLow)
      .mul(0.042)
      .mul(heightFrac);
    const cheerChance = step(float(0.28), pHashA);
    const cheerHop = abs(sin(this.uTime.mul(6.4).add(pHashB.mul(12.56))))
      .mul(this.uBurstReaction)
      .mul(cheerChance)
      .mul(0.11);

    crowdMat.positionNode = vec3(
      positionLocal.x.add(sway),
      positionLocal.y.add(beatBob).add(cheerHop),
      positionLocal.z.add(shoulderShiftZ).add(skyTiltZ),
    );

    // Subtle colored overhead burst sky-bounce illuminating spectators' heads & shoulders
    const shoulderCatch = smoothstep(float(0.68), float(1.72), positionLocal.y);
    const warmSeawallFill = vec3(0.048, 0.034, 0.018).mul(heightFrac);
    crowdMat.emissiveNode = this.uSkyBounceColor
      .mul(this.uSkyBounceIntensity)
      .mul(shoulderCatch)
      .mul(0.40)
      .add(warmSeawallFill);

    const crowdInst = new THREE.InstancedMesh(bodyGeo, crowdMat, spots.length);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const clothingPalette = [
      '#1E293B',
      '#273449',
      '#334155',
      '#3F2E3E',
      '#2B3A3B',
      '#47392E',
      '#1F2D42',
      '#4B2C35',
      '#2F3646',
      '#52473B',
      '#233245',
      '#3B4659',
      '#5C3D34',
      '#2D424E',
    ];

    const phoneSpots: CrowdSpot[] = [];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scaleW, s.scaleH, s.scaleW);
      dummy.updateMatrix();
      crowdInst.setMatrixAt(i, dummy.matrix);
      tmpCol.set(clothingPalette[Math.floor(rand() * clothingPalette.length)]);
      tmpCol.offsetHSL((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.06);
      crowdInst.setColorAt(i, tmpCol);
      if (s.hasPhone) phoneSpots.push(s);
    }
    crowdInst.instanceMatrix.needsUpdate = true;
    if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
    crowdInst.computeBoundingSphere();
    parent.add(crowdInst);

    // Single-draw InstancedMesh for tiny glowing smartphone screens & cheering lightsticks
    if (phoneSpots.length > 0) {
      const phoneGeo = new THREE.PlaneGeometry(0.115, 0.18);
      const phoneMat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.18,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });

      const idxF = float(instanceIndex);
      const h1 = fract(sin(idxF.mul(17.13).add(31.7)).mul(43758.5453));
      const h2 = fract(sin(idxF.mul(63.71).add(91.3)).mul(19341.231));

      // Quiet baseline: ~24% gently pulse; after big bursts (uBurstReaction -> 1): dense lifting & flickering cheers!
      const quietShimmer = sin(this.uTime.mul(float(1.6).add(h1.mul(2.4))).add(h2.mul(6.283)))
        .mul(0.5)
        .add(0.5);
      const quietOn = step(float(0.74), h1).mul(quietShimmer.mul(0.55).add(0.25));
      const reactGate = smoothstep(float(0.08), float(0.85), this.uBurstReaction.add(h1.mul(0.45)).sub(0.35));
      const reactFlicker = sin(this.uTime.mul(float(9.0).add(h2.mul(10.0))).add(h1.mul(18.0)))
        .mul(0.32)
        .add(0.68);
      const activeGlow = max(quietOn, reactGate.mul(reactFlicker).mul(float(0.85).add(this.uBurstReaction.mul(1.25))));

      // Lift hands upward and wave gently when cheering big breaks
      const liftY = this.uBurstReaction.mul(float(0.24).add(h2.mul(0.22))).mul(reactGate);
      const waveX = sin(this.uTime.mul(float(4.5).add(h1.mul(3.0))).add(h2.mul(6.283)))
        .mul(0.08)
        .mul(this.uBurstReaction);

      phoneMat.positionNode = vec3(
        positionLocal.x.add(waveX),
        positionLocal.y.add(liftY),
        positionLocal.z,
      );

      // Mix crisp smartphone screen glow with subtle warm/cyan concert lightstick accents
      const phoneTint = mix(
        mix(color('#DCEEFF'), color('#FFF4DA'), step(float(0.48), h2)),
        mix(color('#FFD07A'), color('#7CE0FF'), step(float(0.5), h1)),
        step(float(0.72), h2),
      );
      phoneMat.colorNode = phoneTint.mul(0.25);
      phoneMat.emissiveNode = phoneTint.mul(activeGlow).mul(1.72);

      const phoneInst = new THREE.InstancedMesh(phoneGeo, phoneMat, phoneSpots.length);
      for (let i = 0; i < phoneSpots.length; i++) {
        const s = phoneSpots[i];
        const handSide = (i % 2 === 0 ? 1 : -1) * 0.14;
        dummy.position.set(
          s.x + Math.cos(s.rotY) * handSide,
          s.y + 1.48 * s.scaleH,
          s.z - 0.18 + Math.sin(s.rotY) * handSide,
        );
        dummy.rotation.set(-0.22, s.rotY + Math.PI, (rand() - 0.5) * 0.18);
        dummy.scale.setScalar(0.85 + rand() * 0.35);
        dummy.updateMatrix();
        phoneInst.setMatrixAt(i, dummy.matrix);
      }
      phoneInst.instanceMatrix.needsUpdate = true;
      phoneInst.computeBoundingSphere();
      parent.add(phoneInst);
    }
  }

  private addBaywalkPalms(parent: THREE.Group, xs: number[]): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#463526', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#1E4229',
      emissive: '#3B2814',
      emissiveIntensity: 0.28,
      roughness: 0.76,
    });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#313640', roughness: 0.82 });
    const uplightMat = new THREE.MeshStandardMaterial({
      color: '#FFF3D1',
      emissive: '#FFB95C',
      emissiveIntensity: 2.0,
    });

    const expandedXs = [...xs, -92, -74, -56, 56, 74, 92];
    expandedXs.forEach((px, idx) => {
      const palm = new THREE.Group();
      palm.position.set(px, 1.6, 8.8);
      const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.55, 10), planterMat);
      planter.position.y = 0.27;
      const uplightRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 6, 14), uplightMat);
      uplightRing.rotation.x = Math.PI / 2;
      uplightRing.position.y = 0.56;
      palm.add(planter, uplightRing);

      // Curved multi-segment palm trunk
      const segCount = 5;
      const leanDir = idx % 2 === 0 ? 1 : -1;
      let cy = 0.5;
      let cx = 0;
      for (let s = 0; s < segCount; s++) {
        const segH = 1.35;
        const radBot = 0.26 - s * 0.025;
        const radTop = 0.23 - s * 0.025;
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(radTop, radBot, segH, 8), trunkMat);
        seg.position.set(cx, cy + segH * 0.5, 0);
        seg.rotation.z = leanDir * (0.04 + s * 0.032);
        palm.add(seg);
        cy += segH * 0.96;
        cx -= leanDir * (0.06 + s * 0.04);
      }

      // Arching feathery palm crown fronds
      for (let f = 0; f < 9; f++) {
        const a = (f / 9) * Math.PI * 2;
        const frondGroup = new THREE.Group();
        frondGroup.position.set(cx, cy, 0);
        frondGroup.rotation.y = a;
        const inner = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.07, 0.55), leafMat);
        inner.position.set(0.9, 0.22, 0);
        inner.rotation.z = 0.22;
        const outer = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.36), leafMat);
        outer.position.set(2.35, -0.05, 0);
        outer.rotation.z = -0.45;
        frondGroup.add(inner, outer);
        palm.add(frondGroup);
      }
      parent.add(palm);
    });
  }

  private addStreetTrees(parent: THREE.Group, xs: number[]): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#3E2F23', roughness: 0.88 });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#1F3A2B',
      emissive: '#3D2A14',
      emissiveIntensity: 0.26,
      roughness: 0.82,
    });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#2B303A', roughness: 0.8 });
    const uplightMat = new THREE.MeshStandardMaterial({
      color: '#FFF3D1',
      emissive: '#FFB95C',
      emissiveIntensity: 1.9,
    });

    const expandedXs = [...xs, -92, -74, -56, 56, 74, 92];
    expandedXs.forEach((px, idx) => {
      const tree = new THREE.Group();
      tree.position.set(px, 1.6, 8.6);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 1.7), planterMat);
      bed.position.y = 0.21;
      const uplightRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.038, 6, 14), uplightMat);
      uplightRing.rotation.x = Math.PI / 2;
      uplightRing.position.y = 0.44;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 3.0, 8), trunkMat);
      trunk.position.y = 1.7;
      tree.add(bed, uplightRing, trunk);

      // Multi-lobe organic textured canopy
      const lobes: Array<[number, number, number, number]> = [
        [0, 3.6, 0, 1.45],
        [-0.75, 3.2, 0.45, 1.05],
        [0.75, 3.3, -0.35, 1.1],
        [0.15, 4.2, 0.25, 0.95],
      ];
      lobes.forEach(([lx, ly, lz, r]) => {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r * (0.92 + (idx % 3) * 0.06), 1), canopyMat);
        puff.position.set(lx, ly, lz);
        tree.add(puff);
      });
      parent.add(tree);
    });
  }

  private buildCityLandmarks(parent: THREE.Group, venueId: VenueId): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#222D3D', roughness: 0.44, metalness: 0.8 });
    const graniteMat = new THREE.MeshStandardMaterial({ color: '#353A44', roughness: 0.82, metalness: 0.12 });

    if (venueId === 'manila_bay') {
      // =========================================================================
      // AUTHENTIC SM MALL OF ASIA (MOA) SEASIDE BOULEVARD, PASAY — PIPC LAYOUT
      // Keeps center Manila Bay sky (X: -165..+165, Z < -60) 100% open & clean
      // for hero bursts, W/V/Z comet slices, drone icons, and water reflections.
      // =========================================================================
      const mallConcreteMat = new THREE.MeshStandardMaterial({ color: '#262E3E', roughness: 0.68, metalness: 0.16 });
      const mallTrimMat = new THREE.MeshStandardMaterial({ color: '#39455B', roughness: 0.45, metalness: 0.55 });
      const mallGlassMat = new THREE.MeshStandardMaterial({
        color: '#88C8F8',
        emissive: '#38BDF8',
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.62,
      });
      const canopyWarmMat = new THREE.MeshStandardMaterial({
        color: '#FFF5DF',
        emissive: '#FFB347',
        emissiveIntensity: 1.45,
        roughness: 0.28,
      });
      const festoonBulbMat = new THREE.MeshStandardMaterial({
        color: '#FFF8E7',
        emissive: '#FFBE64',
        emissiveIntensity: 2.3,
      });
      const glassBarrierMat = new THREE.MeshStandardMaterial({
        color: '#93C5FD',
        transparent: true,
        opacity: 0.28,
        roughness: 0.12,
        metalness: 0.5,
      });

      // 1. Curved SM by the BAY Breakwater Promenade Wings (left & right sweeping bayfront curves)
      const curvedWingMat = new THREE.MeshStandardMaterial({ color: '#232833', roughness: 0.84, metalness: 0.08 });
      const copingMat = new THREE.MeshStandardMaterial({ color: '#303746', roughness: 0.78, metalness: 0.12 });
      [-1, 1].forEach((side) => {
        const wingSegs = 6;
        for (let i = 0; i < wingSegs; i++) {
          const t0 = i / wingSegs;
          const t1 = (i + 1) / wingSegs;
          const tm = (t0 + t1) * 0.5;
          const x = side * (96 + tm * 48);
          const z = 4 - tm * tm * 58;
          const yaw = side * (0.28 + tm * 0.52);

          const deckSeg = new THREE.Mesh(new THREE.BoxGeometry(16.5, 2.2, 18), curvedWingMat);
          deckSeg.position.set(x, 0.52, z);
          deckSeg.rotation.y = yaw;
          parent.add(deckSeg);

          const copingSeg = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.28, 0.7), copingMat);
          copingSeg.position.set(x - side * Math.sin(yaw) * 8.4, 1.72, z - Math.cos(yaw) * 8.4);
          copingSeg.rotation.y = yaw;
          parent.add(copingSeg);

          // Steel/glass bayfront railing & warm festoon lamp posts along the curved seawall
          const glassRail = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.88, 0.08), glassBarrierMat);
          glassRail.position.set(x - side * Math.sin(yaw) * 8.1, 2.28, z - Math.cos(yaw) * 8.1);
          glassRail.rotation.y = yaw;
          const topBar = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.07, 0.1), steelMat);
          topBar.position.set(x - side * Math.sin(yaw) * 8.1, 2.74, z - Math.cos(yaw) * 8.1);
          topBar.rotation.y = yaw;
          parent.add(glassRail, topBar);

          if (i % 2 === 0) {
            const poleX = x - side * Math.sin(yaw) * 6.8;
            const poleZ = z - Math.cos(yaw) * 6.8;
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.8, 8), steelMat);
            pole.position.set(poleX, 4.0, poleZ);
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), festoonBulbMat);
            lamp.position.set(poleX, 6.45, poleZ);
            parent.add(pole, lamp);
          }
        }
      });

      // Warm festoon light strings draped along Seaside Boulevard main promenade edge
      const festoonCordMat = new THREE.MeshStandardMaterial({ color: '#171C26', roughness: 0.85 });
      const festoonPosts = [-72, -56, -40, -24, 24, 40, 56, 72];
      for (let i = 0; i < festoonPosts.length - 1; i++) {
        const xA = festoonPosts[i];
        const xB = festoonPosts[i + 1];
        if (Math.abs(xB - xA) > 20) continue; // Keep center VIP sightline open
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 6; s++) {
          const u = s / 6;
          const px = xA + (xB - xA) * u;
          const sag = Math.sin(u * Math.PI) * 0.65;
          const py = 5.35 - sag;
          pts.push(new THREE.Vector3(px, py, 2.15));
          if (s > 0 && s < 6) {
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), festoonBulbMat);
            bulb.position.set(px, py - 0.12, 2.15);
            parent.add(bulb);
          }
        }
        const cord = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.025, 4, false),
          festoonCordMat,
        );
        parent.add(cord);
      }

      // 2. PIPC Terraced VIP Seated Zone at Center Promenade (X: -24..+24, Z: 4.4..9.4, low height < 2.6m)
      const vipGroup = new THREE.Group();
      const vipDeckMat = new THREE.MeshStandardMaterial({ color: '#1A202D', roughness: 0.72, metalness: 0.25 });
      const vipSeatMat = new THREE.MeshStandardMaterial({ color: '#1E3A5F', roughness: 0.62, metalness: 0.15 });
      const vipStepLedMat = new THREE.MeshStandardMaterial({
        color: '#FFF4D6',
        emissive: '#F59E0B',
        emissiveIntensity: 1.5,
      });

      const seatGeo = new THREE.BoxGeometry(0.56, 0.42, 0.44);
      const seatRows = 4;
      const seatsPerSide = 22;
      const vipSeatsInst = new THREE.InstancedMesh(seatGeo, vipSeatMat, seatRows * seatsPerSide * 2);
      const seatDummy = new THREE.Object3D();
      let sIdx = 0;

      for (let r = 0; r < seatRows; r++) {
        const riserH = 0.24 + r * 0.22;
        const riserZ = 5.15 + r * 1.05;
        // Left & right VIP seating blocks separated by a central walkway aisle
        [-12.8, 12.8].forEach((blockX) => {
          const riser = new THREE.Mesh(new THREE.BoxGeometry(20.5, riserH, 0.96), vipDeckMat);
          riser.position.set(blockX, 1.6 + riserH * 0.5, riserZ);
          vipGroup.add(riser);

          const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.04, 0.05), vipStepLedMat);
          ledStrip.position.set(blockX, 1.6 + riserH - 0.03, riserZ - 0.49);
          vipGroup.add(ledStrip);

          for (let c = 0; c < seatsPerSide; c++) {
            const sx = blockX - 9.6 + c * 0.91;
            seatDummy.position.set(sx, 1.6 + riserH + 0.22, riserZ + 0.08);
            seatDummy.rotation.set(0, 0, 0);
            seatDummy.scale.setScalar(1);
            seatDummy.updateMatrix();
            vipSeatsInst.setMatrixAt(sIdx++, seatDummy.matrix);
          }
        });
      }
      vipSeatsInst.instanceMatrix.needsUpdate = true;
      vipSeatsInst.computeBoundingSphere();
      vipGroup.add(vipSeatsInst);

      // Sleek front glass VIP enclosure barrier & low side hospitality podiums
      [-12.8, 12.8].forEach((bx) => {
        const barrier = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.72, 0.07), glassBarrierMat);
        barrier.position.set(bx, 1.98, 4.45);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.06, 0.09), steelMat);
        cap.position.set(bx, 2.36, 4.45);
        vipGroup.add(barrier, cap);
      });
      parent.add(vipGroup);

      // 3. SM MOA Eye (Giant Ferris Wheel) on the Right SM by the BAY Waterfront Pier Edge
      // Positioned cleanly along the right waterfront curve (X: +106, Z: -52) & scaled to ~45m max height
      // so every 90m–160m hero firework shell bursts cleanly high above it.
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(106, 0, -52);
      wheelGroup.rotation.y = -0.34; // Angled slightly toward Seaside Boulevard & bayfront camera

      const trussSteel = new THREE.MeshStandardMaterial({ color: '#263042', roughness: 0.4, metalness: 0.8 });
      const rimGlowMat = new THREE.MeshStandardMaterial({
        color: '#FFF4DE',
        emissive: '#FF9E44',
        emissiveIntensity: 1.75,
      });
      const spokeGlowMat = new THREE.MeshStandardMaterial({
        color: '#A5E3FF',
        emissive: '#38BDF8',
        emissiveIntensity: 1.6,
      });
      this.wheelRimGlowMat = rimGlowMat;
      this.wheelSpokeGlowMat = spokeGlowMat;
      const gondolaGlowMat = new THREE.MeshStandardMaterial({
        color: '#FFF7E6',
        emissive: '#FBBF24',
        emissiveIntensity: 1.45,
      });

      const wheelRadius = 19.5;
      const hubHeight = 25.5;

      // Reclaimed granite pier & SM by the BAY amusement deck beneath MOA Eye
      const pier = new THREE.Mesh(new THREE.BoxGeometry(34, 3.6, 22), graniteMat);
      pier.position.set(0, 1.2, 0);
      wheelGroup.add(pier);

      // Braced dual A-frame steel legs supporting the wheel axle
      [-1, 1].forEach((side) => {
        [-2.8, 2.8].forEach((zOff) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.78, 28, 8), trussSteel);
          leg.position.set(side * 8.2, 14.2, zOff);
          leg.rotation.z = side * 0.29;
          wheelGroup.add(leg);
        });
      });

      const spinner = new THREE.Group();
      spinner.position.set(0, hubHeight, 0);

      // Dual illuminated outer rims + structural inner tension rings + glowing hub
      const outerFront = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius, 0.36, 10, 56), rimGlowMat);
      outerFront.position.z = 1.35;
      const outerBack = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius, 0.36, 10, 56), rimGlowMat);
      outerBack.position.z = -1.35;
      const midRim = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius * 0.87, 0.25, 8, 48), trussSteel);
      const innerRim = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius * 0.52, 0.24, 8, 36), spokeGlowMat);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 3.8, 16), rimGlowMat);
      hub.rotation.x = Math.PI / 2;
      spinner.add(outerFront, outerBack, midRim, innerRim, hub);

      // 24 radial LED spokes (12 full diameter pairs)
      const spokeGeo = new THREE.CylinderGeometry(0.1, 0.1, wheelRadius * 2, 6);
      for (let s = 0; s < 12; s++) {
        const a = (s / 12) * Math.PI;
        const spokeF = new THREE.Mesh(spokeGeo, spokeGlowMat);
        spokeF.position.z = 0.65;
        spokeF.rotation.z = a;
        const spokeB = new THREE.Mesh(spokeGeo, trussSteel);
        spokeB.position.z = -0.65;
        spokeB.rotation.z = a;
        spinner.add(spokeF, spokeB);
      }

      // 32 enclosed air-conditioned glass gondola pods (faithful to SM MOA Eye's 36-gondola silhouette)
      const podGeo = new THREE.CylinderGeometry(0.76, 0.62, 1.85, 8);
      for (let c = 0; c < 32; c++) {
        const a = (c / 32) * Math.PI * 2;
        const pod = new THREE.Mesh(podGeo, gondolaGlowMat);
        pod.position.set(Math.cos(a) * (wheelRadius + 0.15), Math.sin(a) * (wheelRadius + 0.15), 0);
        spinner.add(pod);
      }

      wheelGroup.add(spinner);
      this.rotatingWheel = spinner;

      // SM by the BAY ticket pavilion & warm waterfront dining arcade beside MOA Eye
      const ticketPav = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.0, 4.2, 12), mallConcreteMat);
      ticketPav.position.set(-15, 2.1, 6);
      const ticketRing = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.22, 8, 24), spokeGlowMat);
      ticketRing.rotation.x = Math.PI / 2;
      ticketRing.position.set(-15, 4.3, 6);
      const diningPav = new THREE.Mesh(new THREE.BoxGeometry(24, 5.2, 11), mallConcreteMat);
      diningPav.position.set(16, 2.6, 12);
      const diningCanopy = new THREE.Mesh(new THREE.BoxGeometry(25, 0.85, 11.8), canopyWarmMat);
      diningCanopy.position.set(16, 4.9, 12);
      wheelGroup.add(ticketPav, ticketRing, diningPav, diningCanopy);
      parent.add(wheelGroup);

      // 4. SM Mall of Asia Main Wing, Twin Seaside Arcade Wings & Iconic SM MOA Globe
      // Twin flanking Seaside Arcade wings frame the open central director-camera corridor cleanly
      [-1, 1].forEach((side) => {
        const wing = new THREE.Group();
        wing.position.set(side * 108, 1.5, 64);

        const body = new THREE.Mesh(new THREE.BoxGeometry(92, 14.5, 28), mallConcreteMat);
        body.position.y = 7.25;
        // Continuous horizontal illuminated glass atrium band & second-level skywalk clerestory
        const glassBandLow = new THREE.Mesh(new THREE.BoxGeometry(90, 3.2, 28.5), mallGlassMat);
        glassBandLow.position.y = 4.6;
        const glassBandHigh = new THREE.Mesh(new THREE.BoxGeometry(88, 2.6, 28.5), mallGlassMat);
        glassBandHigh.position.y = 10.6;
        // Warm Seaside Boulevard pedestrian arcade canopy with amber uplighting
        const arcadeCanopy = new THREE.Mesh(new THREE.BoxGeometry(92.5, 0.75, 5.5), canopyWarmMat);
        arcadeCanopy.position.set(0, 4.1, -15.8);
        // Illuminated rooftop cornice trim
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(93, 0.65, 29), mallTrimMat);
        cornice.position.y = 14.8;
        const corniceGlow = new THREE.Mesh(new THREE.BoxGeometry(91, 0.32, 29.2), canopyWarmMat);
        corniceGlow.position.y = 14.2;

        wing.add(body, glassBandLow, glassBandHigh, arcadeCanopy, cornice, corniceGlow);
        parent.add(wing);
      });

      // SM Mall of Asia Main Central Atrium Facade behind Seaside Boulevard (Z: +208, clear of director camera at Z=178)
      const mainMall = new THREE.Group();
      mainMall.position.set(0, 1.5, 208);
      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(174, 17.5, 34), mallConcreteMat);
      mainBody.position.y = 8.75;
      const mainAtriumGlass = new THREE.Mesh(new THREE.BoxGeometry(64, 13.5, 35.2), mallGlassMat);
      mainAtriumGlass.position.y = 8.4;
      const mainRibbon = new THREE.Mesh(new THREE.BoxGeometry(170, 2.8, 34.5), mallGlassMat);
      mainRibbon.position.y = 12.2;
      const mainCanopy = new THREE.Mesh(new THREE.BoxGeometry(172, 0.9, 6.2), canopyWarmMat);
      mainCanopy.position.set(0, 4.4, -19.5);
      // Curved entrance roof brow over the iconic Main Mall drop-off
      const brow = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 66, 16, 1, false, 0, Math.PI), mallTrimMat);
      brow.rotation.z = Math.PI / 2;
      brow.scale.set(0.32, 1, 0.65);
      brow.position.set(0, 17.5, -12);
      mainMall.add(mainBody, mainAtriumGlass, mainRibbon, mainCanopy, brow);
      parent.add(mainMall);

      // Iconic SM MOA Globe Landmark on a circular Seaside Boulevard roundabout plinth
      // Positioned cleanly at X = +52, Z = +42 beside the South Seaside arcade (clear of shop & all show sightlines)
      const globeGroup = new THREE.Group();
      globeGroup.position.set(52, 1.6, 42);

      const roundaboutBase = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.4, 0.85, 28), graniteMat);
      roundaboutBase.position.y = 0.42;
      const waterRing = new THREE.Mesh(
        new THREE.TorusGeometry(7.2, 0.24, 8, 32),
        new THREE.MeshStandardMaterial({
          color: '#7DD3FC',
          emissive: '#38BDF8',
          emissiveIntensity: 1.5,
        }),
      );
      waterRing.rotation.x = Math.PI / 2;
      waterRing.position.y = 0.95;
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.8, 3.2, 16), mallTrimMat);
      pedestal.position.y = 2.1;

      const moaGlobeMat = new THREE.MeshStandardMaterial({
        color: '#7DD3FC',
        emissive: '#0EA5E9',
        emissiveIntensity: 1.75,
        roughness: 0.22,
        metalness: 0.45,
      });
      this.moaGlobeMat = moaGlobeMat;

      const globeCore = new THREE.Mesh(new THREE.IcosahedronGeometry(5.6, 2), moaGlobeMat);
      globeCore.position.y = 8.9;
      // Structural geodesic meridian/latitude wireframe lattice wrapping the LED globe
      const globeLatticeMat = new THREE.MeshStandardMaterial({
        color: '#E0F2FE',
        emissive: '#BAE6FD',
        emissiveIntensity: 0.65,
        wireframe: true,
      });
      const globeLattice = new THREE.Mesh(new THREE.IcosahedronGeometry(5.72, 2), globeLatticeMat);
      globeLattice.position.y = 8.9;
      // Glowing equatorial halo ring
      const eqRing = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.14, 8, 36), canopyWarmMat);
      eqRing.rotation.x = Math.PI / 2 - 0.18;
      eqRing.position.y = 8.9;

      globeGroup.add(roundaboutBase, waterRing, pedestal, globeCore, globeLattice, eqRing);
      parent.add(globeGroup);

      // 5. SMX Convention Center (low-slung sleek glass hall on left curved bayfront) & MOA Arena (right flank)
      const smxGroup = new THREE.Group();
      smxGroup.position.set(-128, 1.5, -24);
      smxGroup.rotation.y = 0.36;
      const smxBody = new THREE.Mesh(new THREE.BoxGeometry(56, 13.5, 28), mallConcreteMat);
      smxBody.position.y = 6.75;
      const smxGlass = new THREE.Mesh(new THREE.BoxGeometry(54, 5.2, 28.5), mallGlassMat);
      smxGlass.position.y = 7.4;
      const smxCanopy = new THREE.Mesh(new THREE.BoxGeometry(60, 0.9, 32), mallTrimMat);
      smxCanopy.position.y = 13.9;
      const smxTrimGlow = new THREE.Mesh(new THREE.BoxGeometry(58, 0.38, 31.2), canopyWarmMat);
      smxTrimGlow.position.y = 13.3;
      smxGroup.add(smxBody, smxGlass, smxCanopy, smxTrimGlow);
      parent.add(smxGroup);

      // Elliptical eye-shaped MOA Arena on the east flank
      const arenaGroup = new THREE.Group();
      arenaGroup.position.set(164, 1.5, 26);
      const arenaBody = new THREE.Mesh(new THREE.CylinderGeometry(20, 23, 18, 24), mallConcreteMat);
      arenaBody.scale.set(1.25, 1, 0.82);
      arenaBody.position.y = 9.0;
      const arenaCrown = new THREE.Mesh(new THREE.TorusGeometry(20.6, 0.65, 8, 28), canopyWarmMat);
      arenaCrown.rotation.x = Math.PI / 2;
      arenaCrown.scale.set(1.25, 0.82, 1);
      arenaCrown.position.y = 17.8;
      const arenaBand = new THREE.Mesh(new THREE.CylinderGeometry(21.6, 21.6, 3.2, 24, 1, true), mallGlassMat);
      arenaBand.scale.set(1.25, 1, 0.82);
      arenaBand.position.y = 11.2;
      arenaGroup.add(arenaBody, arenaCrown, arenaBand);
      parent.add(arenaGroup);

      // 6. Palm-lined SM MOA Seaside Boulevard Promenade (framing both wings of the VIP zone)
      this.addBaywalkPalms(parent, [-68, -56, -44, -32, 32, 44, 56, 68]);

      // 7. Distant Soft-Lit Bay City / Pasay Mid-Rise Silhouettes strictly on far outer bay flanks
      // Center Manila Bay horizon (X: -175..+175, Z < -60) stays 100% open and uncluttered!
      this.addLayeredCitySkyline(parent, -310, -185, -175, 8, 18, 48, 1.3);
      this.addLayeredCitySkyline(parent, 185, 310, -175, 8, 18, 46, 3.7);
    } else if (venueId === 'sydney_harbour') {
      // 1. Architecturally Accurate Steel Through-Arch Sydney Harbour Bridge
      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(0, 0, -124);

      const archGlow = new THREE.MeshStandardMaterial({
        color: '#E6F0FF',
        emissive: '#6BA7FF',
        emissiveIntensity: 1.05,
        roughness: 0.35,
        metalness: 0.75,
      });

      // Twin Granite-Clad Masonry Pylons with stepped plinths & recessed arch openings at BOTH ends
      [-92, 92].forEach((px) => {
        [-7.2, 7.2].forEach((pz) => {
          const pylon = new THREE.Group();
          pylon.position.set(px, 0, pz);
          const plinth = new THREE.Mesh(new THREE.BoxGeometry(13.5, 18, 6.2), graniteMat);
          plinth.position.y = 9;
          const shaft = new THREE.Mesh(new THREE.BoxGeometry(11.5, 36, 5.2), graniteMat);
          shaft.position.y = 35;
          const cap = new THREE.Mesh(new THREE.BoxGeometry(12.6, 3.2, 5.8), graniteMat);
          cap.position.y = 54.2;
          const archRecess = new THREE.Mesh(
            new THREE.BoxGeometry(4.2, 16, 5.4),
            new THREE.MeshStandardMaterial({ color: '#141922', roughness: 0.9 }),
          );
          archRecess.position.y = 36;
          pylon.add(plinth, shaft, cap, archRecess);
          bridgeGroup.add(pylon);
        });
      });

      // Suspended steel roadway deck spanning main arch + continuous concrete approach viaducts out to ±760m
      const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(204, 3.4, 15.5), steelMat);
      mainDeck.position.set(0, 23, 0);
      bridgeGroup.add(mainDeck);
      this.addApproachViaduct(bridgeGroup, 102, 760, 23, 15.2, graniteMat, steelMat, true);

      // Dual parallel steel through-arches (front & rear trusses) with diagonal web bracing & vertical hangers!
      const segs = 28;
      const archHalfSpan = 86;
      [-6.8, 6.8].forEach((zOff) => {
        const upperPts: THREE.Vector3[] = [];
        const lowerPts: THREE.Vector3[] = [];
        for (let i = 0; i <= segs; i++) {
          const u = (i / segs) * 2 - 1;
          const ax = u * archHalfSpan;
          const ayBot = 16 + (1 - u * u) * 39;
          const ayTop = 27 + (1 - u * u) * 41;
          lowerPts.push(new THREE.Vector3(ax, ayBot, zOff));
          upperPts.push(new THREE.Vector3(ax, ayTop, zOff));
        }

        bridgeGroup.add(
          new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(upperPts), 44, 0.92, 8, false), archGlow),
          new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lowerPts), 44, 1.05, 8, false), steelMat),
        );

        // Diagonal Warren truss web bracing + vertical steel hanger cables!
        for (let i = 0; i < segs; i++) {
          const b0 = lowerPts[i];
          const b1 = lowerPts[i + 1];
          const t0 = upperPts[i];
          const t1 = upperPts[i + 1];

          this.addSteelStrut(bridgeGroup, b0, t0, 0.36, steelMat);
          this.addSteelStrut(bridgeGroup, i % 2 === 0 ? b0 : t0, i % 2 === 0 ? t1 : b1, 0.3, steelMat);

          if (b0.y > 24.2 && i % 2 === 0) {
            const deckPt = new THREE.Vector3(b0.x, 23.2, zOff);
            this.addSteelStrut(bridgeGroup, b0, deckPt, 0.24, steelMat);
          }
        }
      });

      // Lateral wind-bracing crossbeams connecting front & back upper chords (bridge-climb catwalk)
      for (let i = 3; i < segs - 2; i += 3) {
        const u = (i / segs) * 2 - 1;
        const ax = u * archHalfSpan;
        const ayTop = 27 + (1 - u * u) * 41;
        this.addSteelStrut(
          bridgeGroup,
          new THREE.Vector3(ax, ayTop, -6.8),
          new THREE.Vector3(ax, ayTop, 6.8),
          0.32,
          steelMat,
        );
      }
      parent.add(bridgeGroup);

      // 2. Architecturally Sculpted Sydney Opera House on Bennelong Point (X = +94, Z = -94)
      // Sharp-pointed tilted spherical-triangle ribbed sail vaults + dark recessed glass curtain walls + stepped granite podium
      const operaGroup = new THREE.Group();
      operaGroup.position.set(94, 0, -94);
      operaGroup.rotation.y = -0.35;

      const ceramicSailMat = new THREE.MeshStandardMaterial({
        color: '#F4F1EA',
        emissive: '#FFE8C7',
        emissiveIntensity: 0.36,
        roughness: 0.26,
        metalness: 0.16,
        side: THREE.DoubleSide,
      });
      const ribMat = new THREE.MeshStandardMaterial({
        color: '#CFC8BC',
        roughness: 0.42,
        metalness: 0.22,
      });
      const darkGlassMat = new THREE.MeshStandardMaterial({
        color: '#0D1420',
        emissive: '#F5B762',
        emissiveIntensity: 0.42,
        roughness: 0.14,
        metalness: 0.85,
        side: THREE.DoubleSide,
      });
      const mullionMat = new THREE.MeshStandardMaterial({
        color: '#2A221B',
        roughness: 0.45,
        metalness: 0.72,
      });
      const podiumUplightMat = new THREE.MeshBasicMaterial({ color: '#FFD89C' });

      // Multi-tiered pink-granite podium seated firmly into water with monumental stepped stairs to promenade
      const podiumSeaWall = new THREE.Mesh(new THREE.BoxGeometry(58, 3.2, 32), graniteMat);
      podiumSeaWall.position.y = 1.0;
      const podiumMid = new THREE.Mesh(new THREE.BoxGeometry(50, 2.0, 26), graniteMat);
      podiumMid.position.set(2, 3.4, 0);
      const podiumUpper = new THREE.Mesh(new THREE.BoxGeometry(44, 1.4, 21), graniteMat);
      podiumUpper.position.set(4, 5.0, 0);
      operaGroup.add(podiumSeaWall, podiumMid, podiumUpper);

      // Stepped monumental forecourt stairs descending cleanly down toward the promenade
      for (let st = 0; st < 6; st++) {
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 22 - st * 0.4), graniteMat);
        stepMesh.position.set(-19.5 - st * 1.6, 4.9 - st * 0.72, 0);
        operaGroup.add(stepMesh);
      }
      // Subtle warm architectural uplight rim along water-facing podium edge
      const uplightStrip = new THREE.Mesh(new THREE.BoxGeometry(52, 0.18, 0.25), podiumUplightMat);
      uplightStrip.position.set(0, 2.65, 16.05);
      operaGroup.add(uplightStrip);

      // Iconic paired clusters of sharp-pointed overlapping spherical-triangle sail vaults
      const vaultClusters: Array<{ x: number; z: number; scale: number; yaw: number }> = [
        { x: -6.5, z: -4.4, scale: 1.12, yaw: 0.08 }, // Concert Hall
        { x: 10.5, z: 3.8, scale: 0.96, yaw: -0.04 }, // Joan Sutherland Theatre
        { x: -14.5, z: 5.8, scale: 0.62, yaw: 0.35 }, // Bennelong Restaurant
      ];
      vaultClusters.forEach((vc, cIdx) => {
        const cGroup = new THREE.Group();
        cGroup.position.set(vc.x, 5.5, vc.z);
        cGroup.rotation.y = vc.yaw;

        // Overlapping nested sequence of tilted sharp sails (height, spanW, sweepLen, xOff, tiltZ)
        const sailSpecs: Array<[number, number, number, number, number, boolean]> = [
          [16.5, 10.4, 9.8, 0.0, 0.18, true],
          [13.4, 8.8, 8.4, 4.6, 0.22, false],
          [10.2, 7.2, 6.8, 8.6, 0.26, false],
          [11.4, 7.8, 7.2, -5.2, -0.24, cIdx < 2],
        ];
        sailSpecs.forEach(([h, w, d, sx, tiltZ, hasGlassWall]) => {
          const vault = this.createOperaSailVault(
            h * vc.scale,
            w * vc.scale,
            d * vc.scale,
            ceramicSailMat,
            ribMat,
            hasGlassWall ? darkGlassMat : null,
            hasGlassWall ? mullionMat : null,
          );
          vault.position.set(sx * vc.scale, 0, 0);
          vault.rotation.z = tiltZ;
          cGroup.add(vault);
        });
        operaGroup.add(cGroup);
      });
      parent.add(operaGroup);

      // Circular Quay illuminated ferry wharf roofs & piers flanking Bennelong Point
      const wharfMat = new THREE.MeshStandardMaterial({ color: '#1F2A3C', roughness: 0.5, metalness: 0.45 });
      const wharfGlowMat = new THREE.MeshStandardMaterial({
        color: '#FFF6E0',
        emissive: '#FFBE6B',
        emissiveIntensity: 1.5,
      });
      [52, 34].forEach((wx) => {
        const wharf = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 16), wharfMat);
        wharf.position.set(wx, 1.4, -108);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.5, 17), wharfGlowMat);
        canopy.position.set(wx, 3.2, -108);
        parent.add(wharf, canopy);
      });

      this.addStreetTrees(parent, [-38, -24, -14, 14, 24, 38]);
      this.addLayeredCitySkyline(parent, -205, -108, -205, 12, 32, 94, 2.5);
      this.addLayeredCitySkyline(parent, 125, 215, -210, 10, 28, 86, 4.8);
    } else if (venueId === 'tokyo_sumidagawa') {
      // 1. Accurately Proportioned Tapered Lattice/Core Broadcast Spire (Skytree-inspired)
      const tower = new THREE.Group();
      tower.position.set(56, 0, -168);

      const exoSteel = new THREE.MeshStandardMaterial({
        color: '#2F3B54',
        emissive: '#4D7FFF',
        emissiveIntensity: 0.48,
        roughness: 0.34,
        metalness: 0.78,
      });
      const deckGlow = new THREE.MeshStandardMaterial({
        color: '#E8F4FF',
        emissive: '#38BDF8',
        emissiveIntensity: 1.9,
      });
      this.skytreeDeckMat = deckGlow;
      const antennaRed = new THREE.MeshStandardMaterial({
        color: '#FF3B30',
        emissive: '#FF2D20',
        emissiveIntensity: 2.6,
      });

      // Tripod tapered steel base transitioning cleanly into circular core + diagrid exoskeleton
      for (let leg = 0; leg < 3; leg++) {
        const a = (leg / 3) * Math.PI * 2;
        this.addSteelStrut(
          tower,
          new THREE.Vector3(Math.cos(a) * 16, 0, Math.sin(a) * 16),
          new THREE.Vector3(Math.cos(a) * 4.5, 92, Math.sin(a) * 4.5),
          1.45,
          exoSteel,
        );
      }
      const lowerCore = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 11.5, 94, 16, 4, false), exoSteel);
      lowerCore.position.y = 47;
      // Solid architectural steel bracing rings & vertical ribs replacing wireframe placeholder
      const braceSteelMat = new THREE.MeshStandardMaterial({
        color: '#3A4A6B',
        emissive: '#38BDF8',
        emissiveIntensity: 0.28,
        roughness: 0.35,
        metalness: 0.85,
      });
      for (let tier = 0; tier < 7; tier++) {
        const ty = 12 + tier * 12;
        const tFrac = ty / 94;
        const tr = THREE.MathUtils.lerp(12.2, 4.9, tFrac);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(tr, 0.34, 8, 24), braceSteelMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ty;
        tower.add(ring);
      }
      for (let col = 0; col < 6; col++) {
        const ca = (col / 6) * Math.PI * 2;
        this.addSteelStrut(
          tower,
          new THREE.Vector3(Math.cos(ca) * 13.0, 2, Math.sin(ca) * 13.0),
          new THREE.Vector3(Math.cos(ca + 0.35) * 4.8, 92, Math.sin(ca + 0.35) * 4.8),
          0.32,
          braceSteelMat,
        );
      }

      const upperShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.2, 48, 12), exoSteel);
      upperShaft.position.y = 118;
      // Cantilevered Observation Deck 1 (350m proportion) & Deck 2 (450m proportion)
      const deck1 = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 6.4, 6.2, 20), deckGlow);
      deck1.position.y = 95;
      const deck2 = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.2, 4.5, 20), deckGlow);
      deck2.position.y = 132;
      const gainTower = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.8, 52, 8), deckGlow);
      gainTower.position.y = 166;
      const tipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), antennaRed);
      tipBeacon.position.y = 193;

      tower.add(lowerCore, upperShaft, deck1, deck2, gainTower, tipBeacon);
      parent.add(tower);

      // 2. Sumida River Steel Warren-Truss Bridges with continuous ±740m land-tied approach viaducts
      [-126, -184].forEach((bz, bIdx) => {
        const bridge = new THREE.Group();
        bridge.position.set(0, 11.5, bz);
        const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(272, 2.2, 9.4), steelMat);
        bridge.add(mainDeck);
        const archColor = bIdx === 0 ? '#38BDF8' : '#FB923C';
        const trussGlow = new THREE.MeshStandardMaterial({
          color: '#253145',
          emissive: archColor,
          emissiveIntensity: 0.72,
          metalness: 0.75,
        });
        for (let span = -3; span <= 3; span++) {
          const arch = new THREE.Mesh(new THREE.TorusGeometry(18, 0.52, 8, 24, Math.PI), trussGlow);
          arch.position.set(span * 36, 0.5, 0);
          const pier = new THREE.Mesh(new THREE.BoxGeometry(3.5, 19, 10.2), graniteMat);
          pier.position.set(span * 36 - 18, -9.5, 0);
          bridge.add(arch, pier);
        }
        this.addApproachViaduct(bridge, 136, 740, 0, 9.2, graniteMat, steelMat, true, -11.5);
        parent.add(bridge);
      });

      // Warm traditional izakaya lantern strips flanking the promenade embankment
      const lanternGlow = new THREE.MeshStandardMaterial({
        color: '#FFE6C9',
        emissive: '#FF6B4A',
        emissiveIntensity: 2.3,
      });
      for (let lx = -48; lx <= 48; lx += 8) {
        if (Math.abs(lx) < 12) continue;
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), lanternGlow);
        lantern.position.set(lx, 4.9, 6.2);
        parent.add(lantern);
      }

      this.addStreetTrees(parent, [-40, -26, -15, 15, 26, 40]);
      // Dense 3-layer neon Tokyo commercial skyline
      this.addLayeredCitySkyline(parent, -195, 28, -200, 20, 24, 82, 5.4, true);
      this.addLayeredCitySkyline(parent, 88, 205, -200, 13, 24, 78, 7.2, true);
    } else if (venueId === 'dubai_waterfront') {
      // 1. Accurate Y-Footprint Spiralling Setback Supertall Skyscraper (Burj-inspired)
      const spireGroup = new THREE.Group();
      spireGroup.position.set(0, 0, -146);

      const glassFacade = new THREE.MeshStandardMaterial({
        color: '#192336',
        map: this.windowCoolTex,
        emissiveMap: this.windowCoolTex,
        emissive: new THREE.Color('#D8ECFF'),
        emissiveIntensity: 0.72,
        roughness: 0.18,
        metalness: 0.84,
      });

      const ledMatA = new THREE.MeshStandardMaterial({
        color: '#FFF5DD',
        emissive: '#FFBE55',
        emissiveIntensity: 1.85,
      });
      const ledMatB = new THREE.MeshStandardMaterial({
        color: '#E0F7FF',
        emissive: '#38BDF8',
        emissiveIntensity: 1.65,
      });
      this.ledBandMaterials.push(ledMatA, ledMatB);

      // Central hexagonal spire core tapering continuously to needle
      const core = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 8.2, 186, 6), glassFacade);
      core.position.y = 93;
      spireGroup.add(core);

      // Three-lobed Y-footprint stepped setbacks spiralling upward as wings drop off at staggered heights!
      const wingSetbacks: Array<[number, number, number, number]> = [
        // [wingIndex (0,1,2), radialOffset, radius, height]
        [0, 12.2, 5.2, 46],
        [1, 12.2, 5.2, 58],
        [2, 12.2, 5.2, 70],
        [0, 8.8, 4.4, 88],
        [1, 8.8, 4.4, 102],
        [2, 8.8, 4.4, 118],
        [0, 5.6, 3.4, 134],
        [1, 5.6, 3.4, 148],
        [2, 5.6, 3.4, 162],
      ];
      wingSetbacks.forEach(([wingIdx, offset, rad, h], idx) => {
        const angle = (wingIdx / 3) * Math.PI * 2 + Math.PI / 6;
        const wx = Math.cos(angle) * offset;
        const wz = Math.sin(angle) * offset;
        const lobe = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.92, rad, h, 10), glassFacade);
        lobe.position.set(wx, h * 0.5, wz);
        const capRing = new THREE.Mesh(
          new THREE.TorusGeometry(rad * 0.94, 0.28, 8, 20),
          idx % 2 === 0 ? ledMatA : ledMatB,
        );
        capRing.rotation.x = Math.PI / 2;
        capRing.position.set(wx, h, wz);
        spireGroup.add(lobe, capRing);
      });

      // Horizontal glowing LED facade accent bands climbing the spire
      for (let ly = 24; ly <= 176; ly += 16) {
        const bandR = THREE.MathUtils.lerp(13.5, 2.2, ly / 186);
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(bandR, 0.24, 6, 24),
          (ly / 16) % 2 === 0 ? ledMatA : ledMatB,
        );
        band.rotation.x = Math.PI / 2;
        band.position.y = ly;
        spireGroup.add(band);
      }

      // Soaring illuminated telescopic needle spire reaching 230m
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 1.05, 44, 8), ledMatA);
      needle.position.y = 208;
      spireGroup.add(needle);
      parent.add(spireGroup);

      // Palm Lagoon Islands + Curved Pedestrian Footbridge + Dancing Lagoon Fountain Jets
      [-74, 74].forEach((ix) => {
        const island = new THREE.Mesh(new THREE.CylinderGeometry(20, 24, 2.2, 16), graniteMat);
        island.position.set(ix, 0.4, -124);
        parent.add(island);
      });
      const footPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        footPts.push(new THREE.Vector3(THREE.MathUtils.lerp(-58, -18, u), 2.2 + Math.sin(u * Math.PI) * 5.2, -122));
      }
      const footBridge = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(footPts), 24, 0.85, 8, false),
        ledMatB,
      );
      parent.add(footBridge);

      const jetMat = new THREE.MeshBasicMaterial({
        color: '#E0F7FF',
        transparent: true,
        opacity: 0.72,
      });
      for (let j = -6; j <= 6; j++) {
        const jH = 12 + (1 - Math.abs(j) / 7) * 14;
        const jet = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1, 8, 1, true), jetMat);
        jet.position.set(j * 4.2, 0.8, -108);
        jet.rotation.x = Math.PI;
        jet.scale.set(1, jH, 1);
        parent.add(jet);
        this.fountainJets.push({ mesh: jet, baseH: jH, phase: j * 0.55 });
      }

      this.addBaywalkPalms(parent, [-40, -28, -16, 16, 28, 40]);
      this.addLayeredCitySkyline(parent, -195, -42, -185, 14, 42, 128, 8.3);
      this.addLayeredCitySkyline(parent, 42, 195, -185, 14, 42, 128, 9.6);
    } else if (venueId === 'montreal_old_port') {
      // 1. Historic White-Stone Old Port Clock Tower (X = +82, Z = -104)
      const clockGroup = new THREE.Group();
      clockGroup.position.set(82, 0, -104);

      const limestoneMat = new THREE.MeshStandardMaterial({
        color: '#D7D2C6',
        emissive: '#FFE4B8',
        emissiveIntensity: 0.24,
        roughness: 0.72,
      });
      const copperRoofMat = new THREE.MeshStandardMaterial({
        color: '#2F6F62',
        roughness: 0.48,
        metalness: 0.55,
      });
      const clockFaceMat = new THREE.MeshStandardMaterial({
        color: '#FFFBEB',
        emissive: '#FDE68A',
        emissiveIntensity: 2.0,
      });

      const pier = new THREE.Mesh(new THREE.BoxGeometry(24, 4, 28), graniteMat);
      pier.position.y = 1.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(9.6, 8, 9.6), limestoneMat);
      base.position.y = 7.5;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 26, 4), limestoneMat);
      shaft.rotation.y = Math.PI / 4;
      shaft.position.y = 24.5;
      const belfry = new THREE.Mesh(new THREE.BoxGeometry(6.8, 6.2, 6.8), limestoneMat);
      belfry.position.y = 40.5;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 7.2, 4), copperRoofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 47.2;
      clockGroup.add(pier, base, shaft, belfry, roof);

      // Four glowing clock faces
      [
        [0, 0, 3.45, 0],
        [0, 0, -3.45, Math.PI],
        [3.45, 0, 0, Math.PI / 2],
        [-3.45, 0, 0, -Math.PI / 2],
      ].forEach(([cx, , cz, rotY]) => {
        const dial = new THREE.Mesh(new THREE.CircleGeometry(1.9, 18), clockFaceMat);
        dial.position.set(cx, 40.5, cz);
        dial.rotation.y = rotY;
        clockGroup.add(dial);
      });
      parent.add(clockGroup);

      // 2. Historic Riverfront Concrete Grain Silos & Elevated Conveyor Gallery (X = -112, Z = -114)
      const siloGroup = new THREE.Group();
      siloGroup.position.set(-112, 0, -114);
      const siloMat = new THREE.MeshStandardMaterial({ color: '#3E434C', roughness: 0.85 });
      for (let s = 0; s < 8; s++) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 26, 12), siloMat);
        cyl.position.set(s * 6.4 - 22, 13, 0);
        siloGroup.add(cyl);
      }
      const gallery = new THREE.Mesh(new THREE.BoxGeometry(52, 4.5, 5.2), graniteMat);
      gallery.position.set(0, 28, 0);
      siloGroup.add(gallery);
      parent.add(siloGroup);

      // 3. Solid Illuminated St. Lawrence Island Pavilion & Terrace (replaces wireframe/globe dome)
      const islandGroup = new THREE.Group();
      islandGroup.position.set(-48, 2, -158);
      const islandGlassMat = new THREE.MeshStandardMaterial({
        color: '#19324F',
        emissive: '#38BDF8',
        emissiveIntensity: 0.42,
        roughness: 0.24,
        metalness: 0.65,
      });
      const limestoneWallMat = new THREE.MeshStandardMaterial({
        color: '#4B4E56',
        roughness: 0.78,
        metalness: 0.12,
      });
      const island = new THREE.Mesh(new THREE.CylinderGeometry(44, 52, 5, 24), graniteMat);
      island.position.y = -0.5;
      const terrace = new THREE.Mesh(new THREE.BoxGeometry(38, 3.2, 22), limestoneWallMat);
      terrace.position.y = 3.2;
      const pavilionLower = new THREE.Mesh(new THREE.BoxGeometry(28, 7.5, 14), islandGlassMat);
      pavilionLower.position.y = 8.5;
      const pavilionUpper = new THREE.Mesh(new THREE.BoxGeometry(18, 5.5, 11), limestoneWallMat);
      pavilionUpper.position.y = 15.0;
      const pavilionCrown = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.9, 12.2), clockFaceMat);
      pavilionCrown.position.y = 18.2;
      const spire = new THREE.Mesh(new THREE.BoxGeometry(1.1, 14, 1.1), steelMat);
      spire.position.y = 25.2;
      islandGroup.add(island, terrace, pavilionLower, pavilionUpper, pavilionCrown, spire);
      parent.add(islandGroup);

      // 4. St. Lawrence Cantilever Steel Truss Bridge with solid braced pylons & continuous ±760m approach viaducts
      const bridge = new THREE.Group();
      bridge.position.set(0, 23, -182);
      const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(240, 3.2, 10.4), steelMat);
      bridge.add(mainDeck);
      [-75, 0, 75].forEach((px) => {
        const legL = new THREE.Mesh(new THREE.BoxGeometry(2.8, 28, 2.8), steelMat);
        legL.position.set(px - 3.6, 14, 0);
        legL.rotation.z = -0.14;
        const legR = legL.clone();
        legR.position.x = px + 3.6;
        legR.rotation.z = 0.14;
        const beamTop = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 3.0), steelMat);
        beamTop.position.set(px, 26, 0);
        const beamMid = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.8, 2.8), steelMat);
        beamMid.position.set(px, 14, 0);
        const pier = new THREE.Mesh(new THREE.BoxGeometry(9, 31, 12), graniteMat);
        pier.position.set(px, -15, 0);
        bridge.add(legL, legR, beamTop, beamMid, pier);
      });
      this.addApproachViaduct(bridge, 120, 760, 0, 10.2, graniteMat, steelMat, true, -23);
      parent.add(bridge);

      // Brick Old Port waterfront warehouses beside concrete grain silos
      const brickMat = new THREE.MeshStandardMaterial({ color: '#4A2C2A', roughness: 0.86 });
      const warehouseWinMat = new THREE.MeshStandardMaterial({
        color: '#FFECC7',
        emissive: '#FFBE68',
        emissiveIntensity: 1.15,
      });
      [-148, -82].forEach((wx) => {
        const wh = new THREE.Mesh(new THREE.BoxGeometry(22, 10, 14), brickMat);
        wh.position.set(wx, 5, -112);
        const whWin = new THREE.Mesh(new THREE.BoxGeometry(20, 2.2, 14.3), warehouseWinMat);
        whWin.position.set(wx, 5.8, -112);
        parent.add(wh, whWin);
      });

      this.addStreetTrees(parent, [-40, -26, -15, 15, 26, 40]);
      this.addLayeredCitySkyline(parent, -200, -135, -210, 8, 26, 82, 6.6);
      this.addLayeredCitySkyline(parent, 18, 195, -215, 15, 28, 90, 11.4);
    }
  }

  /**
   * 5km Single-Draw Procedural City Engine (zero external APIs, zero image textures):
   * - Recursive Lot Subdivision (35%–65% cuts, setbacks, plazas & parks)
   * - Gaussian CBD Skyline Curve snapped cleanly to 3m floor increments
   * - Two InstancedMesh draw calls (glass CBD towers + concrete/masonry blocks) driven by TSL night facade shader
   * - Grounded dark asphalt avenues, overhead streetlamps & moving cars (white headlights, red taillights)
   */
  private buildMassiveMetropolitanWorld(parent: THREE.Group, venueId: VenueId): void {
    const seedBase =
      venueId === 'manila_bay'
        ? 11
        : venueId === 'sydney_harbour'
          ? 23
          : venueId === 'tokyo_sumidagawa'
            ? 37
            : venueId === 'dubai_waterfront'
              ? 53
              : 71;
    let rngState = seedBase * 7919;
    const rand = () => {
      rngState = (rngState * 16807) % 2147483647;
      return (rngState - 1) / 2147483646;
    };

    const dummy = new THREE.Object3D();
    const tmpTint = new THREE.Color();
    const peaks = getVenueCbdPeaks(venueId);

    // 1. Dark asphalt urban ground apron (y = 1.38, cleanly under promenade 1.6 & above water 0.0)
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: '#10141D',
      roughness: 0.94,
      metalness: 0.04,
    });
    const rearGround = new THREE.Mesh(new THREE.PlaneGeometry(5200, 2600), asphaltMat);
    rearGround.rotation.x = -Math.PI / 2;
    rearGround.position.set(0, 1.38, 1340);
    const leftGround = new THREE.Mesh(new THREE.PlaneGeometry(2200, 2800), asphaltMat);
    leftGround.rotation.x = -Math.PI / 2;
    leftGround.position.set(-1420, 1.38, -1080);
    const rightGround = new THREE.Mesh(new THREE.PlaneGeometry(2200, 2800), asphaltMat);
    rightGround.rotation.x = -Math.PI / 2;
    rightGround.position.set(1420, 1.38, -1080);
    parent.add(rearGround, leftGround, rightGround);

    // 2. Recursive Lot Subdivision across Rear Grid, Left/Right Coastal Districts & Far Harbor Arc
    const lots: SubdividedLot[] = [];
    const blockSize = 132;
    const roadWidth = 18;

    // A. Rear metropolitan grid (+Z: Z = 90m to 2200m, X = -2200m to +2200m)
    for (let bz = 148; bz <= 2150; bz += blockSize + roadWidth) {
      for (let bx = -2100; bx <= 2100; bx += blockSize + roadWidth) {
        if (Math.hypot(bx, bz) < 165 || (Math.abs(bx) < 230 && bz < 320)) continue; // Keep flagship boutique rear plaza & wide auto-camera corridor open
        if (rand() < 0.08) continue; // Urban park block
        const depth = Math.hypot(bx, bz) < 950 ? 2 : 1;
        subdivideBlockLots(bx, bz, blockSize, blockSize, depth, rand, lots);
      }
    }

    // B. Left & Right coastal city districts (X = ±370m to ±2250m, Z = -2000m to +40m)
    for (const side of [-1, 1]) {
      for (let bz = -1960; bz <= 20; bz += blockSize + roadWidth) {
        for (let bx = 420; bx <= 2180; bx += blockSize + roadWidth) {
          if (rand() < 0.1) continue;
          const x = side * bx;
          const depth = bx < 1050 ? 2 : 1;
          subdivideBlockLots(x, bz, blockSize, blockSize, depth, rand, lots);
        }
      }
    }

    // C. Far curved shoreline CBD arc behind the bay (-Z: 520m to 1500m)
    for (let i = 0; i < 120; i++) {
      const ang = -Math.PI * 0.94 + (i / 119) * Math.PI * 0.88;
      const rad = 600 + (i % 4) * 210 + rand() * 80;
      const x = Math.cos(ang) * rad * 1.45;
      const z = Math.sin(ang) * rad - 240;
      if (Math.abs(x) < 250 && z > -460) continue; // Keep hero landmark & fireworks sightline clear
      const sub: SubdividedLot[] = [];
      subdivideBlockLots(x, z, 96, 86, 1, rand, sub);
      for (let j = 0; j < sub.length; j++) {
        sub[j].rotY = -ang + Math.PI * 0.5;
        lots.push(sub[j]);
      }
    }

    // Partition into Glass Corporate Towers vs Concrete/Masonry Residential Blocks + Architectural Podiums, Setbacks, HVAC & Beacons
    const glassSpecs: Array<[number, number, number, number, number, number, number]> = [];
    const concreteSpecs: Array<[number, number, number, number, number, number, number]> = [];
    const podiumSpecs: Array<[number, number, number, number, number]> = [];
    const hvacSpecs: Array<[number, number, number, number, number, number]> = [];
    const beaconPositions: Array<[number, number, number]> = [];
    const plazaSpecs: Array<[number, number, number, number]> = [];

    for (let i = 0; i < lots.length; i++) {
      const lot = lots[i];
      if (lot.isPlaza) {
        plazaSpecs.push([lot.x, lot.z, lot.w, lot.d]);
        continue;
      }
      const h = sampleGaussianFloorHeight(lot.x, lot.z, peaks, rand);
      const isGlass = h >= 54 ? rand() < 0.78 : rand() < 0.28;
      // Primary tower body [x, baseY, z, w, h, d, rotY]
      const baseSpec: [number, number, number, number, number, number, number] = [
        lot.x,
        1.38,
        lot.z,
        lot.w,
        h,
        lot.d,
        lot.rotY,
      ];
      if (isGlass) glassSpecs.push(baseSpec);
      else concreteSpecs.push(baseSpec);

      // Ground-floor architectural retail podium + upper stepped setback on taller buildings
      let roofTopY = 1.38 + h;
      if (h >= 36 && Math.hypot(lot.x, lot.z) < 1850) {
        podiumSpecs.push([lot.x, lot.z, lot.w * 1.15, lot.d * 1.15, lot.rotY]);
      }
      if (h >= 57) {
        const setbackH = Math.max(9, Math.round((h * (0.16 + rand() * 0.12)) / 3) * 3);
        const setbackSpec: [number, number, number, number, number, number, number] = [
          lot.x,
          1.38 + h,
          lot.z,
          lot.w * 0.68,
          setbackH,
          lot.d * 0.68,
          lot.rotY,
        ];
        if (isGlass) glassSpecs.push(setbackSpec);
        else concreteSpecs.push(setbackSpec);
        roofTopY = 1.38 + h + setbackH;
      }
      // Rooftop HVAC mechanical penthouse + red aviation warning beacons on supertalls
      if (h >= 42 && Math.hypot(lot.x, lot.z) < 1650 && i % 2 === 0) {
        hvacSpecs.push([lot.x, roofTopY, lot.z, Math.min(12, lot.w * 0.34), Math.min(10, lot.d * 0.34), lot.rotY]);
      }
      if (h >= 75 && i % 3 === 0) {
        beaconPositions.push([lot.x, roofTopY + 4.8, lot.z]);
      }
    }

    // Add distant 360° horizon silhouette ring (2.4km–4.7km) directly inside the same InstancedMeshes!
    for (let i = 0; i < 160; i++) {
      const ang = (i / 160) * Math.PI * 2;
      const rad = 2450 + rand() * 2000;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad - 280;
      const w = 52 + rand() * 76;
      const d = 48 + rand() * 68;
      const h = Math.max(24, Math.round((30 + rand() * 126) / 3) * 3);
      if (i % 2 === 0) glassSpecs.push([x, 1.38, z, w, h, d, ang]);
      else concreteSpecs.push([x, 1.38, z, w, h, d, ang]);
    }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    const buildCityInstanced = (
      specs: Array<[number, number, number, number, number, number, number]>,
      mat: THREE.MeshStandardNodeMaterial,
      tintPalette: string[],
    ) => {
      if (specs.length === 0) return;
      const inst = new THREE.InstancedMesh(boxGeo.clone(), mat, specs.length);
      for (let i = 0; i < specs.length; i++) {
        const [x, baseY, z, w, h, d, rotY] = specs[i];
        dummy.position.set(x, baseY + h * 0.5, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        tmpTint.set(tintPalette[i % tintPalette.length]);
        inst.setColorAt(i, tmpTint);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      parent.add(inst);
    };

    buildCityInstanced(glassSpecs, this.glassFacadeMat, ['#DCEBFF', '#C6D9F2', '#E8F0FA', '#B8D1EC']);
    buildCityInstanced(concreteSpecs, this.concreteFacadeMat, ['#D5CFC8', '#C6CCD8', '#DFD6C7', '#BCC2CC']);

    // Instanced architectural podium bases, rooftop HVAC mechanical blocks & pulsing red aviation beacons
    const metroTrimMat = new THREE.MeshStandardMaterial({ color: '#181F2D', roughness: 0.72, metalness: 0.32 });
    if (podiumSpecs.length > 0) {
      const podInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 6.8, 1), metroTrimMat, podiumSpecs.length);
      for (let i = 0; i < podiumSpecs.length; i++) {
        const [px, pz, pw, pd, rotY] = podiumSpecs[i];
        dummy.position.set(px, 1.38 + 3.4, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(pw, 1, pd);
        dummy.updateMatrix();
        podInst.setMatrixAt(i, dummy.matrix);
      }
      podInst.instanceMatrix.needsUpdate = true;
      podInst.computeBoundingSphere();
      parent.add(podInst);
    }
    if (hvacSpecs.length > 0) {
      const hvacInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 3.2, 1), metroTrimMat, hvacSpecs.length);
      for (let i = 0; i < hvacSpecs.length; i++) {
        const [hx, hy, hz, hw, hd, rotY] = hvacSpecs[i];
        dummy.position.set(hx, hy + 1.6, hz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(hw, 1, hd);
        dummy.updateMatrix();
        hvacInst.setMatrixAt(i, dummy.matrix);
      }
      hvacInst.instanceMatrix.needsUpdate = true;
      hvacInst.computeBoundingSphere();
      parent.add(hvacInst);
    }
    if (beaconPositions.length > 0) {
      const redBeaconMat = new THREE.MeshStandardMaterial({
        color: '#FF3B30',
        emissive: '#FF2D20',
        emissiveIntensity: 2.5,
      });
      this.skylineBeaconMaterials.push(redBeaconMat);
      const beaconInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.65, 6, 5), redBeaconMat, beaconPositions.length);
      for (let i = 0; i < beaconPositions.length; i++) {
        const [bx, by, bz] = beaconPositions[i];
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        beaconInst.setMatrixAt(i, dummy.matrix);
      }
      beaconInst.instanceMatrix.needsUpdate = true;
      beaconInst.computeBoundingSphere();
      parent.add(beaconInst);
    }

    // Subtle dark landscaped parks / plazas inside subdivided blocks
    if (plazaSpecs.length > 0) {
      const parkMat = new THREE.MeshStandardMaterial({ color: '#13241B', roughness: 0.96, metalness: 0.02 });
      const parkInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.25, 1), parkMat, plazaSpecs.length);
      for (let i = 0; i < plazaSpecs.length; i++) {
        const [px, pz, pw, pd] = plazaSpecs[i];
        dummy.position.set(px, 1.48, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(pw, 1, pd);
        dummy.updateMatrix();
        parkInst.setMatrixAt(i, dummy.matrix);
      }
      parkInst.instanceMatrix.needsUpdate = true;
      parkInst.computeBoundingSphere();
      parent.add(parkInst);
    }

    // 3. Distant low-relief coastal horizon hills (2.9km–4.9km)
    const ridgeMat = new THREE.MeshStandardMaterial({ color: '#0A101D', roughness: 0.98, metalness: 0.02 });
    const hillCount = 56;
    const hillInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(35, 220, 1, 8), ridgeMat, hillCount);
    for (let i = 0; i < hillCount; i++) {
      const ang = (i / hillCount) * Math.PI * 2 + rand() * 0.09;
      const rad = 3050 + rand() * 1750;
      const sy = 75 + rand() * 175;
      dummy.position.set(Math.cos(ang) * rad, sy * 0.36 - 10, Math.sin(ang) * rad - 280);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(1.3 + rand() * 1.4, sy, 0.9 + rand() * 0.9);
      dummy.updateMatrix();
      hillInst.setMatrixAt(i, dummy.matrix);
    }
    hillInst.instanceMatrix.needsUpdate = true;
    hillInst.computeBoundingSphere();
    parent.add(hillInst);

    // 4. Grounded Multi-Lane Waterfront Boulevard (Z = 38..60), Elevated Highway Viaduct (Z = 78, Y = 11.5), & City Avenues
    const roadAsphaltMat = new THREE.MeshStandardMaterial({ color: '#171C26', roughness: 0.88, metalness: 0.06 });
    const curbConcreteMat = new THREE.MeshStandardMaterial({ color: '#39414E', roughness: 0.84, metalness: 0.08 });
    const lanePaintMat = new THREE.MeshStandardMaterial({ color: '#DCE3EE', roughness: 0.72 });
    const guardrailMat = new THREE.MeshStandardMaterial({ color: '#4B5668', roughness: 0.42, metalness: 0.78 });
    const boulevardMat = new THREE.MeshStandardMaterial({
      color: '#202633',
      emissive: '#FFB347',
      emissiveIntensity: 0.18,
      roughness: 0.72,
    });
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#FFF4D6',
      emissive: '#FFBE68',
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    const lampPoleMat = new THREE.MeshStandardMaterial({
      color: '#242A36',
      roughness: 0.55,
      metalness: 0.65,
    });

    // 4A. Grounded 4-Lane Waterfront Boulevard right behind the promenade (Z = 38..60, centered at Z = 49)
    const wfBoulevard = new THREE.Mesh(new THREE.BoxGeometry(1600, 0.26, 21.6), roadAsphaltMat);
    wfBoulevard.position.set(0, 1.49, 49.0);
    const curbNorth = new THREE.Mesh(new THREE.BoxGeometry(1600, 0.34, 0.55), curbConcreteMat);
    curbNorth.position.set(0, 1.66, 38.1);
    const curbSouth = new THREE.Mesh(new THREE.BoxGeometry(1600, 0.34, 0.55), curbConcreteMat);
    curbSouth.position.set(0, 1.66, 59.9);
    const medianBarrier = new THREE.Mesh(new THREE.BoxGeometry(1560, 0.52, 1.1), curbConcreteMat);
    medianBarrier.position.set(0, 1.76, 49.0);
    parent.add(wfBoulevard, curbNorth, curbSouth, medianBarrier);

    // Instanced dashed white lane markings along all 4 lanes of the Waterfront Boulevard
    const dashCoords: Array<[number, number]> = [];
    for (let dx = -340; dx <= 340; dx += 11) {
      dashCoords.push([dx, 43.6], [dx, 54.4]);
    }
    const dashInst = new THREE.InstancedMesh(new THREE.BoxGeometry(4.6, 0.03, 0.22), lanePaintMat, dashCoords.length);
    for (let i = 0; i < dashCoords.length; i++) {
      dummy.position.set(dashCoords[i][0], 1.64, dashCoords[i][1]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      dashInst.setMatrixAt(i, dummy.matrix);
    }
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.computeBoundingSphere();
    parent.add(dashInst);

    // Pedestrian Zebra Crosswalks & Illuminated Crossing Signals at X = -56, -24, 0, 24, 56
    const crosswalkXs = [-56, -24, 0, 24, 56];
    const zebraStripes: Array<[number, number]> = [];
    for (const cx of crosswalkXs) {
      for (let sz = 39.6; sz <= 58.6; sz += 1.55) {
        if (Math.abs(sz - 49.0) < 1.0) continue;
        zebraStripes.push([cx, sz]);
      }
    }
    const zebraInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.8, 0.035, 0.65), lanePaintMat, zebraStripes.length);
    for (let i = 0; i < zebraStripes.length; i++) {
      dummy.position.set(zebraStripes[i][0], 1.645, zebraStripes[i][1]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      zebraInst.setMatrixAt(i, dummy.matrix);
    }
    zebraInst.instanceMatrix.needsUpdate = true;
    zebraInst.computeBoundingSphere();
    parent.add(zebraInst);

    // Pedestrian crossing signal poles (red/green LED heads) + steel promenade-edge road guardrails
    const signalGreenMat = new THREE.MeshStandardMaterial({ color: '#34D399', emissive: '#10B981', emissiveIntensity: 2.2 });
    const signalRedMat = new THREE.MeshStandardMaterial({ color: '#F87171', emissive: '#EF4444', emissiveIntensity: 2.0 });
    crosswalkXs.forEach((cx, cIdx) => {
      const sig = new THREE.Group();
      sig.position.set(cx + 2.8, 1.62, 37.6);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 8), lampPoleMat);
      pole.position.y = 1.9;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.78, 0.28), lampPoleMat);
      box.position.y = 3.45;
      const topDot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), cIdx % 2 === 0 ? signalRedMat : signalGreenMat);
      topDot.position.set(0, 3.62, -0.15);
      const botDot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), cIdx % 2 === 0 ? signalGreenMat : signalRedMat);
      botDot.position.set(0, 3.28, -0.15);
      sig.add(pole, box, topDot, botDot);
      parent.add(sig);
    });

    // Steel road-edge safety guardrails along boulevard sidewalk gaps
    [
      [-92, 62],
      [-40, 24],
      [-12, 16],
      [12, 16],
      [40, 24],
      [92, 62],
    ].forEach(([gx, glen]) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(glen, 0.18, 0.12), guardrailMat);
      rail.position.set(gx, 2.38, 37.9);
      parent.add(rail);
    });

    // 4B. Elevated Concrete Highway Viaduct (Z = 78, Y = 11.5, spanning ±780m cleanly into the city skyline!)
    const viaductY = 11.5;
    const viaductZ = 78.0;
    const viaductLen = 1560;
    const viaductDeck = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 1.9, 18.4), curbConcreteMat);
    viaductDeck.position.set(0, viaductY - 0.95, viaductZ);
    const viaductRoad = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 0.22, 16.8), roadAsphaltMat);
    viaductRoad.position.set(0, viaductY + 0.08, viaductZ);
    const viaductMedian = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 0.88, 0.85), curbConcreteMat);
    viaductMedian.position.set(0, viaductY + 0.52, viaductZ);
    const viaductGuardN = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 0.92, 0.34), guardrailMat);
    viaductGuardN.position.set(0, viaductY + 0.56, viaductZ - 8.9);
    const viaductGuardS = new THREE.Mesh(new THREE.BoxGeometry(viaductLen, 0.92, 0.34), guardrailMat);
    viaductGuardS.position.set(0, viaductY + 0.56, viaductZ + 8.9);
    parent.add(viaductDeck, viaductRoad, viaductMedian, viaductGuardN, viaductGuardS);

    // Instanced reinforced concrete T-pier columns supporting the Elevated Highway Viaduct every 44m
    const viaductPierXs: number[] = [];
    for (let px = -748; px <= 748; px += 44) {
      viaductPierXs.push(px);
    }
    const pierColInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 10.6, 3.2), curbConcreteMat, viaductPierXs.length);
    const pierCapInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 1.4, 15.2), curbConcreteMat, viaductPierXs.length);
    for (let i = 0; i < viaductPierXs.length; i++) {
      const px = viaductPierXs[i];
      dummy.position.set(px, 6.2, viaductZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pierColInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, viaductY - 1.9, viaductZ);
      dummy.updateMatrix();
      pierCapInst.setMatrixAt(i, dummy.matrix);
    }
    pierColInst.instanceMatrix.needsUpdate = true;
    pierCapInst.instanceMatrix.needsUpdate = true;
    pierColInst.computeBoundingSphere();
    pierCapInst.computeBoundingSphere();
    parent.add(pierColInst, pierCapInst);

    // Overhead Steel Truss Highway Direction Gantries with venue-authentic procedural CanvasTexture signs
    const venueGantryCopy: Record<VenueId, { left: [string, string, string]; right: [string, string, string]; bg: string }> = {
      manila_bay: {
        left: ['SEASIDE BLVD · SM MOA', 'SM BY THE BAY · MOA GLOBE · PIPC', 'MOA'],
        right: ['DIOKNO BLVD · BAY CITY', 'SMX CONVENTION · MOA ARENA · PASAY', 'E-3'],
        bg: '#0B5A3C',
      },
      sydney_harbour: {
        left: ['HARBOUR BRIDGE', 'NORTH SYDNEY · MILSONS POINT', 'M1'],
        right: ['CIRCULAR QUAY', 'CAHILL EXPY · OPERA HOUSE', 'A1'],
        bg: '#0D4E3A',
      },
      tokyo_sumidagawa: {
        left: ['SHUTO EXPY NO. 6', 'ASAKUSA · UENO · GINZA', 'C1'],
        right: ['SUMIDA RIVERFRONT', 'SKYTREE TOWN · RYOGOKU', '6'],
        bg: '#0D4A8C',
      },
      dubai_waterfront: {
        left: ['SHEIKH ZAYED RD', 'DOWNTOWN · DUBAI MALL', 'E11'],
        right: ['JUMEIRAH BAY', 'BURJ PROMENADE · WATERFRONT', 'D92'],
        bg: '#0B5A3C',
      },
      montreal_old_port: {
        left: ['PONT JACQUES-CARTIER', 'LA RONDE · LONGUEUIL', '134'],
        right: ['VIEUX-PORT · CENTRE-VILLE', 'AUTOROUTE VILLE-MARIE', '720'],
        bg: '#0B5A3C',
      },
    };
    const gantryInfo = venueGantryCopy[venueId];
    [
      { x: -86, spec: gantryInfo.left },
      { x: 86, spec: gantryInfo.right },
    ].forEach(({ x, spec }) => {
      const gantry = new THREE.Group();
      gantry.position.set(x, viaductY, viaductZ);
      const legN = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.8, 0.65), guardrailMat);
      legN.position.set(0, 4.4, -9.2);
      const legS = legN.clone();
      legS.position.z = 9.2;
      const trussBeam = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 19.6), guardrailMat);
      trussBeam.position.set(0, 8.4, 0);
      const signTex = createHighwayGantrySignTexture(spec[0], spec[1], spec[2], gantryInfo.bg);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: '#E6FFF4',
        emissiveIntensity: 0.62,
        roughness: 0.35,
      });
      // Wide overhead highway signboard facing the waterfront promenade (-Z)
      const signPanel = new THREE.Mesh(new THREE.BoxGeometry(12.4, 3.1, 0.24), signMat);
      signPanel.position.set(0, 8.4, -9.45);
      gantry.add(legN, legS, trussBeam, signPanel);
      parent.add(gantry);
    });

    // 4C. Rear Metropolitan Grid Avenues
    const aveZs = [223, 523, 823, 1123, 1423];
    const aveXs = [-1400, -950, -495, 495, 950, 1400];
    const avenueInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.22, 1), boulevardMat, aveZs.length + aveXs.length);
    let aIdx = 0;
    for (const az of aveZs) {
      dummy.position.set(0, 1.46, az);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(4400, 1, 14);
      dummy.updateMatrix();
      avenueInst.setMatrixAt(aIdx++, dummy.matrix);
    }
    for (const ax of aveXs) {
      // Ground north-south coastal boulevards solidly inside the east/west landmasses (Z: -1700..+2100)
      dummy.position.set(ax, 1.46, 200);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(14, 1, 3800);
      dummy.updateMatrix();
      avenueInst.setMatrixAt(aIdx++, dummy.matrix);
    }
    avenueInst.instanceMatrix.needsUpdate = true;
    avenueInst.computeBoundingSphere();
    parent.add(avenueInst);

    // Continuous concrete seawall curb tying coastal boulevards solidly into the harbor flanks (never floating over water)
    const flankRoadMat = new THREE.MeshStandardMaterial({ color: '#1A202D', roughness: 0.88, metalness: 0.08 });
    [-1, 1].forEach((side) => {
      const flankBlvd = new THREE.Mesh(new THREE.BoxGeometry(1900, 1.8, 22), flankRoadMat);
      flankBlvd.position.set(side * 1240, 0.65, -24);
      parent.add(flankBlvd);
      // Tie-in promenade apron connecting main waterfront deck (X = ±140) continuously to flank boulevards
      const connector = new THREE.Mesh(new THREE.BoxGeometry(240, 2.0, 44), flankRoadMat);
      connector.position.set(side * 255, 0.52, 22);
      parent.add(connector);
    });

    // Overhead streetlamp poles + warm bulbs lining Waterfront Boulevard, Elevated Viaduct & City Avenues (2 InstancedMeshes)
    const lampCoords: Array<[number, number, number]> = [];
    // Waterfront boulevard median lamps
    for (let lx = -340; lx <= 340; lx += 34) {
      lampCoords.push([lx, 1.75, 49.0]);
    }
    // Elevated highway viaduct median lamps
    for (let lx = -660; lx <= 660; lx += 44) {
      lampCoords.push([lx, viaductY + 0.5, viaductZ]);
    }
    // Distant metropolitan avenues
    for (const az of [223, 523]) {
      for (let lx = -1350; lx <= 1350; lx += 95) {
        lampCoords.push([lx, 1.45, az - 8]);
      }
    }
    const poleInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 7.2, 0.28), lampPoleMat, lampCoords.length);
    const bulbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.3, 0.65), lampBulbMat, lampCoords.length);
    for (let i = 0; i < lampCoords.length; i++) {
      const [lx, ly, lz] = lampCoords[i];
      dummy.position.set(lx, ly + 3.6, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, ly + 7.25, lz);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    bulbInst.computeBoundingSphere();
    parent.add(poleInst, bulbInst);

    // 5. Moving Street Cars (White Headlights + Red Taillights flowing on Boulevard, Elevated Highway & City Grid)
    const carSpecs: RoadCarLane[] = [];
    // 4-lane Waterfront Boulevard continuous traffic (Z = 49, Y = 2.08)
    for (let i = 0; i < 28; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const inner = i % 4 < 2;
      carSpecs.push({
        axis: 'x',
        fixedCoord: 49.0,
        y: 2.08,
        laneOffset: dir > 0 ? (inner ? 2.6 : 6.4) : (inner ? -2.6 : -6.4),
        dir,
        min: -780,
        max: 780,
        pos: -760 + (i / 28) * 1520,
        speed: 14 + (i % 5) * 3.2,
      });
    }
    // 4-lane Elevated Highway Viaduct continuous fast traffic (Z = 78, Y = 12.18)
    for (let i = 0; i < 36; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const inner = i % 4 < 2;
      carSpecs.push({
        axis: 'x',
        fixedCoord: viaductZ,
        y: viaductY + 0.68,
        laneOffset: dir > 0 ? (inner ? 2.4 : 5.8) : (inner ? -2.4 : -5.8),
        dir,
        min: -770,
        max: 770,
        pos: -750 + (i / 36) * 1500,
        speed: 24 + (i % 5) * 4.5,
      });
    }
    // Rear city avenues traffic
    for (const az of [223, 523, 823]) {
      for (let i = 0; i < 12; i++) {
        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        carSpecs.push({
          axis: 'x',
          fixedCoord: az,
          y: 2.15,
          laneOffset: dir > 0 ? 3.2 : -3.2,
          dir,
          min: -1650,
          max: 1650,
          pos: -1600 + rand() * 3200,
          speed: 18 + rand() * 20,
        });
      }
    }
    for (const ax of [-495, 495, -950, 950]) {
      for (let i = 0; i < 10; i++) {
        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        carSpecs.push({
          axis: 'z',
          fixedCoord: ax,
          y: 2.15,
          laneOffset: dir > 0 ? 3.2 : -3.2,
          dir,
          min: -1450,
          max: 1650,
          pos: -1400 + rand() * 3000,
          speed: 16 + rand() * 22,
        });
      }
    }

    this.roadCars = carSpecs;
    const headMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#EAF4FF',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#FF4555',
      emissive: '#EF4444',
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    this.carHeadlightInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.42, 0.48), headMat, carSpecs.length);
    this.carTaillightInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.42, 0.48), tailMat, carSpecs.length);
    this.carHeadlightInst.frustumCulled = false;
    this.carTaillightInst.frustumCulled = false;
    this.updateRoadCars(0);
    parent.add(this.carHeadlightInst, this.carTaillightInst);
  }

  private updateRoadCars(dt: number): void {
    if (!this.carHeadlightInst || !this.carTaillightInst || this.roadCars.length === 0) return;
    const d = this.carDummy;
    for (let i = 0; i < this.roadCars.length; i++) {
      const c = this.roadCars[i];
      c.pos += c.dir * c.speed * dt;
      if (c.dir > 0 && c.pos > c.max) c.pos = c.min;
      if (c.dir < 0 && c.pos < c.min) c.pos = c.max;

      const frontOffset = c.dir * 2.1;
      const rearOffset = -c.dir * 2.1;
      if (c.axis === 'x') {
        d.rotation.set(0, Math.PI * 0.5, 0);
        d.position.set(c.pos + frontOffset, c.y, c.fixedCoord + c.laneOffset);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.carHeadlightInst.setMatrixAt(i, d.matrix);

        d.position.set(c.pos + rearOffset, c.y, c.fixedCoord + c.laneOffset);
        d.updateMatrix();
        this.carTaillightInst.setMatrixAt(i, d.matrix);
      } else {
        d.rotation.set(0, 0, 0);
        d.position.set(c.fixedCoord + c.laneOffset, c.y, c.pos + frontOffset);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.carHeadlightInst.setMatrixAt(i, d.matrix);

        d.position.set(c.fixedCoord + c.laneOffset, c.y, c.pos + rearOffset);
        d.updateMatrix();
        this.carTaillightInst.setMatrixAt(i, d.matrix);
      }
    }
    this.carHeadlightInst.instanceMatrix.needsUpdate = true;
    this.carTaillightInst.instanceMatrix.needsUpdate = true;
  }

  /**
   * Optional zero-API static local GeoJSON map footprint loader.
   * Drop any real-world building/road .geojson into public/maps/ and call loadLocalCityGeoJSON('/maps/your-city.geojson').
   * Extrudes Polygon/MultiPolygon buildings locally with the exact same TSL night facade shader.
   */
  public async loadLocalCityGeoJSON(url: string): Promise<boolean> {
    try {
      const res = await fetch(url);
      if (!res.ok) return false;
      const data = (await res.json()) as LocalGeoJsonCollection;
      if (!data || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
        return false;
      }

      // Auto-detect dataset center from first valid coordinate
      let centerLon: number | null = null;
      let centerLat: number | null = null;
      for (const f of data.features) {
        const g = f.geometry;
        if (!g) continue;
        if (g.type === 'Polygon') {
          const rings = g.coordinates as number[][][];
          if (rings[0]?.[0]?.length >= 2) {
            centerLon = rings[0][0][0];
            centerLat = rings[0][0][1];
            break;
          }
        } else if (g.type === 'LineString') {
          const pts = g.coordinates as number[][];
          if (pts[0]?.length >= 2) {
            centerLon = pts[0][0];
            centerLat = pts[0][1];
            break;
          }
        }
      }
      if (centerLon === null || centerLat === null) return false;

      if (this.geoJsonGroup) {
        this.group.remove(this.geoJsonGroup);
        this.disposeObjectTree(this.geoJsonGroup);
      }
      const root = new THREE.Group();
      root.name = 'localGeoJsonCity';
      const roadMat = new THREE.LineBasicMaterial({ color: '#FFB84D', transparent: true, opacity: 0.45 });

      const extrudeRing = (ring: number[][], height: number) => {
        if (ring.length < 3) return;
        const shape = new THREE.Shape();
        for (let i = 0; i < ring.length; i++) {
          const [mx, mz] = projectLonLatToMeters(ring[i][0], ring[i][1], centerLon!, centerLat!);
          // Shape lies in XY then rotates -90deg around X so shape Y maps to -Z
          if (i === 0) shape.moveTo(mx, -mz);
          else shape.lineTo(mx, -mz);
        }
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, this.geoJsonFacadeMat);
        mesh.position.y = 1.4;
        root.add(mesh);
      };

      let built = 0;
      for (const f of data.features) {
        const g = f.geometry;
        if (!g) continue;
        const props = f.properties ?? {};
        const rawH = Number(props.height);
        const rawLevels = Number(props['building:levels']);
        const height =
          Number.isFinite(rawH) && rawH > 0
            ? Math.max(3, Math.round(rawH / 3) * 3)
            : Number.isFinite(rawLevels) && rawLevels > 0
              ? Math.max(3, Math.round(rawLevels) * 3)
              : 18;

        if (g.type === 'Polygon') {
          const rings = g.coordinates as number[][][];
          if (rings[0]) {
            extrudeRing(rings[0], height);
            built++;
          }
        } else if (g.type === 'MultiPolygon') {
          const polys = g.coordinates as number[][][][];
          for (const poly of polys) {
            if (poly[0]) {
              extrudeRing(poly[0], height);
              built++;
            }
          }
        } else if (g.type === 'LineString') {
          const coords = g.coordinates as number[][];
          const verts: number[] = [];
          for (const pt of coords) {
            const [mx, mz] = projectLonLatToMeters(pt[0], pt[1], centerLon, centerLat);
            verts.push(mx, 1.55, mz);
          }
          if (verts.length >= 6) {
            const lg = new THREE.BufferGeometry();
            lg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
            root.add(new THREE.Line(lg, roadMat));
          }
        } else if (g.type === 'MultiLineString') {
          const lines = g.coordinates as number[][][];
          for (const coords of lines) {
            const verts: number[] = [];
            for (const pt of coords) {
              const [mx, mz] = projectLonLatToMeters(pt[0], pt[1], centerLon, centerLat);
              verts.push(mx, 1.55, mz);
            }
            if (verts.length >= 6) {
              const lg = new THREE.BufferGeometry();
              lg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
              root.add(new THREE.Line(lg, roadMat));
            }
          }
        }
      }

      if (built === 0) {
        this.disposeObjectTree(root);
        return false;
      }

      this.geoJsonGroup = root;
      this.group.add(root);
      return true;
    } catch {
      return false;
    }
  }

  /** Helper placing a cylindrical steel beam precisely between any two 3D points */
  private addSteelStrut(
    parent: THREE.Group,
    a: THREE.Vector3,
    b: THREE.Vector3,
    radius: number,
    mat: THREE.Material,
  ): void {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.05) return;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
  }

  /**
   * Extends both ends of a major bridge seamlessly past its pylons (±startHalfX → ±endHalfX)
   * with continuous roadway decks, steel guardrails, concrete approach piers into the seabed,
   * solid embankment abutments/tunnel portals, and warm overhead cobra-head streetlamps.
   */
  private addApproachViaduct(
    parent: THREE.Group,
    startHalfX: number,
    endHalfX: number,
    deckY: number,
    width: number,
    concreteMat: THREE.Material,
    steelMat: THREE.Material,
    withLights = true,
    groundOffsetY = 0,
  ): void {
    const extLen = Math.max(40, endHalfX - startHalfX);
    const guardMat = new THREE.MeshStandardMaterial({
      color: '#4B5568',
      roughness: 0.45,
      metalness: 0.72,
    });
    const roadMat = new THREE.MeshStandardMaterial({
      color: '#1A202B',
      roughness: 0.85,
      metalness: 0.08,
    });
    const embankmentMat = new THREE.MeshStandardMaterial({
      color: '#171C26',
      roughness: 0.94,
      metalness: 0.03,
    });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#FFF4D6',
      emissive: '#FFBE68',
      emissiveIntensity: 1.65,
    });
    const tunnelDarkMat = new THREE.MeshBasicMaterial({ color: '#05070C' });

    const pierPositions: number[] = [];
    const lampPositions: number[] = [];

    [-1, 1].forEach((side) => {
      const centerX = side * (startHalfX + extLen * 0.5);
      // Continuous structural viaduct deck slab & dark asphalt riding surface
      const slab = new THREE.Mesh(new THREE.BoxGeometry(extLen, 2.6, width), concreteMat);
      slab.position.set(centerX, deckY - 0.1, 0);
      const asphalt = new THREE.Mesh(new THREE.BoxGeometry(extLen, 0.25, width - 1.2), roadMat);
      asphalt.position.set(centerX, deckY + 1.25, 0);
      parent.add(slab, asphalt);

      // Continuous front & back steel guardrails running full viaduct length
      [-1, 1].forEach((zSide) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(extLen + startHalfX * 0.02, 0.78, 0.35), guardMat);
        rail.position.set(centerX, deckY + 1.65, zSide * (width * 0.5 - 0.28));
        parent.add(rail);
      });

      // Solid tapered concrete approach embankment / headland ramp tying roadway into land out of sight
      const embStart = Math.max(startHalfX + 185, 310);
      const embLen = Math.max(80, endHalfX - embStart + 80);
      const embH = Math.max(8, deckY - groundOffsetY + 2);
      const embankment = new THREE.Mesh(new THREE.BoxGeometry(embLen, embH, width + 36), embankmentMat);
      embankment.position.set(side * (embStart + embLen * 0.5 - 20), groundOffsetY + embH * 0.5 - 3, 0);
      parent.add(embankment);

      // Portal arch framing where the approach highway enters the coastal hillside / city tunnel
      const portalX = side * Math.min(endHalfX - 110, 560);
      const portalOuter = new THREE.Mesh(new THREE.BoxGeometry(10, 14, width + 10), concreteMat);
      portalOuter.position.set(portalX, deckY + 5.5, 0);
      const portalInner = new THREE.Mesh(new THREE.BoxGeometry(10.4, 7.6, width - 1.5), tunnelDarkMat);
      portalInner.position.set(portalX, deckY + 4.4, 0);
      parent.add(portalOuter, portalInner);

      // Record pier & streetlamp coordinates along this wing
      for (let x = startHalfX + 36; x <= endHalfX - 24; x += 48) {
        pierPositions.push(side * x);
      }
      if (withLights) {
        for (let x = startHalfX + 24; x <= endHalfX - 40; x += 56) {
          lampPositions.push(side * x);
        }
      }
    });

    // Instanced concrete approach piers dropping solidly into seabed (y = -8 relative to world)
    const pierH = Math.max(12, deckY - groundOffsetY + 9);
    const pierGeo = new THREE.BoxGeometry(3.6, pierH, width * 0.72);
    const pierInst = new THREE.InstancedMesh(pierGeo, concreteMat, pierPositions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pierPositions.length; i++) {
      dummy.position.set(pierPositions[i], deckY - pierH * 0.5 - 1.0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pierInst.setMatrixAt(i, dummy.matrix);
    }
    pierInst.instanceMatrix.needsUpdate = true;
    pierInst.computeBoundingSphere();
    parent.add(pierInst);

    // Instanced cobra-head streetlamps lining both edges of the approach viaducts
    if (withLights && lampPositions.length > 0) {
      const totalLamps = lampPositions.length * 2;
      const poleInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 6.2, 0.28), steelMat, totalLamps);
      const bulbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.3, 0.55), lampMat, totalLamps);
      let idx = 0;
      for (const lx of lampPositions) {
        for (const zSide of [-1, 1]) {
          const lz = zSide * (width * 0.5 - 0.5);
          dummy.position.set(lx, deckY + 4.3, lz);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          poleInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(lx, deckY + 7.45, lz - zSide * 0.45);
          dummy.updateMatrix();
          bulbInst.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }
      poleInst.instanceMatrix.needsUpdate = true;
      bulbInst.instanceMatrix.needsUpdate = true;
      poleInst.computeBoundingSphere();
      bulbInst.computeBoundingSphere();
      parent.add(poleInst, bulbInst);
    }
  }

  /**
   * Builds an authentic Sydney Opera House sharp-pointed spherical-triangle sail vault:
   * crisp curved leading ridge, ribbed ceramic vault shell panels, and optional recessed dark glass curtain wall.
   */
  private createOperaSailVault(
    height: number,
    width: number,
    depth: number,
    shellMat: THREE.Material,
    ribMat: THREE.Material,
    glassMat: THREE.Material | null,
    mullionMat: THREE.Material | null,
  ): THREE.Group {
    const group = new THREE.Group();
    const uSegs = 12;
    const vSegs = 10;

    // Parametric sharp-pointed vault: front & back faces meet along a curved knife-edge apex spine!
    const positions: number[] = [];
    const indices: number[] = [];
    const spinePts: THREE.Vector3[] = [];

    for (let j = 0; j <= vSegs; j++) {
      const v = j / vSegs; // 0 = base front corner, 1 = rear base hinge
      // Iconic sweeping pointed arch rising sharply to a high tilted prow at v ~ 0.14
      const apexX = THREE.MathUtils.lerp(-depth * 0.18, depth * 0.72, Math.pow(v, 0.92));
      const apexY = Math.sin(Math.pow(v, 0.58) * Math.PI) * height * (1 - v * 0.18);
      spinePts.push(new THREE.Vector3(apexX, Math.max(0.05, apexY), 0));

      for (let i = 0; i <= uSegs; i++) {
        const u = (i / uSegs) * 2 - 1; // -1 = left wing base, 0 = sharp crest ridge, +1 = right wing base
        const au = Math.abs(u);
        // Sharp pointed cross-section crease at u = 0 (convex gothic sail profile, NOT a round egg!)
        const heightFalloff = Math.pow(1 - au, 1.38);
        const sidePinch = Math.sin(Math.pow(v, 0.72) * Math.PI);
        const py = apexY * heightFalloff;
        const px = apexX + au * depth * (0.14 + 0.12 * v);
        const pz = u * (width * 0.5) * (0.28 + 0.72 * sidePinch);
        positions.push(px, Math.max(0, py), pz);
      }
    }

    const row = uSegs + 1;
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < uSegs; i++) {
        const a = j * row + i;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const shell = new THREE.Mesh(geo, shellMat);
    group.add(shell);

    // Prominent sharp leading ridge rib running up the crest of the sail vault
    if (spinePts.length >= 2) {
      const crest = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spinePts), 16, Math.max(0.14, width * 0.024), 6, false),
        ribMat,
      );
      group.add(crest);
    }

    // Subtle radial architectural vault ribs arcing down the ceramic shell cheeks
    for (const rIdx of [3, 6, 8]) {
      if (rIdx >= vSegs) continue;
      const ribPts: THREE.Vector3[] = [];
      for (let i = 0; i <= uSegs; i++) {
        const pIdx = (rIdx * row + i) * 3;
        ribPts.push(new THREE.Vector3(positions[pIdx], positions[pIdx + 1], positions[pIdx + 2]));
      }
      const rib = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 12, Math.max(0.06, width * 0.011), 5, false),
        ribMat,
      );
      group.add(rib);
    }

    // Dark recessed glass curtain wall tucked right inside the triangular front mouth facing the water
    if (glassMat) {
      const mouthPts: number[] = [];
      const mouthIdx: number[] = [];
      const mouthSlice = 2; // slightly recessed inside the leading edge overhang
      const apexPIdx = (mouthSlice * row + Math.floor(uSegs / 2)) * 3;
      const apexX = positions[apexPIdx] + depth * 0.06;
      const apexY = positions[apexPIdx + 1] * 0.9;
      mouthPts.push(apexX, apexY, 0);
      mouthPts.push(apexX + depth * 0.04, 0, -width * 0.34);
      mouthPts.push(apexX + depth * 0.04, 0, width * 0.34);
      mouthIdx.push(0, 1, 2);

      const mGeo = new THREE.BufferGeometry();
      mGeo.setAttribute('position', new THREE.Float32BufferAttribute(mouthPts, 3));
      mGeo.setIndex(mouthIdx);
      mGeo.computeVertexNormals();
      group.add(new THREE.Mesh(mGeo, glassMat));

      if (mullionMat) {
        for (const frac of [-0.6, -0.3, 0, 0.3, 0.6]) {
          const z = frac * width * 0.34;
          const topY = apexY * (1 - Math.abs(frac) * 0.96);
          const m = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, Math.max(0.8, topY), 0.14),
            mullionMat,
          );
          m.position.set(apexX + depth * 0.025, topY * 0.5, z);
          group.add(m);
        }
      }
    }

    return group;
  }

  public update(
    elapsedTime: number,
    dt = 0.016,
    musicLowEnergy = 0,
    skyBounceColor?: THREE.Color,
    skyBounceIntensity = 0,
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const beatPulse = Math.max(0, Math.min(1, musicLowEnergy));

    // Sync TSL uniforms for instanced crowd sway, cheering phone/lightstick wave, shoreline mist, and facade sky bounce
    this.uTime.value = elapsedTime;
    this.uMusicLow.value = beatPulse;
    if (skyBounceColor) {
      this.uSkyBounceColor.value.copy(skyBounceColor);
    }
    const clampedSkyBounce = Math.max(0, Math.min(1.6, skyBounceIntensity));
    this.uSkyBounceIntensity.value = clampedSkyBounce;

    // Crowd reaction peaks right after big high-altitude breaks and settles gracefully over ~2.2s
    const burstTrigger = Math.max(0, (clampedSkyBounce - 0.16) * 1.35);
    if (burstTrigger > this.crowdReactionEnergy) {
      this.crowdReactionEnergy = Math.min(1.0, this.crowdReactionEnergy + (burstTrigger - this.crowdReactionEnergy) * Math.min(1, clampedDt * 8.5));
    } else {
      this.crowdReactionEnergy = Math.max(0, this.crowdReactionEnergy - clampedDt * 0.44);
    }
    this.uBurstReaction.value = Math.min(1.0, this.crowdReactionEnergy + beatPulse * 0.14);

    if (this.rotatingWheel) {
      this.rotatingWheel.rotation.z = elapsedTime * (0.075 + beatPulse * 0.04);
    }

    // Color-cycling LED spokes & rim glow on Manila Bay Ferris Wheel
    if (this.wheelSpokeGlowMat) {
      const hue = (elapsedTime * 0.048) % 1;
      this.wheelSpokeGlowMat.emissive.setHSL(hue, 0.88, 0.56);
      this.wheelSpokeGlowMat.emissiveIntensity = 1.45 + 0.35 * Math.sin(elapsedTime * 2.4) + beatPulse * 1.1;
    }
    if (this.wheelRimGlowMat) {
      const rimHue = (elapsedTime * 0.048 + 0.55) % 1;
      this.wheelRimGlowMat.emissive.setHSL(rimHue, 0.82, 0.58);
      this.wheelRimGlowMat.emissiveIntensity = 1.6 + beatPulse * 0.9;
    }
    if (this.moaGlobeMat) {
      const globeHue = 0.55 + 0.08 * Math.sin(elapsedTime * 0.35);
      this.moaGlobeMat.emissive.setHSL(globeHue, 0.85, 0.52);
      this.moaGlobeMat.emissiveIntensity = 1.55 + 0.35 * Math.sin(elapsedTime * 1.9) + beatPulse * 0.95;
    }

    // Gentle harbor swell bobbing on all floating steel barges
    for (let i = 0; i < this.floatingBarges.length; i++) {
      const b = this.floatingBarges[i];
      b.obj.position.y = b.baseY + Math.sin(elapsedTime * 1.25 + b.phase) * 0.14;
      b.obj.rotation.z = Math.sin(elapsedTime * 0.9 + b.phase) * 0.018;
      b.obj.rotation.x = Math.cos(elapsedTime * 1.1 + b.phase) * 0.012;
    }

    // Blinking red maritime warning beacons + smoothly pulsing rooftop skyscraper aviation beacons
    const pulse = Math.sin(elapsedTime * 3.4) > 0.25 ? 2.6 + beatPulse * 1.2 : 0.35 + beatPulse * 0.65;
    for (let i = 0; i < this.beaconMaterials.length; i++) {
      this.beaconMaterials[i].emissiveIntensity = pulse;
    }
    const aviationPulse = 1.35 + 1.45 * (0.5 + 0.5 * Math.sin(elapsedTime * 2.1));
    for (let i = 0; i < this.skylineBeaconMaterials.length; i++) {
      this.skylineBeaconMaterials[i].emissiveIntensity = aviationPulse;
    }

    if (this.promenadeGlowMaterial) {
      this.promenadeGlowMaterial.emissiveIntensity = 2.1 + beatPulse * 1.35;
    }

    // Subtle Dubai spire / skyline LED shimmer synced with music bass
    for (let i = 0; i < this.ledBandMaterials.length; i++) {
      this.ledBandMaterials[i].emissiveIntensity =
        1.45 + 0.5 * Math.sin(elapsedTime * 1.8 + i * 2.1) + beatPulse * 1.65;
    }

    // Reactive barge LED firing rails (calm green armed -> bright amber-white flash on shot)
    this.bargeLedMap.forEach((slot) => {
      if (slot.flash > 0.005) {
        slot.flash = Math.max(0, slot.flash - clampedDt * 3.8);
        slot.mat.emissive.setRGB(
          THREE.MathUtils.lerp(0.06, 1.0, slot.flash),
          THREE.MathUtils.lerp(0.72, 0.78, slot.flash),
          THREE.MathUtils.lerp(0.5, 0.22, slot.flash),
        );
        slot.mat.emissiveIntensity = 1.8 + slot.flash * 4.2;
      } else {
        slot.mat.emissive.set('#10B981');
        slot.mat.emissiveIntensity = 1.55 + beatPulse * 0.8;
      }
    });

    // Move harbor ferries / yakatabune pleasure boats with gentle roll
    for (let i = 0; i < this.vessels.length; i++) {
      const v = this.vessels[i];
      v.root.position.x += v.dir * v.speed * clampedDt;
      if (v.dir > 0 && v.root.position.x > v.xMax) v.root.position.x = v.xMin;
      if (v.dir < 0 && v.root.position.x < v.xMin) v.root.position.x = v.xMax;
      v.root.position.y = v.baseY + Math.sin(elapsedTime * 1.8 + v.phase) * 0.08;
      v.root.rotation.z = Math.sin(elapsedTime * 1.5 + v.phase) * 0.02;
    }

    // Move distant city/bridge traffic light streaks + 5km instanced cars
    for (let i = 0; i < this.trafficStreaks.length; i++) {
      const t = this.trafficStreaks[i];
      t.mesh.position.x += t.dir * t.speed * clampedDt;
      if (t.dir > 0 && t.mesh.position.x > t.xMax) t.mesh.position.x = t.xMin;
      if (t.dir < 0 && t.mesh.position.x < t.xMin) t.mesh.position.x = t.xMax;
    }
    this.updateRoadCars(clampedDt);

    // Gentle dancing animation for Dubai lagoon fountain jets
    for (let i = 0; i < this.fountainJets.length; i++) {
      const fj = this.fountainJets[i];
      const h = fj.baseH * (0.58 + 0.42 * Math.sin(elapsedTime * 2.3 + fj.phase) + beatPulse * 0.45);
      fj.mesh.scale.y = Math.max(2, h);
      fj.mesh.position.y = h * 0.5;
    }

    // Gentle bobbing on anchored offshore spectator flotilla boats
    for (let i = 0; i < this.anchoredBoats.length; i++) {
      const b = this.anchoredBoats[i];
      b.obj.position.y = b.baseY + Math.sin(elapsedTime * 1.3 + b.phase) * 0.1;
      b.obj.rotation.z = Math.sin(elapsedTime * 1.0 + b.phase) * 0.022;
    }

    // Subtle color cycle on Tokyo Skytree observation deck illumination
    if (this.skytreeDeckMat) {
      const h = 0.54 + 0.14 * Math.sin(elapsedTime * 0.18);
      this.skytreeDeckMat.emissive.setHSL(h, 0.85, 0.6);
      this.skytreeDeckMat.emissiveIntensity = 1.7 + beatPulse * 0.85;
    }
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  public dispose(): void {
    this.disposeObjectTree(this.staticPromenadeGroup);
    if (this.venueLandmarksGroup) this.disposeObjectTree(this.venueLandmarksGroup);
    if (this.geoJsonGroup) this.disposeObjectTree(this.geoJsonGroup);
    if (this.bargeGroup) this.disposeObjectTree(this.bargeGroup);
    if (this.trajectoryGroup) this.disposeObjectTree(this.trajectoryGroup);
    this.glassFacadeMat.dispose();
    this.concreteFacadeMat.dispose();
    this.geoJsonFacadeMat.dispose();
    this.sharedTileTex.dispose();
    this.warmLightPoolTex.dispose();
    this.windowWarmTex.dispose();
    this.windowCoolTex.dispose();
    this.windowLateTex.dispose();
    this.windowMediaTex.dispose();
    this.neonCyanTex.dispose();
    this.neonRoseTex.dispose();
    this.festivalScreenTex.dispose();
  }
}
