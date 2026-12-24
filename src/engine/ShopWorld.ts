import * as THREE from 'three/webgpu';
import { DISPLAY_SLOT_COUNT, resolveDisplayProduct } from '../data/storeLife';
import {
  InteractionKind,
  InteractionTarget,
  InventoryMap,
  PartyComboBox,
  ShopUpgradeId,
  StoreTier,
  TrophyRecord,
} from '../types/pyro';

export interface CounterAnchor {
  x: number;
  z: number;
  customerX: number;
  customerZ: number;
  workbenchX: number;
  workbenchZ: number;
  camPos: [number, number, number];
  camTarget: [number, number, number];
}

export function getCounterAnchorForTier(tier: StoreTier): CounterAnchor {
  const floorY = 1.64;
  if (tier === 1) {
    return {
      x: -3.4,
      z: 16.05,
      customerX: -3.4,
      customerZ: 14.78,
      workbenchX: -1.15,
      workbenchZ: 16.55,
      camPos: [-2.85, floorY + 1.98, 18.15],
      camTarget: [-3.35, floorY + 1.04, 15.65],
    };
  }
  if (tier === 2) {
    return {
      x: -3.1,
      z: 16.55,
      customerX: -3.1,
      customerZ: 15.28,
      workbenchX: -0.65,
      workbenchZ: 17.05,
      camPos: [-2.55, floorY + 2.02, 18.65],
      camTarget: [-3.05, floorY + 1.06, 16.1],
    };
  }
  if (tier === 3) {
    return {
      x: -4.2,
      z: 16.95,
      customerX: -4.2,
      customerZ: 15.68,
      workbenchX: -1.7,
      workbenchZ: 17.45,
      camPos: [-3.65, floorY + 2.05, 19.1],
      camTarget: [-4.15, floorY + 1.08, 16.5],
    };
  }
  // Tiers 4, 5 & 6 Flagship Boutique, Grand HQ & International Pavilion
  return {
    x: -4.0,
    z: 17.8,
    customerX: -4.0,
    customerZ: 16.48,
    workbenchX: -1.45,
    workbenchZ: 18.25,
    camPos: [-3.4, floorY + 2.06, 19.95],
    camTarget: [-3.95, floorY + 1.08, 17.3],
  };
}

export interface WorldInteractable {
  kind: InteractionKind;
  label: string;
  sublabel: string;
  position: THREE.Vector3;
  radius: number;
  mesh: THREE.Object3D;
  beacon: THREE.Mesh;
}

interface DisplaySlotRuntime {
  slotIndex: number;
  root: THREE.Group;
  padMat: THREE.MeshStandardMaterial;
  propGroup: THREE.Group;
  hitMesh: THREE.Mesh;
  localOffset: THREE.Vector3;
  lastSignature: string;
}

/** Procedural warm oak herringbone parquet floor texture */
function createHerringboneOakTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#62462E';
  ctx.fillRect(0, 0, 512, 512);

  const step = 64;
  for (let y = -step; y < 512 + step; y += step) {
    for (let x = -step; x < 512 + step; x += step) {
      const idx = Math.abs(x * 7 + y * 13);
      const toneA = 104 + (idx % 24);
      const toneB = 88 + ((idx * 3) % 24);

      ctx.fillStyle = `rgb(${toneA + 24}, ${toneA + 2}, ${toneA - 22})`;
      ctx.fillRect(x, y, step, step * 0.48);
      ctx.strokeStyle = 'rgba(34, 22, 12, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, step, step * 0.48);

      ctx.fillStyle = `rgb(${toneB + 22}, ${toneB}, ${toneB - 24})`;
      ctx.fillRect(x + step * 0.5, y + step * 0.5, step * 0.48, step);
      ctx.strokeRect(x + step * 0.5, y + step * 0.5, step * 0.48, step);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

/** Procedural dark-veined Nero Marquina luxury marble countertop texture */
function createDarkMarbleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1B1F27';
  ctx.fillRect(0, 0, 512, 256);

  for (let v = 0; v < 22; v++) {
    const isGoldVein = v % 4 === 0;
    ctx.strokeStyle = isGoldVein
      ? `rgba(224, 182, 108, ${0.22 + (v % 3) * 0.08})`
      : `rgba(218, 224, 236, ${0.14 + (v % 4) * 0.05})`;
    ctx.lineWidth = 1 + (v % 3) * 0.7;
    ctx.beginPath();
    let y = Math.random() * 256;
    ctx.moveTo(0, y);
    for (let x = 32; x <= 512; x += 32) {
      y += (Math.random() - 0.5) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural warm travertine stone cladding texture */
function createTravertineTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#DFD4C2';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 6) {
    const shade = 212 + Math.floor(Math.sin(y * 0.18) * 12 + Math.random() * 10);
    ctx.fillStyle = `rgba(${shade}, ${shade - 10}, ${shade - 24}, 0.55)`;
    ctx.fillRect(0, y, 256, 4);
  }
  ctx.strokeStyle = 'rgba(110, 98, 82, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 126);
  ctx.strokeRect(1, 129, 254, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  return tex;
}

/** Backlit architectural gold fascia signboard */
function createLuxurySignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#10141E';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = '#F5A623';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, 1000, 168);

  ctx.fillStyle = '#FFF5DE';
  ctx.font = '700 68px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P Y R O   E M P I R E', 512, 78);

  ctx.fillStyle = '#F5A623';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('FLAGSHIP PYROTECHNIC ATELIER  ·  HANABI GALLERY  ·  GLOBAL FESTIVALS', 512, 140);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Custom tier signboard texture (hand-painted stall board, kiosk safety sign, showroom fascia, HQ crest) */
function createTierSignTexture(
  bgHex: string,
  borderHex: string,
  title: string,
  subtitle: string,
  titleHex = '#FFF5DE',
  subHex = '#F5A623',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 768, 192);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 748, 172);
  ctx.fillStyle = titleHex;
  ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 384, 76);
  ctx.fillStyle = subHex;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 384, 138);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Framed technical blueprint cross-section of a spherical Japanese Hanabi shell */
function createShellBlueprintTexture(title: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0D1E36';
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = 'rgba(130, 185, 245, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 384);
    ctx.stroke();
  }
  for (let y = 0; y < 384; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#B8DCFF';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 484, 356);

  const cx = 205;
  const cy = 190;
  ctx.strokeStyle = '#E6F2FF';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#FCD34D';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 70, cy + Math.sin(a) * 70, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#60A5FA';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#F87171';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy + 128);
  ctx.stroke();

  ctx.fillStyle = '#E6F2FF';
  ctx.font = '700 18px sans-serif';
  ctx.fillText(title, 332, 66);
  ctx.font = '500 13px monospace';
  ctx.fillStyle = '#A8CCF0';
  ctx.fillText('01. KRAFT SHELL CASING', 332, 114);
  ctx.fillText('02. OUTER STAR RING', 332, 148);
  ctx.fillText('03. PISTIL CORE CHARGE', 332, 182);
  ctx.fillText('04. SPOLETTE TIME FUSE', 332, 216);
  ctx.fillText('05. BLACK POWDER LIFT', 332, 250);
  ctx.fillText('CALIBER: 300MM / 12 IN', 332, 306);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoutiqueBoxTexture(label: string, accent: string, bg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 160, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 140, 140);
  ctx.fillStyle = accent;
  ctx.fillRect(10, 22, 140, 24);
  ctx.fillStyle = '#F5F2EB';
  ctx.font = '700 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 80, 94);
  ctx.fillStyle = accent;
  ctx.font = '600 12px monospace';
  ctx.fillText('PYRO EMPIRE', 80, 126);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Glowing Double-Height Luxury Flagship Retail Boutique (three/webgpu):
 * - Floor-to-ceiling frameless glass facade with dark bronze mullions & warm travertine piers
 * - Cantilevered dark canopy with recessed 2700K downlights & backlit gold "PYRO EMPIRE" fascia
 * - Warm 2700K-3000K interior: herringbone oak floor, dark-veined marble checkout counter,
 *   opal-brass pendants, floating LED walnut shelves, glass Japanese Hanabi collector's vitrine & framed blueprints
 */
export class ShopWorld {
  public readonly group = new THREE.Group();
  public readonly interactables: WorldInteractable[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly upgradeGroups: Partial<Record<ShopUpgradeId, THREE.Group>> = {};
  private readonly rotatingCollectorOrbs: THREE.Object3D[] = [];
  private readonly trophySlots: THREE.Group[] = [];
  private readonly beaconsGroup = new THREE.Group();
  private readonly tier1Group = new THREE.Group();
  private readonly tier2Group = new THREE.Group();
  private readonly tier3Group = new THREE.Group();
  private readonly flagshipGroup = new THREE.Group();
  private readonly tier5CrownGroup = new THREE.Group();
  private readonly tier6PavilionGroup = new THREE.Group();
  // Interactive Counter Display Table, Back-Room Workbench & Universal Visible Storefront Props (all tiers!)
  private readonly displayTableGroup = new THREE.Group();
  private readonly tableTierBase1 = new THREE.Group();
  private readonly tableTierBase23 = new THREE.Group();
  private readonly tableTierBase45 = new THREE.Group();
  private readonly tableGlassCaseLight = new THREE.Group();
  private readonly displaySlots: DisplaySlotRuntime[] = [];
  private readonly workbenchGroup = new THREE.Group();
  private readonly workbenchHitMesh: THREE.Mesh;
  private readonly universalPropGroups: Partial<Record<ShopUpgradeId, THREE.Group>> = {};
  private readonly universalPropsAnchor = new THREE.Group();
  private readonly raycastTargets: THREE.Object3D[] = [];
  private hoveredSlotIndex: number | null = null;
  private workbenchHovered = false;
  private workbenchLampMat: THREE.MeshStandardMaterial | null = null;
  private currentStoreTier: StoreTier = 1;
  private ownedUpgrades: ShopUpgradeId[] = [];

  constructor() {
    const floorY = 1.64;
    const boutiqueHeight = 7.4;

    const oakTex = createHerringboneOakTexture();
    const darkMarbleTex = createDarkMarbleTexture();
    const travertineTex = createTravertineTexture();
    const signTex = createLuxurySignTexture();
    const blueprintTexA = createShellBlueprintTexture('WARIMONO 12"');
    const blueprintTexB = createShellBlueprintTexture('YONSHAKUDAMA');
    const cakeTexA = createBoutiqueBoxTexture('HANABI', '#E14E42', '#1B1516');
    const cakeTexB = createBoutiqueBoxTexture('LIUYANG', '#F5A623', '#231A12');
    const cakeTexC = createBoutiqueBoxTexture('VALENCIA', '#38BDF8', '#12202E');
    const cakeTexD = createBoutiqueBoxTexture('MALTA', '#C084FC', '#1E1529');

    this.disposables.push(
      oakTex,
      darkMarbleTex,
      travertineTex,
      signTex,
      blueprintTexA,
      blueprintTexB,
      cakeTexA,
      cakeTexB,
      cakeTexC,
      cakeTexD,
    );

    const oakFloorMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.42, metalness: 0.08 });
    const travertineMat = new THREE.MeshStandardMaterial({ map: travertineTex, roughness: 0.74, metalness: 0.04 });
    const darkMarbleMat = new THREE.MeshStandardMaterial({ map: darkMarbleTex, roughness: 0.14, metalness: 0.16 });
    const walnutMat = new THREE.MeshStandardMaterial({ color: '#3E2A1C', roughness: 0.48, metalness: 0.08 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#211C18', roughness: 0.3, metalness: 0.86 });
    const brushedBrassMat = new THREE.MeshStandardMaterial({ color: '#E3BA68', roughness: 0.2, metalness: 0.94 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#151922', roughness: 0.58, metalness: 0.38 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#455061', roughness: 0.34, metalness: 0.86 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#D8ECFC',
      roughness: 0.06,
      metalness: 0.18,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    const upperGlowGlassMat = new THREE.MeshStandardMaterial({
      color: '#FFE6BE',
      emissive: new THREE.Color('#FFB861'),
      emissiveIntensity: 0.42,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const coveWarmMat = new THREE.MeshStandardMaterial({
      color: '#FFF8EA',
      emissive: new THREE.Color('#FFC66D'),
      emissiveIntensity: 2.6,
      roughness: 0.18,
    });
    const kraftMat = new THREE.MeshStandardMaterial({ color: '#C8A274', roughness: 0.82 });
    const oliveLeafMat = new THREE.MeshStandardMaterial({ color: '#3C5B40', roughness: 0.76 });

    this.disposables.push(
      oakFloorMat,
      travertineMat,
      darkMarbleMat,
      walnutMat,
      bronzeMat,
      brushedBrassMat,
      roofMat,
      steelMat,
      glassMat,
      upperGlowGlassMat,
      coveWarmMat,
      kraftMat,
      oliveLeafMat,
    );

    // 1. Flagship Boutique Footprint (X: -10..+10, Z: +12..+25) — Herringbone Oak Parquet Floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.14, 13.6), oakFloorMat);
    floor.position.set(0, floorY - 0.07, 18.5);
    this.group.add(floor);

    // Double-height travertine architectural back & side walls (7.4m tall)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(20.6, boutiqueHeight, 0.42), travertineMat);
    backWall.position.set(0, floorY + boutiqueHeight * 0.5, 25);
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, boutiqueHeight, 13.4), travertineMat);
    westWall.position.set(-10.0, floorY + boutiqueHeight * 0.5, 18.5);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, boutiqueHeight, 13.4), travertineMat);
    eastWall.position.set(10.0, floorY + boutiqueHeight * 0.5, 18.5);
    this.group.add(backWall, westWall, eastWall);

    // 2. Double-Height Frameless Glass Facade + Matte Dark Bronze Mullions + Warm Travertine Piers
    [-9.65, 9.65].forEach((px) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.38, boutiqueHeight + 0.15, 0.96), travertineMat);
      pier.position.set(px, floorY + boutiqueHeight * 0.5, 12.0);
      const uplight = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.14), coveWarmMat);
      uplight.position.set(px, floorY + 0.06, 11.45);
      const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.14, 1.02), brushedBrassMat);
      crownTrim.position.set(px, floorY + boutiqueHeight + 0.04, 12.0);
      this.group.add(pier, uplight, crownTrim);
    });

    // Ground-level frameless glass wings flanking wide open double doors (X: -2.45..+2.45)
    const glassL = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.45, 0.07), glassMat);
    glassL.position.set(-5.7, floorY + 2.22, 12.0);
    const glassR = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.45, 0.07), glassMat);
    glassR.position.set(5.7, floorY + 2.22, 12.0);
    this.group.add(glassL, glassR);

    // Open double bronze-framed glass doors swung invitingly inward
    [-2.42, 2.42].forEach((dx) => {
      const door = new THREE.Group();
      door.position.set(dx, floorY, 12.0);
      door.rotation.y = dx < 0 ? 1.15 : -1.15;
      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 0.06), glassMat);
      pane.position.set(dx < 0 ? 0.56 : -0.56, 1.8, 0);
      const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.09, 0.09), bronzeMat);
      frameTop.position.set(dx < 0 ? 0.56 : -0.56, 3.6, 0);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 8), brushedBrassMat);
      handle.position.set(dx < 0 ? 1.02 : -1.02, 1.45, -0.06);
      door.add(pane, frameTop, handle);
      this.group.add(door);
    });

    // Upper double-height glowing clerestory glass gallery facade (Y: +4.95..+7.15)
    const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(18.0, 2.15, 0.07), upperGlowGlassMat);
    upperGlass.position.set(0, floorY + 6.08, 12.0);
    this.group.add(upperGlass);

    // Vertical dark bronze mullions rising full double-height
    [-8.95, -5.7, -2.45, 2.45, 5.7, 8.95].forEach((mx) => {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, boutiqueHeight, 0.18), bronzeMat);
      mullion.position.set(mx, floorY + boutiqueHeight * 0.5, 12.0);
      this.group.add(mullion);
    });

    // Transom beam & dark architectural cantilevered awning with recessed 2700K downlights
    const transom = new THREE.Mesh(new THREE.BoxGeometry(21.4, 0.55, 0.65), bronzeMat);
    transom.position.set(0, floorY + 4.72, 12.0);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.34, 3.2), bronzeMat);
    canopy.position.set(0, floorY + 4.82, 10.6);
    const canopyBrassTrim = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.07, 3.28), brushedBrassMat);
    canopyBrassTrim.position.set(0, floorY + 4.65, 10.6);
    this.group.add(transom, canopy, canopyBrassTrim);

    // Recessed circular 2700K awning downlights illuminating the boutique promenade entrance
    const downlightGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12);
    for (let dx = -9; dx <= 9; dx += 2.25) {
      const dl = new THREE.Mesh(downlightGeo, coveWarmMat);
      dl.position.set(dx, floorY + 4.63, 10.2);
      this.group.add(dl);
    }

    // Glowing sculptural brass wall lanterns flanking the boutique double doors
    [-3.15, 3.15].forEach((lx) => {
      const lantern = new THREE.Group();
      lantern.position.set(lx, floorY + 2.55, 11.78);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.18), bronzeMat);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.44, 10), coveWarmMat);
      core.position.z = -0.14;
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 10), brushedBrassMat);
      capTop.position.set(0, 0.24, -0.14);
      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 10), brushedBrassMat);
      capBot.position.set(0, -0.24, -0.14);
      lantern.add(bracket, core, capTop, capBot);
      this.group.add(lantern);
    });

    // Double-height roof parapet slab + illuminated rooftop brass crown band
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(21.4, 0.48, 14.4), roofMat);
    roofSlab.position.set(0, floorY + boutiqueHeight + 0.18, 18.3);
    const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(21.55, 0.1, 14.55), brushedBrassMat);
    roofCrown.position.set(0, floorY + boutiqueHeight + 0.42, 18.3);
    this.group.add(roofSlab, roofCrown);

    // Backlit gold architectural fascia signboard ("PYRO EMPIRE") perched on the canopy
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 1.62),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#FFD88A'),
        emissiveIntensity: 1.05,
        roughness: 0.24,
        metalness: 0.42,
      }),
    );
    signBoard.position.set(0, floorY + 5.75, 9.05);
    signBoard.rotation.y = Math.PI;
    const signBacking = new THREE.Mesh(new THREE.BoxGeometry(8.98, 1.76, 0.22), bronzeMat);
    signBacking.position.set(0, floorY + 5.75, 9.18);
    this.group.add(signBoard, signBacking);

    // Symmetrical exterior travertine planters with sculpted olive/palm trees flanking entrance
    [-3.75, 3.75].forEach((px) => {
      const planter = new THREE.Group();
      planter.position.set(px, floorY, 10.65);
      const pot = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.82, 1.22), travertineMat);
      pot.position.y = 0.41;
      const rim = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.06, 1.28), brushedBrassMat);
      rim.position.y = 0.83;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.38, 8), walnutMat);
      trunk.position.y = 1.34;
      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1), oliveLeafMat);
      crown1.position.set(0, 2.12, 0);
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 1), oliveLeafMat);
      crown2.position.set(0.32, 2.34, 0.18);
      planter.add(pot, rim, trunk, crown1, crown2);
      this.group.add(planter);
    });

    // 3. Double-Height Warm 2700K Interior Cove Strips & Suspended Sculptural Opal-Brass Pendants
    const coveFront = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.08, 0.16), coveWarmMat);
    coveFront.position.set(0, floorY + boutiqueHeight - 0.2, 12.8);
    const coveBack = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.08, 0.16), coveWarmMat);
    coveBack.position.set(0, floorY + boutiqueHeight - 0.2, 24.4);
    this.group.add(coveFront, coveBack);

    [-5.4, 0, 5.4].forEach((lx) => {
      const pGroup = new THREE.Group();
      pGroup.position.set(lx, floorY + boutiqueHeight, 17.8);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.1, 8), brushedBrassMat);
      rod.position.y = -1.55;
      const brassShade = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.24, 16), brushedBrassMat);
      brassShade.position.y = -3.1;
      const opalGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), coveWarmMat);
      opalGlobe.position.y = -3.35;
      pGroup.add(rod, brassShade, opalGlobe);
      this.group.add(pGroup);

      // Warm 2700K interior pendant PointLight spilling welcoming amber light onto the baywalk
      const pt = new THREE.PointLight('#FFC77D', 42, 26, 1.45);
      pt.position.set(lx, floorY + 3.8, 17.4);
      this.group.add(pt);
    });

    // 4. Sculptural Dark-Veined Marble Checkout Counter with Brass Trim & POS Monitor (West Side)
    const counterGroup = new THREE.Group();
    counterGroup.position.set(-5.4, floorY, 17.8);

    const flutedBase = new THREE.Mesh(new THREE.BoxGeometry(3.65, 1.0, 1.22), walnutMat);
    flutedBase.position.y = 0.5;
    for (let s = -1.55; s <= 1.55; s += 0.31) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.94, 0.05), brushedBrassMat);
      slat.position.set(s, 0.5, -0.62);
      counterGroup.add(slat);
    }
    const marbleTop = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.12, 1.42), darkMarbleMat);
    marbleTop.position.y = 1.06;
    const brassReveal = new THREE.Mesh(new THREE.BoxGeometry(3.74, 0.045, 1.28), brushedBrassMat);
    brassReveal.position.y = 0.99;

    const posStand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.32, 10), bronzeMat);
    posStand.position.set(-0.95, 1.25, 0);
    const posScreen = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.38, 0.04), bronzeMat);
    posScreen.position.set(-0.95, 1.49, 0);
    posScreen.rotation.x = -0.18;
    const posGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.32),
      new THREE.MeshStandardMaterial({
        color: '#101826',
        emissive: new THREE.Color('#F5A623'),
        emissiveIntensity: 0.95,
      }),
    );
    posGlow.position.set(-0.95, 1.49, 0.026);
    posGlow.rotation.x = -0.18;

    counterGroup.add(flutedBase, marbleTop, brassReveal, posStand, posScreen, posGlow);
    this.group.add(counterGroup);

    this.registerInteractable(
      'counter',
      'Flagship Checkout Counter',
      'Serve walk-in buyers & adjust retail markup',
      new THREE.Vector3(-5.4, floorY + 1.9, 17.8),
      4.0,
      counterGroup,
    );

    // 5. Floating Illuminated Walnut Shelving Stocked with Colorful Firework Boxes (Back Wall)
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(0, floorY, 23.8);

    const backingPanel = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.4, 0.14), walnutMat);
    backingPanel.position.set(0, 2.25, 0.42);
    shelfGroup.add(backingPanel);

    const cakeMats = [cakeTexA, cakeTexB, cakeTexC, cakeTexD].map(
      (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.08 }),
    );
    this.disposables.push(...cakeMats);

    const boxGeo = new THREE.BoxGeometry(0.54, 0.42, 0.44);
    const tubeGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.58, 10);

    [0.6, 1.45, 2.3, 3.15].forEach((sy, rowIdx) => {
      const floatingPlank = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.09, 0.74), walnutMat);
      floatingPlank.position.set(0, sy, 0.08);
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.03, 0.05), coveWarmMat);
      ledStrip.position.set(0, sy - 0.055, 0.36);
      shelfGroup.add(floatingPlank, ledStrip);

      for (let col = 0; col < 10; col++) {
        const bx = -3.8 + col * 0.84;
        if (rowIdx === 3) {
          const tube = new THREE.Mesh(tubeGeo, col % 2 === 0 ? brushedBrassMat : cakeMats[col % 4]);
          tube.position.set(bx, sy + 0.34, 0.06);
          shelfGroup.add(tube);
        } else {
          const cake = new THREE.Mesh(boxGeo, cakeMats[(rowIdx + col) % cakeMats.length]);
          cake.position.set(bx, sy + 0.25, 0.06);
          cake.rotation.y = ((col % 3) - 1) * 0.05;
          shelfGroup.add(cake);
        }
      }
    });
    this.group.add(shelfGroup);

    this.registerInteractable(
      'catalog',
      'Global Pyrotechnics Showroom',
      'Browse 52 global fireworks & test-fire shells',
      new THREE.Vector3(0, floorY + 2.1, 22.8),
      4.2,
      shelfGroup,
    );

    // 6. Museum Glass Collector's Vitrine for Rare Japanese Hanabi Shells (Center)
    const vitrineGroup = new THREE.Group();
    vitrineGroup.position.set(0, floorY, 17.8);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.98, 1.28), darkMarbleMat);
    plinth.position.y = 0.49;
    const brassCollar = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.05, 1.34), brushedBrassMat);
    brassCollar.position.y = 1.0;
    const glassCase = new THREE.Mesh(new THREE.BoxGeometry(2.54, 1.18, 1.18), glassMat);
    glassCase.position.y = 1.58;
    const vitrineLight = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.045, 0.08), coveWarmMat);
    vitrineLight.position.y = 2.14;
    vitrineGroup.add(plinth, brassCollar, glassCase, vitrineLight);

    const collectorShells: Array<[number, number]> = [
      [-0.78, 0.17],
      [0, 0.29],
      [0.78, 0.21],
    ];
    collectorShells.forEach(([sx, rad]) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.5, rad * 0.65, 0.14, 14), brushedBrassMat);
      stand.position.set(sx, 1.08, 0);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(rad, 18, 14), kraftMat);
      orb.position.set(sx, 1.15 + rad, 0);
      const ribbon = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.01, 0.015, 6, 20), brushedBrassMat);
      ribbon.position.set(sx, 1.15 + rad, 0);
      vitrineGroup.add(stand, orb, ribbon);
    });
    this.group.add(vitrineGroup);

    // 7. Framed Technical Shell Cross-Section Blueprints on West & Back Walls
    const frameGeo = new THREE.BoxGeometry(2.25, 1.68, 0.07);
    const artGeo = new THREE.PlaneGeometry(2.08, 1.52);
    const bpMatA = new THREE.MeshStandardMaterial({
      map: blueprintTexA,
      emissiveMap: blueprintTexA,
      emissive: new THREE.Color('#7FB3FF'),
      emissiveIntensity: 0.36,
    });
    const bpMatB = new THREE.MeshStandardMaterial({
      map: blueprintTexB,
      emissiveMap: blueprintTexB,
      emissive: new THREE.Color('#7FB3FF'),
      emissiveIntensity: 0.36,
    });
    this.disposables.push(frameGeo, artGeo, bpMatA, bpMatB);

    [
      { x: -9.74, y: 2.55, z: 16.0, rotY: Math.PI / 2, mat: bpMatA },
      { x: -9.74, y: 2.55, z: 20.5, rotY: Math.PI / 2, mat: bpMatB },
      { x: -6.4, y: 5.5, z: 24.72, rotY: Math.PI, mat: bpMatA },
      { x: 6.4, y: 5.5, z: 24.72, rotY: Math.PI, mat: bpMatB },
    ].forEach((bp) => {
      const fg = new THREE.Group();
      fg.position.set(bp.x, floorY + bp.y, bp.z);
      fg.rotation.y = bp.rotY;
      const frame = new THREE.Mesh(frameGeo, brushedBrassMat);
      const art = new THREE.Mesh(artGeo, bp.mat);
      art.position.z = 0.04;
      fg.add(frame, art);
      this.group.add(fg);
    });

    // 8. Rear Pyrotechnic Workshop Bay & Mortar Bench (East Side)
    const workshopGroup = new THREE.Group();
    workshopGroup.position.set(5.6, floorY, 17.8);

    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.12, 1.48), walnutMat);
    benchTop.position.y = 0.96;
    [
      [-1.55, -0.6],
      [1.55, -0.6],
      [-1.55, 0.6],
      [1.55, 0.6],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.96, 0.1), bronzeMat);
      leg.position.set(lx, 0.48, lz);
      workshopGroup.add(leg);
    });
    workshopGroup.add(benchTop);

    const mortarTubeGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.9, 12);
    for (let t = 0; t < 6; t++) {
      const tube = new THREE.Mesh(mortarTubeGeo, t % 2 === 0 ? steelMat : brushedBrassMat);
      tube.position.set(-1.1 + t * 0.25, 1.44, -0.22);
      workshopGroup.add(tube);
    }
    for (let s = 0; s < 4; s++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), kraftMat);
      orb.position.set(0.55 + (s % 2) * 0.42, 1.17, -0.2 + Math.floor(s / 2) * 0.45);
      workshopGroup.add(orb);
    }
    this.group.add(workshopGroup);

    this.registerInteractable(
      'sequencer',
      'Pyrotechnic Workshop & Sequencer',
      'Choreograph 12+ barges & full-length shows',
      new THREE.Vector3(5.6, floorY + 1.9, 17.8),
      4.0,
      workshopGroup,
    );

    // 9. Global Festival World Tour Board (East Wall)
    const mapGroup = new THREE.Group();
    mapGroup.position.set(9.72, floorY + 2.15, 14.5);
    mapGroup.rotation.y = -Math.PI / 2;
    const mapFrame = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.38, 0.08), brushedBrassMat);
    const mapFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.68, 1.22),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#FFE0A3'),
        emissiveIntensity: 0.48,
      }),
    );
    mapFace.position.z = 0.045;
    mapGroup.add(mapFrame, mapFace);
    this.group.add(mapGroup);

    this.registerInteractable(
      'venues',
      'Global Festival Destinations',
      'Unlock & travel across 5 world waterfronts',
      new THREE.Vector3(9.0, floorY + 1.9, 14.5),
      3.8,
      mapGroup,
    );

    // 10. Outdoor Baywalk Director's Firing Console (Promenade edge: X = 0, Z = 2.4)
    const consoleGroup = new THREE.Group();
    consoleGroup.name = 'baywalk_console';
    consoleGroup.position.set(0, 1.6, 2.4);
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.05, 14), bronzeMat);
    pedBase.position.y = 0.525;
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.14, 0.68), walnutMat);
    deskTop.position.set(0, 1.08, 0);
    deskTop.rotation.x = 0.25;
    const panelGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 0.46),
      new THREE.MeshStandardMaterial({
        color: '#141D2B',
        emissive: new THREE.Color('#F5A623'),
        emissiveIntensity: 1.05,
      }),
    );
    panelGlow.position.set(0, 1.16, 0.02);
    panelGlow.rotation.x = -Math.PI / 2 + 0.25;
    consoleGroup.add(pedBase, deskTop, panelGlow);
    this.group.add(consoleGroup);

    this.registerInteractable(
      'console',
      'Baywalk Firing Console',
      'Open Show Sequencer, Presets & Barge Editor',
      new THREE.Vector3(0, 3.0, 2.4),
      3.9,
      consoleGroup,
    );

    // 11. Purchasable Visible 3D Boutique Upgrades (toggled live via applyUpgrades)
    this.buildBoutiqueUpgrades(floorY, darkMarbleMat, walnutMat, bronzeMat, brushedBrassMat, glassMat, coveWarmMat);

    // Move all Flagship Boutique interior & exterior geometry into flagshipGroup while preserving outdoor console & beacons
    const toMove = this.group.children.filter(
      (child) => child !== consoleGroup && child !== this.beaconsGroup,
    );
    for (const child of toMove) {
      this.flagshipGroup.add(child);
    }

    // 12. Build Physical 3D Storefront Tiers 1, 2, 3, Tier 5 Empire HQ Crown & Tier 6 International Pavilion
    this.buildTier1Stall(floorY, walnutMat, steelMat, kraftMat, coveWarmMat, cakeTexA, cakeTexB);
    this.buildTier2Shop(floorY, walnutMat, steelMat, glassMat, coveWarmMat, darkMarbleMat, kraftMat, cakeTexA, cakeTexB, cakeTexC);
    this.buildTier3Showroom(floorY, oakFloorMat, walnutMat, bronzeMat, brushedBrassMat, glassMat, coveWarmMat, darkMarbleMat, cakeTexA, cakeTexB, cakeTexC, cakeTexD);
    this.buildTier5EmpireHQ(floorY, darkMarbleMat, walnutMat, bronzeMat, brushedBrassMat, glassMat, coveWarmMat);
    this.buildTier6Pavilion(floorY, darkMarbleMat, walnutMat, bronzeMat, brushedBrassMat, glassMat, kraftMat, coveWarmMat);

    // 13. Build Physical Interactive 3D Display Table (8 live inventory slots), Back-Room Workbench & Universal Storefront Props
    this.buildInteractiveDisplayTable(darkMarbleMat, walnutMat, bronzeMat, brushedBrassMat, glassMat, coveWarmMat, kraftMat);
    this.workbenchHitMesh = this.buildBackRoomWorkbench(walnutMat, steelMat, brushedBrassMat, kraftMat, coveWarmMat);
    this.buildUniversalStorefrontProps(walnutMat, steelMat, brushedBrassMat, bronzeMat, coveWarmMat);

    this.registerInteractable(
      'workbench',
      'Back-Room Workbench',
      'Craft Party Combo Boxes & Signature Shells',
      new THREE.Vector3(-1.15, floorY + 1.05, 16.55),
      2.8,
      this.workbenchGroup,
    );

    this.group.add(
      this.beaconsGroup,
      this.tier1Group,
      this.tier2Group,
      this.tier3Group,
      this.flagshipGroup,
      this.tier5CrownGroup,
      this.tier6PavilionGroup,
      this.displayTableGroup,
      this.workbenchGroup,
      this.universalPropsAnchor,
    );

    // Grounded concrete sidewalk foundation apron, rear delivery crate storage bay & safety posters (all tiers)
    this.buildGroundedFoundationAndStorage(floorY, steelMat, walnutMat, kraftMat, coveWarmMat, brushedBrassMat);

    this.setStoreTier(1);
  }

  /**
   * Universal grounded storefront architectural base:
   * - Flush concrete sidewalk apron & beveled stone curb (y = 1.60) so no tier ever floats
   * - Rear/side delivery crate storage bay at (7.2, 23.2) matching Restocker clerk path
   * - Framed Class 1.4G Pyrotechnics safety poster & glowing OPEN window sign
   */
  private buildGroundedFoundationAndStorage(
    floorY: number,
    steelMat: THREE.MeshStandardMaterial,
    walnutMat: THREE.MeshStandardMaterial,
    kraftMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
    brushedBrassMat: THREE.MeshStandardMaterial,
  ): void {
    const slabMat = new THREE.MeshStandardMaterial({ color: '#282E3A', roughness: 0.9, metalness: 0.05 });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#3E4656', roughness: 0.84, metalness: 0.08 });
    const palletMat = new THREE.MeshStandardMaterial({ color: '#7C5835', roughness: 0.88 });
    const dollyRedMat = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.45, metalness: 0.4 });
    const safetyPosterTex = createTierSignTexture(
      '#7F1D1D',
      '#FBBF24',
      'NO SMOKING · CLASS 1.4G',
      'APPROVED PYROTECHNICS STORAGE · AUTHORIZED CREW',
      '#FEF2F2',
      '#FDE68A',
    );
    const openSignTex = createTierSignTexture(
      '#0B1324',
      '#34D399',
      'O P E N',
      'LIVE COUNTER & SHOW BOOKINGS',
      '#6EE7B7',
      '#FCD34D',
    );
    const safetyMat = new THREE.MeshStandardMaterial({
      map: safetyPosterTex,
      emissiveMap: safetyPosterTex,
      emissive: new THREE.Color('#FCA5A5'),
      emissiveIntensity: 0.32,
      roughness: 0.45,
    });
    const openMat = new THREE.MeshStandardMaterial({
      map: openSignTex,
      emissiveMap: openSignTex,
      emissive: new THREE.Color('#6EE7B7'),
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    this.disposables.push(slabMat, curbMat, palletMat, dollyRedMat, safetyPosterTex, openSignTex, safetyMat, openMat);

    // 1. Wide grounded concrete sidewalk apron flush with promenade (y = 1.60)
    const apron = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.1, 16.8), slabMat);
    apron.position.set(0, floorY - 0.08, 18.6);
    const curbFront = new THREE.Mesh(new THREE.BoxGeometry(23.8, 0.14, 0.36), curbMat);
    curbFront.position.set(0, floorY - 0.05, 10.2);
    const thresholdStep = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 0.9), curbMat);
    thresholdStep.position.set(0, floorY - 0.02, 11.45);
    this.group.add(apron, curbFront, thresholdStep);

    // 2. Rear/Side Wooden Delivery Crate Storage Bay (X = 7.2, Z = 23.2 — directly matches Restocker storage stop!)
    const storageGroup = new THREE.Group();
    storageGroup.position.set(7.2, floorY, 23.2);

    // Wooden delivery pallets
    [-0.7, 0.7].forEach((px) => {
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.08), palletMat);
      pallet.position.set(px, 0.06, 0);
      storageGroup.add(pallet);
    });

    // Stacked kraft Class 1.4G firework delivery crates
    const crateSpecs: Array<[number, number, number, number, number, number, number]> = [
      [-0.78, 0.36, -0.1, 0.76, 0.48, 0.64, 0.04],
      [-0.72, 0.84, -0.06, 0.68, 0.46, 0.58, -0.08],
      [0.64, 0.38, 0.04, 0.82, 0.52, 0.66, -0.05],
      [0.7, 0.88, 0.08, 0.64, 0.44, 0.56, 0.12],
      [0.66, 1.32, 0.02, 0.56, 0.42, 0.5, -0.06],
    ];
    crateSpecs.forEach(([cx, cy, cz, cw, ch, cd, rotY]) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), kraftMat);
      crate.position.set(cx, cy, cz);
      crate.rotation.y = rotY;
      const strap = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.02, 0.05, cd + 0.02), walnutMat);
      strap.position.set(cx, cy, cz);
      strap.rotation.y = rotY;
      storageGroup.add(crate, strap);
    });

    // Heavy-duty steel rear stock shelving frame + red delivery hand-truck dolly
    const rackBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.72), steelMat);
    rackBack.position.set(0, 1.75, 0.55);
    const rackTop = rackBack.clone();
    rackTop.position.y = 2.48;
    [-1.34, 1.34].forEach((px) => {
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.08), steelMat);
      upright.position.set(px, 1.3, 0.86);
      storageGroup.add(upright);
    });
    const dollyFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.15, 0.06), dollyRedMat);
    dollyFrame.position.set(-1.62, 0.62, -0.15);
    dollyFrame.rotation.x = -0.18;
    const dollyBlade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.34), steelMat);
    dollyBlade.position.set(-1.62, 0.06, -0.36);
    const storageLamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.12), coveWarmMat);
    storageLamp.position.set(0, 2.75, 0.1);
    storageGroup.add(rackBack, rackTop, dollyFrame, dollyBlade, storageLamp);
    this.group.add(storageGroup);

    // 3. Framed Class 1.4G Safety Poster & Glowing OPEN Window Sign (visible inside/outside every tier)
    const posterFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 0.05), brushedBrassMat);
    posterFrame.position.set(-1.65, 2.02, -0.58);
    const posterFace = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.36), safetyMat);
    posterFace.position.set(-1.65, 2.02, -0.55);
    const openFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.32, 0.05), steelMat);
    openFrame.position.set(1.68, 2.06, -0.58);
    const openFace = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.26), openMat);
    openFace.position.set(1.68, 2.06, -0.61);
    openFace.rotation.y = Math.PI;
    this.universalPropsAnchor.add(posterFrame, posterFace, openFrame, openFace);
  }

  private buildBoutiqueUpgrades(
    floorY: number,
    darkMarbleMat: THREE.MeshStandardMaterial,
    walnutMat: THREE.MeshStandardMaterial,
    bronzeMat: THREE.MeshStandardMaterial,
    brushedBrassMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
  ): void {
    const goldEmissiveMat = new THREE.MeshStandardMaterial({
      color: '#FFE7A8',
      emissive: new THREE.Color('#F5A623'),
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.65,
    });
    const amberPosMat = new THREE.MeshStandardMaterial({
      color: '#101826',
      emissive: new THREE.Color('#34D399'),
      emissiveIntensity: 1.05,
    });
    this.disposables.push(goldEmissiveMat, amberPosMat);

    // Upgrade 1: Architectural Shelf Lighting (gallery track spotlights + glowing brass side rails + extra warm wash)
    const shelfLightGroup = new THREE.Group();
    const trackBar = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.08, 0.1), bronzeMat);
    trackBar.position.set(0, floorY + 5.2, 22.4);
    shelfLightGroup.add(trackBar);
    const spotGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.26, 10);
    const bulbGeo = new THREE.CircleGeometry(0.075, 10);
    for (let i = 0; i < 6; i++) {
      const sx = -4.0 + i * 1.6;
      const head = new THREE.Mesh(spotGeo, brushedBrassMat);
      head.position.set(sx, floorY + 5.02, 22.4);
      head.rotation.x = 0.45;
      const bulb = new THREE.Mesh(bulbGeo, coveWarmMat);
      bulb.position.set(sx, floorY + 4.9, 22.5);
      bulb.rotation.x = Math.PI * 0.5 + 0.45;
      shelfLightGroup.add(head, bulb);
    }
    [-4.65, 4.65].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 4.4, 0.08), goldEmissiveMat);
      rail.position.set(rx, floorY + 2.25, 24.16);
      shelfLightGroup.add(rail);
    });
    const shelfWashL = new THREE.PointLight('#FFD082', 26, 16, 1.5);
    shelfWashL.position.set(-2.8, floorY + 4.2, 22.2);
    const shelfWashR = new THREE.PointLight('#FFD082', 26, 16, 1.5);
    shelfWashR.position.set(2.8, floorY + 4.2, 22.2);
    shelfLightGroup.add(shelfWashL, shelfWashR);
    shelfLightGroup.visible = false;
    this.group.add(shelfLightGroup);
    this.upgradeGroups.shelf_lighting = shelfLightGroup;

    // Upgrade 2: Second Marble POS Terminal (east front island counter)
    const secondTerminalGroup = new THREE.Group();
    secondTerminalGroup.position.set(5.4, floorY, 14.3);
    const base2 = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.0, 1.05), walnutMat);
    base2.position.y = 0.5;
    for (let s = -1.1; s <= 1.1; s += 0.275) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.94, 0.04), brushedBrassMat);
      slat.position.set(s, 0.5, -0.54);
      secondTerminalGroup.add(slat);
    }
    const top2 = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.11, 1.24), darkMarbleMat);
    top2.position.y = 1.05;
    const trim2 = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.04, 1.14), brushedBrassMat);
    trim2.position.y = 0.98;
    const stand2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.13, 0.3, 10), bronzeMat);
    stand2.position.set(0.5, 1.24, 0);
    const screen2 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.35, 0.04), bronzeMat);
    screen2.position.set(0.5, 1.46, 0);
    screen2.rotation.x = -0.18;
    const glow2 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.29), amberPosMat);
    glow2.position.set(0.5, 1.46, 0.026);
    glow2.rotation.x = -0.18;
    secondTerminalGroup.add(base2, top2, trim2, stand2, screen2, glow2);
    secondTerminalGroup.visible = false;
    this.group.add(secondTerminalGroup);
    this.upgradeGroups.second_terminal = secondTerminalGroup;

    // Upgrade 3: Sculptural Backlit Brass Feature Wall behind main west counter
    const featureWallGroup = new THREE.Group();
    featureWallGroup.position.set(-9.62, floorY, 17.8);
    const backSlab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.6, 4.8), darkMarbleMat);
    backSlab.position.y = 2.85;
    featureWallGroup.add(backSlab);
    for (let z = -2.1; z <= 2.15; z += 0.35) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.3, 0.045), brushedBrassMat);
      fin.position.set(0.1, 2.85, z);
      featureWallGroup.add(fin);
    }
    const haloRingOuter = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.035, 10, 32), goldEmissiveMat);
    haloRingOuter.rotation.y = Math.PI / 2;
    haloRingOuter.position.set(0.22, 3.3, 0);
    const haloRingInner = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.025, 10, 28), coveWarmMat);
    haloRingInner.rotation.y = Math.PI / 2;
    haloRingInner.position.set(0.22, 3.3, 0);
    const featureLight = new THREE.PointLight('#FFB959', 22, 12, 1.5);
    featureLight.position.set(1.2, 3.3, 0);
    featureWallGroup.add(haloRingOuter, haloRingInner, featureLight);
    featureWallGroup.visible = false;
    this.group.add(featureWallGroup);
    this.upgradeGroups.feature_wall = featureWallGroup;

    // Upgrade 4: VIP Glass Collector Vitrines with rotating illuminated 12" Golden Yonshakudama spheres
    const vipVitrinesGroup = new THREE.Group();
    [-2.75, 2.75].forEach((vx) => {
      const pedestal = new THREE.Group();
      pedestal.position.set(vx, floorY, 20.5);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 1.15), darkMarbleMat);
      base.position.y = 0.525;
      const collar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.05, 1.22), brushedBrassMat);
      collar.position.y = 1.06;
      const caseGlass = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.18, 1.08), glassMat);
      caseGlass.position.y = 1.66;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 1.16), brushedBrassMat);
      crown.position.y = 2.26;
      const downGlow = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.03, 0.75), coveWarmMat);
      downGlow.position.y = 2.22;

      const orbPivot = new THREE.Group();
      orbPivot.position.set(0, 1.58, 0);
      const goldenOrb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), goldEmissiveMat);
      const equator = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 8, 24), brushedBrassMat);
      const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.014, 8, 24), brushedBrassMat);
      meridian.rotation.x = Math.PI / 2;
      orbPivot.add(goldenOrb, equator, meridian);
      this.rotatingCollectorOrbs.push(orbPivot);

      pedestal.add(base, collar, caseGlass, crown, downGlow, orbPivot);
      vipVitrinesGroup.add(pedestal);
    });
    vipVitrinesGroup.visible = false;
    this.group.add(vipVitrinesGroup);
    this.upgradeGroups.vip_vitrines = vipVitrinesGroup;

    // Illuminated Championship Trophy Wall on the West Boutique Gallery Wall
    const trophyWall = new THREE.Group();
    trophyWall.position.set(-9.66, floorY + 2.05, 14.2);
    trophyWall.rotation.y = Math.PI / 2;

    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.25, 0.12), walnutMat);
    const frameTrim = new THREE.Mesh(new THREE.BoxGeometry(3.64, 2.38, 0.06), brushedBrassMat);
    frameTrim.position.z = -0.02;
    const ledBarTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 0.1), coveWarmMat);
    ledBarTop.position.set(0, 1.0, 0.18);
    trophyWall.add(frameTrim, backPanel, ledBarTop);

    const shelfYs = [-0.52, 0.28];
    const cupGeo = new THREE.CylinderGeometry(0.11, 0.05, 0.24, 14);
    const stemGeo = new THREE.CylinderGeometry(0.022, 0.032, 0.14, 10);
    const plinthGeo = new THREE.BoxGeometry(0.18, 0.08, 0.18);
    const shelfGeo = new THREE.BoxGeometry(3.16, 0.06, 0.36);

    shelfYs.forEach((sy) => {
      const shelf = new THREE.Mesh(shelfGeo, walnutMat);
      shelf.position.set(0, sy - 0.03, 0.18);
      trophyWall.add(shelf);
      for (let col = 0; col < 4; col++) {
        const slotX = -1.08 + col * 0.72;
        const slot = new THREE.Group();
        slot.position.set(slotX, sy, 0.2);

        const cupMat = new THREE.MeshStandardMaterial({
          color: '#E5B85B',
          emissive: new THREE.Color('#F5A623'),
          emissiveIntensity: 0.25,
          roughness: 0.2,
          metalness: 0.92,
        });
        const plinth = new THREE.Mesh(plinthGeo, darkMarbleMat);
        plinth.position.y = 0.04;
        const stem = new THREE.Mesh(stemGeo, cupMat);
        stem.position.y = 0.15;
        const cup = new THREE.Mesh(cupGeo, cupMat);
        cup.position.y = 0.32;
        slot.add(plinth, stem, cup);
        slot.visible = false;
        trophyWall.add(slot);
        this.trophySlots.push(slot);
        this.disposables.push(cupMat);
      }
    });
    this.disposables.push(cupGeo, stemGeo, plinthGeo, shelfGeo);
    this.group.add(trophyWall);
  }

  /** Tier 1 — Sidewalk Pop-Up Stall: folding table, canvas tarp canopy, hanging bulb, wooden crate rack */
  private buildTier1Stall(
    floorY: number,
    walnutMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    kraftMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
    cakeTexA: THREE.CanvasTexture,
    cakeTexB: THREE.CanvasTexture,
  ): void {
    const root = this.tier1Group;
    const cx = -3.4;
    const cz = 16.8;

    const concreteMat = new THREE.MeshStandardMaterial({ color: '#3B414D', roughness: 0.92, metalness: 0.05 });
    const tarpMat = new THREE.MeshStandardMaterial({ color: '#1E4C7A', roughness: 0.84, side: THREE.DoubleSide });
    const tarpStripeMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.82, side: THREE.DoubleSide });
    const plywoodMat = new THREE.MeshStandardMaterial({ color: '#9E7748', roughness: 0.86 });
    const signTex = createTierSignTexture('#231C15', '#D97706', 'PYRO POP-UP STALL', 'SPARKLERS · FOUNTAINS · 2"-3" SHELLS', '#FEF3C7', '#FBBF24');
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 });
    const boxMatA = new THREE.MeshStandardMaterial({ map: cakeTexA, roughness: 0.65 });
    const boxMatB = new THREE.MeshStandardMaterial({ map: cakeTexB, roughness: 0.65 });
    const cashTinMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4, metalness: 0.75 });
    this.disposables.push(concreteMat, tarpMat, tarpStripeMat, plywoodMat, signTex, signMat, boxMatA, boxMatB, cashTinMat);

    // Sidewalk rubber mat pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.06, 4.6), concreteMat);
    pad.position.set(cx, floorY - 0.03, cz);
    root.add(pad);

    // 4 Galvanized canopy poles
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.045, 2.95, 8);
    this.disposables.push(poleGeo);
    [
      [cx - 2.6, cz - 1.8],
      [cx + 2.6, cz - 1.8],
      [cx - 2.6, cz + 1.8],
      [cx + 2.6, cz + 1.8],
    ].forEach(([px, pz]) => {
      const pole = new THREE.Mesh(poleGeo, steelMat);
      pole.position.set(px, floorY + 1.47, pz);
      root.add(pole);
    });

    // Pitched striped tarp canopy
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 4.0), tarpMat);
    roof.position.set(cx, floorY + 2.95, cz);
    roof.rotation.x = 0.08;
    const valanceFront = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 0.06), tarpStripeMat);
    valanceFront.position.set(cx, floorY + 2.68, cz - 1.98);
    const valanceBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 0.06), tarpStripeMat);
    valanceBack.position.set(cx, floorY + 2.92, cz + 1.98);
    root.add(roof, valanceFront, valanceBack);

    // Bare hanging warm Edison bulb + cord
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), steelMat);
    cord.position.set(cx, floorY + 2.62, cz - 0.3);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), coveWarmMat);
    bulb.position.set(cx, floorY + 2.32, cz - 0.3);
    const stallLight = new THREE.PointLight('#FFB960', 22, 14, 1.6);
    stallLight.position.set(cx, floorY + 2.25, cz - 0.3);
    root.add(cord, bulb, stallLight);

    // Hand-painted stall banner above front beam
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.72, 0.06), signMat);
    signBoard.position.set(cx, floorY + 2.48, cz - 2.04);
    root.add(signBoard);

    // Folding table + cash tin + small starter firework displays
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.08, 1.05), plywoodMat);
    tableTop.position.set(cx, floorY + 0.88, cz - 0.65);
    root.add(tableTop);
    const legGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.86, 6);
    this.disposables.push(legGeo);
    [
      [cx - 1.35, cz - 1.05],
      [cx + 1.35, cz - 1.05],
      [cx - 1.35, cz - 0.25],
      [cx + 1.35, cz - 0.25],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(lx, floorY + 0.43, lz);
      root.add(leg);
    });

    const cashTin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.28), cashTinMat);
    cashTin.position.set(cx - 1.05, floorY + 1.0, cz - 0.65);
    root.add(cashTin);

    // Starter fountains & 2"-3" shell boxes on table
    for (let i = 0; i < 4; i++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.28), i % 2 === 0 ? boxMatA : boxMatB);
      box.position.set(cx - 0.35 + i * 0.48, floorY + 1.06, cz - 0.65);
      root.add(box);
    }

    // Wooden crate rack behind the folding table
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.58), row === 0 ? kraftMat : walnutMat);
        crate.position.set(cx - 0.9 + col * 0.9, floorY + 0.28 + row * 0.58, cz + 1.25);
        root.add(crate);
      }
    }
  }

  /** Tier 2 — Neighborhood Pyro Shop: enclosed kiosk, glass counter, safety signage, lit shelves, rear storage */
  private buildTier2Shop(
    floorY: number,
    walnutMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
    darkMarbleMat: THREE.MeshStandardMaterial,
    kraftMat: THREE.MeshStandardMaterial,
    cakeTexA: THREE.CanvasTexture,
    cakeTexB: THREE.CanvasTexture,
    cakeTexC: THREE.CanvasTexture,
  ): void {
    const root = this.tier2Group;
    const cx = -1.6;
    const cz = 17.8;

    const stuccoMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.85 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45, metalness: 0.6 });
    const tileFloorMat = new THREE.MeshStandardMaterial({ color: '#2B3442', roughness: 0.6 });
    const signTex = createTierSignTexture('#0F172A', '#F5A623', 'NEIGHBORHOOD PYRO SHOP', 'LICENSED RETAIL · 2"–5" AERIAL SHELLS', '#FFFBEB', '#38BDF8');
    const safetyTex = createTierSignTexture('#7F1D1D', '#FBBF24', 'SAFETY ZONE · NO SMOKING', 'APPROVED PYROTECHNIC STORAGE', '#FEF2F2', '#FDE68A');
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: new THREE.Color('#FFD990'), emissiveIntensity: 0.45 });
    const safetyMat = new THREE.MeshStandardMaterial({ map: safetyTex, roughness: 0.5 });
    const boxMats = [cakeTexA, cakeTexB, cakeTexC].map((m) => new THREE.MeshStandardMaterial({ map: m, roughness: 0.55 }));
    this.disposables.push(stuccoMat, trimMat, tileFloorMat, signTex, safetyTex, signMat, safetyMat, ...boxMats);

    // Kiosk floor & roof (9.6m x 7.4m, 3.8m tall)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.12, 7.4), tileFloorMat);
    floor.position.set(cx, floorY - 0.06, cz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.24, 7.8), trimMat);
    roof.position.set(cx, floorY + 3.88, cz);
    root.add(floor, roof);

    // Back, West, East solid walls + rear storage divider
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.8, 0.24), stuccoMat);
    backWall.position.set(cx, floorY + 1.9, cz + 3.6);
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.8, 7.4), stuccoMat);
    westWall.position.set(cx - 4.7, floorY + 1.9, cz);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.8, 7.4), stuccoMat);
    eastWall.position.set(cx + 4.7, floorY + 1.9, cz);
    root.add(backWall, westWall, eastWall);

    // Front glass window bays with wide open entrance
    const glassL = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.2, 0.1), glassMat);
    glassL.position.set(cx - 3.1, floorY + 1.85, cz - 3.62);
    const glassR = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.2, 0.1), glassMat);
    glassR.position.set(cx + 3.1, floorY + 1.85, cz - 3.62);
    const transom = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.6, 0.2), trimMat);
    transom.position.set(cx, floorY + 3.55, cz - 3.65);
    root.add(glassL, glassR, transom);

    // Exterior illuminated fascia sign & safety signage
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.05, 0.14), signMat);
    fascia.position.set(cx, floorY + 4.42, cz - 3.86);
    const safetyBoard = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 0.06), safetyMat);
    safetyBoard.position.set(cx + 3.1, floorY + 2.6, cz - 3.74);
    root.add(fascia, safetyBoard);

    // Illuminated Glass Counter on West side
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.62, 0.92), darkMarbleMat);
    counterBase.position.set(cx - 1.5, floorY + 0.31, cz - 1.1);
    const counterGlass = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 0.88), glassMat);
    counterGlass.position.set(cx - 1.5, floorY + 0.82, cz - 1.1);
    const counterLightStrip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 0.06), coveWarmMat);
    counterLightStrip.position.set(cx - 1.5, floorY + 1.0, cz - 1.5);
    root.add(counterBase, counterGlass, counterLightStrip);

    // Lit display shelves on back wall
    for (let tier = 0; tier < 3; tier++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.07, 0.48), walnutMat);
      shelf.position.set(cx - 1.2, floorY + 0.9 + tier * 0.72, cz + 3.18);
      const led = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.03, 0.04), coveWarmMat);
      led.position.set(cx - 1.2, floorY + 0.85 + tier * 0.72, cz + 2.98);
      root.add(shelf, led);
      for (let b = 0; b < 5; b++) {
        const prod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.34), boxMats[(tier + b) % boxMats.length]);
        prod.position.set(cx - 3.2 + b * 1.0, floorY + 1.12 + tier * 0.72, cz + 3.16);
        root.add(prod);
      }
    }

    // Small rear storage bay crates on East side
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 3.2), steelMat);
    divider.position.set(cx + 2.2, floorY + 1.4, cz + 1.85);
    root.add(divider);
    for (let c = 0; c < 4; c++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 0.72), kraftMat);
      crate.position.set(cx + 3.3 + (c % 2) * 0.82, floorY + 0.31 + Math.floor(c / 2) * 0.64, cz + 2.4);
      root.add(crate);
    }

    const interiorLight = new THREE.PointLight('#FFE0A8', 32, 16, 1.5);
    interiorLight.position.set(cx, floorY + 3.2, cz);
    root.add(interiorLight);
  }

  /** Tier 3 — Corner Showroom: expanded double-glass storefront, illuminated fascia, caliber bays, 2 counters */
  private buildTier3Showroom(
    floorY: number,
    oakFloorMat: THREE.MeshStandardMaterial,
    walnutMat: THREE.MeshStandardMaterial,
    bronzeMat: THREE.MeshStandardMaterial,
    brushedBrassMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
    darkMarbleMat: THREE.MeshStandardMaterial,
    cakeTexA: THREE.CanvasTexture,
    cakeTexB: THREE.CanvasTexture,
    cakeTexC: THREE.CanvasTexture,
    cakeTexD: THREE.CanvasTexture,
  ): void {
    const root = this.tier3Group;
    const cx = 0;
    const cz = 18.2;

    const facadeMat = new THREE.MeshStandardMaterial({ color: '#1E2533', roughness: 0.55, metalness: 0.42 });
    const signTex = createTierSignTexture('#0B111E', '#F5A623', 'PYRO EMPIRE · SHOWROOM', '2"–8" CALIBER BAYS · LICENSED PYROMUSICAL STUDIO', '#FFFBEB', '#F5A623');
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: new THREE.Color('#FFCB74'), emissiveIntensity: 0.72 });
    const cyanLedMat = new THREE.MeshStandardMaterial({ color: '#CFFAFE', emissive: new THREE.Color('#22D3EE'), emissiveIntensity: 1.8 });
    const boxMats = [cakeTexA, cakeTexB, cakeTexC, cakeTexD].map((m) => new THREE.MeshStandardMaterial({ map: m, roughness: 0.5 }));
    this.disposables.push(facadeMat, signTex, signMat, cyanLedMat, ...boxMats);

    // 14.8m x 10.6m footprint, 5.2m tall
    const floor = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.14, 10.6), oakFloorMat);
    floor.position.set(cx, floorY - 0.07, cz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.32, 11.2), facadeMat);
    roof.position.set(cx, floorY + 5.26, cz);
    root.add(floor, roof);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(14.8, 5.2, 0.3), facadeMat);
    backWall.position.set(cx, floorY + 2.6, cz + 5.2);
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.2, 10.6), facadeMat);
    westWall.position.set(cx - 7.25, floorY + 2.6, cz);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.2, 10.6), facadeMat);
    eastWall.position.set(cx + 7.25, floorY + 2.6, cz);
    root.add(backWall, westWall, eastWall);

    // Double-glass storefront + illuminated brass mullions
    [-5.0, 5.0].forEach((gx) => {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(4.3, 4.4, 0.1), glassMat);
      pane.position.set(gx, floorY + 2.25, cz - 5.22);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.5, 0.18), brushedBrassMat);
      mullion.position.set(gx > 0 ? 2.8 : -2.8, floorY + 2.25, cz - 5.22);
      root.add(pane, mullion);
    });

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.18, 0.18), signMat);
    fascia.position.set(cx, floorY + 5.45, cz - 5.55);
    const accentLine = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.07, 0.08), cyanLedMat);
    accentLine.position.set(cx, floorY + 4.72, cz - 5.42);
    root.add(fascia, accentLine);

    // 2 Checkout Counters (West & East front flanks)
    [-4.2, 4.2].forEach((kx) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.96, 1.0), walnutMat);
      base.position.set(kx, floorY + 0.48, cz - 1.2);
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.09, 1.1), darkMarbleMat);
      top.position.set(kx, floorY + 1.0, cz - 1.2);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.04, 0.05), coveWarmMat);
      strip.position.set(kx, floorY + 0.9, cz - 1.72);
      root.add(base, top, strip);
    });

    // 3 Organized Caliber Display Bays along back wall (2"-3", 4"-5", 6"-8")
    [-4.2, 0, 4.2].forEach((bx, bayIdx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.8, 0.56), bronzeMat);
      frame.position.set(bx, floorY + 1.9, cz + 4.72);
      const headerGlow = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.06, 0.1), bayIdx === 1 ? cyanLedMat : coveWarmMat);
      headerGlow.position.set(bx, floorY + 3.68, cz + 4.44);
      root.add(frame, headerGlow);

      for (let tier = 0; tier < 3; tier++) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.06, 0.48), walnutMat);
        shelf.position.set(bx, floorY + 0.95 + tier * 0.85, cz + 4.55);
        root.add(shelf);
        for (let col = 0; col < 3; col++) {
          const itemBox = new THREE.Mesh(
            new THREE.BoxGeometry(0.46, 0.44, 0.36),
            boxMats[(bayIdx + tier + col) % boxMats.length],
          );
          itemBox.position.set(bx - 1.0 + col * 1.0, floorY + 1.2 + tier * 0.85, cz + 4.52);
          root.add(itemBox);
        }
      }
    });

    const lightL = new THREE.PointLight('#FFD790', 38, 22, 1.5);
    lightL.position.set(-3.6, floorY + 4.3, cz);
    const lightR = new THREE.PointLight('#FFD790', 38, 22, 1.5);
    lightR.position.set(3.6, floorY + 4.3, cz);
    root.add(lightL, lightR);
  }

  /** Tier 5 — Grand Pyro Empire HQ Crown: glowing gold/cyan wing fins, upper VIP festival lounge, outdoor Yonshakudama pedestals & 4 extra trophy slots */
  private buildTier5EmpireHQ(
    floorY: number,
    darkMarbleMat: THREE.MeshStandardMaterial,
    walnutMat: THREE.MeshStandardMaterial,
    bronzeMat: THREE.MeshStandardMaterial,
    brushedBrassMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
  ): void {
    const root = this.tier5CrownGroup;
    const roofY = floorY + 7.48;

    const goldGlowMat = new THREE.MeshStandardMaterial({
      color: '#FEF3C7',
      emissive: new THREE.Color('#F5A623'),
      emissiveIntensity: 2.3,
      roughness: 0.18,
      metalness: 0.72,
    });
    const cyanGlowMat = new THREE.MeshStandardMaterial({
      color: '#CFFAFE',
      emissive: new THREE.Color('#22D3EE'),
      emissiveIntensity: 2.1,
      roughness: 0.18,
      metalness: 0.65,
    });
    const hqSignTex = createTierSignTexture(
      '#090D18',
      '#22D3EE',
      'P Y R O   E M P I R E   W O R L D   H Q',
      'INTERNATIONAL PYROMUSICAL COMMAND · VIP FESTIVAL LOUNGE',
      '#FEF3C7',
      '#67E8F9',
    );
    const hqSignMat = new THREE.MeshStandardMaterial({
      map: hqSignTex,
      emissiveMap: hqSignTex,
      emissive: new THREE.Color('#A5F3FC'),
      emissiveIntensity: 0.85,
    });
    this.disposables.push(goldGlowMat, cyanGlowMat, hqSignTex, hqSignMat);

    // 1. Twin soaring Gold & Cyan Architectural Wing Fins flanking the Flagship Boutique (X = ±11.2m)
    [-11.15, 11.15].forEach((wx) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.5, 11.4, 9.6), bronzeMat);
      tower.position.set(wx, floorY + 5.7, 17.4);
      const goldBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 11.6, 0.24), goldGlowMat);
      goldBlade.position.set(wx + (wx > 0 ? -0.76 : 0.76), floorY + 5.8, 12.6);
      const cyanBlade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 10.8, 0.22), cyanGlowMat);
      cyanBlade.position.set(wx, floorY + 5.6, 12.56);
      root.add(tower, goldBlade, cyanBlade);
    });

    // 2. Upper VIP Terrace Lounge Pavilion atop the roof (Y = roofY..roofY+4.2)
    const loungeDeck = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.22, 13.4), darkMarbleMat);
    loungeDeck.position.set(0, roofY, 18.2);
    const glassBalustrade = new THREE.Mesh(new THREE.BoxGeometry(21.6, 1.15, 0.12), glassMat);
    glassBalustrade.position.set(0, roofY + 0.68, 11.65);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(21.8, 0.08, 0.16), brushedBrassMat);
    railTop.position.set(0, roofY + 1.28, 11.65);
    const canopyCrown = new THREE.Mesh(new THREE.BoxGeometry(22.8, 0.36, 10.2), bronzeMat);
    canopyCrown.position.set(0, roofY + 4.1, 18.6);
    const crownTrimGold = new THREE.Mesh(new THREE.BoxGeometry(22.9, 0.12, 0.18), goldGlowMat);
    crownTrimGold.position.set(0, roofY + 4.02, 13.5);
    const crownTrimCyan = new THREE.Mesh(new THREE.BoxGeometry(22.9, 0.08, 0.16), cyanGlowMat);
    crownTrimCyan.position.set(0, roofY + 4.24, 13.5);
    const hqCrest = new THREE.Mesh(new THREE.BoxGeometry(15.6, 1.65, 0.2), hqSignMat);
    hqCrest.position.set(0, roofY + 5.15, 13.48);
    root.add(loungeDeck, glassBalustrade, railTop, canopyCrown, crownTrimGold, crownTrimCyan, hqCrest);

    // 4 VIP Pavilion Columns + Lounge Glow
    [-8.6, -3.2, 3.2, 8.6].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.0, 12), brushedBrassMat);
      col.position.set(cx, roofY + 2.05, 14.0);
      root.add(col);
    });
    const vipLoungeLight = new THREE.PointLight('#FFCE7A', 52, 28, 1.4);
    vipLoungeLight.position.set(0, roofY + 3.2, 16.4);
    root.add(vipLoungeLight);

    // 3. Twin Outdoor Rotating Golden Yonshakudama Staging Pedestals flanking entrance (X = ±7.2, Z = 10.6)
    [-7.2, 7.2].forEach((px) => {
      const ped = new THREE.Group();
      ped.position.set(px, floorY, 10.6);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 1.4), darkMarbleMat);
      plinth.position.y = 0.575;
      const ringTrim = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.48), cyanGlowMat);
      ringTrim.position.y = 1.15;
      const orbPivot = new THREE.Group();
      orbPivot.position.y = 1.88;
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), goldGlowMat);
      const orbitA = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.025, 8, 28), cyanGlowMat);
      const orbitB = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.02, 8, 28), brushedBrassMat);
      orbitB.rotation.x = Math.PI / 2;
      orbPivot.add(shell, orbitA, orbitB);
      this.rotatingCollectorOrbs.push(orbPivot);
      ped.add(plinth, ringTrim, orbPivot);
      root.add(ped);
    });

    // 4. Expanded 4 Championship Trophy Pedestals on East HQ Gallery Wing (slots 9–12!)
    const cupGeo = new THREE.CylinderGeometry(0.12, 0.055, 0.28, 14);
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.036, 0.16, 10);
    const plinthGeo = new THREE.BoxGeometry(0.24, 0.1, 0.24);
    this.disposables.push(cupGeo, stemGeo, plinthGeo);

    const eastWingShelf = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 3.6), walnutMat);
    eastWingShelf.position.set(9.55, floorY + 1.55, 19.6);
    const eastWingLed = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 3.4), coveWarmMat);
    eastWingLed.position.set(9.45, floorY + 2.45, 19.6);
    root.add(eastWingShelf, eastWingLed);

    for (let i = 0; i < 4; i++) {
      const slot = new THREE.Group();
      slot.position.set(9.52, floorY + 1.6, 18.25 + i * 0.9);
      const cupMat = new THREE.MeshStandardMaterial({
        color: '#FCD34D',
        emissive: new THREE.Color('#F5A623'),
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.94,
      });
      const plinth = new THREE.Mesh(plinthGeo, darkMarbleMat);
      plinth.position.y = 0.05;
      const stem = new THREE.Mesh(stemGeo, cupMat);
      stem.position.y = 0.18;
      const cup = new THREE.Mesh(cupGeo, cupMat);
      cup.position.y = 0.38;
      slot.add(plinth, stem, cup);
      slot.visible = false;
      root.add(slot);
      this.trophySlots.push(slot);
      this.disposables.push(cupMat);
    }
  }

  /**
   * Tier 6 — International Pyro Pavilion & VIP Contract Lounge:
   * Expands footprint with illuminated glass display galleries, bulk pallet bay,
   * motorized workbench LED rig, and VIP Contract Lounge glowing marquee crown.
   */
  private buildTier6Pavilion(
    floorY: number,
    darkMarbleMat: THREE.MeshStandardMaterial,
    walnutMat: THREE.MeshStandardMaterial,
    bronzeMat: THREE.MeshStandardMaterial,
    brushedBrassMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshStandardMaterial,
    kraftMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
  ): void {
    const root = this.tier6PavilionGroup;
    const roofY = floorY + 7.48;

    const pavilionGoldMat = new THREE.MeshStandardMaterial({
      color: '#FFFBEB',
      emissive: new THREE.Color('#F59E0B'),
      emissiveIntensity: 2.55,
      roughness: 0.16,
      metalness: 0.78,
    });
    const pavilionEmeraldMat = new THREE.MeshStandardMaterial({
      color: '#D1FAE5',
      emissive: new THREE.Color('#10B981'),
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.6,
    });
    const pavilionSignTex = createTierSignTexture(
      '#080C16',
      '#F59E0B',
      'I N T E R N A T I O N A L   P Y R O   P A V I L I O N',
      'VIP CONTRACT LOUNGE · DRONE & 16" YONSHAKUDAMA ATELIER',
      '#FEF3C7',
      '#34D399',
    );
    const pavilionSignMat = new THREE.MeshStandardMaterial({
      map: pavilionSignTex,
      emissiveMap: pavilionSignTex,
      emissive: new THREE.Color('#FDE68A'),
      emissiveIntensity: 0.95,
    });
    this.disposables.push(pavilionGoldMat, pavilionEmeraldMat, pavilionSignTex, pavilionSignMat);

    // 1. Expanded Twin Glass Display Gallery Wings flanking the Flagship HQ (X = ±14.2m)
    [-14.2, 14.2].forEach((gx) => {
      const wingFloor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 9.6), darkMarbleMat);
      wingFloor.position.set(gx, floorY + 0.12, 17.6);
      const wingGlassFront = new THREE.Mesh(new THREE.BoxGeometry(4.1, 4.6, 0.12), glassMat);
      wingGlassFront.position.set(gx, floorY + 2.55, 12.85);
      const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, 10.0), bronzeMat);
      wingRoof.position.set(gx, floorY + 5.0, 17.6);
      const wingLedTrim = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.1, 0.16), pavilionGoldMat);
      wingLedTrim.position.set(gx, floorY + 4.92, 12.6);

      const vitrineBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 1.4), walnutMat);
      vitrineBase.position.set(gx, floorY + 0.72, 15.8);
      const vitrineGlass = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.5, 1.32), glassMat);
      vitrineGlass.position.set(gx, floorY + 2.0, 15.8);
      const vitrineOrb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), pavilionGoldMat);
      vitrineOrb.position.set(gx, floorY + 1.95, 15.8);
      const vitrineHalo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.024, 8, 24), pavilionEmeraldMat);
      vitrineHalo.position.set(gx, floorY + 1.95, 15.8);
      vitrineHalo.rotation.x = Math.PI / 3;
      this.rotatingCollectorOrbs.push(vitrineHalo);

      root.add(
        wingFloor,
        wingGlassFront,
        wingRoof,
        wingLedTrim,
        vitrineBase,
        vitrineGlass,
        vitrineOrb,
        vitrineHalo,
      );
    });

    // 2. Bulk Pallet Storage Rack Bay (side-rear logistics dock at X = 12.4, Z = 22.8)
    const rackGroup = new THREE.Group();
    rackGroup.position.set(12.4, floorY, 22.8);
    [-1.4, 1.4].forEach((px) => {
      [-0.7, 0.7].forEach((pz) => {
        const upright = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.6, 0.12), bronzeMat);
        upright.position.set(px, 1.8, pz);
        rackGroup.add(upright);
      });
    });
    [0.2, 1.55, 2.85].forEach((sy, levelIdx) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 1.5), brushedBrassMat);
      shelf.position.set(0, sy, 0);
      rackGroup.add(shelf);
      for (let c = -1; c <= 1; c++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.92), kraftMat);
        crate.position.set(c * 0.9, sy + 0.36, levelIdx % 2 === 0 ? 0.06 : -0.06);
        rackGroup.add(crate);
      }
    });
    root.add(rackGroup);

    // 3. Motorized Workbench Overhead LED Inspection Bar
    const benchRail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.16), pavilionEmeraldMat);
    benchRail.position.set(-1.45, floorY + 2.65, 18.25);
    const benchGlowStrip = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.08), coveWarmMat);
    benchGlowStrip.position.set(-1.45, floorY + 2.57, 18.25);
    root.add(benchRail, benchGlowStrip);

    // 4. VIP Contract Lounge Glowing Pavilion Crown Marquee above Tier 5 HQ
    const crownPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.5, 0.32), brushedBrassMat);
    crownPillarL.position.set(-8.6, roofY + 5.65, 13.5);
    const crownPillarR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.5, 0.32), brushedBrassMat);
    crownPillarR.position.set(8.6, roofY + 5.65, 13.5);
    const pavilionMarquee = new THREE.Mesh(new THREE.BoxGeometry(18.6, 1.85, 0.24), pavilionSignMat);
    pavilionMarquee.position.set(0, roofY + 7.25, 13.46);
    const marqueeHalo = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.12, 0.28), pavilionGoldMat);
    marqueeHalo.position.set(0, roofY + 8.22, 13.46);
    root.add(crownPillarL, crownPillarR, pavilionMarquee, marqueeHalo);
  }

  /** Build physical 3D Display Table & 8 interactive inventory slots scaling from Tier 1 tarp table to Tier 4–6 glass showcase */
  private buildInteractiveDisplayTable(
    darkMarbleMat: THREE.MeshStandardMaterial,
    walnutMat: THREE.MeshStandardMaterial,
    bronzeMat: THREE.MeshStandardMaterial,
    brushedBrassMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
    kraftMat: THREE.MeshStandardMaterial,
  ): void {
    const tarpClothMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.9, metalness: 0.04 });
    const trayMat = new THREE.MeshStandardMaterial({ color: '#2B2118', roughness: 0.62, metalness: 0.12 });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.disposables.push(tarpClothMat, trayMat, hitMat);

    // Tier 1 Base: Folding timber table draped with neat dark bazaar cloth runner
    const t1Top = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.07, 0.96), kraftMat);
    t1Top.position.set(0, 0.93, 0);
    const t1Cloth = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.025, 0.92), tarpClothMat);
    t1Cloth.position.set(0, 0.97, 0);
    const t1Skirt = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.86, 0.84), tarpClothMat);
    t1Skirt.position.set(0, 0.45, 0);
    this.tableTierBase1.add(t1Top, t1Cloth, t1Skirt);

    // Tier 2–3 Base: Polished walnut display counter with recessed brass trim & protective front sneeze-guard glass
    const t23Body = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.92, 0.94), walnutMat);
    t23Body.position.set(0, 0.46, 0);
    const t23Top = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.06, 1.0), trayMat);
    t23Top.position.set(0, 0.95, 0);
    const t23Brass = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.03, 1.02), brushedBrassMat);
    t23Brass.position.set(0, 0.92, 0);
    const t23FrontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.24, 0.025), glassMat);
    t23FrontGlass.position.set(0, 1.1, -0.47);
    this.tableTierBase23.add(t23Body, t23Top, t23Brass, t23FrontGlass);

    // Tier 4–5 Base: Illuminated Nero Marquina marble & brushed-brass museum glass showcase
    const t45Body = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.94, 0.98), darkMarbleMat);
    t45Body.position.set(0, 0.47, 0);
    const t45TrimTop = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.045, 1.04), brushedBrassMat);
    t45TrimTop.position.set(0, 0.955, 0);
    const t45BaseKick = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.06, 0.9), coveWarmMat);
    t45BaseKick.position.set(0, 0.04, 0);
    const t45GlassFront = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.34, 0.03), glassMat);
    t45GlassFront.position.set(0, 1.15, -0.49);
    [-1.44, 1.44].forEach((gx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), brushedBrassMat);
      post.position.set(gx, 1.15, -0.49);
      this.tableTierBase45.add(post);
    });
    const t45GlassRail = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.025, 0.035), brushedBrassMat);
    t45GlassRail.position.set(0, 1.33, -0.49);
    this.tableTierBase45.add(t45Body, t45TrimTop, t45BaseKick, t45GlassFront, t45GlassRail);

    // Overhead illuminated brass LED light bar (toggled by `shelf_lighting` upgrade OR Tier 4–5)
    [-1.38, 1.38].forEach((lx) => {
      const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.68, 8), bronzeMat);
      riser.position.set(lx, 1.31, -0.44);
      this.tableGlassCaseLight.add(riser);
    });
    const lightHood = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.04, 0.09), bronzeMat);
    lightHood.position.set(0, 1.65, -0.42);
    const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.02, 0.05), coveWarmMat);
    lightStrip.position.set(0, 1.625, -0.42);
    const tableLight = new THREE.PointLight('#FFE2B0', 4.5, 4.8, 1.6);
    tableLight.position.set(0, 1.54, -0.1);
    this.tableGlassCaseLight.add(lightHood, lightStrip, tableLight);
    this.tableGlassCaseLight.visible = false;

    this.displayTableGroup.add(
      this.tableTierBase1,
      this.tableTierBase23,
      this.tableTierBase45,
      this.tableGlassCaseLight,
    );

    // 8 Interactive Display Slots arranged in a crisp 4×2 grid on tabletop (y = 0.985)
    const padGeo = new THREE.BoxGeometry(0.56, 0.022, 0.34);
    const rimGeo = new THREE.BoxGeometry(0.585, 0.014, 0.365);
    const hitGeo = new THREE.BoxGeometry(0.6, 0.44, 0.4);
    this.disposables.push(padGeo, rimGeo, hitGeo);

    const xs = [-1.02, -0.34, 0.34, 1.02];
    const zs = [0.21, -0.21]; // Row 0 = player side, Row 1 = customer side
    let slotIdx = 0;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const idx = slotIdx++;
        const root = new THREE.Group();
        const localOffset = new THREE.Vector3(xs[c], 0.99, zs[r]);
        root.position.copy(localOffset);

        const padMat = new THREE.MeshStandardMaterial({
          color: '#171E2B',
          emissive: new THREE.Color('#F5A623'),
          emissiveIntensity: 0.0,
          roughness: 0.38,
          metalness: 0.25,
        });
        this.disposables.push(padMat);

        const rim = new THREE.Mesh(rimGeo, brushedBrassMat);
        rim.position.y = 0.004;
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.y = 0.014;

        const propGroup = new THREE.Group();
        propGroup.position.y = 0.026;

        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.y = 0.22;
        hitMesh.userData = { shopHitKind: 'table_slot', slotIndex: idx };

        root.add(rim, pad, propGroup, hitMesh);
        this.displayTableGroup.add(root);
        this.raycastTargets.push(hitMesh);

        this.displaySlots.push({
          slotIndex: idx,
          root,
          padMat,
          propGroup,
          hitMesh,
          localOffset,
          lastSignature: '__init__',
        });
      }
    }
  }

  /** Build clickable 3D Back-Room Crafting Workbench (salts, shell molds, fuse spool, gooseneck task lamp) */
  private buildBackRoomWorkbench(
    walnutMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    brushedBrassMat: THREE.MeshStandardMaterial,
    kraftMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
  ): THREE.Mesh {
    const butcherMat = new THREE.MeshStandardMaterial({ color: '#8C6239', roughness: 0.66, metalness: 0.05 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#FFF3D1',
      emissive: new THREE.Color('#FFB84D'),
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    this.workbenchLampMat = lampMat;
    this.disposables.push(butcherMat, lampMat);

    // Table surface & steel frame legs
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.72), butcherMat);
    top.position.set(0, 0.88, 0);
    const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.05, 0.62), walnutMat);
    lowerShelf.position.set(0, 0.28, 0);
    [
      [-0.64, -0.3],
      [0.64, -0.3],
      [-0.64, 0.3],
      [0.64, 0.3],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.06), steelMat);
      leg.position.set(lx, 0.44, lz);
      this.workbenchGroup.add(leg);
    });

    // 4 Glowing Chemical Salt Glass Jars (Sr, Cu, Ba, Na)
    const saltColors = ['#FF3B5C', '#38BDF8', '#34D399', '#F5A623'];
    saltColors.forEach((hex, idx) => {
      const jarMat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0.65,
        roughness: 0.18,
      });
      this.disposables.push(jarMat);
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), jarMat);
      jar.position.set(-0.52 + idx * 0.14, 0.99, -0.18);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.025, 10), brushedBrassMat);
      lid.position.set(-0.52 + idx * 0.14, 1.07, -0.18);
      this.workbenchGroup.add(jar, lid);
    });

    // Two Kraft Mortar Shell Hemispheres & Visco Fuse Spool
    const hemiGeo = new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const shellA = new THREE.Mesh(hemiGeo, kraftMat);
    shellA.position.set(0.16, 0.92, 0.06);
    const shellB = new THREE.Mesh(hemiGeo, kraftMat);
    shellB.position.set(0.36, 0.92, 0.12);
    shellB.rotation.z = Math.PI * 0.85;
    const spool = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 8, 16), coveWarmMat);
    spool.rotation.x = Math.PI / 2;
    spool.position.set(-0.22, 0.95, 0.14);

    // Gooseneck Brass Task Lamp casting warm workshop pool
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.03, 10), steelMat);
    lampBase.position.set(0.56, 0.935, -0.2);
    const lampNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.52, 8), brushedBrassMat);
    lampNeck.position.set(0.54, 1.18, -0.18);
    lampNeck.rotation.z = 0.22;
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.13, 12), lampMat);
    lampShade.position.set(0.45, 1.4, -0.12);
    lampShade.rotation.z = 0.45;
    const benchLight = new THREE.PointLight('#FFCA7A', 3.4, 3.6, 1.7);
    benchLight.position.set(0.28, 1.32, 0.0);

    // Party Combo packaging box waiting on lower shelf
    const comboCrate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.34), kraftMat);
    comboCrate.position.set(0.28, 0.42, 0);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.04, 0.08), brushedBrassMat);
    ribbon.position.set(0.28, 0.54, 0);

    // Invisible simplified raycast hitbox for clicking the workbench directly
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 0.85), hitMat);
    hitMesh.position.set(0, 0.92, 0);
    hitMesh.userData = { shopHitKind: 'workbench' };
    this.disposables.push(hemiGeo, hitMat);

    this.workbenchGroup.add(
      top,
      lowerShelf,
      shellA,
      shellB,
      spool,
      lampBase,
      lampNeck,
      lampShade,
      benchLight,
      comboCrate,
      ribbon,
      hitMesh,
    );
    this.workbenchGroup.rotation.y = -0.34;
    this.raycastTargets.push(hitMesh);
    return hitMesh;
  }

  /** Build universal 3D Storefront Props that appear visibly at ANY store tier (1..5) once purchased! */
  private buildUniversalStorefrontProps(
    walnutMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    brushedBrassMat: THREE.MeshStandardMaterial,
    bronzeMat: THREE.MeshStandardMaterial,
    coveWarmMat: THREE.MeshStandardMaterial,
  ): void {
    // 1. Safety Fire Extinguishers (Pressurized Crimson CO2 tank + hose + gauge mounted right beside counter)
    const extGroup = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.28, metalness: 0.32 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.52, 14), redMat);
    tank.position.set(-1.68, 0.3, 0.18);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8), redMat);
    dome.position.set(-1.68, 0.56, 0.18);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.09, 8), brushedBrassMat);
    valve.position.set(-1.68, 0.67, 0.18);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.03), steelMat);
    handle.position.set(-1.63, 0.71, 0.18);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.34, 8), hoseMat);
    nozzle.position.set(-1.59, 0.48, 0.22);
    nozzle.rotation.z = -0.18;
    const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.022, 10), coveWarmMat);
    gauge.position.set(-1.68, 0.66, 0.215);
    extGroup.add(tank, dome, valve, handle, nozzle, gauge);
    extGroup.visible = false;
    this.universalPropsAnchor.add(extGroup);
    this.universalPropGroups.fire_extinguisher = extGroup;
    this.disposables.push(redMat, hoseMat);

    // 2. Neon Exterior Sign (Warm amber + cyan neon tube marquee above counter)
    const neonGroup = new THREE.Group();
    const neonBacking = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 0.08), bronzeMat);
    neonBacking.position.set(0, 2.55, -0.58);
    const neonAmberMat = new THREE.MeshStandardMaterial({
      color: '#FFE6A3',
      emissive: new THREE.Color('#F5A623'),
      emissiveIntensity: 3.1,
    });
    const neonCyanMat = new THREE.MeshStandardMaterial({
      color: '#CFFAFE',
      emissive: new THREE.Color('#22D3EE'),
      emissiveIntensity: 2.9,
    });
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.035, 0.035), neonAmberMat);
    barTop.position.set(0, 2.71, -0.53);
    const barBot = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.035, 0.035), neonCyanMat);
    barBot.position.set(0, 2.39, -0.53);
    const neonCenter = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.11, 0.03), neonAmberMat);
    neonCenter.position.set(0, 2.55, -0.53);
    const neonGlow = new THREE.PointLight('#F5A623', 3.2, 5.5, 1.8);
    neonGlow.position.set(0, 2.48, -0.9);
    neonGroup.add(neonBacking, barTop, barBot, neonCenter, neonGlow);
    neonGroup.visible = false;
    this.universalPropsAnchor.add(neonGroup);
    this.universalPropGroups.neon_sign = neonGroup;
    this.disposables.push(neonAmberMat, neonCyanMat);

    // 3. Wider Weather Awning (Extended striped awning overhanging customer approach)
    const awningGroup = new THREE.Group();
    const awningRedMat = new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.82 });
    const awningCreamMat = new THREE.MeshStandardMaterial({ color: '#F5E6C8', roughness: 0.85 });
    for (let s = 0; s < 7; s++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.04, 1.65),
        s % 2 === 0 ? awningRedMat : awningCreamMat,
      );
      stripe.position.set(-1.38 + s * 0.46, 2.56, -1.25);
      stripe.rotation.x = 0.24;
      awningGroup.add(stripe);
    }
    [-1.56, 1.56].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 8), steelMat);
      arm.position.set(ax, 2.38, -1.22);
      arm.rotation.x = Math.PI / 2 + 0.24;
      awningGroup.add(arm);
    });
    awningGroup.visible = false;
    this.universalPropsAnchor.add(awningGroup);
    this.universalPropGroups.wider_awning = awningGroup;
    this.disposables.push(awningRedMat, awningCreamMat);

    // 4. Illuminated Trophy Shelf mounted visibly to left flank of counter
    const trophyShelfGroup = new THREE.Group();
    const shelfBoard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 1.35), walnutMat);
    shelfBoard.position.set(-1.72, 1.58, 0.1);
    const shelfLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 1.25), coveWarmMat);
    shelfLed.position.set(-1.7, 1.54, 0.1);
    trophyShelfGroup.add(shelfBoard, shelfLed);
    for (let t = 0; t < 3; t++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.035, 0.17, 10), brushedBrassMat);
      cup.position.set(-1.72, 1.69, -0.32 + t * 0.42);
      trophyShelfGroup.add(cup);
    }
    trophyShelfGroup.visible = false;
    this.universalPropsAnchor.add(trophyShelfGroup);
    this.universalPropGroups.trophy_shelf = trophyShelfGroup;

    // 5. VIP Velvet Rope Stanchions framing the customer approach
    const ropeGroup = new THREE.Group();
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#9F1239', roughness: 0.78 });
    [-1.45, 1.45].forEach((sx) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 12), brushedBrassMat);
      base.position.set(sx, 0.02, -1.55);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.92, 10), brushedBrassMat);
      pole.position.set(sx, 0.48, -1.55);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), brushedBrassMat);
      finial.position.set(sx, 0.96, -1.55);
      ropeGroup.add(base, pole, finial);
    });
    const ropeSideL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.05, 8), velvetMat);
    ropeSideL.position.set(-1.45, 0.78, -1.02);
    ropeSideL.rotation.x = Math.PI / 2;
    const ropeSideR = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.05, 8), velvetMat);
    ropeSideR.position.set(1.45, 0.78, -1.02);
    ropeSideR.rotation.x = Math.PI / 2;
    ropeGroup.add(ropeSideL, ropeSideR);
    ropeGroup.visible = false;
    this.universalPropsAnchor.add(ropeGroup);
    this.universalPropGroups.vip_velvet_rope = ropeGroup;
    this.disposables.push(velvetMat);
  }

  /** Build procedural miniature 3D firework prop for a Display Table slot */
  private buildMiniatureProp(
    propShape: 'sparkler' | 'fountain' | 'cake' | 'mortar' | 'katamono' | 'combo',
    accentHex: string,
    stock: number,
  ): THREE.Group {
    const g = new THREE.Group();
    const count = stock <= 0 ? 0 : stock === 1 ? 1 : stock <= 3 ? 2 : 3;

    if (count === 0) {
      // Empty slot placeholder mat with subtle brass corner ticks
      const emptyMat = new THREE.MeshStandardMaterial({
        color: '#293040',
        roughness: 0.85,
        metalness: 0.1,
      });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.008, 0.03), emptyMat);
      strip.position.y = 0.005;
      g.add(strip);
      return g;
    }

    const accentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.22,
      roughness: 0.34,
      metalness: 0.14,
    });
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#1B2232', roughness: 0.55, metalness: 0.12 });
    const kraftMat = new THREE.MeshStandardMaterial({ color: '#C8A274', roughness: 0.82 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#F5C451', roughness: 0.24, metalness: 0.85 });

    if (propShape === 'sparkler') {
      for (let i = 0; i < count; i++) {
        const bundle = new THREE.Group();
        bundle.position.set((i - (count - 1) * 0.5) * 0.14, 0, 0);
        for (let r = 0; r < 5; r++) {
          const ang = (r / 5) * Math.PI * 2;
          const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 6), goldMat);
          stick.position.set(Math.cos(ang) * 0.022, 0.12, Math.sin(ang) * 0.022);
          stick.rotation.z = Math.cos(ang) * 0.08;
          bundle.add(stick);
        }
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.032, 0.09, 10), accentMat);
        wrap.position.y = 0.05;
        bundle.add(wrap);
        g.add(bundle);
      }
    } else if (propShape === 'fountain') {
      for (let i = 0; i < count; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.22, 12), accentMat);
        cone.position.set((i - (count - 1) * 0.5) * 0.15, 0.11, i === 1 ? -0.04 : 0.02);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.025, 12), bodyMat);
        cap.position.set(cone.position.x, 0.012, cone.position.z);
        g.add(cone, cap);
      }
    } else if (propShape === 'cake') {
      for (let i = 0; i < count; i++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.19), bodyMat);
        box.position.set((i === 2 ? 0.04 : 0), 0.055 + i * 0.112, 0);
        box.rotation.y = i * 0.14;
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.036, 0.196), accentMat);
        band.position.copy(box.position);
        band.rotation.copy(box.rotation);
        const topFoil = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.01, 0.16), goldMat);
        topFoil.position.set(box.position.x, box.position.y + 0.058, box.position.z);
        topFoil.rotation.copy(box.rotation);
        g.add(box, band, topFoil);
      }
    } else if (propShape === 'katamono') {
      for (let i = 0; i < count; i++) {
        const ox = (i - (count - 1) * 0.5) * 0.16;
        const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 16), goldMat);
        cradle.rotation.x = Math.PI / 2;
        cradle.position.set(ox, 0.015, 0);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 10), kraftMat);
        orb.position.set(ox, 0.088, 0);
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.009, 6, 18), accentMat);
        stripe.position.set(ox, 0.088, 0);
        g.add(cradle, orb, stripe);
      }
    } else if (propShape === 'combo') {
      // Custom Party Combo Box: sleek gift box with glowing accent ribbon + lid
      const boxes = Math.min(2, count);
      for (let i = 0; i < boxes; i++) {
        const yOff = i * 0.135;
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.125, 0.22), bodyMat);
        box.position.set(0, 0.064 + yOff, 0);
        box.rotation.y = i * 0.1;
        const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.326, 0.13, 0.045), accentMat);
        ribA.position.copy(box.position);
        ribA.rotation.copy(box.rotation);
        const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.226), accentMat);
        ribB.position.copy(box.position);
        ribB.rotation.copy(box.rotation);
        const bow = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), goldMat);
        bow.position.set(0, 0.14 + yOff, 0);
        g.add(box, ribA, ribB, bow);
      }
    } else {
      // Mortar tube + aerial shell peeking out
      for (let i = 0; i < count; i++) {
        const ox = (i - (count - 1) * 0.5) * 0.14;
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.24, 10), bodyMat);
        tube.position.set(ox, 0.12, 0);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.04, 10), accentMat);
        collar.position.set(ox, 0.2, 0);
        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), kraftMat);
        shell.position.set(ox, 0.255, 0);
        g.add(tube, collar, shell);
      }
    }
    return g;
  }

  /** Synchronize the 8 physical 3D display table slots with real inventory & Party Combo Boxes */
  public syncDisplayTable(
    slots: (string | null)[],
    inventory: InventoryMap,
    partyCombos: PartyComboBox[],
    isSandbox: boolean,
  ): void {
    for (let i = 0; i < DISPLAY_SLOT_COUNT; i++) {
      const runtime = this.displaySlots[i];
      if (!runtime) continue;
      const itemId = slots[i] ?? null;
      const prod = resolveDisplayProduct(itemId, inventory, partyCombos);
      const effectiveStock = prod ? (isSandbox ? Math.max(4, prod.stock) : prod.stock) : 0;
      const sig = prod ? `${prod.id}|${prod.propShape}|${prod.accentHex}|${Math.min(4, effectiveStock)}` : 'empty';
      if (sig === runtime.lastSignature) continue;
      runtime.lastSignature = sig;

      // Clean old miniature geometries/materials safely
      while (runtime.propGroup.children.length > 0) {
        const child = runtime.propGroup.children[0];
        runtime.propGroup.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      }

      if (prod) {
        const miniature = this.buildMiniatureProp(prod.propShape, prod.accentHex, effectiveStock);
        runtime.propGroup.add(miniature);
      } else {
        const emptyProp = this.buildMiniatureProp('cake', '#64748B', 0);
        runtime.propGroup.add(emptyProp);
      }
    }
  }

  public setHoveredSlot(slotIndex: number | null, workbenchHover = false): void {
    this.hoveredSlotIndex = slotIndex;
    this.workbenchHovered = workbenchHover;
    for (const slot of this.displaySlots) {
      const active = slot.slotIndex === slotIndex;
      slot.padMat.emissiveIntensity = active ? 0.65 : 0.0;
      slot.propGroup.position.y = active ? 0.055 : 0.026;
    }
    if (this.workbenchLampMat) {
      this.workbenchLampMat.emissiveIntensity = workbenchHover ? 3.2 : 1.9;
    }
  }

  public getRaycastTargets(): THREE.Object3D[] {
    return this.raycastTargets;
  }

  public getSlotWorldPositions(): THREE.Vector3[] {
    this.displayTableGroup.updateWorldMatrix(true, true);
    return this.displaySlots.map((s) => {
      const v = new THREE.Vector3(0, 0.3, 0);
      return s.root.localToWorld(v);
    });
  }

  public getWorkbenchWorldPosition(): THREE.Vector3 {
    this.workbenchGroup.updateWorldMatrix(true, false);
    const v = new THREE.Vector3(0, 1.38, 0);
    return this.workbenchGroup.localToWorld(v);
  }

  /** Switch the visible 3D storefront building live as player progresses Tier 1 -> Tier 6 */
  public setStoreTier(tier: StoreTier): void {
    this.currentStoreTier = tier;
    this.tier1Group.visible = tier === 1;
    this.tier2Group.visible = tier === 2;
    this.tier3Group.visible = tier === 3;
    this.flagshipGroup.visible = tier >= 4;
    this.tier5CrownGroup.visible = tier >= 5;
    this.tier6PavilionGroup.visible = tier >= 6;

    // Position the physical Interactive Display Table, Back-Room Workbench & Universal Storefront Props for this tier
    const floorY = 1.64;
    const anchor = getCounterAnchorForTier(tier);
    this.displayTableGroup.position.set(anchor.x, floorY, anchor.z);
    this.universalPropsAnchor.position.set(anchor.x, floorY, anchor.z);
    this.workbenchGroup.position.set(anchor.workbenchX, floorY, anchor.workbenchZ);

    this.tableTierBase1.visible = tier === 1;
    this.tableTierBase23.visible = tier === 2 || tier === 3;
    this.tableTierBase45.visible = tier >= 4;

    // Re-apply all interior & universal storefront upgrades visibility
    this.applyUpgrades(this.ownedUpgrades);

    // Reposition indoor interactables & floating beacons cleanly for each storefront footprint
    const posByTier: Record<StoreTier, Partial<Record<InteractionKind, [number, number, number]>>> = {
      1: {
        counter: [anchor.x, floorY + 1.15, anchor.z],
        workbench: [anchor.workbenchX, floorY + 1.15, anchor.workbenchZ],
        catalog: [-1.7, floorY + 1.15, 17.9],
        sequencer: [-5.1, floorY + 1.15, 17.6],
        venues: [-3.4, floorY + 1.45, 18.4],
      },
      2: {
        counter: [anchor.x, floorY + 1.15, anchor.z],
        workbench: [anchor.workbenchX, floorY + 1.15, anchor.workbenchZ],
        catalog: [-2.6, floorY + 1.3, 20.4],
        sequencer: [1.6, floorY + 1.2, 19.6],
        venues: [1.8, floorY + 1.6, 15.8],
      },
      3: {
        counter: [anchor.x, floorY + 1.2, anchor.z],
        workbench: [anchor.workbenchX, floorY + 1.2, anchor.workbenchZ],
        catalog: [0, floorY + 1.4, 22.1],
        sequencer: [4.2, floorY + 1.2, 17.0],
        venues: [6.4, floorY + 1.7, 16.0],
      },
      4: {
        counter: [anchor.x, floorY + 1.25, anchor.z],
        workbench: [anchor.workbenchX, floorY + 1.2, anchor.workbenchZ],
        catalog: [0, floorY + 1.45, 22.6],
        sequencer: [7.6, floorY + 1.25, 21.8],
        venues: [9.0, floorY + 1.9, 14.5],
      },
      5: {
        counter: [anchor.x, floorY + 1.25, anchor.z],
        workbench: [anchor.workbenchX, floorY + 1.2, anchor.workbenchZ],
        catalog: [0, floorY + 1.45, 22.6],
        sequencer: [7.6, floorY + 1.25, 21.8],
        venues: [9.0, floorY + 1.9, 14.5],
      },
      6: {
        counter: [anchor.x, floorY + 1.25, anchor.z],
        workbench: [anchor.workbenchX, floorY + 1.2, anchor.workbenchZ],
        catalog: [0, floorY + 1.45, 22.6],
        sequencer: [7.6, floorY + 1.25, 21.8],
        venues: [9.0, floorY + 1.9, 14.5],
      },
    };
    const overrides = posByTier[tier];
    for (const it of this.interactables) {
      const next = overrides[it.kind];
      if (next) {
        it.position.set(next[0], next[1], next[2]);
        it.beacon.position.set(next[0], next[1] + 0.45, next[2]);
      }
    }
  }

  /** Populate gleaming 3D trophies on the boutique & HQ Trophy Wall as players earn S/A/B/C awards */
  public updateTrophies(trophies: TrophyRecord[]): void {
    const gradeHex: Record<TrophyRecord['grade'], string> = {
      S: '#FCD34D',
      A: '#38BDF8',
      B: '#34D399',
      C: '#CBD5E1',
    };
    this.trophySlots.forEach((slot, idx) => {
      const rec = trophies[idx];
      slot.visible = Boolean(rec);
      if (rec) {
        const colHex = gradeHex[rec.grade];
        slot.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            if (obj.material.metalness > 0.5) {
              obj.material.color.set(colHex);
              obj.material.emissive.set(colHex);
              obj.material.emissiveIntensity = rec.grade === 'S' ? 0.55 : 0.28;
            }
          }
        });
      }
    });
  }

  /** Show/hide visible 3D store upgrades & universal storefront props immediately when purchased */
  public applyUpgrades(upgrades: ShopUpgradeId[]): void {
    this.ownedUpgrades = upgrades;
    const owned = new Set(upgrades);
    const showInteriorUpgrades = this.currentStoreTier >= 4;
    (Object.keys(this.upgradeGroups) as ShopUpgradeId[]).forEach((id) => {
      const grp = this.upgradeGroups[id];
      if (grp) grp.visible = showInteriorUpgrades && owned.has(id);
    });
    // Universal storefront props appear visibly at EVERY tier (1 -> 5)
    (Object.keys(this.universalPropGroups) as ShopUpgradeId[]).forEach((id) => {
      const grp = this.universalPropGroups[id];
      if (grp) grp.visible = owned.has(id);
    });
    // Overhead display table lighting turns on when Glass Display Lighting is owned OR at Tier 4–5
    this.tableGlassCaseLight.visible = owned.has('shelf_lighting') || this.currentStoreTier >= 4;
  }

  private registerInteractable(
    kind: InteractionKind,
    label: string,
    sublabel: string,
    position: THREE.Vector3,
    radius: number,
    mesh: THREE.Object3D,
  ): void {
    const geo = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: '#FFF8EB',
      emissive: new THREE.Color('#F5A623'),
      emissiveIntensity: 1.3,
      roughness: 0.2,
    });
    const beacon = new THREE.Mesh(geo, mat);
    beacon.position.copy(position);
    beacon.position.y += 0.45;
    this.beaconsGroup.add(beacon);
    this.disposables.push(geo, mat);

    this.interactables.push({
      kind,
      label,
      sublabel,
      position,
      radius,
      mesh,
      beacon,
    });
  }

  public update(elapsedTime: number): void {
    for (let i = 0; i < this.interactables.length; i++) {
      const it = this.interactables[i];
      it.beacon.rotation.y = elapsedTime * 1.4 + i;
      it.beacon.position.y = it.position.y + 0.45 + Math.sin(elapsedTime * 2.5 + i) * 0.08;
    }
    for (let i = 0; i < this.rotatingCollectorOrbs.length; i++) {
      const orb = this.rotatingCollectorOrbs[i];
      orb.rotation.y = elapsedTime * 0.75 + i * 1.4;
      orb.rotation.z = Math.sin(elapsedTime * 0.9 + i) * 0.22;
    }
    // Gentle hover rotation on hovered display slot miniature
    if (this.hoveredSlotIndex !== null) {
      const hovered = this.displaySlots[this.hoveredSlotIndex];
      if (hovered) {
        hovered.propGroup.rotation.y = Math.sin(elapsedTime * 2.4) * 0.22;
      }
    }
    void this.workbenchHovered;
    void this.workbenchHitMesh;
  }

  public findNearestInteractable(playerPos: THREE.Vector3): InteractionTarget | null {
    let best: WorldInteractable | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.interactables.length; i++) {
      const it = this.interactables[i];
      const d = Math.hypot(playerPos.x - it.position.x, playerPos.z - it.position.z);
      if (d <= it.radius && d < bestDist) {
        bestDist = d;
        best = it;
      }
    }

    return best ? { kind: best.kind, label: best.label, sublabel: best.sublabel } : null;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
