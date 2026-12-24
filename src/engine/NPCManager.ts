import * as THREE from 'three/webgpu';
import { StaffMemberState, StaffRole, StoreTier } from '../types/pyro';
import { getCounterAnchorForTier } from './ShopWorld';
import { createInitialShopSim, ShopSimSnapshot } from './ShopSimulation';

interface ArticulatedNPC {
  root: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  head: THREE.Object3D;
  faceMat: THREE.MeshStandardMaterial;
  calmFaceTex: THREE.CanvasTexture;
  amazedFaceTex: THREE.CanvasTexture;
  phoneScreen?: THREE.Mesh;
  shoppingBag?: THREE.Object3D;
  baseY: number;
  phase: number;
  cheerBias: number;
  isFilming: boolean;
  isCoupleLeaning?: boolean;
}

interface StrollingWalker {
  npc: ArticulatedNPC;
  z: number;
  dir: number;
  speed: number;
  xMin: number;
  xMax: number;
}

const SKIN_TONES = ['#F2CEB2', '#DFB08C', '#C48A62', '#9A6344', '#744830'];
const JACKET_COLORS = [
  '#1F2B3A',
  '#4A2830',
  '#23352E',
  '#44362B',
  '#2A253A',
  '#543B24',
  '#263140',
  '#3E2633',
  '#1D3740',
  '#353928',
];
const PANTS_COLORS = ['#181D26', '#222329', '#1B2422', '#29231E', '#1E2433'];
const HAIR_COLORS = ['#171514', '#38271B', '#5A3D22', '#202126', '#6B4828'];

/** Procedural stylized expressive face texture (eyes, brows, nose contour, smile vs. amazed "ooh/ahh" mouth) */
function createFaceTexture(skinHex: string, amazed: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(215, 110, 100, 0.16)';
  ctx.beginPath();
  ctx.ellipse(86, 148, 22, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(170, 148, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#241912';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  const browLift = amazed ? -8 : 0;
  ctx.beginPath();
  ctx.moveTo(76, 98 + browLift);
  ctx.quadraticCurveTo(96, 88 + browLift, 114, 96 + browLift);
  ctx.moveTo(142, 96 + browLift);
  ctx.quadraticCurveTo(160, 88 + browLift, 180, 98 + browLift);
  ctx.stroke();

  [96, 160].forEach((ex) => {
    ctx.fillStyle = '#FAF8F5';
    ctx.beginPath();
    ctx.ellipse(ex, 120, 15, amazed ? 13 : 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3B281B';
    ctx.beginPath();
    ctx.arc(ex, 120, amazed ? 8.5 : 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#110C09';
    ctx.beginPath();
    ctx.arc(ex, 120, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 3, 117, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.strokeStyle = 'rgba(80, 48, 30, 0.34)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(128, 122);
  ctx.lineTo(124, 144);
  ctx.quadraticCurveTo(128, 148, 134, 144);
  ctx.stroke();

  if (amazed) {
    ctx.fillStyle = '#6B2429';
    ctx.beginPath();
    ctx.ellipse(128, 174, 14, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9E4747';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#7A3535';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(106, 168);
    ctx.quadraticCurveTo(128, 184, 150, 168);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Compact floating 3D order badge drawn onto a crisp frosted-glass canvas texture (with VIP gold variant + patience meter) */
function renderOrderBadgeCanvas(
  canvas: HTMLCanvasElement,
  itemName: string,
  qty: number,
  maxTotal: number,
  isVip = false,
  patienceRatio = 1,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const r = 18;
  ctx.fillStyle = isVip ? 'rgba(34, 22, 6, 0.94)' : 'rgba(10, 14, 24, 0.88)';
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 18, r);
  ctx.fill();

  ctx.strokeStyle = isVip ? 'rgba(255, 208, 92, 0.98)' : 'rgba(245, 166, 35, 0.82)';
  ctx.lineWidth = isVip ? 4 : 3;
  ctx.stroke();

  // Small pointer triangle at bottom center
  ctx.fillStyle = isVip ? 'rgba(34, 22, 6, 0.96)' : 'rgba(10, 14, 24, 0.92)';
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 12, h - 12);
  ctx.lineTo(w * 0.5 + 12, h - 12);
  ctx.lineTo(w * 0.5, h - 1);
  ctx.closePath();
  ctx.fill();

  // Header tag
  ctx.fillStyle = isVip ? '#FCD34D' : '#F5A623';
  ctx.font = '800 19px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isVip ? '★ VIP EVENT PLANNER' : 'ORDER REQUEST', 24, 34);

  ctx.fillStyle = isVip ? '#FDE68A' : '#34D399';
  ctx.font = '700 22px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`$${maxTotal.toLocaleString()}`, w - 24, 34);

  // Desired firework name + qty
  const trimmed = itemName.length > 24 ? `${itemName.slice(0, 23)}…` : itemName;
  ctx.fillStyle = '#F4F6FA';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${qty}x ${trimmed}`, 24, 68);

  // Patience bar along bottom edge of badge
  const clampedRatio = Math.max(0, Math.min(1, patienceRatio));
  const barX = 24;
  const barY = h - 28;
  const barW = w - 48;
  const barH = 7;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 4);
  ctx.fill();

  ctx.fillStyle = clampedRatio > 0.5 ? '#34D399' : clampedRatio > 0.25 ? '#F5A623' : '#F87171';
  ctx.beginPath();
  ctx.roundRect(barX, barY, Math.max(4, barW * clampedRatio), barH, 4);
  ctx.fill();
}

function renderOutOfStockBadgeCanvas(canvas: HTMLCanvasElement, message: string): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(38, 12, 16, 0.94)';
  ctx.beginPath();
  ctx.roundRect(12, 10, w - 24, h - 24, 18);
  ctx.fill();

  ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.fillStyle = 'rgba(38, 12, 16, 0.95)';
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 12, h - 14);
  ctx.lineTo(w * 0.5 + 12, h - 14);
  ctx.lineTo(w * 0.5, h - 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FCA5A5';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(message.toUpperCase(), w * 0.5, 48);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Restock shelves or display table', w * 0.5, 78);
}

export class NPCManager {
  public readonly group = new THREE.Group();

  private readonly detailedSpectators: ArticulatedNPC[] = [];
  private readonly walkers: StrollingWalker[] = [];
  private readonly shopCustomer: ArticulatedNPC;
  private shopSim: ShopSimSnapshot = createInitialShopSim(true);

  // Waypoints: promenade -> shop doors -> illuminated display table -> counter -> exit back to promenade
  private readonly wpPromenade = new THREE.Vector3(6.8, 1.64, 8.6);
  private readonly wpDoor = new THREE.Vector3(-0.3, 1.64, 12.6);
  private readonly wpShelves = new THREE.Vector3(0.4, 1.64, 20.6);
  private readonly wpCounter = new THREE.Vector3(-3.35, 1.64, 17.8);
  private readonly wpExitEnd = new THREE.Vector3(-12.0, 1.64, 8.6);

  // Compact floating 3D order badge Sprite hovering over the waiting shopper
  private readonly badgeCanvas: HTMLCanvasElement;
  private readonly badgeTexture: THREE.CanvasTexture;
  private readonly badgeSprite: THREE.Sprite;
  private readonly badgeMaterial: THREE.SpriteNodeMaterial;
  private hasActiveOrder = false;
  private insideShopView = false;
  private lastBadgeKey = '';

  // Hireable visible 3D staff members (Cashier, Stock Clerk, Pyro Tech, Choreographer, Store Manager)
  private readonly staffMembers: Record<StaffRole, ArticulatedNPC>;
  private readonly clerkCrateMesh: THREE.Mesh;
  private readonly staffHired: Record<StaffRole, boolean> = {
    cashier: false,
    stock_clerk: false,
    pyro_tech: false,
    choreographer: false,
    store_manager: false,
  };
  private readonly clerkStoragePos = new THREE.Vector3(3.8, 1.64, 18.2);
  private readonly clerkTablePos = new THREE.Vector3(-1.2, 1.64, 22.1);

  // Shared face texture cache (5 calm + 5 amazed)
  private readonly calmFaceTextures: THREE.CanvasTexture[] = [];
  private readonly amazedFaceTextures: THREE.CanvasTexture[] = [];

  // Instanced background promenade festival crowd (420 dense spectators, zero extra draw calls)
  private readonly crowdCount = 420;
  private readonly crowdBodies: THREE.InstancedMesh;
  private readonly crowdHeads: THREE.InstancedMesh;
  private readonly crowdLegsL: THREE.InstancedMesh;
  private readonly crowdLegsR: THREE.InstancedMesh;
  private readonly crowdArmsL: THREE.InstancedMesh;
  private readonly crowdArmsR: THREE.InstancedMesh;
  private readonly crowdPhones: THREE.InstancedMesh;
  private readonly crowdData: Array<{
    x: number;
    z: number;
    yaw: number;
    heightScale: number;
    widthScale: number;
    phase: number;
    hasPhone: boolean;
  }> = [];

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];

  constructor() {
    for (let i = 0; i < SKIN_TONES.length; i++) {
      this.calmFaceTextures.push(createFaceTexture(SKIN_TONES[i], false));
      this.amazedFaceTextures.push(createFaceTexture(SKIN_TONES[i], true));
    }

    // 1. 24 Front-Row Expressive Waterfront Spectators + 4 Couples Leaning on Seawall Glass Railing
    const frontXs = [
      -44, -40.5, -36.5, -33, -28.5, -25, -21, -17.8, -14.2, -11.5, -8.2, -5.0,
      4.6, 7.8, 11.2, 14.5, 17.8, 21.5, 25.2, 29.0, 33.2, 37.0, 41.2, 44.8,
    ];

    frontXs.forEach((sx, idx) => {
      const npc = this.buildDetailedHuman(idx + 2, idx % 3 === 0, false);
      const isCoupleMember = idx === 6 || idx === 7 || idx === 16 || idx === 17;
      const sz = isCoupleMember ? 1.05 : 1.45 + (idx % 3) * 0.52;
      const heightScale = idx % 5 === 0 ? 0.83 : 0.94 + (idx % 4) * 0.045;
      npc.root.scale.setScalar(heightScale);
      npc.root.position.set(isCoupleMember && idx % 2 === 1 ? frontXs[idx - 1] + 0.62 : sx, 1.6, sz);
      npc.root.rotation.y = Math.PI + ((idx % 2 === 0 ? 1 : -1) * (isCoupleMember ? 0.24 : 0.14));
      npc.baseY = 1.6;
      npc.isCoupleLeaning = isCoupleMember;
      this.group.add(npc.root);
      this.detailedSpectators.push(npc);
    });

    // 2. 10 Strolling Walkers cruising smoothly along the promenade boardwalk
    for (let w = 0; w < 10; w++) {
      const dir = w % 2 === 0 ? 1 : -1;
      const walkerNpc = this.buildDetailedHuman(30 + w * 3, false, false);
      const startX = -42 + w * 9.2;
      const zLane = 5.4 + (w % 4) * 1.05;
      walkerNpc.root.scale.setScalar(0.94 + (w % 3) * 0.04);
      walkerNpc.root.position.set(startX, 1.6, zLane);
      walkerNpc.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      walkerNpc.baseY = 1.6;
      this.group.add(walkerNpc.root);

      this.walkers.push({
        npc: walkerNpc,
        z: zLane,
        dir,
        speed: 1.55 + (w % 4) * 0.28,
        xMin: -48,
        xMax: 48,
      });
    }

    // 3. Walking Flagship Boutique Shopper (enters from promenade, browses shelves, queues at counter, exits with branded bag!)
    this.shopCustomer = this.buildDetailedHuman(17, false, true);
    this.shopCustomer.root.position.copy(this.wpPromenade);
    this.shopCustomer.baseY = 1.64;
    if (this.shopCustomer.shoppingBag) {
      this.shopCustomer.shoppingBag.visible = false;
    }
    this.group.add(this.shopCustomer.root);

    // Floating 3D order badge Sprite hovering cleanly above the shopper at the counter
    this.badgeCanvas = document.createElement('canvas');
    this.badgeCanvas.width = 440;
    this.badgeCanvas.height = 112;
    renderOrderBadgeCanvas(this.badgeCanvas, 'Chrysanthemum 8"', 2, 480);

    this.badgeTexture = new THREE.CanvasTexture(this.badgeCanvas);
    this.badgeTexture.colorSpace = THREE.SRGBColorSpace;
    this.badgeMaterial = new THREE.SpriteNodeMaterial({
      map: this.badgeTexture,
      transparent: true,
      depthWrite: false,
    });
    this.badgeSprite = new THREE.Sprite(this.badgeMaterial);
    this.badgeSprite.scale.set(2.35, 0.62, 1);
    this.badgeSprite.position.set(0, 2.38, 0);
    this.badgeSprite.visible = false;
    this.shopCustomer.root.add(this.badgeSprite);

    // 3b. Hireable 3D Boutique & Firing Crew Staff (hidden until hired)
    const cashierNpc = this.buildDetailedHuman(41, false, false);
    cashierNpc.root.position.set(-5.35, 1.64, 18.95);
    cashierNpc.root.rotation.y = Math.PI;
    cashierNpc.baseY = 1.64;
    const goldBadge = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.06, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#F5A623',
        emissive: new THREE.Color('#F5A623'),
        emissiveIntensity: 0.7,
      }),
    );
    goldBadge.position.set(0.12, 1.18, 0.13);
    cashierNpc.root.add(goldBadge);
    cashierNpc.root.visible = false;
    this.group.add(cashierNpc.root);

    const clerkNpc = this.buildDetailedHuman(52, false, false);
    clerkNpc.root.position.copy(this.clerkStoragePos);
    clerkNpc.baseY = 1.64;
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.28, 0.3),
      new THREE.MeshStandardMaterial({ color: '#B5834B', roughness: 0.72 }),
    );
    crate.position.set(0, 1.04, 0.32);
    crate.visible = false;
    this.clerkCrateMesh = crate;
    clerkNpc.root.add(crate);
    clerkNpc.root.visible = false;
    this.group.add(clerkNpc.root);

    const techNpc = this.buildDetailedHuman(63, false, false);
    techNpc.root.position.set(1.45, 1.6, 2.75);
    techNpc.root.rotation.y = Math.PI - 0.18;
    techNpc.baseY = 1.6;
    const tablet = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#0F172A',
        emissive: new THREE.Color('#38BDF8'),
        emissiveIntensity: 1.5,
      }),
    );
    tablet.position.set(0, -0.45, 0.14);
    tablet.rotation.x = -0.55;
    techNpc.rightArm.add(tablet);
    techNpc.root.visible = false;
    this.group.add(techNpc.root);

    const choreoNpc = this.buildDetailedHuman(74, false, false);
    choreoNpc.root.position.set(-1.55, 1.6, 2.75);
    choreoNpc.root.rotation.y = Math.PI + 0.16;
    choreoNpc.baseY = 1.6;
    const cueBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.2, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#0F172A',
        emissive: new THREE.Color('#F5A623'),
        emissiveIntensity: 1.55,
      }),
    );
    cueBoard.position.set(0, -0.44, 0.16);
    cueBoard.rotation.x = -0.5;
    choreoNpc.leftArm.add(cueBoard);
    choreoNpc.root.visible = false;
    this.group.add(choreoNpc.root);

    const managerNpc = this.buildDetailedHuman(85, false, false);
    managerNpc.root.position.set(2.45, 1.64, 19.65);
    managerNpc.root.rotation.y = Math.PI + 0.32;
    managerNpc.baseY = 1.64;
    const managerClipboard = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.3, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#0F172A',
        emissive: new THREE.Color('#34D399'),
        emissiveIntensity: 1.35,
      }),
    );
    managerClipboard.position.set(0, -0.44, 0.16);
    managerClipboard.rotation.x = -0.48;
    managerNpc.rightArm.add(managerClipboard);
    managerNpc.root.visible = false;
    this.group.add(managerNpc.root);

    this.staffMembers = {
      cashier: cashierNpc,
      stock_clerk: clerkNpc,
      pyro_tech: techNpc,
      choreographer: choreoNpc,
      store_manager: managerNpc,
    };

    // 4. 420 Instanced Promenade Festival Crowd Members (tapered natural proportions, no boxy pegs)
    const bodyGeo = new THREE.CylinderGeometry(0.22, 0.165, 0.56, 8);
    const headGeo = new THREE.SphereGeometry(0.145, 10, 8);
    const legGeo = new THREE.CylinderGeometry(0.082, 0.056, 0.78, 7);
    const armGeo = new THREE.CylinderGeometry(0.056, 0.044, 0.54, 6);
    const phoneGeo = new THREE.BoxGeometry(0.08, 0.14, 0.02);

    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const headMat = new THREE.MeshStandardMaterial({ map: this.calmFaceTextures[1], roughness: 0.7 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#1F2530', roughness: 0.88 });
    const phoneMat = new THREE.MeshStandardMaterial({
      color: '#D8F3FF',
      emissive: new THREE.Color('#7DD3FC'),
      emissiveIntensity: 2.3,
    });

    this.sharedGeos.push(bodyGeo, headGeo, legGeo, armGeo, phoneGeo);
    this.sharedMats.push(bodyMat, headMat, legMat, phoneMat);

    this.crowdBodies = new THREE.InstancedMesh(bodyGeo, bodyMat, this.crowdCount);
    this.crowdHeads = new THREE.InstancedMesh(headGeo, headMat, this.crowdCount);
    this.crowdLegsL = new THREE.InstancedMesh(legGeo, legMat, this.crowdCount);
    this.crowdLegsR = new THREE.InstancedMesh(legGeo, legMat, this.crowdCount);
    this.crowdArmsL = new THREE.InstancedMesh(armGeo, bodyMat, this.crowdCount);
    this.crowdArmsR = new THREE.InstancedMesh(armGeo, bodyMat, this.crowdCount);
    this.crowdPhones = new THREE.InstancedMesh(phoneGeo, phoneMat, this.crowdCount);

    const tmpCol = new THREE.Color();
    for (let i = 0; i < this.crowdCount; i++) {
      // Deterministic hash for organic couple/family clusters across waterfront & plazas
      const h1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 78.233 + 1.913) * 24634.6345;
      const r2 = h2 - Math.floor(h2);

      const side = i % 2 === 0 ? -1 : 1;
      let clusterX = 0;
      let clusterZ = 2.0;

      if (i < 160) {
        // Dense front-row seawall railing spectators spanning X: ±4.6..±78m
        clusterX = side * (4.6 + r1 * 73.4);
        clusterZ = 1.65 + r2 * 1.45;
      } else if (i < 310) {
        // Second & third standing crowd rows framing the boardwalk
        clusterX = side * (6.2 + r1 * 80.0);
        clusterZ = 3.25 + r2 * 2.55;
      } else {
        // Outer plaza / terrace clusters well clear of boutique entrance (|x| > 16)
        clusterX = side * (16.5 + r1 * 72.0);
        clusterZ = 6.1 + r2 * 3.8;
      }

      // Realistic varied human heights (1.55m - 1.88m against ~1.72m base) & independent shoulder widths
      const heightScale = 0.90 + (r1 * 0.19);
      const widthScale = 0.88 + (r2 * 0.24);

      this.crowdData.push({
        x: clusterX,
        z: clusterZ,
        yaw: Math.PI + (((i % 7) - 3) * 0.1),
        heightScale,
        widthScale,
        phase: i * 0.77,
        hasPhone: i % 3 === 0,
      });

      tmpCol.set(JACKET_COLORS[i % JACKET_COLORS.length]);
      this.crowdBodies.setColorAt(i, tmpCol);
      this.crowdArmsL.setColorAt(i, tmpCol);
      this.crowdArmsR.setColorAt(i, tmpCol);
      tmpCol.set(SKIN_TONES[i % SKIN_TONES.length]);
      this.crowdHeads.setColorAt(i, tmpCol);
    }

    [
      this.crowdBodies,
      this.crowdHeads,
      this.crowdLegsL,
      this.crowdLegsR,
      this.crowdArmsL,
      this.crowdArmsR,
      this.crowdPhones,
    ].forEach((inst) => {
      inst.frustumCulled = false;
      this.group.add(inst);
    });
  }

  private buildDetailedHuman(seed: number, isFilming: boolean, withShoppingBag: boolean): ArticulatedNPC {
    const root = new THREE.Group();
    const skinIdx = seed % SKIN_TONES.length;
    const calmTex = this.calmFaceTextures[skinIdx];
    const amazedTex = this.amazedFaceTextures[skinIdx];

    const faceMat = new THREE.MeshStandardMaterial({ map: calmTex, roughness: 0.68 });
    const jacketMat = new THREE.MeshStandardMaterial({
      color: JACKET_COLORS[(seed * 3) % JACKET_COLORS.length],
      roughness: 0.8,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: PANTS_COLORS[(seed * 5) % PANTS_COLORS.length],
      roughness: 0.86,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: HAIR_COLORS[(seed * 7) % HAIR_COLORS.length],
      roughness: 0.85,
    });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#1A1A1E', roughness: 0.75 });
    this.sharedMats.push(faceMat, jacketMat, pantsMat, hairMat, shoeMat);

    // Tapered thigh/calf legs with natural stance width
    const legGeo = new THREE.CylinderGeometry(0.086, 0.058, 0.76, 8);
    const shoeGeo = new THREE.BoxGeometry(0.115, 0.075, 0.22);
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.115, 0.78, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
    leftLegMesh.position.y = -0.38;
    const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
    leftShoe.position.set(0, -0.74, 0.04);
    leftLegPivot.add(leftLegMesh, leftShoe);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.115, 0.78, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
    rightLegMesh.position.y = -0.38;
    const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rightShoe.position.set(0, -0.74, 0.04);
    rightLegPivot.add(rightLegMesh, rightShoe);

    const isDress = seed % 4 === 1;
    // Sculpted waist-to-shoulder tapered silhouette (no blocky box pegs)
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.185, 0.16, 10), isDress ? jacketMat : pantsMat);
    pelvis.position.y = 0.84;
    const torso = new THREE.Mesh(
      isDress
        ? new THREE.CylinderGeometry(0.185, 0.285, 0.76, 12)
        : new THREE.CylinderGeometry(0.23, 0.168, 0.48, 10),
      jacketMat,
    );
    torso.position.y = isDress ? 1.0 : 1.12;
    torso.scale.set(1.0, 1.0, 0.68);
    const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.235, 0.11, 10), jacketMat);
    shoulders.position.y = 1.38;
    shoulders.scale.set(1.0, 1.0, 0.68);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.12, 8), faceMat);
    neck.position.y = 1.44;
    root.add(pelvis, shoulders, neck);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 6, 12), jacketMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.41;

    const armGeo = new THREE.CylinderGeometry(0.062, 0.046, 0.56, 8);
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.255, 1.34, 0);
    leftArmPivot.rotation.z = 0.06;
    const leftArmMesh = new THREE.Mesh(armGeo, jacketMat);
    leftArmMesh.position.y = -0.26;
    leftArmPivot.add(leftArmMesh);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.255, 1.34, 0);
    rightArmPivot.rotation.z = -0.06;
    const rightArmMesh = new THREE.Mesh(armGeo, jacketMat);
    rightArmMesh.position.y = -0.26;
    rightArmPivot.add(rightArmMesh);

    let phoneScreen: THREE.Mesh | undefined;
    if (isFilming) {
      const phoneBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.16, 0.02),
        new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.3 }),
      );
      phoneBody.position.set(0, -0.56, 0.06);
      phoneScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.075, 0.135),
        new THREE.MeshStandardMaterial({
          color: '#E0F7FF',
          emissive: new THREE.Color('#7DD3FC'),
          emissiveIntensity: 2.3,
        }),
      );
      phoneScreen.position.set(0, -0.56, 0.075);
      rightArmPivot.add(phoneBody, phoneScreen);
    }

    // Small luxury Pyro Empire branded shopping bag carried after checkout!
    let shoppingBag: THREE.Group | undefined;
    if (withShoppingBag) {
      shoppingBag = new THREE.Group();
      shoppingBag.position.set(0.04, -0.62, 0.04);
      const bagBodyMat = new THREE.MeshStandardMaterial({ color: '#141B29', roughness: 0.45 });
      const bagGoldMat = new THREE.MeshStandardMaterial({
        color: '#F5A623',
        emissive: new THREE.Color('#D98B1E'),
        emissiveIntensity: 0.45,
        metalness: 0.7,
        roughness: 0.25,
      });
      this.sharedMats.push(bagBodyMat, bagGoldMat);
      const bagBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.12), bagBodyMat);
      bagBox.position.y = -0.18;
      const bagBand = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.05, 0.13), bagGoldMat);
      bagBand.position.y = -0.16;
      const bagHandle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 6, 12, Math.PI), bagGoldMat);
      bagHandle.position.y = -0.02;
      shoppingBag.add(bagBox, bagBand, bagHandle);
      rightArmPivot.add(shoppingBag);
    }

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.5, 0);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.158, 14, 12), faceMat);
    headMesh.rotation.y = -Math.PI / 2;
    headPivot.add(headMesh);

    const hairStyle = seed % 4;
    if (hairStyle === 0) {
      const crop = new THREE.Mesh(
        new THREE.SphereGeometry(0.166, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairMat,
      );
      crop.position.y = 0.02;
      headPivot.add(crop);
    } else if (hairStyle === 1) {
      const capHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.166, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
        hairMat,
      );
      capHair.position.y = 0.02;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 8), hairMat);
      tail.position.set(0, -0.02, -0.19);
      tail.rotation.x = -0.45;
      headPivot.add(capHair, tail);
    } else if (hairStyle === 2) {
      const bob = new THREE.Mesh(
        new THREE.SphereGeometry(0.172, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.72),
        hairMat,
      );
      bob.position.set(0, 0.01, -0.02);
      headPivot.add(bob);
    } else {
      const capMat = new THREE.MeshStandardMaterial({
        color: JACKET_COLORS[(seed + 4) % JACKET_COLORS.length],
        roughness: 0.82,
      });
      this.sharedMats.push(capMat);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.168, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        capMat,
      );
      dome.position.y = 0.03;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.16), capMat);
      brim.position.set(0, 0.055, 0.14);
      headPivot.add(dome, brim);
    }

    root.add(leftLegPivot, rightLegPivot, torso, collar, leftArmPivot, rightArmPivot, headPivot);

    return {
      root,
      leftArm: leftArmPivot,
      rightArm: rightArmPivot,
      leftLeg: leftLegPivot,
      rightLeg: rightLegPivot,
      head: headPivot,
      faceMat,
      calmFaceTex: calmTex,
      amazedFaceTex: amazedTex,
      phoneScreen,
      shoppingBag,
      baseY: 1.6,
      phase: seed * 1.13,
      cheerBias: 0.72 + (seed % 5) * 0.12,
      isFilming,
    };
  }

  /** Sync visible 3D hired staff members (all 4 roles including Choreographer) */
  public syncStaff(staff: Record<StaffRole, StaffMemberState>): void {
    (['cashier', 'stock_clerk', 'pyro_tech', 'choreographer'] as StaffRole[]).forEach((role) => {
      const hired = Boolean(staff[role]?.hired);
      this.staffHired[role] = hired;
      this.staffMembers[role].root.visible = hired;
    });
  }

  /** Sync deterministic ShopSimulation state into 3D shopper & restocker animations */
  public syncShopSimulation(sim: ShopSimSnapshot): void {
    this.shopSim = sim;
    if (this.shopCustomer.shoppingBag) {
      this.shopCustomer.shoppingBag.visible = sim.purchasedBagVisible;
    }
    this.clerkCrateMesh.visible = sim.restockerCarryingCrate;
    if (sim.customerState === 'OUT_OF_STOCK_LEAVING' && sim.outOfStockMessage) {
      const key = `OOS|${sim.outOfStockMessage}`;
      if (key !== this.lastBadgeKey) {
        this.lastBadgeKey = key;
        renderOutOfStockBadgeCanvas(this.badgeCanvas, sim.outOfStockMessage);
        this.badgeTexture.needsUpdate = true;
      }
    }
  }

  /** Sync live customer order details + VIP gold styling + patience bar onto floating 3D badge */
  public setActiveOrderBadge(
    itemName: string | null,
    qty = 1,
    maxTotal = 0,
    isVip = false,
    patienceRatio = 1,
  ): void {
    if (this.shopSim.customerState === 'OUT_OF_STOCK_LEAVING') return;
    if (!itemName) {
      this.hasActiveOrder = false;
      this.badgeSprite.visible = false;
      this.lastBadgeKey = '';
      return;
    }
    this.hasActiveOrder = true;
    const quantizedPatience = Math.round(patienceRatio * 20);
    const key = `${itemName}|${qty}|${maxTotal}|${isVip ? 1 : 0}|${quantizedPatience}`;
    if (key === this.lastBadgeKey) return;
    this.lastBadgeKey = key;
    renderOrderBadgeCanvas(this.badgeCanvas, itemName, qty, maxTotal, isVip, patienceRatio);
    this.badgeTexture.needsUpdate = true;
  }

  public setInsideShopView(inside: boolean): void {
    this.insideShopView = inside;
    if (inside) {
      this.badgeSprite.visible = false;
    }
  }

  public triggerCustomerCycle(purchased = true): void {
    if (this.shopCustomer.shoppingBag) {
      this.shopCustomer.shoppingBag.visible = purchased;
    }
  }

  public update(dt: number, elapsedTime: number, spectacleEnergy: number, musicLowEnergy = 0): void {
    const clampedDt = Math.min(dt, 0.05);
    const beatEnergy = Math.max(0, Math.min(1, musicLowEnergy));
    const combinedExcitement = Math.min(1, spectacleEnergy + beatEnergy * 0.42);
    const isBigMoment = combinedExcitement > 0.36;

    // 1. Update Front-Row Spectators & Seawall Leaning Couples
    for (let i = 0; i < this.detailedSpectators.length; i++) {
      const s = this.detailedSpectators[i];
      const cheer = Math.max(0, combinedExcitement - 0.12) * s.cheerBias;
      const musicBob =
        beatEnergy > 0.06 ? beatEnergy * 0.095 * (0.75 + 0.25 * Math.sin(elapsedTime * 5 + s.phase)) : 0;

      const desiredTex = isBigMoment ? s.amazedFaceTex : s.calmFaceTex;
      if (s.faceMat.map !== desiredTex) {
        s.faceMat.map = desiredTex;
        s.faceMat.needsUpdate = true;
      }

      s.head.rotation.x = THREE.MathUtils.lerp(
        s.head.rotation.x,
        -0.16 - Math.min(0.52, spectacleEnergy * 0.72) + beatEnergy * 0.09,
        clampedDt * 5,
      );

      s.root.rotation.z =
        Math.sin(elapsedTime * (1.35 + beatEnergy * 2.2) + s.phase) * (0.032 + beatEnergy * 0.04);

      if (s.isCoupleLeaning && cheer < 0.2) {
        // Gentle forward lean onto seawall railing
        s.leftArm.rotation.x = THREE.MathUtils.lerp(s.leftArm.rotation.x, -0.58, clampedDt * 5);
        s.rightArm.rotation.x = THREE.MathUtils.lerp(s.rightArm.rotation.x, -0.58, clampedDt * 5);
        s.root.position.y = THREE.MathUtils.lerp(s.root.position.y, s.baseY + musicBob * 0.5, clampedDt * 8);
      } else if (s.isFilming) {
        const filmLift = 1.9 + Math.min(0.45, combinedExcitement * 0.48);
        s.rightArm.rotation.x = THREE.MathUtils.lerp(s.rightArm.rotation.x, -filmLift, clampedDt * 5);
        s.rightArm.rotation.z = THREE.MathUtils.lerp(s.rightArm.rotation.z, -0.1, clampedDt * 5);
        s.root.position.y = THREE.MathUtils.lerp(s.root.position.y, s.baseY + musicBob * 0.65, clampedDt * 8);
        if (cheer > 0.24) {
          s.leftArm.rotation.x = -1.6 + Math.sin(elapsedTime * 8 + s.phase) * 0.3;
        } else {
          s.leftArm.rotation.x = THREE.MathUtils.lerp(s.leftArm.rotation.x, 0, clampedDt * 5);
        }
      } else if (cheer > 0.15) {
        const bounce = Math.abs(Math.sin(elapsedTime * 7.5 + s.phase)) * cheer * 0.18 + musicBob;
        s.root.position.y = s.baseY + bounce;
        const armRaise = Math.min(2.6, 0.7 + cheer * 2.1) + Math.sin(elapsedTime * 9 + s.phase) * 0.26;
        s.leftArm.rotation.z = armRaise * 0.34;
        s.leftArm.rotation.x = -armRaise;
        s.rightArm.rotation.z = -armRaise * 0.34;
        s.rightArm.rotation.x = -armRaise;
      } else {
        s.root.position.y = THREE.MathUtils.lerp(s.root.position.y, s.baseY + musicBob, clampedDt * 8);
        s.leftArm.rotation.x = THREE.MathUtils.lerp(s.leftArm.rotation.x, 0, clampedDt * 5);
        s.leftArm.rotation.z = THREE.MathUtils.lerp(s.leftArm.rotation.z, 0.05, clampedDt * 5);
        s.rightArm.rotation.x = THREE.MathUtils.lerp(s.rightArm.rotation.x, 0, clampedDt * 5);
        s.rightArm.rotation.z = THREE.MathUtils.lerp(s.rightArm.rotation.z, -0.05, clampedDt * 5);
      }
    }

    // 2. Update 10 Strolling Promenade Walkers
    for (let i = 0; i < this.walkers.length; i++) {
      const w = this.walkers[i];
      const n = w.npc;
      // Pause briefly to glance up if huge spectacle burst happens
      const pauseForBurst = spectacleEnergy > 0.58;
      if (!pauseForBurst) {
        n.root.position.x += w.dir * w.speed * clampedDt;
        if (w.dir > 0 && n.root.position.x > w.xMax) {
          w.dir = -1;
        } else if (w.dir < 0 && n.root.position.x < w.xMin) {
          w.dir = 1;
        }
        const targetYaw = w.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        n.root.rotation.y = THREE.MathUtils.lerp(n.root.rotation.y, targetYaw, clampedDt * 6);
        const stride = Math.sin(elapsedTime * (4.6 + w.speed * 1.4) + n.phase) * 0.46;
        n.leftLeg.rotation.x = stride;
        n.rightLeg.rotation.x = -stride;
        n.leftArm.rotation.x = -stride * 0.65;
        n.rightArm.rotation.x = stride * 0.65;
        n.root.position.y = n.baseY + Math.abs(stride) * 0.055;
        n.head.rotation.x = THREE.MathUtils.lerp(n.head.rotation.x, -0.06, clampedDt * 5);
      } else {
        n.root.rotation.y = THREE.MathUtils.lerp(n.root.rotation.y, Math.PI, clampedDt * 4);
        n.head.rotation.x = THREE.MathUtils.lerp(n.head.rotation.x, -0.45, clampedDt * 5);
        n.leftLeg.rotation.x = THREE.MathUtils.lerp(n.leftLeg.rotation.x, 0, clampedDt * 8);
        n.rightLeg.rotation.x = THREE.MathUtils.lerp(n.rightLeg.rotation.x, 0, clampedDt * 8);
      }
      const desiredTex = isBigMoment ? n.amazedFaceTex : n.calmFaceTex;
      if (n.faceMat.map !== desiredTex) {
        n.faceMat.map = desiredTex;
        n.faceMat.needsUpdate = true;
      }
    }

    // 3. Update 420 Instanced Promenade Festival Crowd Members (subtle sky tilt, shoulder shift, varied widths)
    for (let i = 0; i < this.crowdCount; i++) {
      const c = this.crowdData[i];
      const sc = c.heightScale;
      const ws = c.widthScale;
      const sway = Math.sin(elapsedTime * (1.1 + beatEnergy * 2.2) + c.phase) * (0.032 + beatEnergy * 0.036);
      const shoulderTwist = Math.cos(elapsedTime * 0.85 + c.phase * 1.3) * 0.05;
      const spectacleBounce =
        spectacleEnergy > 0.22
          ? Math.abs(Math.sin(elapsedTime * 6.6 + c.phase)) * (spectacleEnergy - 0.2) * 0.14
          : 0;
      const beatBounce = beatEnergy * 0.09 * (0.65 + 0.35 * Math.sin(elapsedTime * 5.8 + c.phase));
      const baseY = 1.6 + spectacleBounce + beatBounce;

      this.tmpScale.set(ws, sc, ws);
      this.tmpEuler.set(0, c.yaw, 0);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpPos.set(c.x - 0.11 * ws, baseY + 0.39 * sc, c.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.crowdLegsL.setMatrixAt(i, this.tmpMatrix);

      this.tmpPos.set(c.x + 0.11 * ws, baseY + 0.39 * sc, c.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.crowdLegsR.setMatrixAt(i, this.tmpMatrix);

      this.tmpEuler.set(0, c.yaw + shoulderTwist, sway);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpPos.set(c.x, baseY + 1.08 * sc, c.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.crowdBodies.setMatrixAt(i, this.tmpMatrix);

      this.tmpScale.set(sc, sc, sc);
      this.tmpEuler.set(-0.24 - Math.min(0.42, spectacleEnergy * 0.52) + beatEnergy * 0.06, c.yaw + shoulderTwist * 0.5, sway);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpPos.set(c.x, baseY + 1.52 * sc, c.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.crowdHeads.setMatrixAt(i, this.tmpMatrix);

      const armLift = c.hasPhone
        ? -2.1
        : combinedExcitement > 0.28
          ? -1.65 - Math.sin(elapsedTime * 7.8 + c.phase) * (0.36 + beatEnergy * 0.22)
          : 0;
      this.tmpScale.set(ws, sc, ws);
      this.tmpEuler.set(armLift, c.yaw, 0.12);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpPos.set(c.x - 0.26 * ws, baseY + (armLift < -1 ? 1.48 : 1.08) * sc, c.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.crowdArmsL.setMatrixAt(i, this.tmpMatrix);

      this.tmpEuler.set(armLift, c.yaw, -0.12);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpPos.set(c.x + 0.26 * ws, baseY + (armLift < -1 ? 1.48 : 1.08) * sc, c.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.crowdArmsR.setMatrixAt(i, this.tmpMatrix);

      if (c.hasPhone) {
        this.tmpPos.set(c.x + 0.24 * sc, baseY + 1.78 * sc, c.z - 0.22 * sc);
        this.tmpEuler.set(0.25, c.yaw, 0);
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      } else {
        this.tmpScale.set(0, 0, 0);
        this.tmpPos.set(0, -50, 0);
        this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      }
      this.crowdPhones.setMatrixAt(i, this.tmpMatrix);
    }

    this.crowdLegsL.instanceMatrix.needsUpdate = true;
    this.crowdLegsR.instanceMatrix.needsUpdate = true;
    this.crowdBodies.instanceMatrix.needsUpdate = true;
    this.crowdHeads.instanceMatrix.needsUpdate = true;
    this.crowdArmsL.instanceMatrix.needsUpdate = true;
    this.crowdArmsR.instanceMatrix.needsUpdate = true;
    this.crowdPhones.instanceMatrix.needsUpdate = true;

    // 4. Deterministic Shop Customer 3D Motion Driven Directly by ShopSimulation State
    const c = this.shopCustomer;
    const sim = this.shopSim;
    const prog = Math.max(0, Math.min(1, sim.customerStateProgress));
    let isWalking = false;

    if (sim.customerState === 'SPAWNING') {
      c.root.position.lerpVectors(this.wpPromenade, this.wpDoor, prog);
      c.root.rotation.y = THREE.MathUtils.lerp(c.root.rotation.y, -Math.PI * 0.35, clampedDt * 8);
      isWalking = true;
      this.badgeSprite.visible = false;
    } else if (sim.customerState === 'WALKING_TO_DISPLAY') {
      c.root.position.lerpVectors(this.wpDoor, this.wpShelves, prog);
      c.root.rotation.y = THREE.MathUtils.lerp(c.root.rotation.y, 0.08, clampedDt * 8);
      isWalking = true;
      this.badgeSprite.visible = false;
    } else if (sim.customerState === 'BROWSING_TABLE') {
      // Smoothly step from display table towards counter while inspecting items
      c.root.position.lerpVectors(this.wpShelves, this.wpCounter, Math.min(1, prog * 1.15));
      c.root.rotation.y = THREE.MathUtils.lerp(c.root.rotation.y, 0, clampedDt * 6);
      c.head.rotation.y = Math.sin(elapsedTime * 2.2) * 0.42;
      c.head.rotation.x = 0.14;
      isWalking = prog < 0.72;
      this.badgeSprite.visible = false;
    } else if (sim.customerState === 'WAITING_AT_COUNTER') {
      c.root.position.lerp(this.wpCounter, clampedDt * 7);
      c.root.rotation.y = THREE.MathUtils.lerp(c.root.rotation.y, 0, clampedDt * 6);
      c.head.rotation.y = Math.sin(elapsedTime * 0.9) * 0.18;
      c.head.rotation.x = 0.04;
      this.badgeSprite.visible = this.hasActiveOrder && !this.insideShopView;
      this.badgeSprite.position.y = 2.34 + Math.sin(elapsedTime * 2.4) * 0.05;
    } else if (sim.customerState === 'CHECKING_OUT') {
      c.root.position.lerp(this.wpCounter, clampedDt * 8);
      c.root.rotation.y = THREE.MathUtils.lerp(c.root.rotation.y, 0, clampedDt * 8);
      c.head.rotation.x = Math.sin(elapsedTime * 8) * 0.12;
      c.rightArm.rotation.x = -0.45;
      this.badgeSprite.visible = false;
    } else if (sim.customerState === 'OUT_OF_STOCK_LEAVING') {
      c.root.position.lerp(this.wpCounter, clampedDt * 6);
      c.root.rotation.y = THREE.MathUtils.lerp(c.root.rotation.y, 0, clampedDt * 6);
      c.head.rotation.y = Math.sin(elapsedTime * 5.2) * 0.35; // gentle head shake
      this.badgeSprite.visible = true;
      this.badgeSprite.position.y = 2.38 + Math.sin(elapsedTime * 3.0) * 0.04;
    } else {
      // LEAVING: walk back out doorway to promenade exit
      if (prog < 0.5) {
        c.root.position.lerpVectors(this.wpCounter, this.wpDoor, prog * 2);
        c.root.rotation.y = THREE.MathUtils.lerp(c.root.rotation.y, Math.PI * 0.78, clampedDt * 8);
      } else {
        c.root.position.lerpVectors(this.wpDoor, this.wpExitEnd, (prog - 0.5) * 2);
        c.root.rotation.y = THREE.MathUtils.lerp(c.root.rotation.y, -Math.PI * 0.65, clampedDt * 8);
      }
      isWalking = true;
      this.badgeSprite.visible = false;
    }

    if (isWalking) {
      const stride = Math.sin(elapsedTime * 8.2) * 0.52;
      c.leftLeg.rotation.x = stride;
      c.rightLeg.rotation.x = -stride;
      c.leftArm.rotation.x = -stride * 0.68;
      c.rightArm.rotation.x = c.shoppingBag?.visible ? -0.18 : stride * 0.68;
      c.root.position.y = c.baseY + Math.abs(Math.sin(elapsedTime * 8.2)) * 0.04;
    } else {
      c.leftLeg.rotation.x = THREE.MathUtils.lerp(c.leftLeg.rotation.x, 0, clampedDt * 8);
      c.rightLeg.rotation.x = THREE.MathUtils.lerp(c.rightLeg.rotation.x, 0, clampedDt * 8);
      c.leftArm.rotation.x = THREE.MathUtils.lerp(c.leftArm.rotation.x, 0, clampedDt * 8);
      if (sim.customerState !== 'CHECKING_OUT') {
        c.rightArm.rotation.x = THREE.MathUtils.lerp(c.rightArm.rotation.x, 0, clampedDt * 8);
      }
      c.root.position.y = THREE.MathUtils.lerp(c.root.position.y, c.baseY, clampedDt * 8);
    }

    // 5. Animate Visible 3D Hired Staff (Cashier at POS, Restocker shuttling crates, Pyro Tech & Choreographer on baywalk)
    if (this.staffHired.cashier) {
      const cashier = this.staffMembers.cashier;
      const busy = sim.cashierActive;
      cashier.head.rotation.y = Math.sin(elapsedTime * (busy ? 2.8 : 1.1)) * (busy ? 0.16 : 0.25);
      cashier.rightArm.rotation.x = busy
        ? -0.82 + Math.sin(elapsedTime * 7.5) * 0.22
        : -0.55 + Math.sin(elapsedTime * 2.2) * 0.1;
      cashier.leftArm.rotation.x = busy
        ? -0.68 + Math.cos(elapsedTime * 6.0) * 0.14
        : -0.3 + Math.cos(elapsedTime * 1.8) * 0.06;
    }

    if (this.staffHired.stock_clerk) {
      const clerk = this.staffMembers.stock_clerk;
      const rState = sim.restockerState;
      const rProg = Math.max(0, Math.min(1, sim.restockerProgress));
      let clerkWalking = false;

      if (rState === 'TO_STORAGE') {
        clerk.root.position.lerpVectors(this.clerkTablePos, this.clerkStoragePos, rProg);
        clerk.root.rotation.y = THREE.MathUtils.lerp(clerk.root.rotation.y, Math.PI * 0.45, clampedDt * 8);
        clerkWalking = true;
      } else if (rState === 'PICKING_STOCK') {
        clerk.root.position.lerp(this.clerkStoragePos, clampedDt * 8);
        clerk.root.rotation.y = THREE.MathUtils.lerp(clerk.root.rotation.y, 0.2, clampedDt * 6);
        clerk.leftArm.rotation.x = -0.95;
        clerk.rightArm.rotation.x = -0.95;
      } else if (rState === 'TO_TABLE') {
        clerk.root.position.lerpVectors(this.clerkStoragePos, this.clerkTablePos, rProg);
        clerk.root.rotation.y = THREE.MathUtils.lerp(clerk.root.rotation.y, -Math.PI * 0.55, clampedDt * 8);
        clerkWalking = true;
      } else if (rState === 'RESTOCKING') {
        clerk.root.position.lerp(this.clerkTablePos, clampedDt * 8);
        clerk.root.rotation.y = THREE.MathUtils.lerp(clerk.root.rotation.y, Math.PI, clampedDt * 6);
        clerk.leftArm.rotation.x = -0.88 + Math.sin(elapsedTime * 6) * 0.12;
        clerk.rightArm.rotation.x = -0.88 + Math.cos(elapsedTime * 6) * 0.12;
      } else {
        // IDLE near back storage crate scanning shelves
        clerk.root.position.lerp(this.clerkStoragePos, clampedDt * 5);
        clerk.root.rotation.y = THREE.MathUtils.lerp(clerk.root.rotation.y, -Math.PI * 0.35, clampedDt * 5);
        clerk.head.rotation.y = Math.sin(elapsedTime * 1.3) * 0.35;
        clerk.leftArm.rotation.x = THREE.MathUtils.lerp(clerk.leftArm.rotation.x, 0, clampedDt * 6);
        clerk.rightArm.rotation.x = THREE.MathUtils.lerp(clerk.rightArm.rotation.x, 0, clampedDt * 6);
      }

      if (clerkWalking) {
        const stride = Math.sin(elapsedTime * 7.2) * 0.46;
        clerk.leftLeg.rotation.x = stride;
        clerk.rightLeg.rotation.x = -stride;
        clerk.leftArm.rotation.x = sim.restockerCarryingCrate ? -0.82 : -stride * 0.6;
        clerk.rightArm.rotation.x = sim.restockerCarryingCrate ? -0.82 : stride * 0.6;
        clerk.root.position.y = clerk.baseY + Math.abs(stride) * 0.04;
      } else {
        clerk.leftLeg.rotation.x = THREE.MathUtils.lerp(clerk.leftLeg.rotation.x, 0, clampedDt * 8);
        clerk.rightLeg.rotation.x = THREE.MathUtils.lerp(clerk.rightLeg.rotation.x, 0, clampedDt * 8);
        clerk.root.position.y = THREE.MathUtils.lerp(clerk.root.position.y, clerk.baseY, clampedDt * 8);
      }
    }

    if (this.staffHired.pyro_tech) {
      const tech = this.staffMembers.pyro_tech;
      tech.head.rotation.x = -0.18 - Math.min(0.42, spectacleEnergy * 0.55);
      tech.head.rotation.y = Math.sin(elapsedTime * 0.8) * 0.22;
      tech.rightArm.rotation.x = -0.95 + Math.sin(elapsedTime * 3.1) * 0.06;
      tech.leftArm.rotation.x = -0.3 + Math.sin(elapsedTime * 2.2) * 0.08;
    }

    if (this.staffHired.choreographer) {
      const choreo = this.staffMembers.choreographer;
      choreo.head.rotation.x = -0.22 - Math.min(0.45, spectacleEnergy * 0.5);
      choreo.head.rotation.y = Math.sin(elapsedTime * 1.15) * 0.28;
      choreo.leftArm.rotation.x = -0.92;
      choreo.rightArm.rotation.x = -0.78 - beatEnergy * 0.65 + Math.sin(elapsedTime * 3.8) * 0.18;
      choreo.root.position.y = choreo.baseY + beatEnergy * 0.04;
    }
  }

  /** Adjust Cashier, Stock Clerk & walk-in Shopper waypoints to match current physical 3D Store Tier */
  public setStoreTier(tier: StoreTier): void {
    const anchor = getCounterAnchorForTier(tier);
    const cashier = this.staffMembers.cashier;
    // Place cashier neatly to the left behind the table so inside_shop camera stays crystal clear
    cashier.root.position.set(anchor.x - 1.38, 1.64, anchor.z + 0.78);
    cashier.root.rotation.y = Math.PI;
    this.wpCounter.set(anchor.customerX, 1.64, anchor.customerZ);

    if (tier === 1) {
      this.wpShelves.set(-1.9, 1.64, 15.2);
      this.clerkStoragePos.set(-1.1, 1.64, 18.2);
      this.clerkTablePos.set(-4.6, 1.64, 17.5);
    } else if (tier === 2) {
      this.wpShelves.set(-1.2, 1.64, 19.4);
      this.clerkStoragePos.set(2.2, 1.64, 20.6);
      this.clerkTablePos.set(-1.8, 1.64, 19.4);
    } else if (tier === 3) {
      this.wpShelves.set(0.2, 1.64, 21.2);
      this.clerkStoragePos.set(3.4, 1.64, 21.4);
      this.clerkTablePos.set(-1.6, 1.64, 21.6);
    } else {
      this.wpShelves.set(0.4, 1.64, 21.6);
      this.clerkStoragePos.set(4.2, 1.64, 21.8);
      this.clerkTablePos.set(-0.9, 1.64, 21.8);
    }

    if (this.shopSim.customerState === 'WAITING_AT_COUNTER') {
      this.shopCustomer.root.position.copy(this.wpCounter);
      this.shopCustomer.root.rotation.y = 0;
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.badgeTexture.dispose();
    this.badgeMaterial.dispose();
    this.calmFaceTextures.forEach((t) => t.dispose());
    this.amazedFaceTextures.forEach((t) => t.dispose());
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}
