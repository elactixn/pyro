import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import { CatalogModal } from './components/CatalogModal';
import { CompetitionModal } from './components/CompetitionModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExportVideoModal, ExportVideoRequest } from './components/ExportVideoModal';
import { DiagnosticsSnapshot, HUD } from './components/HUD';
import { InventoryModal } from './components/InventoryModal';
import { ShopPanel } from './components/ShopPanel';
import { ShowSequencer } from './components/ShowSequencer';
import {
  ProjectedAnchorTag,
  ProjectedSlotTag,
  StoreCounterOverlay,
} from './components/StoreCounterOverlay';
import { VenueSelectModal } from './components/VenueSelectModal';
import { WorkbenchModal } from './components/WorkbenchModal';
import { FIREWORK_BY_ID, FIREWORK_CATALOG } from './data/catalog';
import { SHOW_PRESET_BY_ID } from './data/showPresets';
import { resolveDisplayProduct } from './data/storeLife';
import { VENUES } from './data/venues';
import { AmbientLife } from './engine/AmbientLife';
import { AudioEngine } from './engine/AudioEngine';
import { FireworkEngine } from './engine/FireworkEngine';
import { NPCManager } from './engine/NPCManager';
import {
  exportShowOffline,
  OfflineExportProgress,
  OfflineExportResult,
} from './engine/OfflineVideoExporter';
import { PlayerController } from './engine/PlayerController';
import {
  BUILT_IN_DEMO_TRACKS,
  DemoTrackId,
  generatePyromusicalCues,
  PyroMusicSync,
} from './engine/PyroMusicSync';
import { DroneSwarmEmitter } from './engine/DroneSwarmEmitter';
import { SceneManager } from './engine/SceneManager';
import { ShopWorld } from './engine/ShopWorld';
import { LIVE_FIRE_PADS, LiveFirePadDef, LiveShowJudge } from './engine/ShowJudge';
import { VenueBuilder } from './engine/VenueBuilder';
import { WaterAndSky } from './engine/WaterAndSky';
import { getVenueBarges, useGameStore } from './state/useGameStore';
import {
  AnalyzedTrack,
  CameraPresetId,
  ChemicalSaltId,
  ChoreoDensity,
  InteractionTarget,
  PyromusicalStyle,
  ShowAct,
  ShowCue,
} from './types/pyro';

interface EngineBundle {
  sceneManager: SceneManager;
  waterAndSky: WaterAndSky;
  venueBuilder: VenueBuilder;
  fireworkEngine: FireworkEngine;
  droneSwarm: DroneSwarmEmitter;
  shopWorld: ShopWorld;
  npcManager: NPCManager;
  ambientLife: AmbientLife;
  controller: PlayerController;
  audio: AudioEngine;
  pyroMusicSync: PyroMusicSync;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EngineBundle | null>(null);
  const isFirstVenueEffectRef = useRef(true);
  const interactTargetRef = useRef<InteractionTarget | null>(null);
  const judgeRef = useRef<LiveShowJudge>(new LiveShowJudge());
  const liveMusicLowRef = useRef(0);
  const lastShowCuesRef = useRef<ShowCue[]>([]);
  const lastShowDurationRef = useRef(0);
  const replayStopTimerRef = useRef(0);
  const livePadTimersRef = useRef<number[]>([]);

  const [interactTarget, setInteractTarget] = useState<InteractionTarget | null>(null);
  const [viewportMountKey, setViewportMountKey] = useState(0);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsSnapshot | null>(null);
  const [pairedTracks, setPairedTracks] = useState<
    Record<string, { fileName: string; track: AnalyzedTrack }>
  >({});
  const [projectedSlots, setProjectedSlots] = useState<ProjectedSlotTag[]>([]);
  const [projectedWorkbench, setProjectedWorkbench] = useState<ProjectedAnchorTag | null>(null);
  const [hoveredSlotIndex, setHoveredSlotIndex] = useState<number | null>(null);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const hoveredSlotRef = useRef<number | null>(null);
  const exportingRef = useRef(false);
  const exportAbortRef = useRef<AbortController | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState<OfflineExportProgress | null>(null);
  const [lastExportResult, setLastExportResult] = useState<OfflineExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const activeVenueId = useGameStore((s) => s.activeVenueId);
  const customBargesByVenue = useGameStore((s) => s.customBargesByVenue);
  const gameMode = useGameStore((s) => s.gameMode);
  const storeTier = useGameStore((s) => s.storeTier);
  const rigTier = useGameStore((s) => s.rigTier);
  const shopUpgrades = useGameStore((s) => s.shopUpgrades);
  const staff = useGameStore((s) => s.staff);
  const activeOrder = useGameStore((s) => s.activeOrder);
  const shopSim = useGameStore((s) => s.shopSim);
  const displayTableSlots = useGameStore((s) => s.displayTableSlots);
  const inventory = useGameStore((s) => s.inventory);
  const partyCombos = useGameStore((s) => s.partyCombos);
  const weatherPreset = useGameStore((s) => s.weatherPreset);
  const nightDepth = useGameStore((s) => s.nightDepth);
  const windStrength = useGameStore((s) => s.windStrength);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const realisticSfxDelay = useGameStore((s) => s.realisticSfxDelay);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const activeCameraPreset = useGameStore((s) => s.activeCameraPreset);
  const activeModal = useGameStore((s) => s.activeModal);
  const muted = useGameStore((s) => s.muted);
  const autoDirector = useGameStore((s) => s.autoDirector);
  const photoMode = useGameStore((s) => s.photoMode);
  const photoSettings = useGameStore((s) => s.photoSettings);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const cleanCaptureMode = useGameStore((s) => s.cleanCaptureMode);
  const isShowPlaying = useGameStore((s) => s.showPlayback.isPlaying);
  const trophies = useGameStore((s) => s.trophies);

  const handleSelectCameraPreset = useCallback((preset: CameraPresetId) => {
    const state = useGameStore.getState();
    state.setActiveCameraPreset(preset);
    engineRef.current?.controller.applyCameraPreset(preset);
    if (preset !== 'inside_shop') {
      setSelectedSlotIndex(null);
      setHoveredSlotIndex(null);
      hoveredSlotRef.current = null;
      engineRef.current?.shopWorld.setHoveredSlot(null);
    }
  }, []);

  const handleInteract = useCallback(() => {
    const target = interactTargetRef.current;
    if (!target) return;
    const state = useGameStore.getState();
    switch (target.kind) {
      case 'counter':
        handleSelectCameraPreset('inside_shop');
        break;
      case 'workbench':
        state.setActiveModal('workbench');
        break;
      case 'catalog':
        state.setActiveModal('catalog');
        break;
      case 'sequencer':
        state.setActiveModal('sequencer');
        break;
      case 'venues':
        state.setActiveModal('venues');
        break;
      case 'console': {
        const bundle = engineRef.current;
        if (bundle) {
          bundle.audio.unlock();
          const barges = getVenueBarges(state);
          bundle.fireworkEngine.spawnInstantVolley(barges);
          state.setStatusMessage(`Fired synchronized volley across ${Math.min(barges.length, 8)} launch stations!`);
        }
        break;
      }
    }
  }, [handleSelectCameraPreset]);

  const handleTestFire = useCallback((itemId: string, chemicalId: ChemicalSaltId) => {
    const bundle = engineRef.current;
    if (!bundle) return;
    bundle.audio.unlock();

    const state = useGameStore.getState();
    const barges = getVenueBarges(state);
    const centerBarge = barges[Math.floor(barges.length / 2)] ?? barges[0];
    if (!centerBarge) return;
    bundle.fireworkEngine.launchFirework(
      itemId,
      chemicalId,
      new THREE.Vector3(...centerBarge.position),
      centerBarge.angleOffset,
      undefined,
      centerBarge.id,
    );
  }, []);

  const handleQuickTestFire = useCallback(() => {
    const state = useGameStore.getState();
    const ownedIds = Object.keys(state.inventory).filter((id) => (state.inventory[id] ?? 0) > 0);
    const chosenId =
      state.gameMode === 'sandbox' || ownedIds.length === 0
        ? FIREWORK_CATALOG[Math.floor(Math.random() * FIREWORK_CATALOG.length)].id
        : ownedIds[Math.floor(Math.random() * ownedIds.length)];
    const item = FIREWORK_CATALOG.find((f) => f.id === chosenId) ?? FIREWORK_CATALOG[0];
    handleTestFire(item.id, item.defaultChemical);
  }, [handleTestFire]);

  const handleInstantVolley = useCallback(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    bundle.audio.unlock();
    const barges = getVenueBarges(useGameStore.getState());
    bundle.fireworkEngine.spawnInstantVolley(barges);
    useGameStore
      .getState()
      .setStatusMessage(`Fired synchronized volley across ${Math.min(barges.length, 8)} launch stations!`);
  }, []);

  const runEngineShow = useCallback(
    (
      cuesSnapshot: ShowCue[],
      presetName: string | null,
      acts: ShowAct[],
      totalDurationOverride: number | null,
      bypassInventoryCheck: boolean,
      isPyromusical = false,
      startAtSeconds = 0,
      pairedPresetId?: string,
    ) => {
      const bundle = engineRef.current;
      if (!bundle || cuesSnapshot.length === 0) return;
      bundle.audio.unlock();

      if (!isPyromusical) {
        bundle.pyroMusicSync.stop();
      }
      bundle.droneSwarm.clear();

      if (replayStopTimerRef.current) {
        window.clearTimeout(replayStopTimerRef.current);
        replayStopTimerRef.current = 0;
      }

      const state = useGameStore.getState();
      const barges = getVenueBarges(state);
      const lastCueTime = cuesSnapshot.reduce((m, c) => Math.max(m, c.launchTime ?? c.timeSeconds), 0);
      const totalDuration = totalDurationOverride ?? lastCueTime + 6.0;

      const started = state.startShowPlayback(
        totalDuration,
        cuesSnapshot.length,
        presetName,
        acts,
        bypassInventoryCheck,
        isPyromusical,
      );
      if (!started) return;

      lastShowCuesRef.current = cuesSnapshot.slice();
      lastShowDurationRef.current = totalDuration;
      judgeRef.current.reset();
      useGameStore.getState().setLiveHype(judgeRef.current.getHype(), null);

      const bargeLookup: Record<string, { position: [number, number, number]; angleOffset?: number }> = {};
      for (const b of barges) {
        bargeLookup[b.id] = { position: b.position, angleOffset: b.angleOffset };
      }

      if (useGameStore.getState().cameraMode === 'walk') {
        useGameStore.getState().setCameraMode('director');
      }

      let lastProgressUiSync = -1;
      bundle.fireworkEngine.startShow(cuesSnapshot, bargeLookup, totalDuration, {
        onProgress: (elapsed, cuesFired, liveSpectacle) => {
          const storeNow = useGameStore.getState();
          const prevCues = storeNow.showPlayback.cuesFired;
          if (Math.abs(elapsed - lastProgressUiSync) >= 0.12 || cuesFired !== prevCues) {
            lastProgressUiSync = elapsed;
            storeNow.updateShowPlayback({ elapsed, cuesFired, liveSpectacle });
            storeNow.setAudioPlayback({
              isPlaying: !storeNow.showPlayback.isPaused && (bundle.pyroMusicSync.isActive() || isPyromusical),
              currentTime: bundle.pyroMusicSync.isActive() ? bundle.pyroMusicSync.getCurrentTime() : elapsed,
              trackName: presetName ?? storeNow.analyzedTrack?.title ?? null,
              duration: totalDuration,
            });
          }
        },
        onComplete: (firedCues) => {
          bundle.pyroMusicSync.stop();
          const uniqueItems = new Set(firedCues.map((c) => c.itemId)).size;
          const uniqueSalts = new Set(firedCues.map((c) => c.chemicalId)).size;
          const varietyScore = Math.min(100, Math.round(uniqueItems * 12 + uniqueSalts * 8));
          const span = Math.max(10, totalDuration);
          const density = firedCues.length / (span / 60);
          const pacingScore = Math.min(100, Math.round(Math.min(1, density / 28) * 78 + 20));
          const maxCal = firedCues.reduce((m, c) => Math.max(m, FIREWORK_BY_ID[c.itemId]?.caliberInches ?? 4), 4);
          const spectacleScore = Math.min(100, Math.round(48 + maxCal * 3.1 + Math.min(20, firedCues.length * 0.2)));
          const latestStore = useGameStore.getState();
          const choreoLv = latestStore.staff.choreographer.hired ? latestStore.staff.choreographer.level : 0;
          const techLv = latestStore.staff.pyro_tech.hired ? latestStore.staff.pyro_tech.level : 0;
          const judgeScores = judgeRef.current.finalizeReport(
            firedCues.length,
            totalDuration,
            varietyScore,
            pacingScore,
            spectacleScore,
            choreoLv,
            techLv,
          );
          latestStore.setAudioPlayback({ isPlaying: false, currentTime: 0 });
          latestStore.completeShowPlayback(firedCues, judgeScores);
        },
      });

      if (isPyromusical) {
        const clampedStart = Math.max(0, Math.min(totalDuration - 0.5, startAtSeconds));
        if (pairedPresetId) {
          bundle.pyroMusicSync.playPairedPreset(pairedPresetId, clampedStart, 1);
        } else {
          bundle.pyroMusicSync.play(clampedStart, 1);
        }
        useGameStore.getState().setAudioPlayback({
          isPlaying: true,
          currentTime: clampedStart,
          trackName: presetName ?? useGameStore.getState().analyzedTrack?.title ?? null,
          duration: totalDuration,
        });
        if (clampedStart > 0.05) {
          bundle.fireworkEngine.seekShow(clampedStart);
          useGameStore.getState().updateShowPlayback({ elapsed: clampedStart });
        }
      }
    },
    [],
  );

  const handleLaunchShow = useCallback(() => {
    const state = useGameStore.getState();
    const preset = state.activePresetId ? SHOW_PRESET_BY_ID[state.activePresetId] : null;
    const cuesSnapshot = state.cues.slice();
    const acts = state.activeActs.length > 0 ? state.activeActs : preset?.acts ?? [];
    runEngineShow(
      cuesSnapshot,
      preset?.name ?? null,
      acts,
      preset ? preset.durationSeconds : null,
      Boolean(preset),
      false,
      0,
    );
  }, [runEngineShow]);

  const handlePairPresetAudio = useCallback(
    async (
      presetId: string,
      file: File,
      onProgress: (stage: string, pct: number) => void,
    ) => {
      const bundle = engineRef.current;
      if (!bundle) return;
      bundle.audio.unlock();
      const paired = await bundle.pyroMusicSync.analyzeAndPairPresetFile(presetId, file, onProgress);
      setPairedTracks((prev) => ({
        ...prev,
        [presetId]: paired,
      }));
    },
    [],
  );

  const handleClearPairedPreset = useCallback((presetId: string) => {
    engineRef.current?.pyroMusicSync.clearPairedPreset(presetId);
    setPairedTracks((prev) => {
      const next = { ...prev };
      delete next[presetId];
      return next;
    });
  }, []);

  const handlePlayPresetNow = useCallback(
    (presetId: string) => {
      const preset = SHOW_PRESET_BY_ID[presetId];
      if (!preset) return;
      const bundle = engineRef.current;
      const store = useGameStore.getState();
      const generatedCues = store.loadFullShowPreset(presetId, true);
      const updatedBarges = getVenueBarges(useGameStore.getState());
      bundle?.venueBuilder.rebuildBarges(updatedBarges);
      bundle?.controller.setBargeBounds(updatedBarges);
      bundle?.controller.setWideFramingLock(Boolean(preset.wideCameraLock));
      bundle?.controller.setCameraKeyframes(preset.cameraKeyframes ?? null);

      const paired = bundle?.pyroMusicSync.getPairedPresetMeta(presetId);
      if (paired && bundle) {
        if (preset.isFlagship) {
          // Flagship bespoke preset: preserve handcrafted 5-act cues/acts/duration locked to paired MP3 hardware clock
          runEngineShow(
            generatedCues,
            `${preset.name} · ♪ ${paired.fileName}`,
            preset.acts,
            preset.durationSeconds,
            true,
            true,
            0,
            presetId,
          );
          return;
        }
        const { cues, acts } = generatePyromusicalCues(
          paired.track,
          updatedBarges,
          store.pyromusicalStyle,
          undefined,
          store.pyroChoreoDensity,
        );
        runEngineShow(
          cues,
          `${preset.name} · ♪ ${paired.fileName}`,
          acts,
          paired.track.durationSeconds,
          true,
          true,
          0,
          presetId,
        );
        return;
      }

      runEngineShow(generatedCues, preset.name, preset.acts, preset.durationSeconds, true, false, 0);

      if (bundle) {
        void bundle.pyroMusicSync
          .loadPresetBackingTrack(preset)
          .then(() => {
            const latest = useGameStore.getState().showPlayback;
            if (latest.isPlaying && latest.presetName === preset.name && !latest.isPyromusical) {
              const rate = latest.speedMultiplier;
              bundle.pyroMusicSync.playBacking(preset.durationSeconds, latest.elapsed, rate);
              if (latest.isPaused) {
                bundle.pyroMusicSync.pause();
              }
            }
          })
          .catch(() => {
            // Keep fireworks firing smoothly if Web Audio backing synth fails
          });
      }
    },
    [runEngineShow],
  );

  const handleUploadMusicFile = useCallback(
    async (file: File, onProgress: (stage: string, pct: number) => void) => {
      const bundle = engineRef.current;
      if (!bundle) return;
      bundle.audio.unlock();
      const track = await bundle.pyroMusicSync.analyzeUploadedFile(file, onProgress);
      const state = useGameStore.getState();
      const barges = getVenueBarges(state);
      const { cues, acts, seed } = generatePyromusicalCues(
        track,
        barges,
        state.pyromusicalStyle,
        undefined,
        state.pyroChoreoDensity,
      );
      state.setAnalyzedTrackAndCues(track, cues, acts, seed);
    },
    [],
  );

  const handleLoadDemoTrack = useCallback(
    async (demoId: DemoTrackId, onProgress: (stage: string, pct: number) => void) => {
      const bundle = engineRef.current;
      if (!bundle) return;
      bundle.audio.unlock();
      const spec = BUILT_IN_DEMO_TRACKS.find((d) => d.id === demoId) ?? BUILT_IN_DEMO_TRACKS[0];
      const track = await bundle.pyroMusicSync.loadDemoTrack(demoId, onProgress);
      const state = useGameStore.getState();
      state.setPyromusicalStyle(spec.recommendedStyle);
      const barges = getVenueBarges(state);
      const { cues, acts, seed } = generatePyromusicalCues(
        track,
        barges,
        spec.recommendedStyle,
        undefined,
        state.pyroChoreoDensity,
      );
      state.setAnalyzedTrackAndCues(track, cues, acts, seed);
    },
    [],
  );

  const handleRegeneratePyromusical = useCallback(
    (style: PyromusicalStyle, density?: ChoreoDensity) => {
      const state = useGameStore.getState();
      const track = state.analyzedTrack;
      if (!track) return;
      const chosenDensity = density ?? state.pyroChoreoDensity;
      const barges = getVenueBarges(state);
      const { cues, acts, seed } = generatePyromusicalCues(
        track,
        barges,
        style,
        undefined,
        chosenDensity,
      );
      state.setAnalyzedTrackAndCues(track, cues, acts, seed);

      const bundle = engineRef.current;
      if (bundle && state.showPlayback.isPlaying && state.showPlayback.isPyromusical) {
        const resumeAt =
          state.showPlayback.elapsed > track.durationSeconds - 3 ? 0 : state.showPlayback.elapsed;
        runEngineShow(cues, `♪ ${track.title}`, acts, track.durationSeconds, true, true, resumeAt);
      }
    },
    [runEngineShow],
  );

  const handlePlayPyromusical = useCallback(
    (startAtSeconds = 0) => {
      const bundle = engineRef.current;
      const state = useGameStore.getState();
      const track = state.analyzedTrack;
      if (!bundle || !track || !bundle.pyroMusicSync.hasTrackLoaded()) return;

      const cuesSnapshot = state.cues.slice();
      const acts =
        state.activeActs.length > 0
          ? state.activeActs
          : [
              {
                name: `♪ ${track.title} · ${track.bpm} BPM`,
                startSec: 0,
                endSec: Math.ceil(track.durationSeconds),
              },
            ];

      runEngineShow(
        cuesSnapshot,
        `♪ ${track.title}`,
        acts,
        track.durationSeconds,
        true,
        true,
        startAtSeconds,
      );
    },
    [runEngineShow],
  );

  const handleClearPyromusical = useCallback(() => {
    const bundle = engineRef.current;
    bundle?.pyroMusicSync.clearTrack();
    if (useGameStore.getState().showPlayback.isPyromusical) {
      bundle?.fireworkEngine.stopShow();
      useGameStore.getState().stopShowPlayback();
    }
    useGameStore.getState().clearPyromusicalTrack();
  }, []);

  const handleTogglePause = useCallback(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    const storeNow = useGameStore.getState();
    const playback = storeNow.showPlayback;
    const nextPaused = !playback.isPaused;
    bundle.fireworkEngine.setShowPaused(nextPaused);
    if (playback.isPyromusical || bundle.pyroMusicSync.isActive()) {
      if (nextPaused) bundle.pyroMusicSync.pause();
      else bundle.pyroMusicSync.resume();
    }
    storeNow.setShowPaused(nextPaused);
    storeNow.setAudioPlayback({ isPlaying: !nextPaused && bundle.pyroMusicSync.isActive() });
  }, []);

  const handleSetSpeed = useCallback((speed: 1 | 2 | 4) => {
    const bundle = engineRef.current;
    if (!bundle) return;
    bundle.fireworkEngine.setShowSpeed(speed);
    if (useGameStore.getState().showPlayback.isPyromusical || bundle.pyroMusicSync.isActive()) {
      bundle.pyroMusicSync.setPlaybackRate(speed);
    }
    useGameStore.getState().setShowSpeed(speed);
  }, []);

  const handleSeekShow = useCallback((seconds: number) => {
    const bundle = engineRef.current;
    if (!bundle) return;
    const storeNow = useGameStore.getState();
    if (storeNow.showPlayback.isPyromusical || bundle.pyroMusicSync.isActive()) {
      bundle.pyroMusicSync.seek(seconds);
    }
    bundle.fireworkEngine.seekShow(seconds);
    storeNow.updateShowPlayback({ elapsed: seconds });
    storeNow.setAudioPlayback({ currentTime: seconds });
  }, []);

  const handleStopShow = useCallback(() => {
    const bundle = engineRef.current;
    bundle?.pyroMusicSync.stop();
    bundle?.fireworkEngine.stopShow();
    bundle?.droneSwarm.clear();
    bundle?.controller.setWideFramingLock(false);
    bundle?.controller.setCameraKeyframes(null);
    const storeNow = useGameStore.getState();
    storeNow.setAudioPlayback({ isPlaying: false, currentTime: 0 });
    storeNow.stopShowPlayback();
  }, []);

  const handleSaleCompleted = useCallback(() => {
    engineRef.current?.audio.playRegisterChime();
    engineRef.current?.npcManager.triggerCustomerCycle(true);
  }, []);

  const handleCustomerSkipped = useCallback(() => {
    engineRef.current?.npcManager.triggerCustomerCycle(false);
  }, []);

  const handlePlayCraftSfx = useCallback(() => {
    engineRef.current?.audio.playWorkbenchCraftSfx();
  }, []);

  const handleEnterInsideShop = useCallback(() => {
    useGameStore.getState().setActiveModal('none');
    handleSelectCameraPreset('inside_shop');
  }, [handleSelectCameraPreset]);

  const handleExitInsideShop = useCallback(() => {
    handleSelectCameraPreset('promenade');
  }, [handleSelectCameraPreset]);

  const handleCapturePhoto = useCallback(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    const dataUrl = bundle.sceneManager.captureScreenshotPng();
    if (!dataUrl) {
      useGameStore.getState().setStatusMessage('Unable to capture screenshot on this graphics backend.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `pyro-empire-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    useGameStore.getState().setStatusMessage('Saved high-res PNG screenshot!');
  }, []);

  const handleFireLivePad = useCallback((pad: LiveFirePadDef) => {
    const bundle = engineRef.current;
    if (!bundle) return;
    bundle.audio.unlock();

    const state = useGameStore.getState();
    const barges = getVenueBarges(state)
      .slice()
      .sort((a, b) => a.position[0] - b.position[0]);
    if (barges.length === 0) return;

    const item = FIREWORK_BY_ID[pad.itemId] ?? FIREWORK_CATALOG[0];
    if (!item) return;

    // Gentle beat quantization while a pyromusical/show is active so manual hits lock cleanly in rhythm
    let quantizeDelayMs = 0;
    if (state.showPlayback.isPlaying) {
      const bpm = state.analyzedTrack?.bpm ?? 120;
      const halfBeatMs = 30000 / Math.max(70, Math.min(180, bpm));
      const elapsedMs = state.showPlayback.elapsed * 1000;
      const rem = elapsedMs % halfBeatMs;
      quantizeDelayMs = Math.min(240, Math.max(0, halfBeatMs - rem));
    }

    const scheduleShot = (bargeIdx: number, delayMs: number, tiltOverride?: number) => {
      const b = barges[Math.max(0, Math.min(barges.length - 1, bargeIdx))];
      if (!b) return;
      const timerId = window.setTimeout(() => {
        const curBundle = engineRef.current;
        if (!curBundle) return;
        curBundle.fireworkEngine.launchFirework(
          item.id,
          pad.chemicalId,
          new THREE.Vector3(...b.position),
          tiltOverride ?? b.angleOffset,
          undefined,
          b.id,
        );
      }, delayMs);
      livePadTimersRef.current.push(timerId);
    };

    const mid = Math.floor(barges.length / 2);
    switch (pad.pattern) {
      case 'single_center':
        scheduleShot(mid, quantizeDelayMs, 0);
        break;
      case 'sweep_lr':
        barges.forEach((_, idx) => {
          scheduleShot(idx, quantizeDelayMs + idx * 85);
        });
        break;
      case 'mirrored_pair':
        scheduleShot(0, quantizeDelayMs, -0.14);
        if (barges.length > 1) {
          scheduleShot(barges.length - 1, quantizeDelayMs, 0.14);
        }
        break;
      case 'salute_pair':
        scheduleShot(Math.max(0, mid - 1), quantizeDelayMs, -0.05);
        scheduleShot(Math.min(barges.length - 1, mid + (barges.length > 1 ? 1 : 0)), quantizeDelayMs + 65, 0.05);
        break;
      case 'full_curtain':
        barges.forEach((_, idx) => {
          const distFromCenter = Math.abs(idx - mid);
          scheduleShot(idx, quantizeDelayMs + distFromCenter * 55, (idx - mid) * 0.045);
        });
        break;
    }

    if (state.showPlayback.isPlaying) {
      judgeRef.current.recordBurst(
        item,
        pad.chemicalId,
        state.showPlayback.elapsed,
        0,
        liveMusicLowRef.current,
        true,
      );
      state.setLiveHype(judgeRef.current.getHype(), judgeRef.current.getComboLabel());
    }
  }, []);

  const handleReplayBest15 = useCallback(
    (startSec: number, angle: 'water_level' | 'auto_director') => {
      const bundle = engineRef.current;
      const cues = lastShowCuesRef.current;
      if (!bundle || cues.length === 0) return;

      if (replayStopTimerRef.current) {
        window.clearTimeout(replayStopTimerRef.current);
        replayStopTimerRef.current = 0;
      }

      const state = useGameStore.getState();
      state.dismissShowReport();
      state.setCameraMode('director');
      if (angle === 'water_level') {
        state.setAutoDirector(false);
        handleSelectCameraPreset('water_level');
      } else {
        state.setAutoDirector(true);
      }

      const totalDur = Math.max(20, lastShowDurationRef.current || 60);
      const clampedStart = Math.max(0, Math.min(totalDur - 8, startSec));
      const barges = getVenueBarges(state);
      const bargeLookup: Record<string, { position: [number, number, number]; angleOffset?: number }> = {};
      for (const b of barges) {
        bargeLookup[b.id] = { position: b.position, angleOffset: b.angleOffset };
      }

      bundle.audio.unlock();
      bundle.fireworkEngine.startShow(cues.slice(), bargeLookup, totalDur, {
        onProgress: (elapsed, cuesFired, liveSpectacle) => {
          useGameStore.getState().updateShowPlayback({ elapsed, cuesFired, liveSpectacle });
        },
        onComplete: () => {
          useGameStore.getState().stopShowPlayback();
        },
      });
      bundle.fireworkEngine.seekShow(clampedStart);
      state.setStatusMessage(
        `Replaying best 15s from ${Math.floor(clampedStart)}s (${angle === 'water_level' ? 'Water Level' : 'Auto-Director'})`,
      );

      replayStopTimerRef.current = window.setTimeout(() => {
        engineRef.current?.fireworkEngine.stopShow();
        useGameStore.getState().stopShowPlayback();
        replayStopTimerRef.current = 0;
      }, 15500);
    },
    [handleSelectCameraPreset],
  );

  const handleSaveMomentSnapshot = useCallback(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    const state = useGameStore.getState();
    const venue = VENUES[state.activeVenueId];
    const report = state.lastShowReport;
    try {
      const dataUrl = bundle.sceneManager.captureScreenshotPng();
      if (!dataUrl) {
        state.setStatusMessage('Unable to save snapshot on this graphics backend.');
        return;
      }
      const grade = report?.judge?.grade ?? 'A';
      const score = report?.judge?.overall ?? report?.totalScore ?? 80;
      state.addFavoriteSnapshot({
        label: `${venue.name} · ${grade}-Rank (${score})`,
        venueName: venue.name,
        dataUrl,
      });
      state.setStatusMessage('Saved moment snapshot to Trophy Wall!');
    } catch {
      state.setStatusMessage('Snapshot capture unavailable.');
    }
  }, []);

  const handleOpenExportVideo = useCallback(() => {
    setExportError(null);
    setExportModalOpen(true);
  }, []);

  const handleCancelOfflineExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const handleStartOfflineExport = useCallback(async (request: ExportVideoRequest) => {
    const bundle = engineRef.current;
    if (!bundle || exportingRef.current) return;

    const state = useGameStore.getState();
    let cuesToExport = state.cues.slice();
    let activePresetId = state.activePresetId;
    if (cuesToExport.length === 0 && lastShowCuesRef.current.length > 0) {
      cuesToExport = lastShowCuesRef.current.slice();
    }
    if (cuesToExport.length === 0) {
      // Automatically load flagship show if timeline is empty so Export MP4 always works out of the box
      cuesToExport = state.loadFullShowPreset('piliin_mo_ang_pilipinas', true);
      activePresetId = 'piliin_mo_ang_pilipinas';
    }
    const latestState = useGameStore.getState();
    const preset = activePresetId ? SHOW_PRESET_BY_ID[activePresetId] : null;
    const barges = getVenueBarges(latestState);
    const lastCueTime = cuesToExport.reduce((m, c) => Math.max(m, c.beatTime ?? c.launchTime ?? c.timeSeconds), 0);
    const totalShowDuration = preset ? preset.durationSeconds : Math.max(20, lastCueTime + 6);

    // Pause live playback & mute live audio during deterministic offline rendering
    const prevMuted = latestState.muted;
    const prevCleanCapture = latestState.cleanCaptureMode;
    const prevModal = latestState.activeModal;
    bundle.pyroMusicSync.stop();
    bundle.fireworkEngine.stopShow();
    latestState.stopShowPlayback();
    latestState.setActiveModal('none');
    latestState.setCleanCaptureMode(true);
    if (latestState.cameraMode === 'walk') {
      latestState.setCameraMode('director');
    }

    bundle.controller.setBargeBounds(barges);
    bundle.controller.setWideFramingLock(Boolean(preset?.wideCameraLock));
    bundle.controller.setCameraKeyframes(preset?.cameraKeyframes ?? null);
    bundle.audio.setMuted(true);
    bundle.pyroMusicSync.setMuted(true);

    const abortController = new AbortController();
    exportAbortRef.current = abortController;
    exportingRef.current = true;
    setIsExportingVideo(true);
    setExportError(null);
    setLastExportResult(null);

    try {
      const result = await exportShowOffline(
        bundle,
        {
          presetName: preset?.name ?? latestState.analyzedTrack?.title ?? 'PyroEmpire_Show',
          presetId: activePresetId,
          startSec: request.startSec,
          endSec: request.endSec,
          totalShowDuration,
          resolution: request.resolution,
          fps: request.fps,
          quality: request.quality,
          cues: cuesToExport,
          barges,
          windStrength: latestState.windStrength,
          syncOffsetSec: latestState.pyroSyncOffsetMs / 1000,
          musicVolume: latestState.musicVolume,
          sfxVolume: latestState.sfxVolume,
          realisticSfxDelay: latestState.realisticSfxDelay,
          includeAudio: request.includeAudio,
        },
        (prog) => setExportProgress(prog),
        abortController.signal,
      );
      setLastExportResult(result);
      useGameStore.getState().setStatusMessage(`Exported ${result.fileName} cleanly!`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        useGameStore.getState().setStatusMessage('Video export canceled.');
      } else {
        const msg = err instanceof Error ? err.message : 'Video export failed in this browser.';
        setExportError(msg);
      }
    } finally {
      exportingRef.current = false;
      exportAbortRef.current = null;
      setIsExportingVideo(false);
      setExportProgress(null);
      bundle.audio.setMuted(prevMuted);
      bundle.pyroMusicSync.setMuted(prevMuted);
      const stAfter = useGameStore.getState();
      stAfter.setCleanCaptureMode(prevCleanCapture);
      if (prevModal !== 'none') {
        stAfter.setActiveModal(prevModal);
      }
    }
  }, []);

  // Initialize self-contained Three.js WebGPU engine once on mount
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const initialState = useGameStore.getState();
    const initialVenue = VENUES[initialState.activeVenueId];
    const initialBarges = getVenueBarges(initialState);

    const sceneManager = new SceneManager(mount);
    const waterAndSky = new WaterAndSky(initialVenue.palette);
    const venueBuilder = new VenueBuilder();
    const shopWorld = new ShopWorld();
    const npcManager = new NPCManager();
    const ambientLife = new AmbientLife();
    const audio = new AudioEngine();
    const pyroMusicSync = new PyroMusicSync(audio);
    const fireworkEngine = new FireworkEngine(sceneManager, audio);
    const droneSwarm = new DroneSwarmEmitter();
    const controller = new PlayerController(sceneManager.camera, sceneManager.renderer.domElement);

    const syncDroneAnchor = (bargeList: typeof initialBarges) => {
      if (bargeList.length === 0) {
        droneSwarm.setAnchor(0, -118, 154);
        return;
      }
      let sumX = 0;
      let minZ = -70;
      for (const b of bargeList) {
        sumX += b.position[0];
        if (b.position[2] < minZ) minZ = b.position[2];
      }
      // Position drone swarm cleanly behind & above firework bursts so vector icons stay razor-sharp
      droneSwarm.setAnchor(sumX / bargeList.length, minZ - 46, 156);
    };
    syncDroneAnchor(initialBarges);

    fireworkEngine.onBargeFired = (bargeId) => {
      venueBuilder.pulseBargeLed(bargeId);
    };
    fireworkEngine.onDroneCue = (formation, durationSec, snap) => {
      if (snap) {
        droneSwarm.snapFormation(formation, durationSec);
      } else {
        droneSwarm.setFormation(formation, durationSec);
      }
    };
    fireworkEngine.onBurstScored = (item, chem, worldX) => {
      const st = useGameStore.getState();
      if (st.showPlayback.isPlaying) {
        judgeRef.current.recordBurst(
          item,
          chem,
          st.showPlayback.elapsed,
          worldX,
          liveMusicLowRef.current,
          false,
        );
      }
    };
    controller.onManualCameraTakeover = () => {
      if (useGameStore.getState().autoDirector) {
        useGameStore.getState().setAutoDirector(false);
      }
    };

    sceneManager.scene.add(waterAndSky.group);
    sceneManager.scene.add(venueBuilder.group);
    sceneManager.scene.add(shopWorld.group);
    sceneManager.scene.add(npcManager.group);
    sceneManager.scene.add(ambientLife.group);
    sceneManager.scene.add(droneSwarm.group);
    sceneManager.scene.add(fireworkEngine.group);

    sceneManager.applyVenueAtmosphere(
      initialVenue.palette,
      initialState.weatherPreset,
      initialState.nightDepth,
    );
    sceneManager.applyQualityPreset(initialState.graphicsQuality);
    waterAndSky.applyVenuePalette(initialVenue.palette, initialVenue.waterLevel);
    waterAndSky.applyWeatherAndNight(
      initialState.weatherPreset,
      initialState.nightDepth,
      initialState.windStrength,
    );
    waterAndSky.setQualityPreset(initialState.graphicsQuality);
    fireworkEngine.setQualityPreset(initialState.graphicsQuality);
    venueBuilder.buildVenue(initialVenue, initialBarges);
    controller.setBargeBounds(initialBarges);
    venueBuilder.setTrajectoryGuidesVisible(
      initialState.cameraMode === 'director' && !initialState.showPlayback.isPlaying && !initialState.photoMode,
    );
    const visualTier = initialState.gameMode === 'sandbox' ? 6 : initialState.storeTier;
    shopWorld.setStoreTier(visualTier);
    shopWorld.applyUpgrades(initialState.shopUpgrades);
    shopWorld.updateTrophies(initialState.trophies);
    shopWorld.syncDisplayTable(
      initialState.displayTableSlots,
      initialState.inventory,
      initialState.partyCombos,
      initialState.gameMode === 'sandbox',
    );
    controller.setStoreTier(visualTier);
    npcManager.setStoreTier(visualTier);
    npcManager.setInsideShopView(initialState.activeCameraPreset === 'inside_shop');
    npcManager.syncStaff(initialState.staff);
    if (initialState.activeOrder) {
      const ord = initialState.activeOrder;
      const prod = resolveDisplayProduct(ord.requestedItemId, initialState.inventory, initialState.partyCombos);
      npcManager.setActiveOrderBadge(
        prod?.name ?? FIREWORK_BY_ID[ord.requestedItemId]?.name ?? ord.customerName,
        ord.quantity,
        ord.maxUnitBudget * ord.quantity,
        Boolean(ord.isVip),
        ord.patienceSeconds > 0 ? ord.patienceRemaining / ord.patienceSeconds : 1,
      );
    } else {
      npcManager.setActiveOrderBadge(null);
    }
    fireworkEngine.setWindStrength(initialState.windStrength);
    audio.setMuted(initialState.muted);
    audio.setSfxVolume(initialState.sfxVolume);
    audio.setRealisticDelay(initialState.realisticSfxDelay);
    pyroMusicSync.setMuted(initialState.muted);
    pyroMusicSync.setMusicVolume(initialState.musicVolume);
    controller.setMode(initialState.cameraMode);
    controller.setModalOpen(initialState.activeModal !== 'none');

    engineRef.current = {
      sceneManager,
      waterAndSky,
      venueBuilder,
      fireworkEngine,
      droneSwarm,
      shopWorld,
      npcManager,
      ambientLife,
      controller,
      audio,
      pyroMusicSync,
    };

    let disposed = false;
    let contextRecoveryScheduled = false;
    let contextRecoveryTimer = 0;

    sceneManager.onContextLost = (reason: string) => {
      if (disposed || contextRecoveryScheduled) return;
      contextRecoveryScheduled = true;
      const st = useGameStore.getState();
      st.saveGame(true);
      st.saveTimelineDraft();
      st.setStatusMessage(`GPU context interrupted (${reason}) — progress saved, restoring 3D viewport…`);
      contextRecoveryTimer = window.setTimeout(() => {
        if (!disposed) {
          setViewportMountKey((k) => k + 1);
        }
      }, 220);
    };

    const unsubscribeTabResync = audio.onTabVisible(() => {
      if (disposed || !pyroMusicSync.isActive()) return;
      const syncOffsetSec = useGameStore.getState().pyroSyncOffsetMs / 1000;
      fireworkEngine.resyncShowClock(pyroMusicSync.getCurrentTime() + syncOffsetSec);
    });
    let welcomeTimerA = 0;
    let welcomeTimerB = 0;
    let hypeSyncAccum = 0;
    let projectionAccum = 0;
    let diagAccum = 0;
    let diagFrames = 0;
    let elapsedTime = 0;
    const frameTimer = new THREE.Timer();
    const onVisibilityChange = () => {
      if (!document.hidden) {
        frameTimer.update();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const projVec = new THREE.Vector3();

    const resolveRaycastHit = (clientX: number, clientY: number) => {
      const canvas = sceneManager.renderer.domElement;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { slotIndex: null as number | null, isWorkbench: false };
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, sceneManager.camera);
      const hits = raycaster.intersectObjects(shopWorld.getRaycastTargets(), true);
      for (const hit of hits) {
        let cur: THREE.Object3D | null = hit.object;
        while (cur) {
          if (cur.userData?.shopHitKind === 'table_slot' && typeof cur.userData?.slotIndex === 'number') {
            return { slotIndex: cur.userData.slotIndex as number, isWorkbench: false };
          }
          if (typeof cur.userData?.pyroSlotIndex === 'number') {
            return { slotIndex: cur.userData.pyroSlotIndex as number, isWorkbench: false };
          }
          if (cur.userData?.shopHitKind === 'workbench' || cur.userData?.pyroInteract === 'workbench') {
            return { slotIndex: null, isWorkbench: true };
          }
          cur = cur.parent;
        }
      }
      return { slotIndex: null, isWorkbench: false };
    };

    const onCanvasPointerMove = (e: PointerEvent) => {
      const st = useGameStore.getState();
      if (st.activeCameraPreset !== 'inside_shop' || st.activeModal !== 'none' || st.showStartOverlay) {
        if (hoveredSlotRef.current !== null) {
          hoveredSlotRef.current = null;
          setHoveredSlotIndex(null);
          shopWorld.setHoveredSlot(null);
        }
        sceneManager.renderer.domElement.style.cursor = '';
        return;
      }
      const { slotIndex, isWorkbench } = resolveRaycastHit(e.clientX, e.clientY);
      sceneManager.renderer.domElement.style.cursor = slotIndex !== null || isWorkbench ? 'pointer' : '';
      if (slotIndex !== hoveredSlotRef.current) {
        hoveredSlotRef.current = slotIndex;
        setHoveredSlotIndex(slotIndex);
        shopWorld.setHoveredSlot(slotIndex);
      }
    };

    const onCanvasClick = (e: MouseEvent) => {
      const st = useGameStore.getState();
      if (st.showStartOverlay) return;
      if (st.activeModal !== 'none') {
        st.setActiveModal('none');
        return;
      }
      if (st.activeCameraPreset !== 'inside_shop') return;
      const { slotIndex, isWorkbench } = resolveRaycastHit(e.clientX, e.clientY);
      if (isWorkbench) {
        st.setActiveModal('workbench');
        return;
      }
      if (slotIndex !== null) {
        setSelectedSlotIndex((prev) => (prev === slotIndex ? null : slotIndex));
      }
    };

    const canvasDom = sceneManager.renderer.domElement;
    canvasDom.addEventListener('pointermove', onCanvasPointerMove);
    canvasDom.addEventListener('click', onCanvasClick);

    const unlockAudio = () => audio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    void sceneManager.init().then(() => {
      if (disposed) {
        sceneManager.dispose();
        return;
      }

      welcomeTimerA = window.setTimeout(() => {
        const barges = getVenueBarges(useGameStore.getState());
        const b = barges[Math.floor(barges.length / 2)] ?? barges[0];
        if (b) {
          fireworkEngine.launchFirework(
            'jp_peony',
            'sodium',
            new THREE.Vector3(...b.position),
            0,
            undefined,
            b.id,
          );
        }
      }, 1100);

      welcomeTimerB = window.setTimeout(() => {
        const barges = getVenueBarges(useGameStore.getState());
        const b = barges[0];
        if (b) {
          fireworkEngine.launchFirework(
            'jp_kamuro',
            'copper',
            new THREE.Vector3(...b.position),
            -0.06,
            undefined,
            b.id,
          );
        }
      }, 2400);

      sceneManager.setAnimationLoop(() => {
        if (disposed || exportingRef.current) return;
        // Pause expensive 3D GPU rendering while tab is hidden (Web Audio master clock keeps running)
        if (document.hidden) return;
        frameTimer.update();
        const dt = Math.min(frameTimer.getDelta(), 0.05);

        const state = useGameStore.getState();

        if (state.photoMode) {
          controller.update(dt, elapsedTime, 0, fireworkEngine.activeSpectacleEnergy, fireworkEngine.maxActiveAltitude);
          sceneManager.render();
          return;
        }

        elapsedTime += dt;
        const musicEnergy = pyroMusicSync.sampleLiveEnergy(dt);
        liveMusicLowRef.current = musicEnergy.low;
        const masterClockSec = pyroMusicSync.isActive() ? pyroMusicSync.getCurrentTime() : null;

        const choreoLv = state.staff.choreographer.hired ? state.staff.choreographer.level : 0;
        judgeRef.current.update(
          dt,
          state.showPlayback.elapsed,
          musicEnergy.overall,
          state.showPlayback.isPlaying,
          choreoLv,
        );
        if (state.showPlayback.isPlaying) {
          hypeSyncAccum += dt;
          if (hypeSyncAccum >= 0.22) {
            hypeSyncAccum = 0;
            state.setLiveHype(judgeRef.current.getHype(), judgeRef.current.getComboLabel());
          }
        }

        fireworkEngine.update(
          dt,
          elapsedTime,
          masterClockSec,
          musicEnergy.low,
          state.pyroSyncOffsetMs / 1000,
        );
        droneSwarm.update(dt, elapsedTime);
        const isPhFinaleWindow =
          state.showPlayback.isPlaying &&
          state.activePresetId === 'piliin_mo_ang_pilipinas' &&
          state.showPlayback.elapsed >= 198 &&
          state.showPlayback.elapsed <= 265.5;
        sceneManager.setFinaleExposureTrim(isPhFinaleWindow ? 0.90 : 1.0);
        sceneManager.updateLights(dt);
        waterAndSky.update(
          elapsedTime,
          sceneManager.lightPositions,
          sceneManager.lightColors,
          sceneManager.lightIntensities,
        );
        venueBuilder.update(
          elapsedTime,
          dt,
          musicEnergy.low,
          sceneManager.dominantBurstColor,
          sceneManager.dominantBurstIntensity,
        );
        shopWorld.update(elapsedTime);
        npcManager.update(dt, elapsedTime, fireworkEngine.activeSpectacleEnergy, musicEnergy.low);
        ambientLife.update(dt, elapsedTime, state.windStrength, musicEnergy.low);

        const showProgress =
          state.showPlayback.isPlaying && state.showPlayback.totalDuration > 0
            ? state.showPlayback.elapsed / state.showPlayback.totalDuration
            : 0;
        controller.update(
          dt,
          elapsedTime,
          showProgress,
          fireworkEngine.activeSpectacleEnergy,
          fireworkEngine.maxActiveAltitude,
          state.showPlayback.isPlaying ? state.showPlayback.elapsed : null,
        );

        // Proximity interaction check while walking promenade / boutique
        if (state.cameraMode === 'walk' && state.activeModal === 'none') {
          const near = shopWorld.findNearestInteractable(controller.walkPosition);
          const prev = interactTargetRef.current;
          if (near?.kind !== prev?.kind) {
            interactTargetRef.current = near;
            setInteractTarget(near);
          }
        } else if (interactTargetRef.current !== null) {
          interactTargetRef.current = null;
          setInteractTarget(null);
        }

        // Shop simulation runs continuously on a dedicated 250ms interval independent of frame pause/drawers.

        // Project 3D display table slots & workbench into viewport coordinates while Inside Shop (15 Hz)
        if (state.activeCameraPreset === 'inside_shop' && state.activeModal === 'none' && !state.showStartOverlay) {
          projectionAccum += dt;
          if (projectionAccum >= 0.065) {
            projectionAccum = 0;
            const rect = sceneManager.renderer.domElement.getBoundingClientRect();
            const slotPositions = shopWorld.getSlotWorldPositions();
            const nextSlots: ProjectedSlotTag[] = slotPositions.map((worldPos, slotIndex) => {
              projVec.copy(worldPos).project(sceneManager.camera);
              const visible = projVec.z > -1 && projVec.z < 1;
              return {
                slotIndex,
                x: (projVec.x * 0.5 + 0.5) * rect.width,
                y: (-projVec.y * 0.5 + 0.5) * rect.height,
                visible,
              };
            });
            setProjectedSlots(nextSlots);

            const wbPos = shopWorld.getWorkbenchWorldPosition();
            projVec.copy(wbPos).project(sceneManager.camera);
            setProjectedWorkbench({
              x: (projVec.x * 0.5 + 0.5) * rect.width,
              y: (-projVec.y * 0.5 + 0.5) * rect.height,
              visible: projVec.z > -1 && projVec.z < 1,
            });
          }
        }

        sceneManager.render();

        // Low-overhead F3 Diagnostics telemetry (only updates React state ~3x/sec when overlay is open)
        if (state.diagnosticsOpen) {
          diagAccum += dt;
          diagFrames++;
          if (diagAccum >= 0.35) {
            const fps = Math.max(1, Math.round(diagFrames / diagAccum));
            diagAccum = 0;
            diagFrames = 0;
            const feDiag = fireworkEngine.getDiagnostics();
            const audioDriftMs =
              masterClockSec !== null && state.showPlayback.isPlaying
                ? (masterClockSec - state.showPlayback.elapsed) * 1000
                : 0;
            setDiagnostics({
              fps,
              activeSparks: feDiag.activeSparks,
              maxSparks: feDiag.maxSparks,
              activeSmoke: feDiag.activeSmoke,
              maxSmoke: feDiag.maxSmoke,
              activeDrones: droneSwarm.getActiveDroneCount(),
              audioDriftMs,
              backend: sceneManager.getBackendLabel(),
              quality: state.graphicsQuality,
            });
          }
        }
      });
    });

    return () => {
      disposed = true;
      window.clearTimeout(welcomeTimerA);
      window.clearTimeout(welcomeTimerB);
      window.clearTimeout(contextRecoveryTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (replayStopTimerRef.current) {
        window.clearTimeout(replayStopTimerRef.current);
        replayStopTimerRef.current = 0;
      }
      for (const tid of livePadTimersRef.current) {
        window.clearTimeout(tid);
      }
      livePadTimersRef.current = [];
      canvasDom.removeEventListener('pointermove', onCanvasPointerMove);
      canvasDom.removeEventListener('click', onCanvasClick);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      unsubscribeTabResync();

      controller.dispose();
      fireworkEngine.dispose();
      droneSwarm.dispose();
      ambientLife.dispose();
      npcManager.dispose();
      shopWorld.dispose();
      venueBuilder.dispose();
      waterAndSky.dispose();
      sceneManager.dispose();
      pyroMusicSync.dispose();
      audio.dispose();
      engineRef.current = null;
    };
  }, [viewportMountKey]);

  // Venue switching (instant procedural 5km city rebuild + atmosphere swap)
  useEffect(() => {
    if (isFirstVenueEffectRef.current) {
      isFirstVenueEffectRef.current = false;
      return;
    }
    const bundle = engineRef.current;
    if (!bundle) return;
    const state = useGameStore.getState();
    const venue = VENUES[activeVenueId];
    const barges = getVenueBarges(state);
    bundle.sceneManager.applyVenueAtmosphere(venue.palette, weatherPreset, nightDepth);
    bundle.waterAndSky.applyVenuePalette(venue.palette, venue.waterLevel);
    bundle.venueBuilder.buildVenue(venue, barges);
    bundle.controller.setBargeBounds(barges);
    bundle.venueBuilder.setTrajectoryGuidesVisible(
      state.cameraMode === 'director' && !state.showPlayback.isPlaying && !state.photoMode,
    );
  }, [activeVenueId, weatherPreset, nightDepth]);

  // Live Custom Barge, Rig Tier & Game Mode barge sync
  useEffect(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    const state = useGameStore.getState();
    const barges = getVenueBarges({ activeVenueId, customBargesByVenue, gameMode, rigTier });
    bundle.venueBuilder.rebuildBarges(barges);
    bundle.controller.setBargeBounds(barges);
    if (barges.length > 0) {
      let sx = 0;
      let mz = -70;
      for (const b of barges) {
        sx += b.position[0];
        if (b.position[2] < mz) mz = b.position[2];
      }
      bundle.droneSwarm.setAnchor(sx / barges.length, mz - 46, 156);
    }
    bundle.venueBuilder.setTrajectoryGuidesVisible(
      state.cameraMode === 'director' && !state.showPlayback.isPlaying && !state.photoMode,
    );
  }, [activeVenueId, customBargesByVenue, gameMode, rigTier]);

  // Live Graphics Quality preset scaling (DPR, shadows, bloom, particles, smoke, water reflections)
  useEffect(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    bundle.sceneManager.applyQualityPreset(graphicsQuality);
    bundle.fireworkEngine.setQualityPreset(graphicsQuality);
    bundle.waterAndSky.setQualityPreset(graphicsQuality);
  }, [graphicsQuality]);

  // Periodic 20-second autosave + beforeunload flush for crash-safe career & timeline persistence
  useEffect(() => {
    const flushAutosave = () => {
      const st = useGameStore.getState();
      if (st.showStartOverlay) return;
      st.saveGame(true);
      if (st.cues.length > 0 && st.activeModal === 'sequencer') {
        st.saveTimelineDraft();
      }
    };
    const intervalId = window.setInterval(flushAutosave, 20000);
    const onBeforeUnload = () => {
      const st = useGameStore.getState();
      if (st.showStartOverlay) return;
      st.saveGame(true);
      if (st.cues.length > 0) {
        st.saveTimelineDraft();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  // Visible 6-tier 3D storefront upgrades, interior upgrades, 3D Display Table, Trophy Wall & hired staff sync
  useEffect(() => {
    const visualTier = gameMode === 'sandbox' ? 6 : storeTier;
    engineRef.current?.shopWorld.setStoreTier(visualTier);
    engineRef.current?.controller.setStoreTier(visualTier);
    engineRef.current?.npcManager.setStoreTier(visualTier);
  }, [storeTier, gameMode]);

  useEffect(() => {
    engineRef.current?.shopWorld.syncDisplayTable(
      displayTableSlots,
      inventory,
      partyCombos,
      gameMode === 'sandbox',
    );
  }, [displayTableSlots, inventory, partyCombos, gameMode]);

  useEffect(() => {
    engineRef.current?.npcManager.setInsideShopView(activeCameraPreset === 'inside_shop');
    if (activeCameraPreset !== 'inside_shop') {
      setSelectedSlotIndex(null);
      setHoveredSlotIndex(null);
      hoveredSlotRef.current = null;
      engineRef.current?.shopWorld.setHoveredSlot(null);
    }
  }, [activeCameraPreset]);

  useEffect(() => {
    engineRef.current?.shopWorld.applyUpgrades(shopUpgrades);
  }, [shopUpgrades]);

  useEffect(() => {
    engineRef.current?.shopWorld.updateTrophies(trophies);
  }, [trophies]);

  // Persistent 250ms deterministic shop, customer & staff simulation tick (independent of drawers/photoMode)
  useEffect(() => {
    const id = window.setInterval(() => {
      const state = useGameStore.getState();
      if (state.showStartOverlay) return;
      const res = state.tickBusinessSimulation(0.25);
      if (res.autoSold) {
        engineRef.current?.audio.playRegisterChime();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    bundle.npcManager.syncStaff(staff);
    bundle.fireworkEngine.setRiggerLevel(staff.pyro_tech.hired ? staff.pyro_tech.level : 0);
  }, [staff]);

  useEffect(() => {
    engineRef.current?.npcManager.syncShopSimulation(shopSim);
  }, [shopSim]);

  useEffect(() => {
    const npc = engineRef.current?.npcManager;
    if (!npc) return;
    if (activeOrder && shopSim.customerState === 'WAITING_AT_COUNTER') {
      const prod = resolveDisplayProduct(activeOrder.requestedItemId, inventory, partyCombos);
      npc.setActiveOrderBadge(
        prod?.name ?? FIREWORK_BY_ID[activeOrder.requestedItemId]?.name ?? activeOrder.customerName,
        activeOrder.quantity,
        activeOrder.maxUnitBudget * activeOrder.quantity,
        Boolean(activeOrder.isVip),
        activeOrder.patienceSeconds > 0 ? activeOrder.patienceRemaining / activeOrder.patienceSeconds : 1,
      );
    } else {
      npc.setActiveOrderBadge(null);
    }
  }, [activeOrder, shopSim.customerState, inventory, partyCombos]);

  // Trajectory preview guides shown only in Director setup mode
  useEffect(() => {
    engineRef.current?.venueBuilder.setTrajectoryGuidesVisible(
      cameraMode === 'director' && !isShowPlaying && !photoMode,
    );
  }, [cameraMode, isShowPlaying, photoMode]);

  // Live Weather, Night Depth & Wind sync
  useEffect(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    const venue = VENUES[activeVenueId];
    bundle.sceneManager.applyVenueAtmosphere(venue.palette, weatherPreset, nightDepth);
    bundle.waterAndSky.applyWeatherAndNight(weatherPreset, nightDepth, windStrength);
    bundle.fireworkEngine.setWindStrength(windStrength);
  }, [activeVenueId, weatherPreset, nightDepth, windStrength]);

  // Independent Audio Volumes & Mute
  useEffect(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    bundle.audio.setMuted(muted);
    bundle.audio.setSfxVolume(sfxVolume);
    bundle.audio.setRealisticDelay(realisticSfxDelay);
    bundle.pyroMusicSync.setMuted(muted);
    bundle.pyroMusicSync.setMusicVolume(musicVolume);
  }, [muted, musicVolume, sfxVolume, realisticSfxDelay]);

  // Camera Mode, Modal lock & Auto-Director sync
  useEffect(() => {
    engineRef.current?.controller.setMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    engineRef.current?.controller.setModalOpen(activeModal !== 'none');
  }, [activeModal]);

  useEffect(() => {
    engineRef.current?.controller.setAutoDirector(autoDirector);
  }, [autoDirector]);

  // Photo Mode freeze toggle (only runs when photoMode boolean itself changes — never on slider drags)
  useEffect(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    bundle.controller.setPhotoMode(photoMode);
    const playback = useGameStore.getState().showPlayback;
    if (playback.isPlaying && (playback.isPyromusical || bundle.pyroMusicSync.isActive())) {
      if (photoMode && !playback.isPaused) {
        bundle.pyroMusicSync.pause();
      } else if (!photoMode && !playback.isPaused) {
        bundle.pyroMusicSync.resume();
      }
    }
  }, [photoMode]);

  // Live Photo Mode Exposure, Bloom & Shutter Trail Length sliders (zero impact on audio)
  useEffect(() => {
    const bundle = engineRef.current;
    if (!bundle) return;
    if (!photoMode) {
      bundle.sceneManager.setAutoIrisEnabled(true);
      bundle.sceneManager.setExposure(1.08);
      bundle.sceneManager.setBloomIntensity(0.42);
      bundle.fireworkEngine.setShutterTrailLength(1.0);
    } else {
      bundle.sceneManager.setAutoIrisEnabled(false);
      bundle.sceneManager.setExposure(photoSettings.exposure);
      bundle.sceneManager.setBloomIntensity(photoSettings.bloomIntensity);
      bundle.fireworkEngine.setShutterTrailLength(photoSettings.shutterTrail);
    }
  }, [photoMode, photoSettings]);

  // Global Keyboard Shortcuts (E, Tab, F, H, P, 1-5, Space, Esc)
  useEffect(() => {
    const PRESET_KEY_MAP: Record<string, CameraPresetId> = {
      Digit1: 'promenade',
      Digit2: 'water_level',
      Digit3: 'aerial',
      Digit4: 'barge_closeup',
      Digit5: 'inside_shop',
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      const state = useGameStore.getState();

      if (e.code === 'F3') {
        e.preventDefault();
        state.setDiagnosticsOpen(!state.diagnosticsOpen);
        return;
      }

      if (e.code === 'Escape') {
        if (state.cleanCaptureMode) {
          state.setCleanCaptureMode(false);
          return;
        }
        if (state.photoMode) {
          state.setPhotoMode(false);
          return;
        }
        if (state.activeModal !== 'none') {
          state.setActiveModal('none');
          return;
        }
        if (state.cameraMode === 'watch') {
          state.setCameraMode('director');
        }
        return;
      }

      if (state.showStartOverlay) return;

      if (e.code === 'KeyE' && state.cameraMode === 'walk' && state.activeModal === 'none') {
        if (interactTargetRef.current) {
          e.preventDefault();
          handleInteract();
        }
        return;
      }

      if (e.code === 'KeyP' && state.activeModal === 'none') {
        e.preventDefault();
        state.setPhotoMode(!state.photoMode);
        return;
      }

      if (e.code.startsWith('Digit') && state.activeModal === 'none') {
        const num = Number(e.code.slice(5));
        if (state.liveDeckOpen && num >= 1 && num <= 8) {
          const pad = LIVE_FIRE_PADS[num - 1];
          if (pad) {
            e.preventDefault();
            state.setArmedLivePadIdx(num - 1);
            handleFireLivePad(pad);
            return;
          }
        }
        const preset = PRESET_KEY_MAP[e.code];
        if (preset) {
          e.preventDefault();
          handleSelectCameraPreset(preset);
          return;
        }
      }

      if (e.code === 'Tab') {
        e.preventDefault();
        if (state.activeModal !== 'none') state.setActiveModal('none');
        state.setCameraMode(state.cameraMode === 'director' ? 'walk' : 'director');
        return;
      }

      if (e.code === 'KeyF' && state.activeModal === 'none') {
        e.preventDefault();
        state.setCameraMode(state.cameraMode === 'freefly' ? 'director' : 'freefly');
        return;
      }

      if (e.code === 'KeyH' && state.activeModal === 'none') {
        e.preventDefault();
        state.setCleanCaptureMode(!state.cleanCaptureMode);
        return;
      }

      if (e.code === 'Space' && state.activeModal === 'none' && state.cameraMode !== 'freefly') {
        if (state.liveDeckOpen) {
          const pad = LIVE_FIRE_PADS[state.armedLivePadIdx] ?? LIVE_FIRE_PADS[0];
          if (pad) {
            e.preventDefault();
            handleFireLivePad(pad);
            return;
          }
        }
        if (state.showPlayback.isPlaying) {
          e.preventDefault();
          handleTogglePause();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFireLivePad, handleInteract, handleSelectCameraPreset, handleTogglePause]);

  const isDrawerOpen = activeModal !== 'none';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#040712]">
      {/* Dedicated Three.js WebGPU viewport container guarded by ErrorBoundary + GPU recovery */}
      <ErrorBoundary
        name="3D Viewport"
        onReset={() => setViewportMountKey((k) => k + 1)}
      >
        <div key={viewportMountKey} ref={mountRef} className="h-full w-full" />
      </ErrorBoundary>

      {/* Dark Cinematic Frosted Glass HUD Overlay */}
      <HUD
        interactTarget={interactTarget}
        diagnostics={diagnostics}
        onInteract={handleInteract}
        onQuickTestFire={handleQuickTestFire}
        onInstantVolley={handleInstantVolley}
        onTogglePause={handleTogglePause}
        onSetSpeed={handleSetSpeed}
        onSeekShow={handleSeekShow}
        onStopShow={handleStopShow}
        onSelectCameraPreset={handleSelectCameraPreset}
        onCapturePhoto={handleCapturePhoto}
        onFireLivePad={handleFireLivePad}
        onReplayBest15={handleReplayBest15}
        onSaveMomentSnapshot={handleSaveMomentSnapshot}
        onOpenExportVideo={handleOpenExportVideo}
      />

      {/* Shared viewport safe zone clamping floating 3D labels, popovers & dialogue bubbles left of any open drawer */}
      {!cleanCaptureMode && (
        <div
          className="pointer-events-none fixed top-0 left-0 bottom-0 z-20 overflow-hidden transition-all duration-200"
          style={{ right: isDrawerOpen ? 'var(--pyro-safe-right)' : '0px' }}
        >
          {/* Physical 3D Storefront Counter & Display Table Overlay (Inside Shop view) */}
          <StoreCounterOverlay
            projectedSlots={projectedSlots}
            projectedWorkbench={projectedWorkbench}
            hoveredSlotIndex={hoveredSlotIndex}
            selectedSlotIndex={selectedSlotIndex}
            onSelectSlot={setSelectedSlotIndex}
            onSaleCompleted={handleSaleCompleted}
            onCustomerSkipped={handleCustomerSkipped}
            onExitInsideShop={handleExitInsideShop}
          />
        </div>
      )}

      {/* Interactive Modals */}
      {!cleanCaptureMode && (
        <>
          <ShopPanel onEnterInsideShop={handleEnterInsideShop} />
          <WorkbenchModal onPlayCraftSfx={handlePlayCraftSfx} />
          <CatalogModal onTestFire={handleTestFire} />
          <InventoryModal />
          <ErrorBoundary name="Timeline Sequencer">
            <ShowSequencer
              onLaunchShow={handleLaunchShow}
              onPlayPresetNow={handlePlayPresetNow}
              pairedTracks={pairedTracks}
              onPairPresetAudio={handlePairPresetAudio}
              onClearPairedPreset={handleClearPairedPreset}
              onUploadMusicFile={handleUploadMusicFile}
              onLoadDemoTrack={handleLoadDemoTrack}
              onRegeneratePyromusical={handleRegeneratePyromusical}
              onPlayPyromusical={handlePlayPyromusical}
              onTogglePause={handleTogglePause}
              onStopShow={handleStopShow}
              onSeekShow={handleSeekShow}
              onClearPyromusical={handleClearPyromusical}
              onTestFire={handleTestFire}
              onOpenExportVideo={handleOpenExportVideo}
            />
          </ErrorBoundary>
          <VenueSelectModal />
          <CompetitionModal onTestFireCustom={handleTestFire} />
        </>
      )}

      {/* Offline Performance Video Exporter Modal & Live Floating Render Progress */}
      <ExportVideoModal
        open={exportModalOpen}
        isExporting={isExportingVideo}
        progress={exportProgress}
        lastResult={lastExportResult}
        errorMessage={exportError}
        showTitle={
          (useGameStore.getState().activePresetId &&
            SHOW_PRESET_BY_ID[useGameStore.getState().activePresetId!]?.name) ||
          useGameStore.getState().analyzedTrack?.title ||
          'Piliin Mo Ang Pilipinas — Kasaysayan at Liwanag'
        }
        showDurationSec={
          (useGameStore.getState().activePresetId &&
            SHOW_PRESET_BY_ID[useGameStore.getState().activePresetId!]?.durationSeconds) ||
          Math.max(
            30,
            useGameStore.getState().cues.reduce((m, c) => Math.max(m, c.beatTime ?? c.launchTime ?? c.timeSeconds), 0) + 6,
          )
        }
        cueCount={
          useGameStore.getState().cues.length ||
          lastShowCuesRef.current.length ||
          200
        }
        audioTrackLabel={
          engineRef.current?.pyroMusicSync.getExportAudioBuffer(useGameStore.getState().activePresetId).label ?? null
        }
        onClose={() => setExportModalOpen(false)}
        onStartExport={handleStartOfflineExport}
        onCancelExport={handleCancelOfflineExport}
      />
    </div>
  );
}
