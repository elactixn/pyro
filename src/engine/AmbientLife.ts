import * as THREE from 'three/webgpu';

interface BoulevardVehicle {
  root: THREE.Group;
  speed: number;
  dir: number;
  xMin: number;
  xMax: number;
}

interface AmbientVessel {
  root: THREE.Group;
  wakeMesh: THREE.Mesh;
  speed: number;
  dir: number;
  xMin: number;
  xMax: number;
  baseY: number;
  phase: number;
}

interface SwayingPalmCrown {
  crown: THREE.Group;
  phase: number;
  amp: number;
}

function createKioskSignTexture(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F1522';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#F7F3EA';
  ctx.font = '700 42px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 62);

  ctx.fillStyle = accent;
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLightPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255, 206, 128, 0.34)');
  grad.addColorStop(0.55, 'rgba(255, 182, 95, 0.14)');
  grad.addColorStop(1, 'rgba(255, 165, 70, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Lively nocturnal world layer:
 * - Coastal boulevard traffic behind promenade (cars & vans with glowing headlights, red taillights & wet asphalt glow)
 * - Live harbor yachts & tour ferries with illuminated cabins, nav lights & animated foam wakes
 * - Promenade bistro festoon string lights, glass seawall balustrades, swaying palms, warm lamp pools & glowing kiosks
 */
export class AmbientLife {
  public readonly group = new THREE.Group();

  private readonly vehicles: BoulevardVehicle[] = [];
  private readonly vessels: AmbientVessel[] = [];
  private readonly palmCrowns: SwayingPalmCrown[] = [];
  private readonly festoonBulbMat: THREE.MeshStandardNodeMaterial;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.festoonBulbMat = new THREE.MeshStandardNodeMaterial({
      color: '#FFF6E0',
      emissive: new THREE.Color('#FFB84D'),
      emissiveIntensity: 2.8,
      roughness: 0.2,
    });
    this.disposables.push(this.festoonBulbMat);

    this.buildCoastalBoulevardTraffic();
    this.buildLiveHarborFleet();
    this.buildPromenadeAtmosphere();
  }

  private buildCoastalBoulevardTraffic(): void {
    const asphaltMat = new THREE.MeshStandardNodeMaterial({
      color: '#141923',
      roughness: 0.36,
      metalness: 0.24,
    });
    const laneLineMat = new THREE.MeshStandardNodeMaterial({
      color: '#D6C69C',
      emissive: new THREE.Color('#8A7B56'),
      emissiveIntensity: 0.25,
      roughness: 0.7,
    });
    const cabinGlassMat = new THREE.MeshStandardNodeMaterial({
      color: '#0D1524',
      roughness: 0.14,
      metalness: 0.82,
    });
    const wheelMat = new THREE.MeshStandardNodeMaterial({ color: '#11141B', roughness: 0.85 });
    const headLightMat = new THREE.MeshStandardNodeMaterial({
      color: '#FFFDF5',
      emissive: new THREE.Color('#FFF1C8'),
      emissiveIntensity: 3.8,
    });
    const tailLightMat = new THREE.MeshStandardNodeMaterial({
      color: '#FF453A',
      emissive: new THREE.Color('#FF2A1F'),
      emissiveIntensity: 3.4,
    });
    const headGlowMat = new THREE.MeshBasicNodeMaterial({
      color: '#FFDFA0',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tailGlowMat = new THREE.MeshBasicNodeMaterial({
      color: '#FF3B30',
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const carBodyColors = ['#1D2736', '#2F394A', '#47252B', '#203634', '#3A3544', '#5A6475', '#272B36'];
    const carBodyMats = carBodyColors.map(
      (hex) => new THREE.MeshStandardNodeMaterial({ color: hex, roughness: 0.34, metalness: 0.62 }),
    );

    this.disposables.push(
      asphaltMat,
      laneLineMat,
      cabinGlassMat,
      wheelMat,
      headLightMat,
      tailLightMat,
      headGlowMat,
      tailGlowMat,
      ...carBodyMats,
    );

    // Coastal two-way wet boulevard deck behind the boutique (Z = 29..41)
    const roadY = 1.62;
    const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(280, 0.1, 11.5), asphaltMat);
    roadMesh.position.set(0, roadY - 0.04, 34.5);
    this.group.add(roadMesh);

    // Dashed boulevard divider line
    const dashGeo = new THREE.BoxGeometry(3.4, 0.02, 0.18);
    for (let dx = -126; dx <= 126; dx += 8) {
      const dash = new THREE.Mesh(dashGeo, laneLineMat);
      dash.position.set(dx, roadY + 0.02, 34.5);
      this.group.add(dash);
    }

    // 14 cruising cars & coastal vans in opposing lanes
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
    wheelGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.PlaneGeometry(5.6, 1.8);
    beamGeo.rotateX(-Math.PI / 2);
    const tailStripGeo = new THREE.PlaneGeometry(3.4, 1.5);
    tailStripGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 14; i++) {
      const isEastbound = i % 2 === 0;
      const isVan = i % 4 === 1;
      const car = new THREE.Group();
      const laneZ = isEastbound ? 32.0 : 37.0;
      const startX = -125 + i * 19 + (isEastbound ? 0 : 6);

      car.position.set(startX, roadY + 0.03, laneZ);
      car.rotation.y = isEastbound ? 0 : Math.PI;

      const bodyMat = carBodyMats[i % carBodyMats.length];
      const len = isVan ? 4.8 : 4.25;
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(len, 0.62, 1.82), bodyMat);
      chassis.position.y = 0.54;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(isVan ? 3.55 : 2.25, isVan ? 0.72 : 0.56, 1.56),
        cabinGlassMat,
      );
      cabin.position.set(isVan ? -0.25 : -0.15, isVan ? 1.18 : 1.08, 0);
      car.add(chassis, cabin);

      // 4 wheels
      [
        [-1.32, 0.32, -0.88],
        [-1.32, 0.32, 0.88],
        [1.32, 0.32, -0.88],
        [1.32, 0.32, 0.88],
      ].forEach(([wx, wy, wz]) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, wy, wz);
        car.add(w);
      });

      // Headlights (+X front) & red taillights (-X rear)
      [-0.62, 0.62].forEach((lz) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.3), headLightMat);
        hl.position.set(len * 0.5 + 0.02, 0.62, lz);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.34), tailLightMat);
        tl.position.set(-len * 0.5 - 0.02, 0.64, lz);
        car.add(hl, tl);
      });

      // Wet-asphalt reflection strips cast ahead & behind each car
      const frontGlow = new THREE.Mesh(beamGeo, headGlowMat);
      frontGlow.position.set(len * 0.5 + 2.9, 0.04, 0);
      const rearGlow = new THREE.Mesh(tailStripGeo, tailGlowMat);
      rearGlow.position.set(-len * 0.5 - 1.8, 0.04, 0);
      car.add(frontGlow, rearGlow);

      this.group.add(car);
      this.vehicles.push({
        root: car,
        speed: isVan ? 10.5 + (i % 3) * 1.4 : 13.5 + (i % 4) * 1.9,
        dir: isEastbound ? 1 : -1,
        xMin: -135,
        xMax: 135,
      });
    }

    // 3 illuminated festival tour buses cruising smoothly along the boulevard
    const busWindowMat = new THREE.MeshStandardNodeMaterial({
      color: '#FFF4D8',
      emissive: new THREE.Color('#FFBE6B'),
      emissiveIntensity: 1.8,
    });
    const busBodyMat = new THREE.MeshStandardNodeMaterial({
      color: '#1E293B',
      roughness: 0.36,
      metalness: 0.55,
    });
    this.disposables.push(busWindowMat, busBodyMat);

    for (let b = 0; b < 3; b++) {
      const east = b % 2 === 0;
      const bus = new THREE.Group();
      bus.position.set(-90 + b * 88, roadY + 0.04, east ? 32.1 : 36.9);
      bus.rotation.y = east ? 0 : Math.PI;
      const shell = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.25, 2.35), busBodyMat);
      shell.position.y = 1.42;
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.78, 2.42), busWindowMat);
      winBand.position.y = 1.72;
      [-3.1, 3.1].forEach((wx) => {
        [-1.08, 1.08].forEach((wz) => {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.position.set(wx, 0.36, wz);
          bus.add(w);
        });
      });
      [-0.78, 0.78].forEach((lz) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.36), headLightMat);
        hl.position.set(4.84, 0.72, lz);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.4), tailLightMat);
        tl.position.set(-4.84, 0.78, lz);
        bus.add(hl, tl);
      });
      const frontGlow = new THREE.Mesh(beamGeo, headGlowMat);
      frontGlow.position.set(7.6, 0.05, 0);
      bus.add(shell, winBand, frontGlow);
      this.group.add(bus);
      this.vehicles.push({
        root: bus,
        speed: 8.6 + b * 0.9,
        dir: east ? 1 : -1,
        xMin: -135,
        xMax: 135,
      });
    }

    // Elevated highway overpass deck & glowing light standards behind the boulevard (Z = 52)
    const overpassDeck = new THREE.Mesh(new THREE.BoxGeometry(310, 1.1, 8.5), asphaltMat);
    overpassDeck.position.set(0, 9.6, 52);
    this.group.add(overpassDeck);
    for (let px = -120; px <= 120; px += 30) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.2, 3.2), wheelMat);
      pier.position.set(px, 4.6, 52);
      const lampTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.5), busWindowMat);
      lampTop.position.set(px, 12.6, 48.2);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.8, 6), busBodyMat);
      pole.position.set(px, 11.2, 48.2);
      this.group.add(pier, pole, lampTop);
    }
  }

  private buildLiveHarborFleet(): void {
    const yachtHullMat = new THREE.MeshStandardNodeMaterial({ color: '#E6E9F0', roughness: 0.28, metalness: 0.22 });
    const darkHullMat = new THREE.MeshStandardNodeMaterial({ color: '#1A2436', roughness: 0.42, metalness: 0.45 });
    const cabinWarmMat = new THREE.MeshStandardNodeMaterial({
      color: '#FFF6DE',
      emissive: new THREE.Color('#FFBC64'),
      emissiveIntensity: 2.2,
    });
    const navRedMat = new THREE.MeshStandardNodeMaterial({
      color: '#FF3B30',
      emissive: new THREE.Color('#FF2D20'),
      emissiveIntensity: 3.2,
    });
    const navGreenMat = new THREE.MeshStandardNodeMaterial({
      color: '#34D399',
      emissive: new THREE.Color('#10B981'),
      emissiveIntensity: 3.2,
    });
    const wakeMat = new THREE.MeshBasicNodeMaterial({
      color: '#9EC5EA',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.disposables.push(yachtHullMat, darkHullMat, cabinWarmMat, navRedMat, navGreenMat, wakeMat);

    const fleetSpecs = [
      { z: -24, xStart: -62, dir: 1, speed: 3.1, yacht: true },
      { z: -42, xStart: 78, dir: -1, speed: 3.8, yacht: false },
      { z: -88, xStart: -110, dir: 1, speed: 4.5, yacht: false },
      { z: -116, xStart: 42, dir: -1, speed: 2.9, yacht: true },
    ];

    fleetSpecs.forEach((cfg, idx) => {
      const boat = new THREE.Group();
      boat.position.set(cfg.xStart, 0.28, cfg.z);
      if (cfg.dir < 0) boat.rotation.y = Math.PI;

      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.yacht ? 7.8 : 10.6, 0.95, cfg.yacht ? 2.4 : 3.2),
        cfg.yacht ? yachtHullMat : darkHullMat,
      );
      const bow = new THREE.Mesh(
        new THREE.ConeGeometry(cfg.yacht ? 1.3 : 1.7, 2.4, 4),
        cfg.yacht ? yachtHullMat : darkHullMat,
      );
      bow.rotation.z = -Math.PI / 2;
      bow.rotation.x = Math.PI / 4;
      bow.position.set(cfg.yacht ? 5.0 : 6.4, 0.05, 0);

      const upperDeck = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.yacht ? 4.4 : 6.6, 1.0, cfg.yacht ? 1.85 : 2.5),
        yachtHullMat,
      );
      upperDeck.position.set(-0.6, 0.92, 0);

      const cabinWindows = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.yacht ? 3.8 : 6.0, 0.42, cfg.yacht ? 1.92 : 2.58),
        cabinWarmMat,
      );
      cabinWindows.position.set(-0.6, 0.98, 0);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 6), darkHullMat);
      mast.position.set(0.6, 2.2, 0);
      const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), cabinWarmMat);
      mastLight.position.set(0.6, 3.35, 0);

      const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), navRedMat);
      portLight.position.set(cfg.yacht ? 2.4 : 3.4, 0.85, -(cfg.yacht ? 1.15 : 1.52));
      const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), navGreenMat);
      stbdLight.position.set(cfg.yacht ? 2.4 : 3.4, 0.85, cfg.yacht ? 1.15 : 1.52);

      // Soft foam wake V-ribbon behind stern
      const wakeGeo = new THREE.PlaneGeometry(11.5, cfg.yacht ? 2.6 : 3.5);
      wakeGeo.rotateX(-Math.PI / 2);
      const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
      wakeMesh.position.set(-(cfg.yacht ? 9.4 : 10.8), -0.16, 0);

      boat.add(hull, bow, upperDeck, cabinWindows, mast, mastLight, portLight, stbdLight, wakeMesh);
      this.group.add(boat);

      this.vessels.push({
        root: boat,
        wakeMesh,
        speed: cfg.speed,
        dir: cfg.dir,
        xMin: -165,
        xMax: 165,
        baseY: 0.28,
        phase: idx * 1.7 + 0.6,
      });
    });
  }

  private buildPromenadeAtmosphere(): void {
    const floorY = 1.6;
    const poleMat = new THREE.MeshStandardNodeMaterial({ color: '#1E242E', roughness: 0.4, metalness: 0.82 });
    const wireMat = new THREE.MeshStandardNodeMaterial({ color: '#1A1E26', roughness: 0.7 });
    const steelPostMat = new THREE.MeshStandardNodeMaterial({ color: '#8A96A8', roughness: 0.28, metalness: 0.88 });
    const glassBalustradeMat = new THREE.MeshStandardNodeMaterial({
      color: '#B8DCF5',
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const lightPoolTex = createLightPoolTexture();
    const lightPoolMat = new THREE.MeshBasicNodeMaterial({
      map: lightPoolTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trunkMat = new THREE.MeshStandardNodeMaterial({ color: '#4B392A', roughness: 0.88 });
    const frondMat = new THREE.MeshStandardNodeMaterial({ color: '#244C30', roughness: 0.72 });
    const planterStoneMat = new THREE.MeshStandardNodeMaterial({ color: '#39404E', roughness: 0.78 });

    this.disposables.push(
      poleMat,
      wireMat,
      steelPostMat,
      glassBalustradeMat,
      lightPoolTex,
      lightPoolMat,
      trunkMat,
      frondMat,
      planterStoneMat,
    );

    // 1. Sleek Glass Seawall Balustrade Panels flanking the main viewing zone (Z = 0.56)
    const glassPanelGeo = new THREE.BoxGeometry(2.34, 0.92, 0.04);
    for (let gx = -50; gx <= 50; gx += 2.5) {
      if (Math.abs(gx) < 2.5) continue;
      const panel = new THREE.Mesh(glassPanelGeo, glassBalustradeMat);
      panel.position.set(gx, floorY + 0.54, 0.56);
      this.group.add(panel);
    }

    // 2. Warm Streetlamp Ground Light Pools on Wet Promenade Pavers
    const poolGeo = new THREE.PlaneGeometry(7.2, 7.2);
    poolGeo.rotateX(-Math.PI / 2);
    [-46, -34, -22, -12, -5.5, 5.5, 12, 22, 34, 46].forEach((lx) => {
      const pool = new THREE.Mesh(poolGeo, lightPoolMat);
      pool.position.set(lx, floorY + 0.02, 1.8);
      this.group.add(pool);
    });

    // 3. Overhead Bistro Festoon String Lights draped in catenary arcs along both baywalk wings
    const festoonSegments: Array<[number, number, number]> = [
      [-50, -38, 7.4],
      [-38, -26, 7.4],
      [-26, -14, 7.4],
      [14, 26, 7.4],
      [26, 38, 7.4],
      [38, 50, 7.4],
    ];
    const festoonPoleGeo = new THREE.CylinderGeometry(0.055, 0.075, 4.1, 8);
    const bulbGeo = new THREE.SphereGeometry(0.085, 8, 6);

    const poleSet = new Set<string>();
    festoonSegments.forEach(([x0, x1, zPos]) => {
      [x0, x1].forEach((px) => {
        const key = `${px}_${zPos}`;
        if (!poleSet.has(key)) {
          poleSet.add(key);
          const pole = new THREE.Mesh(festoonPoleGeo, poleMat);
          pole.position.set(px, floorY + 2.05, zPos);
          this.group.add(pole);
        }
      });

      const pts: THREE.Vector3[] = [];
      const bulbCount = 9;
      for (let b = 0; b <= bulbCount; b++) {
        const t = b / bulbCount;
        const bx = THREE.MathUtils.lerp(x0, x1, t);
        const sag = Math.sin(t * Math.PI) * 0.72;
        const by = floorY + 4.02 - sag;
        pts.push(new THREE.Vector3(bx, by, zPos));

        if (b > 0 && b < bulbCount) {
          const bulb = new THREE.Mesh(bulbGeo, this.festoonBulbMat);
          bulb.position.set(bx, by - 0.1, zPos);
          this.group.add(bulb);
        }
      }
      const wireCurve = new THREE.CatmullRomCurve3(pts);
      const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 14, 0.016, 4, false), wireMat);
      this.group.add(wireMesh);
    });

    // 4. Breeze-Swaying Potted Palms lining the promenade approach
    const palmXs = [-47, -27, -15.5, 15.5, 27, 47];
    palmXs.forEach((px, idx) => {
      const palm = new THREE.Group();
      palm.position.set(px, floorY, 10.6);

      const pot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), planterStoneMat);
      pot.position.y = 0.35;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.2, 8), trunkMat);
      trunk.position.y = 2.45;
      palm.add(pot, trunk);

      const crown = new THREE.Group();
      crown.position.y = 4.5;
      for (let f = 0; f < 8; f++) {
        const ang = (f / 8) * Math.PI * 2;
        const frondPivot = new THREE.Group();
        frondPivot.rotation.y = ang;
        const bladeA = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.05, 0.38), frondMat);
        bladeA.position.set(0.7, 0.18, 0);
        bladeA.rotation.z = 0.24;
        const bladeB = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.04, 0.26), frondMat);
        bladeB.position.set(1.85, -0.04, 0);
        bladeB.rotation.z = -0.38;
        frondPivot.add(bladeA, bladeB);
        crown.add(frondPivot);
      }
      palm.add(crown);
      this.group.add(palm);

      this.palmCrowns.push({
        crown,
        phase: idx * 1.35,
        amp: 0.045 + (idx % 3) * 0.012,
      });
    });

    // 5. Two Illuminated Waterfront Kiosks flanking the boutique (X = -29 and X = +29, Z = 15.2)
    const kioskConfigs = [
      { x: -29, title: 'HARBOR GELATO', sub: 'ARTISAN COFFEE & TREATS', accent: '#F5A623' },
      { x: 29, title: 'BAY TICKETS', sub: 'VIP PIER PASSES & FERRIES', accent: '#38BDF8' },
    ];
    const kioskBaseMat = new THREE.MeshStandardNodeMaterial({ color: '#1E2532', roughness: 0.55, metalness: 0.4 });
    const kioskRoofMat = new THREE.MeshStandardNodeMaterial({ color: '#141924', roughness: 0.4, metalness: 0.65 });
    const kioskInteriorGlow = new THREE.MeshStandardNodeMaterial({
      color: '#FFF5DF',
      emissive: new THREE.Color('#FFBE6B'),
      emissiveIntensity: 1.5,
    });
    this.disposables.push(kioskBaseMat, kioskRoofMat, kioskInteriorGlow);

    kioskConfigs.forEach((kc) => {
      const kg = new THREE.Group();
      kg.position.set(kc.x, floorY, 15.2);

      const base = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.05, 2.8), kioskBaseMat);
      base.position.y = 0.525;
      const back = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.75, 0.3), kioskBaseMat);
      back.position.set(0, 1.375, 1.25);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.34, 3.6), kioskRoofMat);
      canopy.position.set(0, 2.9, -0.2);

      // Corner brushed steel posts
      [-2.25, 2.25].forEach((cx) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.75, 8), steelPostMat);
        p.position.set(cx, 1.375, -1.25);
        kg.add(p);
      });

      // Warm backlit interior panel + glowing fascia signboard facing the promenade (-Z)
      const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.5), kioskInteriorGlow);
      backGlow.position.set(0, 1.85, 1.05);
      backGlow.rotation.y = Math.PI;

      const signTex = createKioskSignTexture(kc.title, kc.sub, kc.accent);
      const signMat = new THREE.MeshStandardNodeMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#FFE8C2'),
        emissiveIntensity: 0.85,
      });
      this.disposables.push(signTex, signMat);
      const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.95), signMat);
      signBoard.position.set(0, 3.38, -1.96);
      signBoard.rotation.y = Math.PI;

      kg.add(base, back, canopy, backGlow, signBoard);
      this.group.add(kg);
    });
  }

  public update(dt: number, elapsedTime: number, windStrength = 0.25, musicLowEnergy = 0): void {
    const clampedDt = Math.min(dt, 0.05);
    const beatPulse = Math.max(0, Math.min(1, musicLowEnergy));

    // 1. Coastal boulevard cars & vans
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.root.position.x += v.dir * v.speed * clampedDt;
      if (v.dir > 0 && v.root.position.x > v.xMax) v.root.position.x = v.xMin;
      if (v.dir < 0 && v.root.position.x < v.xMin) v.root.position.x = v.xMax;
    }

    // 2. Live harbor fleet bobbing & shimmering wakes
    for (let i = 0; i < this.vessels.length; i++) {
      const b = this.vessels[i];
      b.root.position.x += b.dir * b.speed * clampedDt;
      if (b.dir > 0 && b.root.position.x > b.xMax) b.root.position.x = b.xMin;
      if (b.dir < 0 && b.root.position.x < b.xMin) b.root.position.x = b.xMax;
      b.root.position.y = b.baseY + Math.sin(elapsedTime * 1.75 + b.phase) * 0.09;
      b.root.rotation.z = Math.sin(elapsedTime * 1.45 + b.phase) * 0.022;
      b.wakeMesh.scale.x = 0.92 + 0.14 * Math.sin(elapsedTime * 3.2 + b.phase);
    }

    // 3. Swaying promenade palms driven by live windStrength
    const windMult = 0.65 + windStrength * 1.85;
    for (let i = 0; i < this.palmCrowns.length; i++) {
      const p = this.palmCrowns[i];
      p.crown.rotation.z = Math.sin(elapsedTime * (1.2 + windStrength * 1.6) + p.phase) * p.amp * windMult;
      p.crown.rotation.x = Math.cos(elapsedTime * (0.95 + windStrength * 1.2) + p.phase) * p.amp * 0.55 * windMult;
    }

    // 4. Warm bistro festoon shimmer with subtle bass warmth
    this.festoonBulbMat.emissiveIntensity = 2.65 + Math.sin(elapsedTime * 2.2) * 0.18 + beatPulse * 1.1;
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
