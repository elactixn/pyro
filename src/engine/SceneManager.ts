import * as THREE from 'three/webgpu';
import { pass, mrt, output, emissive } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GraphicsQuality, VenuePalette, WeatherPreset } from '../types/pyro';

export const MAX_BURST_LIGHTS = 6;
export const MAX_SHADER_BURST_LIGHTS = 12;

interface BurstLightSlot {
  light: THREE.PointLight;
  age: number;
  duration: number;
  peakIntensity: number;
  decayPower: number;
  active: boolean;
}

interface VirtualBurstLightSlot {
  position: THREE.Vector3;
  color: THREE.Color;
  age: number;
  duration: number;
  peakIntensity: number;
  decayPower: number;
  active: boolean;
}

export class SceneManager {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGPURenderer;
  public renderPipeline: THREE.RenderPipeline | null = null;
  private bloomPass: ReturnType<typeof bloom> | null = null;
  public isReady = false;

  private readonly burstPool: BurstLightSlot[] = [];
  private readonly virtualBurstPool: VirtualBurstLightSlot[] = [];
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly moonKeyLight: THREE.DirectionalLight;
  private readonly skyBounceLight: THREE.DirectionalLight;
  private envRT: THREE.RenderTarget | null = null;

  // Exposed zero-allocation arrays synced each frame for water & volumetric smoke TSL shaders (12 active bursts)
  public readonly lightPositions: THREE.Vector3[] = [];
  public readonly lightColors: THREE.Color[] = [];
  public readonly lightIntensities: number[] = [];

  // Smoothly damped dominant overhead burst bounce for city facades, crowd, and promenade
  public readonly dominantBurstColor = new THREE.Color('#000000');
  public dominantBurstIntensity = 0;
  private readonly _accumColor = new THREE.Color();

    // DSLR-style Auto-Iris exposure damping so massive finale walls preserve metallic gold texture
  private baseExposure = 1.02;
  private autoIrisFactor = 1.0;
  private autoIrisEnabled = true;
  private finaleExposureTrim = 1.0;
  private targetFinaleExposureTrim = 1.0;

  private disposed = false;
  private contextRecoveryTriggered = false;
  private currentQuality: GraphicsQuality = 'high';
  private bloomBaseStrength = 0.43;
  private onResizeBound: () => void;
  private onWebGLContextLostBound: (event: Event) => void;
  public onContextLost: ((reason: string) => void) | null = null;

  constructor(container: HTMLElement) {
    this.container = container;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040814');
    this.scene.fog = new THREE.FogExp2('#081020', 0.00115);

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.15, 9200);
    this.camera.position.set(0, 3.35, 17.0);

    // Three.js WebGPU Renderer (uses WebGPU automatically, gracefully falls back to WebGL 2)
    this.renderer = new THREE.WebGPURenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = this.baseExposure;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Crisp FWsim nocturnal lighting so silhouettes, seawalls & landmarks read cleanly against deep night sky
    this.hemiLight = new THREE.HemisphereLight('#3A5388', '#1C1714', 0.62);
    this.scene.add(this.hemiLight);

    this.moonKeyLight = new THREE.DirectionalLight('#9BB9F0', 0.58);
    this.moonKeyLight.position.set(-48, 82, 58);
    this.scene.add(this.moonKeyLight);

    // Subtle warm waterfront fill from promenade streetlamps & boutique facade
    const promenadeFill = new THREE.DirectionalLight('#FFC682', 0.22);
    promenadeFill.position.set(22, 16, 38);
    this.scene.add(promenadeFill);

    // Dynamic colored overhead bounce light across skyline, barges & crowd during big bursts
    this.skyBounceLight = new THREE.DirectionalLight('#000000', 0);
    this.skyBounceLight.position.set(0, 145, -55);
    this.scene.add(this.skyBounceLight);

    // 6 real hardware PointLights for scene meshes (safe WebGPU fragment light budget)
    for (let i = 0; i < MAX_BURST_LIGHTS; i++) {
      const light = new THREE.PointLight('#ffffff', 0, 320, 1.35);
      light.position.set(0, -120, 0);
      this.scene.add(light);
      this.burstPool.push({
        light,
        age: 0,
        duration: 1,
        peakIntensity: 0,
        decayPower: 2.0,
        active: false,
      });
    }

    // 12 virtual burst light slots feeding TSL volumetric smoke scatter & shimmering bay water reflections
    for (let i = 0; i < MAX_SHADER_BURST_LIGHTS; i++) {
      this.virtualBurstPool.push({
        position: new THREE.Vector3(0, -120, 0),
        color: new THREE.Color('#000000'),
        age: 0,
        duration: 1,
        peakIntensity: 0,
        decayPower: 2.0,
        active: false,
      });
      this.lightPositions.push(new THREE.Vector3(0, -120, 0));
      this.lightColors.push(new THREE.Color('#000000'));
      this.lightIntensities.push(0);
    }

    this.onResizeBound = this.handleResize.bind(this);
    window.addEventListener('resize', this.onResizeBound);

    this.onWebGLContextLostBound = (event: Event) => {
      event.preventDefault();
      if (this.disposed || this.contextRecoveryTriggered) return;
      this.contextRecoveryTriggered = true;
      this.onContextLost?.('WebGL rendering context lost');
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onWebGLContextLostBound, false);
  }

  /**
   * Must be awaited before the first render so WebGPURenderer finishes backend init
   * and RenderPipeline compiles its MRT selective bloom pass cleanly.
   */
  public async init(): Promise<void> {
    if (this.disposed) return;

    await this.renderer.init();
    if (this.disposed) return;

    // Subtle procedural environment reflection for glass facade, brass, steel barges & water sheen
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.24;
      pmrem.dispose();
    } catch {
      this.envRT = null;
    }

    // Node Post-Processing with high-threshold selective MRT emissive bloom (FWsim crispness)
    try {
      const pipeline = new THREE.RenderPipeline(this.renderer);
      const scenePass = pass(this.scene, this.camera);
      scenePass.setMRT(mrt({ output, emissive }));

      const scenePassColor = scenePass.getTextureNode('output');
      const scenePassEmissive = scenePass.getTextureNode('emissive');
      // High threshold (1.24), tight radius (0.36), restrained strength (0.43) so ONLY white-hot
      // firework cores, strobes, and comet heads halo cleanly while Kamuro gold trails stay razor crisp
      const bloomPass = bloom(scenePassEmissive, 0.43, 0.36, 1.24);
      this.bloomPass = bloomPass;

      pipeline.outputNode = scenePassColor.add(bloomPass);
      this.renderPipeline = pipeline;
    } catch {
      this.renderPipeline = null;
      this.bloomPass = null;
    }

    // Monitor WebGPU device loss so the viewport can save state and recover smoothly
    const maybeDevice = (
      this.renderer as unknown as { backend?: { device?: { lost?: Promise<{ reason?: string; message?: string }> } } }
    ).backend?.device;
    if (maybeDevice?.lost) {
      maybeDevice.lost
        .then((info) => {
          if (this.disposed || this.contextRecoveryTriggered) return;
          if (info?.reason === 'destroyed') return;
          this.contextRecoveryTriggered = true;
          this.onContextLost?.(info?.message || `WebGPU device lost (${info?.reason || 'unknown'})`);
        })
        .catch(() => {
          // ignore if device already disposed
        });
    }

    this.applyQualityPreset(this.currentQuality);
    this.isReady = true;
  }

  public getBackendLabel(): 'WebGPU' | 'WebGL 2' {
    const backend = (this.renderer as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend;
    return backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  }

  public applyQualityPreset(quality: GraphicsQuality): void {
    this.currentQuality = quality;
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.bloomBaseStrength = 0.22;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.bloomBaseStrength = 0.35;
    } else if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.75));
      this.renderer.shadowMap.enabled = true;
      this.bloomBaseStrength = 0.43;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.renderer.shadowMap.enabled = true;
      this.bloomBaseStrength = 0.48;
    }
    if (this.bloomPass) {
      this.bloomPass.strength.value = this.bloomBaseStrength;
    }
    this.handleResize();
  }

  public setExposure(value: number): void {
    this.baseExposure = Math.max(0.4, Math.min(2.4, value));
    this.renderer.toneMappingExposure =
      this.baseExposure * (this.autoIrisEnabled ? this.autoIrisFactor : 1.0) * this.finaleExposureTrim;
  }

  public setAutoIrisEnabled(enabled: boolean): void {
    this.autoIrisEnabled = enabled;
    this.renderer.toneMappingExposure =
      this.baseExposure * (enabled ? this.autoIrisFactor : 1.0) * this.finaleExposureTrim;
  }

  /** Smoothly trim dynamic exposure (~8–12%) during hyper-saturated finale walls to prevent white washout */
  public setFinaleExposureTrim(factor: number): void {
    this.targetFinaleExposureTrim = Math.max(0.84, Math.min(1.0, factor));
  }

  public setBloomIntensity(value: number): void {
    if (this.bloomPass) {
      this.bloomPass.strength.value = Math.max(0, Math.min(2.6, value));
    }
  }

  /** Renders synchronously immediately before canvas readback so high-res PNG exports are never blank */
  public captureScreenshotPng(): string | null {
    if (this.disposed || !this.isReady) return null;
    try {
      this.render();
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  public applyVenueAtmosphere(
    palette: VenuePalette,
    weatherPreset: WeatherPreset = 'clear',
    nightDepth = 0.65,
  ): void {
    const hazeMult = weatherPreset === 'humid_haze' ? 1.38 : weatherPreset === 'light_wind' ? 0.85 : 1.0;
    const baseFog = Math.max(0.00038, Math.min(0.00095, palette.fogDensity * 0.36));

    // Deepen venue sky/fog toward true crisp navy-black so shells contrast sharply with zero grey/violet wash
    const deepZenith = new THREE.Color(palette.skyZenith).lerp(new THREE.Color('#03060F'), 0.48);
    const deepFog = new THREE.Color(palette.fogColor).lerp(new THREE.Color('#070E1C'), 0.42);
    this.scene.background = deepZenith;
    this.scene.fog = new THREE.FogExp2(deepFog, baseFog * hazeMult);
    this.hemiLight.color.set(palette.ambientHex).lerp(new THREE.Color('#304675'), 0.35);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.76, 0.48, nightDepth);
    this.moonKeyLight.intensity = THREE.MathUtils.lerp(0.68, 0.46, nightDepth);
  }

  public spawnBurstFlash(
    position: THREE.Vector3,
    hexColor: string,
    caliberInches: number,
    duration = 1.35,
  ): void {
    // 1. Update one of the 6 physical PointLights for real-time skyline/barge/crowd illumination
    let chosen = this.burstPool[0];
    let bestScore = -1;
    for (let i = 0; i < this.burstPool.length; i++) {
      const slot = this.burstPool[i];
      if (!slot.active) {
        chosen = slot;
        break;
      }
      const progress = slot.age / Math.max(0.01, slot.duration);
      if (progress > bestScore) {
        bestScore = progress;
        chosen = slot;
      }
    }

    const peak = 195 + caliberInches * 72;
    chosen.active = true;
    chosen.age = 0;
    chosen.duration = duration;
    chosen.peakIntensity = peak;
    chosen.decayPower = 2.05;
    chosen.light.position.copy(position);
    chosen.light.color.set(hexColor);
    chosen.light.intensity = peak;

    // 2. Update one of the 12 virtual shader light slots (smoke scatter + elongated water reflections)
    let vChosen = this.virtualBurstPool[0];
    let vBestScore = -1;
    for (let i = 0; i < this.virtualBurstPool.length; i++) {
      const vSlot = this.virtualBurstPool[i];
      if (!vSlot.active) {
        vChosen = vSlot;
        break;
      }
      const progress = vSlot.age / Math.max(0.01, vSlot.duration);
      if (progress > vBestScore) {
        vBestScore = progress;
        vChosen = vSlot;
      }
    }

    vChosen.active = true;
    vChosen.age = 0;
    vChosen.duration = duration * 1.15;
    vChosen.peakIntensity = peak;
    vChosen.decayPower = 1.95;
    vChosen.position.copy(position);
    vChosen.color.set(hexColor);
  }

  public updateLights(dt: number): void {
    const clampedDt = Math.min(dt, 0.05);

    // 1. Update 6 physical scene PointLights
    for (let i = 0; i < this.burstPool.length; i++) {
      const slot = this.burstPool[i];
      if (slot.active) {
        slot.age += clampedDt;
        const t = slot.age / slot.duration;
        if (t >= 1) {
          slot.active = false;
          slot.light.intensity = 0;
        } else {
          const flicker = 0.93 + 0.07 * Math.sin(slot.age * 38 + i * 2.1);
          const falloff = Math.pow(1 - t, slot.decayPower) * flicker;
          slot.light.intensity = slot.peakIntensity * falloff;
        }
      }
    }

    // 2. Update 12 virtual burst light slots powering TSL volumetric smoke & bay water reflections
    let totalWeight = 0;
    let peakIntensity = 0;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;

    for (let i = 0; i < this.virtualBurstPool.length; i++) {
      const vSlot = this.virtualBurstPool[i];
      if (vSlot.active) {
        vSlot.age += clampedDt;
        const t = vSlot.age / vSlot.duration;
        if (t >= 1) {
          vSlot.active = false;
          this.lightIntensities[i] = 0;
        } else {
          const flicker = 0.92 + 0.08 * Math.sin(vSlot.age * 34 + i * 1.9);
          const falloff = Math.pow(1 - t, vSlot.decayPower) * flicker;
          const worldInt = vSlot.peakIntensity * falloff;
          this.lightPositions[i].copy(vSlot.position);
          this.lightColors[i].copy(vSlot.color);
          const normI = Math.min(2.4, worldInt / 420);
          this.lightIntensities[i] = normI;

          totalWeight += normI;
          if (normI > peakIntensity) peakIntensity = normI;
          rSum += vSlot.color.r * normI;
          gSum += vSlot.color.g * normI;
          bSum += vSlot.color.b * normI;
        }
      } else {
        this.lightIntensities[i] = 0;
      }
    }

    const targetIntensity = Math.min(1.28, peakIntensity * 0.56 + totalWeight * 0.14);
    const rate = targetIntensity > this.dominantBurstIntensity ? 14.0 : 3.2;
    const alpha = 1 - Math.exp(-rate * clampedDt);
    this.dominantBurstIntensity += (targetIntensity - this.dominantBurstIntensity) * alpha;

    if (totalWeight > 0.001) {
      this._accumColor.setRGB(rSum / totalWeight, gSum / totalWeight, bSum / totalWeight);
      this.dominantBurstColor.lerp(this._accumColor, 1 - Math.exp(-10.0 * clampedDt));
    }

    // Subtle colored overhead bounce wash across skyscrapers, launch barges & crowd
    this.skyBounceLight.color.copy(this.dominantBurstColor);
    this.skyBounceLight.intensity = this.dominantBurstIntensity * 0.96;

    // DSLR Auto-Iris: smoothly stop down exposure during massive overlapping finale walls
    // so dense golden Kamuro trails preserve crisp metallic texture instead of clipping white
    this.finaleExposureTrim +=
      (this.targetFinaleExposureTrim - this.finaleExposureTrim) * (1 - Math.exp(-1.8 * clampedDt));
    if (this.autoIrisEnabled) {
      const overload = Math.max(0, totalWeight - 0.78);
      const targetIris = Math.max(0.60, Math.min(1.0, 1.0 / (1.0 + overload * 0.115)));
      const irisRate = targetIris < this.autoIrisFactor ? 6.5 : 1.75;
      this.autoIrisFactor += (targetIris - this.autoIrisFactor) * (1 - Math.exp(-irisRate * clampedDt));
      this.renderer.toneMappingExposure = this.baseExposure * this.autoIrisFactor * this.finaleExposureTrim;
    } else {
      this.renderer.toneMappingExposure = this.baseExposure * this.finaleExposureTrim;
    }
  }

  public render(): void {
    if (this.disposed || !this.isReady) return;
    if (this.renderPipeline) {
      this.renderPipeline.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public setAnimationLoop(callback: (() => void) | null): void {
    if (this.disposed) return;
    this.renderer.setAnimationLoop(callback);
  }

  private exportDimensionsLocked = false;

  public setExportDimensions(width: number, height: number): void {
    if (this.disposed) return;
    const safeW = Math.max(2, Math.floor(width / 2) * 2);
    const safeH = Math.max(2, Math.floor(height / 2) * 2);
    this.exportDimensionsLocked = true;
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(safeW, safeH, false);
  }

  public restoreViewportDimensions(): void {
    this.exportDimensionsLocked = false;
    if (this.disposed) return;
    this.applyQualityPreset(this.currentQuality);
  }

  public handleResize(): void {
    if (this.disposed || this.exportDimensionsLocked) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onWebGLContextLostBound, false);
    try {
      this.renderer.setAnimationLoop(null);
    } catch {
      // ignore if renderer wasn't initialized yet
    }
    this.envRT?.dispose();
    this.renderPipeline = null;
    try {
      this.renderer.dispose();
    } catch {
      // ignore safe teardown
    }
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
