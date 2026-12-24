import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { BargeRack, CameraKeyframe, CameraMode, CameraPresetId, StoreTier } from '../types/pyro';
import { getCounterAnchorForTier } from './ShopWorld';

const EYE_HEIGHT = 3.3;
const WALK_SPEED = 8.4;
const FLY_SPEED = 26.0;

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPose> = {
  promenade: {
    pos: new THREE.Vector3(0, 7.5, 42),
    target: new THREE.Vector3(0, 38, -68),
  },
  water_level: {
    pos: new THREE.Vector3(-24, 10.5, 118),
    target: new THREE.Vector3(0, 36, -68),
  },
  aerial: {
    pos: new THREE.Vector3(115, 76, 178),
    target: new THREE.Vector3(0, 34, -68),
  },
  barge_closeup: {
    pos: new THREE.Vector3(46, 16, 128),
    target: new THREE.Vector3(0, 32, -72),
  },
  inside_shop: {
    pos: new THREE.Vector3(5.2, 3.35, 22.8),
    target: new THREE.Vector3(-2.6, 2.75, 17.6),
  },
};

export class PlayerController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly pointerControls: PointerLockControls;
  private readonly orbitControls: OrbitControls;

  private mode: CameraMode = 'walk';
  private pointerLocked = false;
  private modalOpen = false;
  private photoMode = false;
  private autoDirector = false;
  private activePreset: CameraPresetId | null = null;
  private presetBlendActive = false;
  private storeTier: StoreTier = 1;
  private readonly dynamicInsidePos = new THREE.Vector3(-2.85, 3.62, 18.15);
  private readonly dynamicInsideTarget = new THREE.Vector3(-3.35, 2.68, 15.65);

  public onManualCameraTakeover?: () => void;

  // Walk & Free-fly state
  public readonly walkPosition = new THREE.Vector3(0, EYE_HEIGHT, 14.5);
  private readonly flyPosition = new THREE.Vector3(0, 26, 38);
  private walkYaw = 0;
  private walkPitch = 0.08;
  private walkBobPhase = 0;
  private readonly keys: Record<string, boolean> = {};

  private isDraggingLook = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private readonly directorPos = new THREE.Vector3(0, 34, 178);
  private readonly directorTarget = new THREE.Vector3(0, 42, -70);
  private readonly watchPos = new THREE.Vector3(0, 5.2, 22);
  private transitioningToDirector = false;

  // Dynamic activeBarge bounding-box metrics for smart full-bay auto-camera framing
  private bargeCenterX = 0;
  private bargeCenterZ = -68;
  private bargeSpanX = 110;
  private desiredFov = 52;
  private wideFramingLock = false;
  private cameraKeyframes: CameraKeyframe[] | null = null;

  // Zero-GC scratch helpers
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly moveVec = new THREE.Vector3();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly targetQuat = new THREE.Quaternion();
  private readonly lookMatrix = new THREE.Matrix4();
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;
  private onWheelBound: () => void;
  private onDblClickBound: () => void;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.pointerControls = new PointerLockControls(camera, domElement);
    this.pointerControls.addEventListener('lock', () => {
      this.pointerLocked = true;
    });
    this.pointerControls.addEventListener('unlock', () => {
      this.pointerLocked = false;
      this.euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.walkYaw = this.euler.y;
      this.walkPitch = this.euler.x;
    });

    this.orbitControls = new OrbitControls(camera, domElement);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.065;
    this.orbitControls.maxPolarAngle = Math.PI * 0.58;
    this.orbitControls.minPolarAngle = 0.08;
    this.orbitControls.minDistance = 8;
    this.orbitControls.maxDistance = 540;
    this.orbitControls.target.copy(this.directorTarget);
    this.orbitControls.enabled = false;
    this.orbitControls.addEventListener('start', () => {
      this.transitioningToDirector = false;
      this.presetBlendActive = false;
      if (this.autoDirector && !this.photoMode) {
        this.autoDirector = false;
        this.onManualCameraTakeover?.();
      }
    });

    this.camera.position.copy(this.walkPosition);
    this.euler.set(this.walkPitch, this.walkYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this.euler);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (this.modalOpen || this.photoMode) return;
      this.keys[e.code] = true;
      // Instant manual override if user presses any camera movement key while Auto-Cam is active
      if (
        this.autoDirector &&
        (e.code === 'KeyW' ||
          e.code === 'KeyA' ||
          e.code === 'KeyS' ||
          e.code === 'KeyD' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight' ||
          e.code === 'KeyQ' ||
          e.code === 'KeyE')
      ) {
        this.autoDirector = false;
        this.onManualCameraTakeover?.();
      }
    };
    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.keys[e.code] = false;
    };
    this.onWheelBound = () => {
      if (this.modalOpen || this.photoMode) return;
      if (this.autoDirector) {
        this.autoDirector = false;
        this.onManualCameraTakeover?.();
      }
      this.presetBlendActive = false;
    };
    this.onPointerDownBound = (e: PointerEvent) => {
      if (this.modalOpen || this.photoMode || this.mode === 'director' || e.button !== 0) return;
      // Keep the counter view steady while inspecting/clicking display table slots or the workbench
      if (this.activePreset === 'inside_shop') return;
      if (this.autoDirector) {
        this.autoDirector = false;
        this.onManualCameraTakeover?.();
      }
      this.presetBlendActive = false;
      this.activePreset = null;
      this.isDraggingLook = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    };
    this.onPointerMoveBound = (e: PointerEvent) => {
      if (!this.isDraggingLook || this.pointerLocked || this.modalOpen || this.photoMode || this.mode === 'director') return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;

      this.walkYaw -= dx * 0.0036;
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - dy * 0.0032, -Math.PI * 0.42, Math.PI * 0.46);
    };
    this.onPointerUpBound = () => {
      this.isDraggingLook = false;
    };
    this.onDblClickBound = () => {
      if (this.activePreset === 'inside_shop') return;
      if ((this.mode === 'walk' || this.mode === 'freefly') && !this.modalOpen && !this.photoMode && !this.pointerLocked) {
        try {
          this.pointerControls.lock();
        } catch {
          // Iframe fallback: drag-look stays smoothly active
        }
      }
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    domElement.addEventListener('pointerdown', this.onPointerDownBound);
    domElement.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    domElement.addEventListener('dblclick', this.onDblClickBound);
  }

  /** Sync active barge array bounds so Auto-Cam frames the entire bay span with generous headroom */
  public setBargeBounds(barges: BargeRack[]): void {
    if (!barges || barges.length === 0) {
      this.bargeCenterX = 0;
      this.bargeCenterZ = -68;
      this.bargeSpanX = 110;
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let sumZ = 0;
    for (let i = 0; i < barges.length; i++) {
      const px = barges[i].position[0];
      const pz = barges[i].position[2];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      sumZ += pz;
    }
    this.bargeCenterX = (minX + maxX) * 0.5;
    this.bargeCenterZ = sumZ / barges.length;
    this.bargeSpanX = Math.max(85, maxX - minX + 44);
  }

  /** Lock Auto-Cam to wide panoramic promenade framing for flagship shows (manual drag/keys still override instantly) */
  public setWideFramingLock(locked: boolean): void {
    this.wideFramingLock = locked;
  }

  /** Provide scripted per-act cinematic camera keyframes synced to show elapsed time */
  public setCameraKeyframes(keyframes: CameraKeyframe[] | null): void {
    this.cameraKeyframes =
      keyframes && keyframes.length > 0
        ? keyframes.slice().sort((a, b) => a.timeSec - b.timeSec)
        : null;
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.isDraggingLook = false;
      Object.keys(this.keys).forEach((k) => {
        this.keys[k] = false;
      });
      if (this.pointerLocked) {
        this.pointerControls.unlock();
      }
    }
  }

  public setPhotoMode(enabled: boolean): void {
    if (this.photoMode === enabled) return;
    this.photoMode = enabled;
    if (enabled) {
      if (this.pointerLocked) this.pointerControls.unlock();
      this.isDraggingLook = false;
      // Set OrbitControls target forward along current camera look direction so orbiting feels natural
      this.camera.getWorldDirection(this.forward);
      this.orbitControls.target.copy(this.camera.position).addScaledVector(this.forward, 48);
      this.orbitControls.enabled = true;
    } else {
      this.orbitControls.enabled = this.mode === 'director';
    }
  }

  public setAutoDirector(enabled: boolean): void {
    this.autoDirector = enabled;
    if (enabled) {
      this.activePreset = null;
      this.presetBlendActive = false;
      if (this.pointerLocked) this.pointerControls.unlock();
    }
  }

  public setStoreTier(tier: StoreTier): void {
    this.storeTier = tier;
    const anchor = getCounterAnchorForTier(tier);
    this.dynamicInsidePos.set(anchor.camPos[0], anchor.camPos[1], anchor.camPos[2]);
    this.dynamicInsideTarget.set(anchor.camTarget[0], anchor.camTarget[1], anchor.camTarget[2]);
    if (this.activePreset === 'inside_shop') {
      this.presetBlendActive = true;
    }
  }

  private getPresetPose(preset: CameraPresetId): CameraPose {
    if (preset === 'inside_shop') {
      const anchor = getCounterAnchorForTier(this.storeTier);
      this.dynamicInsidePos.set(anchor.camPos[0], anchor.camPos[1], anchor.camPos[2]);
      this.dynamicInsideTarget.set(anchor.camTarget[0], anchor.camTarget[1], anchor.camTarget[2]);
      return { pos: this.dynamicInsidePos, target: this.dynamicInsideTarget };
    }
    return CAMERA_PRESETS[preset];
  }

  public applyCameraPreset(preset: CameraPresetId): void {
    this.activePreset = preset;
    this.presetBlendActive = true;
    this.autoDirector = false;
    this.transitioningToDirector = false;
    if (this.pointerLocked) this.pointerControls.unlock();

    const pose = this.getPresetPose(preset);
    if (this.mode === 'director' || this.photoMode) {
      this.orbitControls.enabled = true;
    } else {
      // Compute matching yaw/pitch so drag-look seamlessly picks up from preset angle
      this.lookMatrix.lookAt(pose.pos, pose.target, THREE.Object3D.DEFAULT_UP);
      this.targetQuat.setFromRotationMatrix(this.lookMatrix);
      this.euler.setFromQuaternion(this.targetQuat, 'YXZ');
      this.walkYaw = this.euler.y;
      this.walkPitch = this.euler.x;
    }
  }

  public setMode(nextMode: CameraMode): void {
    if (this.mode === nextMode) return;
    const prev = this.mode;
    this.mode = nextMode;
    this.activePreset = null;
    this.presetBlendActive = false;

    if (this.pointerLocked && nextMode !== 'walk' && nextMode !== 'freefly') {
      this.pointerControls.unlock();
    }

    if (nextMode === 'director') {
      this.orbitControls.enabled = true;
      this.transitioningToDirector = true;
    } else if (nextMode === 'watch') {
      this.orbitControls.enabled = false;
      this.transitioningToDirector = false;
      this.walkYaw = 0;
      this.walkPitch = 0.42;
    } else if (nextMode === 'freefly') {
      this.orbitControls.enabled = false;
      this.transitioningToDirector = false;
      this.flyPosition.copy(this.camera.position);
      this.flyPosition.y = Math.max(8, this.flyPosition.y);
      this.euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.walkYaw = this.euler.y;
      this.walkPitch = this.euler.x;
    } else {
      this.orbitControls.enabled = false;
      this.transitioningToDirector = false;
      if (prev === 'director' || prev === 'freefly') {
        this.walkYaw = 0;
        this.walkPitch = 0.08;
      }
    }
  }

  private clampWalkPosition(pos: THREE.Vector3): void {
    pos.x = THREE.MathUtils.clamp(pos.x, -52, 52);
    pos.z = THREE.MathUtils.clamp(pos.z, 1.35, 24.4);

    if (pos.z > 11.45) {
      const insideShopX = pos.x > -9.8 && pos.x < 9.8;
      if (insideShopX) {
        pos.x = THREE.MathUtils.clamp(pos.x, -9.4, 9.4);
        const inDoorway = Math.abs(pos.x) < 2.25;
        if (!inDoorway && pos.z < 12.6) {
          pos.z = 12.6;
        }
        // Marble checkout counter collision (west)
        if (pos.x < -3.3 && pos.x > -7.6 && pos.z > 16.7 && pos.z < 18.8) {
          if (pos.x > -4.8) pos.x = -3.3;
          else if (pos.z < 17.7) pos.z = 16.7;
          else pos.z = 18.8;
        }
        // Workshop bench collision (east)
        if (pos.x > 3.6 && pos.x < 7.8 && pos.z > 16.7 && pos.z < 18.8) {
          if (pos.x < 4.9) pos.x = 3.6;
          else if (pos.z < 17.7) pos.z = 16.7;
          else pos.z = 18.8;
        }
      } else {
        if (pos.x <= -9.8) pos.x = Math.min(pos.x, -10.8);
        else pos.x = Math.max(pos.x, 10.8);
      }
    } else if (pos.z > 11.15 && Math.abs(pos.x) >= 2.25 && Math.abs(pos.x) <= 10.6) {
      pos.z = 11.15;
    }
  }

  private dampCameraToPose(pos: THREE.Vector3, target: THREE.Vector3, lambda: number, dt: number): void {
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, pos.x, lambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, pos.y, lambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, pos.z, lambda, dt);

    if (this.orbitControls.enabled) {
      this.orbitControls.target.x = THREE.MathUtils.damp(this.orbitControls.target.x, target.x, lambda, dt);
      this.orbitControls.target.y = THREE.MathUtils.damp(this.orbitControls.target.y, target.y, lambda, dt);
      this.orbitControls.target.z = THREE.MathUtils.damp(this.orbitControls.target.z, target.z, lambda, dt);
      this.orbitControls.update();
    } else {
      this.lookMatrix.lookAt(this.camera.position, target, THREE.Object3D.DEFAULT_UP);
      this.targetQuat.setFromRotationMatrix(this.lookMatrix);
      this.camera.quaternion.slerp(this.targetQuat, 1 - Math.exp(-lambda * 1.15 * dt));
    }
  }

  public update(
    dt: number,
    elapsedTime = 0,
    showProgress = 0,
    spectacleEnergy = 0,
    maxActiveAltitude = 88,
    showElapsedSeconds: number | null = null,
  ): void {
    const clampedDt = Math.min(dt, 0.05);

    // Photo Mode: free orbit around the frozen burst
    if (this.photoMode) {
      this.orbitControls.update();
      return;
    }

    // Smart Full-Bay Cinematographer Auto-Camera (scripted per-act keyframes or 4 cycling hero compositions)
    // Hard minimum distance >= 180m-320m depending on venue barge width; manual input ALWAYS overrides immediately!
    if (this.autoDirector && (this.mode === 'watch' || this.mode === 'director')) {
      const t = elapsedTime;
      const isFinale = showProgress > 0.84;
      const aspect = Math.max(0.85, this.camera.aspect || 1.77);

      // Compute full-bay bounding-box required distance for BOTH horizontal span & vertical headroom
      const vFovRad = THREE.MathUtils.degToRad(52);
      const halfVFovTan = Math.tan(vFovRad * 0.5);
      const halfHFovTan = halfVFovTan * aspect;

      const clampedAlt = Math.max(60, Math.min(320, maxActiveAltitude));
      const frameSpanX = this.bargeSpanX * 1.24 + 54;
      const frameHeightY = clampedAlt + 34; // includes water reflections below + sky headroom above tallest shell

      const distForWidth = (frameSpanX * 0.5) / Math.max(0.45, halfHFovTan);
      const distForHeight = (frameHeightY * 0.58) / Math.max(0.32, halfVFovTan);

      // Strict minimum floor (>= 180m for compact venues, up to >= 320m for massive panoramic bays)
      const venueMinDist = THREE.MathUtils.clamp(180 + (this.bargeSpanX - 80) * 0.65, 180, 320);
      const baseDist = THREE.MathUtils.clamp(Math.max(venueMinDist, distForWidth, distForHeight), 180, 385);

      // Scripted per-act camera keyframes (smoothstep lerp damping)
      if (this.cameraKeyframes && this.cameraKeyframes.length > 0 && showElapsedSeconds !== null && showProgress > 0) {
        const kfs = this.cameraKeyframes;
        let k0 = kfs[0];
        let k1 = kfs[0];
        if (showElapsedSeconds <= kfs[0].timeSec) {
          k0 = kfs[0];
          k1 = kfs[0];
        } else if (showElapsedSeconds >= kfs[kfs.length - 1].timeSec) {
          k0 = kfs[kfs.length - 1];
          k1 = kfs[kfs.length - 1];
        } else {
          for (let i = 0; i < kfs.length - 1; i++) {
            if (showElapsedSeconds >= kfs[i].timeSec && showElapsedSeconds <= kfs[i + 1].timeSec) {
              k0 = kfs[i];
              k1 = kfs[i + 1];
              break;
            }
          }
        }
        const span = Math.max(0.001, k1.timeSec - k0.timeSec);
        const rawU = THREE.MathUtils.clamp((showElapsedSeconds - k0.timeSec) / span, 0, 1);
        const u = rawU * rawU * (3 - 2 * rawU); // smoothstep cinema easing

        const offX = THREE.MathUtils.lerp(k0.offsetX, k1.offsetX, u);
        const heightY = THREE.MathUtils.lerp(k0.heightY, k1.heightY, u);
        const distScale = THREE.MathUtils.lerp(k0.distScale, k1.distScale, u);
        const targetY = THREE.MathUtils.lerp(k0.targetY, k1.targetY, u);
        const targetOffX = THREE.MathUtils.lerp(k0.targetOffsetX ?? 0, k1.targetOffsetX ?? 0, u);
        const fov = THREE.MathUtils.lerp(k0.fov ?? 54, k1.fov ?? 54, u);
        const dampRate = THREE.MathUtils.lerp(k0.dampRate ?? 1.65, k1.dampRate ?? 1.65, u);

        const desiredDist = Math.max(150, Math.min(460, baseDist * distScale));
        this.desiredFov = fov;
        this.desiredPos.set(
          this.bargeCenterX + offX,
          heightY,
          this.bargeCenterZ + desiredDist,
        );
        this.desiredTarget.set(
          this.bargeCenterX + targetOffX,
          targetY,
          this.bargeCenterZ - 10,
        );
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.desiredFov, dampRate, clampedDt);
        this.camera.updateProjectionMatrix();
        this.dampCameraToPose(this.desiredPos, this.desiredTarget, dampRate, clampedDt);
        return;
      }

      const shotIndex = this.wideFramingLock ? 0 : isFinale ? 3 : Math.floor(t / 16.0) % 4;
      const energyLift = Math.min(12, spectacleEnergy * 10.5);
      const lookY = Math.max(30, clampedAlt * 0.44 + energyLift * 0.45);
      const gentleSway = Math.sin(t * 0.11);

      if (shotIndex === 0) {
        // 1. Wide Promenade Establishing: cleanly above crowd heads & shop roof across full bay
        this.desiredFov = this.wideFramingLock ? 55 : 52;
        const lockDist = this.wideFramingLock ? Math.max(baseDist * 1.24, 285) : baseDist * 0.96;
        const swayAmp = this.wideFramingLock ? 10 : 32;
        this.desiredPos.set(
          this.bargeCenterX + gentleSway * swayAmp,
          this.wideFramingLock ? 28.0 + Math.sin(t * 0.08) * 1.4 : 22.5 + Math.sin(t * 0.09) * 2.5,
          this.bargeCenterZ + lockDist,
        );
        this.desiredTarget.set(
          this.bargeCenterX,
          this.wideFramingLock ? Math.max(76, lookY + 22) : lookY,
          this.bargeCenterZ - 8,
        );
      } else if (shotIndex === 1) {
        // 2. Low Waterline Hero: skimming 10m-13m above the bay, angled past the boutique so reflections stay unbroken
        this.desiredFov = 50;
        const waterSide = Math.sin(t * 0.036 + 0.7) >= 0 ? 1 : -1;
        this.desiredPos.set(
          this.bargeCenterX + waterSide * (Math.max(82, baseDist * 0.42)) + Math.sin(t * 0.08) * 18,
          11.2 + Math.cos(t * 0.12) * 1.4,
          this.bargeCenterZ + baseDist * 0.90,
        );
        this.desiredTarget.set(this.bargeCenterX, Math.max(24, lookY - 8), this.bargeCenterZ - 4);
      } else if (shotIndex === 2) {
        // 3. Elevated Three-Quarter: gentle diagonal depth showing front mines, high shells & skyline
        this.desiredFov = 49;
        const side = Math.sin(t * 0.032) >= 0 ? 1 : -1;
        this.desiredPos.set(
          this.bargeCenterX + side * (baseDist * 0.48) + gentleSway * 16,
          48 + Math.sin(t * 0.09) * 6,
          this.bargeCenterZ + baseDist * 0.88,
        );
        this.desiredTarget.set(this.bargeCenterX, lookY, this.bargeCenterZ - 12);
      } else {
        // 4. Distant Skyline Panorama: elevated poster-frame pullback capturing waterfront, bridges, barges & canopy
        this.desiredFov = 55;
        const panDist = Math.min(430, baseDist * 1.16);
        this.desiredPos.set(
          this.bargeCenterX + Math.sin(t * 0.065) * 42,
          76 + Math.sin(t * 0.075) * 8,
          this.bargeCenterZ + panDist,
        );
        this.desiredTarget.set(this.bargeCenterX, lookY + 2, this.bargeCenterZ - 18);
      }

      // Smooth exponential cinema damping (zero jittery cuts or sudden zooms)
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.desiredFov, 0.85, clampedDt);
      this.camera.updateProjectionMatrix();
      this.dampCameraToPose(this.desiredPos, this.desiredTarget, 0.85, clampedDt);
      return;
    }

    // Active Manual Camera Preset transition (keys 1-5 or strip buttons)
    if (this.activePreset && this.presetBlendActive) {
      const pose = this.getPresetPose(this.activePreset);
      this.dampCameraToPose(pose.pos, pose.target, 4.2, clampedDt);
      if (this.camera.position.distanceTo(pose.pos) < 0.22 && this.mode === 'director' && this.activePreset !== 'inside_shop') {
        this.presetBlendActive = false;
      }
      return;
    }

    if (this.mode === 'director') {
      if (this.transitioningToDirector) {
        this.dampCameraToPose(this.directorPos, this.directorTarget, 4.2, clampedDt);
        if (this.camera.position.distanceTo(this.directorPos) < 0.25) {
          this.transitioningToDirector = false;
        }
        return;
      }
      this.orbitControls.update();
      return;
    }

    if (this.mode === 'watch') {
      const lambda = 3.6;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.watchPos.x, lambda, clampedDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.watchPos.y, lambda, clampedDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.watchPos.z, lambda, clampedDt);

      this.euler.set(this.walkPitch, this.walkYaw, 0, 'YXZ');
      this.targetQuat.setFromEuler(this.euler);
      this.camera.quaternion.slerp(this.targetQuat, 1 - Math.exp(-6 * clampedDt));
      return;
    }

    if (this.mode === 'freefly') {
      if (!this.modalOpen) {
        let fIn = 0;
        let rIn = 0;
        let uIn = 0;
        if (this.keys['KeyW'] || this.keys['ArrowUp']) fIn += 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) fIn -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) rIn += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) rIn -= 1;
        if (this.keys['Space'] || this.keys['KeyE']) uIn += 1;
        if (this.keys['KeyQ'] || this.keys['ControlLeft']) uIn -= 1;

        const boost = this.keys['ShiftLeft'] || this.keys['ShiftRight'] ? 2.2 : 1.0;

        if (!this.pointerLocked) {
          this.euler.set(this.walkPitch, this.walkYaw, 0, 'YXZ');
          this.camera.quaternion.setFromEuler(this.euler);
        }

        this.camera.getWorldDirection(this.forward);
        this.right.crossVectors(this.forward, THREE.Object3D.DEFAULT_UP).normalize();

        this.moveVec.set(0, 0, 0);
        this.moveVec.addScaledVector(this.forward, fIn);
        this.moveVec.addScaledVector(this.right, rIn);
        this.moveVec.y += uIn;

        if (this.moveVec.lengthSq() > 0.001) {
          this.moveVec.normalize().multiplyScalar(FLY_SPEED * boost * clampedDt);
          this.flyPosition.add(this.moveVec);
          this.flyPosition.y = THREE.MathUtils.clamp(this.flyPosition.y, 2.2, 220);
          this.flyPosition.x = THREE.MathUtils.clamp(this.flyPosition.x, -260, 260);
          this.flyPosition.z = THREE.MathUtils.clamp(this.flyPosition.z, -240, 120);
        }
      }

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.flyPosition.x, 10, clampedDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.flyPosition.y, 10, clampedDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.flyPosition.z, 10, clampedDt);
      return;
    }

    // WALK MODE
    if (!this.modalOpen) {
      let fInput = 0;
      let rInput = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) fInput += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) fInput -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) rInput += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) rInput -= 1;

      if (this.pointerLocked) {
        this.camera.getWorldDirection(this.forward);
        this.forward.y = 0;
        if (this.forward.lengthSq() > 0.0001) this.forward.normalize();
      } else {
        this.forward.set(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw));
      }
      this.right.set(-this.forward.z, 0, this.forward.x);

      this.moveVec.set(0, 0, 0);
      this.moveVec.addScaledVector(this.forward, fInput);
      this.moveVec.addScaledVector(this.right, rInput);

      if (this.moveVec.lengthSq() > 0.001) {
        this.moveVec.normalize().multiplyScalar(WALK_SPEED * clampedDt);
        this.walkPosition.add(this.moveVec);
        this.clampWalkPosition(this.walkPosition);
        this.walkBobPhase += clampedDt * 9.5;
      } else {
        this.walkBobPhase = THREE.MathUtils.damp(this.walkBobPhase, Math.round(this.walkBobPhase / Math.PI) * Math.PI, 6, clampedDt);
      }
    }

    const bob = Math.sin(this.walkBobPhase) * 0.045;
    const targetY = EYE_HEIGHT + bob;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.walkPosition.x, 12, clampedDt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 12, clampedDt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.walkPosition.z, 12, clampedDt);

    if (!this.pointerLocked) {
      this.euler.set(this.walkPitch, this.walkYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(this.euler);
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.domElement.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.domElement.removeEventListener('dblclick', this.onDblClickBound);
    this.pointerControls.dispose();
    this.orbitControls.dispose();
  }
}
