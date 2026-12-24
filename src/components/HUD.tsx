import React, { useEffect, useState } from 'react';
import {
  Aperture,
  Award,
  Camera,
  CloudFog,
  CloudSun,
  Coins,
  Compass,
  Download,
  Eye,
  FastForward,
  Flame,
  Footprints,
  Globe2,
  Infinity as InfinityIcon,
  Layers,
  Moon,
  Music,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  Square,
  Star,
  Store,
  Target,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  computeNextMilestone,
  getReputationTitle,
  getStoreTierSpec,
} from '../data/careerProgression';
import { CALENDAR_EVENTS } from '../data/storeLife';
import { VENUES } from '../data/venues';
import { LiveFirePadDef } from '../engine/ShowJudge';
import { useGameStore } from '../state/useGameStore';
import {
  CameraPresetId,
  GraphicsQuality,
  InteractionTarget,
  JudgeGrade,
  NextGoalMilestone,
  WeatherPreset,
} from '../types/pyro';
import { LiveFireDeck } from './LiveFireDeck';

export interface DiagnosticsSnapshot {
  fps: number;
  activeSparks: number;
  maxSparks: number;
  activeSmoke: number;
  maxSmoke: number;
  activeDrones: number;
  audioDriftMs: number;
  backend: 'WebGPU' | 'WebGL 2';
  quality: GraphicsQuality;
}

interface HUDProps {
  interactTarget: InteractionTarget | null;
  diagnostics?: DiagnosticsSnapshot | null;
  onInteract: () => void;
  onQuickTestFire: () => void;
  onInstantVolley: () => void;
  onTogglePause: () => void;
  onSetSpeed: (speed: 1 | 2 | 4) => void;
  onSeekShow: (seconds: number) => void;
  onStopShow: () => void;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  onCapturePhoto: () => void;
  onFireLivePad: (pad: LiveFirePadDef) => void;
  onReplayBest15: (startSec: number, angle: 'water_level' | 'auto_director') => void;
  onSaveMomentSnapshot: () => void;
  onOpenExportVideo: () => void;
}

const CAMERA_PRESET_BUTTONS: Array<{ id: CameraPresetId; keyNum: string; label: string }> = [
  { id: 'promenade', keyNum: '1', label: 'Promenade' },
  { id: 'water_level', keyNum: '2', label: 'Water Level' },
  { id: 'aerial', keyNum: '3', label: 'Aerial' },
  { id: 'barge_closeup', keyNum: '4', label: 'Barges' },
  { id: 'inside_shop', keyNum: '5', label: 'Inside Shop' },
];

const WEATHER_LABELS: Record<WeatherPreset, string> = {
  clear: 'Clear Night',
  humid_haze: 'Harbor Haze',
  light_wind: 'Sea Breeze',
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

const GRADE_BADGE_STYLE: Record<JudgeGrade, string> = {
  S: 'border-[#FCD34D] bg-[#F5A623]/25 text-[#FCD34D]',
  A: 'border-[#22D3EE] bg-[#22D3EE]/20 text-[#67E8F9]',
  B: 'border-[#34D399] bg-[#34D399]/18 text-[#6EE7B7]',
  C: 'border-white/25 bg-white/10 text-[#CBD5E1]',
};

export const HUD: React.FC<HUDProps> = ({
  interactTarget,
  diagnostics,
  onInteract,
  onQuickTestFire,
  onInstantVolley,
  onTogglePause,
  onSetSpeed,
  onSeekShow,
  onStopShow,
  onSelectCameraPreset,
  onCapturePhoto,
  onFireLivePad,
  onReplayBest15,
  onSaveMomentSnapshot,
  onOpenExportVideo,
}) => {
  const gameMode = useGameStore((s) => s.gameMode);
  const showStartOverlay = useGameStore((s) => s.showStartOverlay);
  const cash = useGameStore((s) => s.cash);
  const reputation = useGameStore((s) => s.reputation);
  const storeTier = useGameStore((s) => s.storeTier);
  const caliberTier = useGameStore((s) => s.caliberTier);
  const rigTier = useGameStore((s) => s.rigTier);
  const staff = useGameStore((s) => s.staff);
  const unlockedVenues = useGameStore((s) => s.unlockedVenues);
  const aRankWins = useGameStore((s) => s.aRankWins);
  const activeVenueId = useGameStore((s) => s.activeVenueId);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const activeModal = useGameStore((s) => s.activeModal);
  const muted = useGameStore((s) => s.muted);
  const weatherPreset = useGameStore((s) => s.weatherPreset);
  const nightDepth = useGameStore((s) => s.nightDepth);
  const windStrength = useGameStore((s) => s.windStrength);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const realisticSfxDelay = useGameStore((s) => s.realisticSfxDelay);
  const showPlayback = useGameStore((s) => s.showPlayback);
  const lastShowReport = useGameStore((s) => s.lastShowReport);
  const statusMessage = useGameStore((s) => s.statusMessage);
  const autoDirector = useGameStore((s) => s.autoDirector);
  const activeCameraPreset = useGameStore((s) => s.activeCameraPreset);
  const photoMode = useGameStore((s) => s.photoMode);
  const photoSettings = useGameStore((s) => s.photoSettings);
  const crowdHype = useGameStore((s) => s.crowdHype);
  const hypeComboLabel = useGameStore((s) => s.hypeComboLabel);
  const analyzedTrack = useGameStore((s) => s.analyzedTrack);
  const calendarDay = useGameStore((s) => s.calendarDay);
  const shopSim = useGameStore((s) => s.shopSim);
  const liveDeckOpen = useGameStore((s) => s.liveDeckOpen);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const droneLicenseUnlocked = useGameStore((s) => s.droneLicenseUnlocked);
  const diagnosticsOpen = useGameStore((s) => s.diagnosticsOpen);
  const cleanCaptureMode = useGameStore((s) => s.cleanCaptureMode);
  const recoverableDraft = useGameStore((s) => s.recoverableDraft);

  const enterGameMode = useGameStore((s) => s.enterGameMode);
  const toggleGameMode = useGameStore((s) => s.toggleGameMode);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const setCameraMode = useGameStore((s) => s.setCameraMode);
  const setAutoDirector = useGameStore((s) => s.setAutoDirector);
  const setPhotoMode = useGameStore((s) => s.setPhotoMode);
  const setPhotoSettings = useGameStore((s) => s.setPhotoSettings);
  const setLiveDeckOpen = useGameStore((s) => s.setLiveDeckOpen);
  const setGraphicsQuality = useGameStore((s) => s.setGraphicsQuality);
  const setDiagnosticsOpen = useGameStore((s) => s.setDiagnosticsOpen);
  const setCleanCaptureMode = useGameStore((s) => s.setCleanCaptureMode);
  const restoreTimelineDraft = useGameStore((s) => s.restoreTimelineDraft);
  const dismissTimelineDraft = useGameStore((s) => s.dismissTimelineDraft);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const setWeatherPreset = useGameStore((s) => s.setWeatherPreset);
  const setNightDepth = useGameStore((s) => s.setNightDepth);
  const setWindStrength = useGameStore((s) => s.setWindStrength);
  const setMusicVolume = useGameStore((s) => s.setMusicVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const setRealisticSfxDelay = useGameStore((s) => s.setRealisticSfxDelay);
  const setStatusMessage = useGameStore((s) => s.setStatusMessage);
  const setUiRouteHint = useGameStore((s) => s.setUiRouteHint);
  const dismissShowReport = useGameStore((s) => s.dismissShowReport);
  const saveGame = useGameStore((s) => s.saveGame);
  const resetGame = useGameStore((s) => s.resetGame);

  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleJumpToMilestone = (milestone: NextGoalMilestone) => {
    setSettingsOpen(false);
    setUiRouteHint({
      shopTab: milestone.targetShopTab,
      highlightVenueId: milestone.targetVenueId,
      catalogFilter: milestone.targetCatalogFilter,
      presetId: milestone.targetPresetId,
    });
    if (milestone.targetCameraPreset) {
      onSelectCameraPreset(milestone.targetCameraPreset);
    }
    setActiveModal(milestone.targetModal);
  };

  const handleClickStatusToast = (msg: string) => {
    const lower = msg.toLowerCase();
    setSettingsOpen(false);
    if (lower.includes('cashier') || lower.includes('staff') || lower.includes('restocker') || lower.includes('auto-pilot') || lower.includes('hired') || lower.includes('promoted')) {
      setUiRouteHint({ shopTab: 'staff' });
      onSelectCameraPreset('inside_shop');
      setActiveModal('shop');
    } else if (lower.includes('wholesale') || lower.includes('freight') || lower.includes('shipment') || lower.includes('flash deal')) {
      setUiRouteHint({ shopTab: 'wholesale' });
      onSelectCameraPreset('inside_shop');
      setActiveModal('shop');
    } else if (lower.includes('storefront') || lower.includes('tier') || lower.includes('license') || lower.includes('rig') || lower.includes('installed')) {
      setUiRouteHint({ shopTab: 'upgrades' });
      onSelectCameraPreset('inside_shop');
      setActiveModal('shop');
    } else if (lower.includes('workbench') || lower.includes('craft') || lower.includes('combo')) {
      onSelectCameraPreset('inside_shop');
      setActiveModal('workbench');
    } else if (lower.includes('venue') || lower.includes('harbour') || lower.includes('harbor') || lower.includes('bay') || lower.includes('port') || lower.includes('tokyo') || lower.includes('dubai') || lower.includes('sydney') || lower.includes('montreal')) {
      onSelectCameraPreset('promenade');
      setActiveModal('venues');
    } else if (lower.includes('catalog') || lower.includes('shell')) {
      setActiveModal('catalog');
    } else if (lower.includes('show') || lower.includes('preset') || lower.includes('pyromusical') || lower.includes('track') || lower.includes('audio')) {
      onSelectCameraPreset('promenade');
      setActiveModal('sequencer');
    } else {
      onSelectCameraPreset('inside_shop');
      setActiveModal('shop');
    }
    setStatusMessage(null);
  };

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(null), 4200);
    return () => window.clearTimeout(t);
  }, [statusMessage, setStatusMessage]);

  const showsCompleted = useGameStore((s) => s.showsCompleted);
  const venue = VENUES[activeVenueId];
  const isSandbox = gameMode === 'sandbox';
  const repTitle = getReputationTitle(reputation);
  const storeSpec = getStoreTierSpec(storeTier);
  const calSpec = CALENDAR_EVENTS[calendarDay.eventKind];
  const shiftPct = Math.round(
    (calendarDay.shiftElapsedSec / Math.max(1, calendarDay.shiftDurationSec)) * 100,
  );
  const shiftLabel = shiftPct < 35 ? 'Evening' : shiftPct < 75 ? 'Prime' : 'Late';

  const nextMilestone = computeNextMilestone({
    gameMode,
    cash,
    reputation,
    storeTier,
    caliberTier,
    rigTier,
    staff,
    unlockedVenues,
    showsCompleted,
    aRankWins,
    droneLicenseUnlocked,
  });

  const isDrawerOpen = activeModal !== 'none';
  const isShopGroupOpen = activeModal === 'shop' || activeModal === 'inventory' || activeModal === 'workbench';
  const isShowsGroupOpen = activeModal === 'sequencer' || activeModal === 'tournaments';
  const showTransportVisible = showPlayback.isPlaying || Boolean(analyzedTrack);

  // Start Overlay (Clean Career vs Sandbox Selector)
  if (showStartOverlay) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md">
        <div className="pyro-glass-modal w-full max-w-2xl rounded-3xl p-8 text-[#F4F6FA] shadow-2xl">
          <div className="text-center">
            <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-[#F5A623]/40 bg-[#F5A623]/12 px-3.5 py-1 text-[11px] font-bold tracking-widest text-[#FFB84D] uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              3D Pyromusical Simulator &amp; Storefront Tycoon
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#F4F6FA]">PYRO EMPIRE</h1>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[#9AA5B8]">
              Run your waterfront firework shop, hire staff, craft combos, and launch beat-synced pyromusicals over 5 world harbors.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => enterGameMode('tycoon')}
              className="group flex flex-col items-start rounded-2xl border border-[#F5A623]/45 bg-[#F5A623]/[0.08] p-5 text-left transition-all hover:border-[#FFB84D] hover:bg-[#F5A623]/15 cursor-pointer"
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5A623] text-[#0A0E18]">
                  <Coins className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-bold text-[#FFB84D]">CAREER</span>
              </div>
              <h2 className="mt-3 text-base font-bold text-[#F4F6FA]">Tycoon Career</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                Start at Tier 1 with $300 &amp; a local pier rack. Serve walk-in buyers, hire crew, unlock 24" shells, and tour 5 global harbors.
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#FFB84D]">
                Start Tycoon Career →
              </span>
            </button>

            <button
              type="button"
              onClick={() => enterGameMode('sandbox')}
              className="group flex flex-col items-start rounded-2xl border border-white/15 bg-white/[0.04] p-5 text-left transition-all hover:border-[#22D3EE]/70 hover:bg-[#22D3EE]/10 cursor-pointer"
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#22D3EE]/20 text-[#67E8F9]">
                  <InfinityIcon className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-bold text-[#67E8F9]">FREE PLAY</span>
              </div>
              <h2 className="mt-3 text-base font-bold text-[#F4F6FA]">Sandbox Studio</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                Unlimited budget, all 1,000+ fireworks, 29 full-length presets, 14 custom barges, and instant access to all 5 cities.
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#67E8F9]">
                Launch Sandbox →
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Clean Capture Mode (H key — zero HUD chrome for clean OBS/screen recording)
  if (cleanCaptureMode) {
    return null;
  }

  // Watch Mode (Clean Minimal Cinema View)
  if (cameraMode === 'watch' && !photoMode) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setCameraMode('director')}
            className="pyro-glass pointer-events-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#F4F6FA] hover:bg-white/15 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 text-[#F5A623]" />
            <span>Exit Watch Mode (H)</span>
          </button>
        </div>
      </div>
    );
  }

  // Photo Mode (Compact Bottom Studio Bar)
  if (photoMode) {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4">
        <div className="flex items-center justify-between">
          <div className="pyro-glass pointer-events-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#F4F6FA]">
            <Aperture className="h-3.5 w-3.5 text-[#F5A623]" />
            <span>Photo Mode · Drag to Orbit · P/Esc to Exit</span>
          </div>
          <button
            type="button"
            onClick={() => setPhotoMode(false)}
            className="pyro-glass pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#F4F6FA] hover:bg-white/15 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Exit</span>
          </button>
        </div>

        <div className="flex justify-center">
          <div className="pyro-glass-modal pointer-events-auto flex flex-wrap items-center gap-4 rounded-2xl px-5 py-3 shadow-2xl">
            <label className="flex flex-col gap-1 text-[11px] text-[#9AA5B8]">
              <span>Exposure ({photoSettings.exposure.toFixed(2)})</span>
              <input
                type="range"
                min={0.6}
                max={2.0}
                step={0.05}
                value={photoSettings.exposure}
                onChange={(e) => setPhotoSettings({ exposure: Number(e.target.value) })}
                className="w-24 accent-[#F5A623]"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-[#9AA5B8]">
              <span>Bloom ({photoSettings.bloomIntensity.toFixed(2)})</span>
              <input
                type="range"
                min={0.1}
                max={1.4}
                step={0.05}
                value={photoSettings.bloomIntensity}
                onChange={(e) => setPhotoSettings({ bloomIntensity: Number(e.target.value) })}
                className="w-24 accent-[#F5A623]"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-[#9AA5B8]">
              <span>Trails ({photoSettings.shutterTrail.toFixed(1)}×)</span>
              <input
                type="range"
                min={0.5}
                max={4.5}
                step={0.2}
                value={photoSettings.shutterTrail}
                onChange={(e) => setPhotoSettings({ shutterTrail: Number(e.target.value) })}
                className="w-24 accent-[#F5A623]"
              />
            </label>
            <button
              type="button"
              onClick={onCapturePhoto}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5A623] px-3.5 py-2 text-xs font-bold text-[#0A0E18] hover:bg-[#FFB84D] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save PNG</span>
            </button>
            <button
              type="button"
              onClick={onSaveMomentSnapshot}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#22D3EE]/40 bg-[#22D3EE]/15 px-3.5 py-2 text-xs font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/25 cursor-pointer"
            >
              <Award className="h-3.5 w-3.5" />
              <span>Trophy Wall</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* ================================================================= */}
      {/* 1. TOP UTILITY BAR (Slim, Fixed 48px, Single Row, Zero Overlap)    */}
      {/* ================================================================= */}
      <header
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto relative z-40 flex h-12 w-full items-center justify-between gap-3 border-b border-white/10 bg-[#0A0F1A]/82 px-3.5 backdrop-blur-xl"
      >
        {/* LEFT: Cash · Tier & Stars · Compact Next Goal Chip */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-1.5">
            {isSandbox ? (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#67E8F9]">
                <InfinityIcon className="h-3.5 w-3.5" />
                <span>Sandbox</span>
              </span>
            ) : (
              <span className="font-mono-num text-sm font-bold text-[#34D399]">
                ${cash.toLocaleString()}
              </span>
            )}
          </div>

          <span className="h-3.5 w-px bg-white/12" />

          <div
            className="flex items-center gap-1.5 text-xs"
            title={`${storeSpec.name} · ${repTitle.title}`}
          >
            <span className="font-semibold text-[#F4F6FA]">T{storeTier}</span>
            <span className="inline-flex items-center gap-0.5 font-mono-num font-bold text-[#F5A623]">
              <Star className="h-3 w-3 fill-[#F5A623] text-[#F5A623]" />
              {reputation.toFixed(1)}
            </span>
          </div>

          {!isSandbox && nextMilestone && (
            <>
              <span className="hidden h-3.5 w-px bg-white/12 lg:inline-block" />
              <button
                type="button"
                onClick={() => handleJumpToMilestone(nextMilestone)}
                className={`hidden max-w-[245px] items-center gap-1.5 truncate rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors lg:inline-flex cursor-pointer ${
                  nextMilestone.ready
                    ? 'border-[#34D399]/45 bg-[#34D399]/14 text-[#6EE7B7] hover:bg-[#34D399]/24'
                    : 'border-[#F5A623]/25 bg-[#F5A623]/10 text-[#FCD34D] hover:bg-[#F5A623]/20'
                }`}
                title={`${nextMilestone.subtitle} · ${nextMilestone.progressLabel} (Click to jump)`}
              >
                <Target className="h-3 w-3 shrink-0" />
                <span className="truncate">{nextMilestone.title}</span>
              </button>
            </>
          )}
        </div>

        {/* CENTER: Venue Name · Day/Time & Weather (clean unboxed text) */}
        <div className="hidden min-w-0 items-center gap-2 text-xs text-[#CBD5E1] md:flex">
          <span className="truncate font-semibold text-[#F4F6FA]">{venue.name}</span>
          <span className="text-white/25">·</span>
          <span className="font-mono-num text-[#9AA5B8]">
            Day {calendarDay.dayNumber} · {shiftLabel}
          </span>
          <span className="text-white/25">·</span>
          <span className="text-[#9AA5B8]">{WEATHER_LABELS[weatherPreset]}</span>
          {calSpec.demandLabel && (
            <>
              <span className="hidden text-white/25 xl:inline">·</span>
              <span className="hidden text-[#FFB84D] xl:inline">{calSpec.title}</span>
            </>
          )}
        </div>

        {/* RIGHT: Auto-Cam Pill · Queue Pill (N waiting) · Audio Mute · Settings/View Button */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !autoDirector;
              if (next && cameraMode !== 'director' && cameraMode !== 'watch') {
                setCameraMode('director');
              }
              setAutoDirector(next);
            }}
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:inline-flex cursor-pointer ${
              autoDirector
                ? 'border-[#22D3EE]/45 bg-[#22D3EE]/16 text-[#67E8F9] hover:bg-[#22D3EE]/24'
                : 'border-white/12 bg-white/[0.05] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
            title={autoDirector ? 'Disable Auto-Cam (or drag/scroll to take control)' : 'Re-engage Wide Full-Bay Auto-Cam'}
          >
            <Video className="h-3 w-3" />
            <span>Auto-Cam {autoDirector ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setActiveModal('none');
              onSelectCameraPreset('inside_shop');
            }}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              activeCameraPreset === 'inside_shop'
                ? 'border-[#F5A623] bg-[#F5A623]/20 text-[#FCD34D]'
                : shopSim.queueWaitingCount > 0
                  ? 'border-[#34D399]/40 bg-[#34D399]/12 text-[#6EE7B7] hover:bg-[#34D399]/22'
                  : 'border-white/12 bg-white/[0.05] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
            title="Jump to 3D Shop Counter (Key 5)"
          >
            <Users className="h-3 w-3" />
            <span className="font-mono-num">{shopSim.queueWaitingCount} waiting</span>
          </button>

          <button
            type="button"
            onClick={toggleMuted}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              muted
                ? 'border-red-400/40 bg-red-500/15 text-red-300'
                : 'border-white/10 bg-white/[0.05] text-[#CBD5E1] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
              settingsOpen
                ? 'border-[#F5A623] bg-[#F5A623]/20 text-[#FCD34D]'
                : 'border-white/10 bg-white/[0.05] text-[#CBD5E1] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
            title="Camera, Atmosphere, Audio & Game Settings"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">View</span>
          </button>
        </div>

        {/* Settings / View Popover (cleanly anchored below top-right button) */}
        {settingsOpen && (
          <div className="pyro-glass-modal absolute top-13 right-3 z-50 w-76 rounded-2xl p-4 text-xs text-[#F4F6FA] shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-bold text-[#F4F6FA]">Camera, Sky &amp; Controls</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="rounded-md p-1 text-[#9AA5B8] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Camera Mode */}
            <div className="mb-3">
              <div className="mb-1.5 text-[10px] font-bold tracking-wider text-[#9AA5B8] uppercase">
                Camera Mode
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'walk', label: 'Walk', icon: Footprints },
                    { id: 'director', label: 'Director', icon: Video },
                    { id: 'freefly', label: 'Free-Fly', icon: Compass },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = cameraMode === m.id && !activeCameraPreset;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCameraMode(m.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F5A623] text-[#0A0E18]'
                          : 'bg-white/[0.06] text-[#CBD5E1] hover:bg-white/12'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Camera Presets 1-5 */}
            <div className="mb-3">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-wider text-[#9AA5B8] uppercase">
                <span>Camera Angles (1–5)</span>
                <button
                  type="button"
                  onClick={() => setAutoDirector(!autoDirector)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                    autoDirector ? 'bg-[#22D3EE]/25 text-[#67E8F9]' : 'bg-white/[0.06] text-[#9AA5B8]'
                  }`}
                >
                  Auto-Cam {autoDirector ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {CAMERA_PRESET_BUTTONS.map((p) => {
                  const active = activeCameraPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectCameraPreset(p.id);
                        setSettingsOpen(false);
                      }}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F5A623]/25 text-[#FCD34D] ring-1 ring-[#F5A623]/60'
                          : 'bg-white/[0.05] text-[#CBD5E1] hover:bg-white/12'
                      }`}
                    >
                      <span className="mr-1 font-mono-num opacity-60">{p.keyNum}</span>
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weather & Sky */}
            <div className="mb-3 space-y-2 border-t border-white/10 pt-2.5">
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'clear', label: 'Clear', icon: Moon },
                    { id: 'humid_haze', label: 'Haze', icon: CloudFog },
                    { id: 'light_wind', label: 'Breeze', icon: Wind },
                  ] as const
                ).map((w) => {
                  const Icon = w.icon;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWeatherPreset(w.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-semibold cursor-pointer ${
                        weatherPreset === w.id
                          ? 'bg-[#22D3EE]/25 text-[#67E8F9]'
                          : 'bg-white/[0.05] text-[#9AA5B8] hover:bg-white/10'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{w.label}</span>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center justify-between gap-2 text-[11px] text-[#9AA5B8]">
                <span className="inline-flex items-center gap-1">
                  <CloudSun className="h-3 w-3" /> Sky Depth
                </span>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={nightDepth}
                  onChange={(e) => setNightDepth(Number(e.target.value))}
                  className="w-32 accent-[#F5A623]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 text-[11px] text-[#9AA5B8]">
                <span className="inline-flex items-center gap-1">
                  <Wind className="h-3 w-3" /> Wind ({Math.round(windStrength * 100)}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={windStrength}
                  onChange={(e) => setWindStrength(Number(e.target.value))}
                  className="w-32 accent-[#F5A623]"
                />
              </label>
            </div>

            {/* Audio Mix */}
            <div className="mb-3 space-y-2 border-t border-white/10 pt-2.5">
              <label className="flex items-center justify-between gap-2 text-[11px] text-[#9AA5B8]">
                <span className="inline-flex items-center gap-1">
                  <Music className="h-3 w-3" /> Music ({Math.round(musicVolume * 100)}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(Number(e.target.value))}
                  className="w-32 accent-[#22D3EE]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-[11px] text-[#9AA5B8]">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="h-3 w-3" /> Pyro SFX ({Math.round(sfxVolume * 100)}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={sfxVolume}
                  onChange={(e) => setSfxVolume(Number(e.target.value))}
                  className="w-32 accent-[#F5A623]"
                />
              </label>
              <label className="flex items-center justify-between text-[11px] text-[#CBD5E1] cursor-pointer">
                <span>Speed-of-Sound Acoustic Delay</span>
                <input
                  type="checkbox"
                  checked={realisticSfxDelay}
                  onChange={(e) => setRealisticSfxDelay(e.target.checked)}
                  className="accent-[#F5A623]"
                />
              </label>
            </div>

            {/* Graphics Quality Preset */}
            <div className="mb-3 border-t border-white/10 pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-wider text-[#9AA5B8] uppercase">
                <span>Graphics Quality</span>
                <span className="font-mono-num text-[#67E8F9]">{diagnostics?.backend ?? 'WebGPU'}</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'low', label: 'Low' },
                    { id: 'medium', label: 'Med' },
                    { id: 'high', label: 'High' },
                    { id: 'ultra', label: 'Ultra' },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setGraphicsQuality(q.id)}
                    className={`rounded-lg py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      graphicsQuality === q.id
                        ? 'bg-[#F5A623] text-[#0A0E18]'
                        : 'bg-white/[0.06] text-[#CBD5E1] hover:bg-white/12'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Utility Actions */}
            <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenExportVideo();
                }}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#F5A623]/40 bg-[#F5A623]/18 py-1.5 text-[11px] font-bold text-[#FCD34D] hover:bg-[#F5A623]/28 cursor-pointer"
                title="Render frame-accurate 720p / 1080p / 9:16 MP4 video offline"
              >
                <Video className="h-3.5 w-3.5 text-[#F5A623]" />
                <span>Export MP4 Video (Offline)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setPhotoMode(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:bg-white/12 cursor-pointer"
              >
                <Camera className="h-3 w-3 text-[#F5A623]" />
                <span>Photo Mode</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setCleanCaptureMode(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:bg-white/12 cursor-pointer"
                title="Hide all UI chrome for recording (Press H or Esc to restore)"
              >
                <Eye className="h-3 w-3 text-[#67E8F9]" />
                <span>Clean (H)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLiveDeckOpen(!liveDeckOpen);
                  setSettingsOpen(false);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                  liveDeckOpen
                    ? 'bg-[#F5A623] text-[#0A0E18]'
                    : 'bg-white/[0.06] text-[#CBD5E1] hover:bg-white/12'
                }`}
              >
                <Zap className="h-3 w-3" />
                <span>Live Deck</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiagnosticsOpen(!diagnosticsOpen);
                  setSettingsOpen(false);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                  diagnosticsOpen
                    ? 'bg-[#22D3EE]/25 text-[#67E8F9]'
                    : 'bg-white/[0.06] text-[#CBD5E1] hover:bg-white/12'
                }`}
                title="Toggle live FPS & GPU telemetry overlay (F3)"
              >
                <Sparkles className="h-3 w-3" />
                <span>Stats (F3)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onInstantVolley();
                  setSettingsOpen(false);
                }}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] py-1.5 text-[11px] font-semibold text-[#FFB84D] hover:bg-white/12 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                <span>Harbor Volley</span>
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-white/10 pt-2.5">
              <button
                type="button"
                onClick={toggleGameMode}
                className="flex-1 rounded-lg border border-white/10 bg-white/[0.05] py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:bg-white/10 cursor-pointer"
              >
                {isSandbox ? 'Switch to Tycoon' : 'Switch to Sandbox'}
              </button>
              <button
                type="button"
                onClick={() => {
                  saveGame();
                  setSettingsOpen(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-[#34D399] hover:bg-white/12 cursor-pointer"
                title="Save Career"
              >
                <Save className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  resetGame();
                  setSettingsOpen(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
                title="Reset Career"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ================================================================= */}
      {/* 2. CONTEXTUAL OVERLAYS (Slim Hype Bar, Toast, E-Prompt, Scorecard) */}
      {/* ================================================================= */}
      <div
        className="pointer-events-none flex flex-1 flex-col items-center justify-between px-4 py-3 transition-all duration-200"
        style={{ paddingRight: isDrawerOpen ? 'calc(var(--pyro-safe-right) + 16px)' : undefined }}
      >
        <div className="flex w-full flex-col items-center gap-2">
          {/* Live Crowd Hype Bar — ONLY while show is actively playing */}
          {showPlayback.isPlaying && (
            <div className="pyro-glass pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full px-3.5 py-1.5">
              <span className="text-[10px] font-bold tracking-wider text-[#FFB84D] uppercase">
                Crowd Hype
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#F5A623] via-[#38BDF8] to-[#34D399] transition-all duration-300"
                  style={{ width: `${Math.max(4, Math.min(100, crowdHype))}%` }}
                />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#F4F6FA]">
                {Math.round(crowdHype)}%
              </span>
              {hypeComboLabel && (
                <span className="truncate text-[10px] font-semibold text-[#67E8F9]">
                  {hypeComboLabel}
                </span>
              )}
            </div>
          )}

          {/* Unsaved Show Crash-Recovery Banner */}
          {recoverableDraft && activeModal === 'none' && !showPlayback.isPlaying && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pyro-glass pointer-events-auto flex flex-wrap items-center gap-2.5 rounded-xl border border-[#F5A623]/45 px-3.5 py-2 text-xs text-[#F4F6FA] shadow-xl"
            >
              <span className="font-semibold text-[#FCD34D]">
                Restore Unsaved Show ({recoverableDraft.cues.length} cues · {recoverableDraft.title})?
              </span>
              <button
                type="button"
                onClick={() => {
                  restoreTimelineDraft();
                  setActiveModal('sequencer');
                }}
                className="rounded-lg bg-[#F5A623] px-2.5 py-1 text-[11px] font-bold text-[#0A0E18] hover:bg-[#FFB84D] cursor-pointer"
              >
                Restore
              </button>
              <button
                type="button"
                onClick={dismissTimelineDraft}
                className="rounded-lg border border-white/15 bg-white/[0.06] px-2 py-1 text-[11px] font-semibold text-[#9AA5B8] hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Clickable Contextual Status Toast (jumps straight to relevant drawer/camera) */}
          {statusMessage && !showPlayback.isPlaying && (
            <button
              type="button"
              onClick={() => handleClickStatusToast(statusMessage)}
              className="pyro-glass pointer-events-auto max-w-lg truncate rounded-full border border-white/15 px-4 py-1 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#F5A623]/45 hover:text-[#FCD34D] cursor-pointer"
              title="Click to jump directly to this section"
            >
              {statusMessage}
            </button>
          )}
        </div>

        {/* F3 Compact Performance & Sync Diagnostics Overlay */}
        {diagnosticsOpen && diagnostics && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="pyro-glass pointer-events-auto fixed top-14 left-3.5 z-30 w-56 rounded-xl border border-white/15 p-3 font-mono-num text-[11px] text-[#E2E8F0] shadow-xl"
          >
            <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1">
              <span className="font-sans text-[10px] font-bold tracking-wider text-[#67E8F9] uppercase">
                Diagnostics (F3)
              </span>
              <span className="font-bold text-[#34D399]">{diagnostics.fps} FPS</span>
            </div>
            <div className="space-y-0.5 text-[10px]">
              <div className="flex justify-between">
                <span className="text-[#9AA5B8]">Backend</span>
                <span className="font-semibold text-[#F4F6FA]">{diagnostics.backend}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9AA5B8]">Quality</span>
                <span className="font-semibold uppercase text-[#FFB84D]">{diagnostics.quality}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9AA5B8]">Sparks</span>
                <span>
                  {diagnostics.activeSparks.toLocaleString()} / {diagnostics.maxSparks.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9AA5B8]">Smoke</span>
                <span>
                  {diagnostics.activeSmoke} / {diagnostics.maxSmoke}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9AA5B8]">Drones</span>
                <span>{diagnostics.activeDrones}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9AA5B8]">Audio Drift</span>
                <span
                  className={
                    Math.abs(diagnostics.audioDriftMs) > 25 ? 'text-[#FB7185]' : 'text-[#34D399]'
                  }
                >
                  {diagnostics.audioDriftMs >= 0 ? '+' : ''}
                  {diagnostics.audioDriftMs.toFixed(1)} ms
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Walk-Mode Proximity Prompt */}
        {interactTarget && cameraMode === 'walk' && activeModal === 'none' && (
          <button
            type="button"
            onClick={onInteract}
            className="pyro-glass pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#F5A623]/55 px-4 py-2 text-xs font-semibold text-[#F4F6FA] shadow-lg hover:bg-[#F5A623]/15 cursor-pointer"
          >
            <span className="rounded bg-[#F5A623] px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-[#0A0E18]">
              E
            </span>
            <span>{interactTarget.label}</span>
          </button>
        )}

        {/* Compact Frosted-Glass Post-Show Judging Scorecard */}
        {lastShowReport && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="pyro-glass-modal pointer-events-auto w-full max-w-md rounded-2xl border border-[#F5A623]/35 p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold tracking-widest text-[#FFB84D] uppercase">
                  Show Scorecard · {lastShowReport.venueName}
                </div>
                <h3 className="mt-0.5 text-base font-bold text-[#F4F6FA]">
                  {lastShowReport.shellsFired} Shells Fired
                </h3>
              </div>
              {lastShowReport.judge && (
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border text-xl font-black ${
                    GRADE_BADGE_STYLE[lastShowReport.judge.grade]
                  }`}
                >
                  {lastShowReport.judge.grade}
                </div>
              )}
            </div>

            {lastShowReport.judge && (
              <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                {[
                  { label: 'Beat Sync', val: lastShowReport.judge.beatSync },
                  { label: 'Harmony', val: lastShowReport.judge.colorHarmony },
                  { label: 'Pacing', val: lastShowReport.judge.pacingDynamics },
                  { label: 'Hype', val: lastShowReport.judge.crowdHype },
                ].map((m) => (
                  <div key={m.label} className="rounded-lg bg-white/[0.05] px-2 py-1.5">
                    <div className="text-[9px] text-[#9AA5B8]">{m.label}</div>
                    <div className="font-mono-num text-xs font-bold text-[#F4F6FA]">{m.val}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2 text-xs">
              <span className="font-mono-num font-bold text-[#34D399]">
                +${lastShowReport.payout.toLocaleString()}
              </span>
              <span className="font-mono-num font-semibold text-[#F5A623]">
                +{lastShowReport.reputationGain.toFixed(2)}★
              </span>
              {lastShowReport.xpEarned ? (
                <span className="font-mono-num font-semibold text-[#67E8F9]">
                  +{lastShowReport.xpEarned} XP
                </span>
              ) : null}
            </div>

            <div className="mt-3 flex items-center justify-end gap-2">
              {typeof lastShowReport.bestWindowStartSec === 'number' && (
                <button
                  type="button"
                  onClick={() => {
                    onReplayBest15(lastShowReport.bestWindowStartSec ?? 0, 'water_level');
                    dismissShowReport();
                  }}
                  className="rounded-lg border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-3 py-1.5 text-[11px] font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/22 cursor-pointer"
                >
                  Replay Best 15s
                </button>
              )}
              <button
                type="button"
                onClick={dismissShowReport}
                className="rounded-lg bg-[#F5A623] px-3.5 py-1.5 text-xs font-bold text-[#0A0E18] hover:bg-[#FFB84D] cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        <div className="flex w-full flex-col items-center gap-2">
          {/* Optional Live Fire Performance Deck (only when explicitly toggled in View menu) */}
          {liveDeckOpen && !isDrawerOpen && <LiveFireDeck onFirePad={onFireLivePad} />}

          {/* Compact Show Transport Bar — ONLY while a show is actively playing or a music track is loaded */}
          {showTransportVisible && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pyro-glass pointer-events-auto flex w-full max-w-xl items-center gap-2.5 rounded-xl px-3 py-1.5"
            >
              <button
                type="button"
                onClick={showPlayback.isPlaying ? onTogglePause : () => setActiveModal('sequencer')}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5A623] text-[#0A0E18] hover:bg-[#FFB84D] cursor-pointer"
                aria-label={showPlayback.isPaused || !showPlayback.isPlaying ? 'Play' : 'Pause'}
              >
                {showPlayback.isPlaying && !showPlayback.isPaused ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
              </button>

              {showPlayback.isPlaying && (
                <button
                  type="button"
                  onClick={onStopShow}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/8 text-[#CBD5E1] hover:bg-red-500/25 hover:text-red-200 cursor-pointer"
                  aria-label="Stop show"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="truncate font-semibold text-[#F4F6FA]">
                    {showPlayback.isPlaying
                      ? showPlayback.presetName || analyzedTrack?.title || 'Live Show'
                      : analyzedTrack
                        ? `Ready: ${analyzedTrack.title} (${analyzedTrack.bpm} BPM)`
                        : 'Show Ready'}
                  </span>
                  <span className="font-mono-num shrink-0 text-[#9AA5B8]">
                    {formatClock(showPlayback.elapsed)} /{' '}
                    {formatClock(showPlayback.totalDuration || analyzedTrack?.durationSeconds || 0)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, showPlayback.totalDuration || analyzedTrack?.durationSeconds || 1)}
                  step={0.1}
                  value={showPlayback.elapsed}
                  onChange={(e) => onSeekShow(Number(e.target.value))}
                  disabled={!showPlayback.isPlaying}
                  className="mt-0.5 h-1 w-full cursor-pointer accent-[#F5A623]"
                />
              </div>

              {showPlayback.isPlaying && (
                <button
                  type="button"
                  onClick={() =>
                    onSetSpeed(showPlayback.speedMultiplier === 1 ? 2 : showPlayback.speedMultiplier === 2 ? 4 : 1)
                  }
                  className="inline-flex items-center gap-0.5 rounded-lg bg-white/8 px-2 py-1 font-mono-num text-[11px] font-bold text-[#FFB84D] hover:bg-white/15 cursor-pointer"
                  title="Playback speed"
                >
                  <FastForward className="h-3 w-3" />
                  {showPlayback.speedMultiplier}×
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* 3. BOTTOM DOCK (Slim, Centered, Single Row — 5 Primary Modes ONLY) */}
      {/* ================================================================= */}
      <footer
        className="pointer-events-none pb-3.5 flex justify-center transition-all duration-200"
        style={{ paddingRight: isDrawerOpen ? 'var(--pyro-safe-right)' : undefined }}
      >
        <nav
          onPointerDown={(e) => e.stopPropagation()}
          className="pyro-glass pointer-events-auto flex items-center gap-1 rounded-2xl p-1.5 shadow-2xl"
          aria-label="Primary Modes"
        >
          <button
            type="button"
            onClick={() => setActiveModal(isShopGroupOpen ? 'none' : 'shop')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              isShopGroupOpen
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'text-[#E2E8F0] hover:bg-white/10'
            }`}
          >
            <Store className="h-3.5 w-3.5" />
            <span>Shop</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal(activeModal === 'catalog' ? 'none' : 'catalog')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeModal === 'catalog'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'text-[#E2E8F0] hover:bg-white/10'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Catalog</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal(isShowsGroupOpen ? 'none' : 'sequencer')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              isShowsGroupOpen
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'text-[#E2E8F0] hover:bg-white/10'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Shows</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal(activeModal === 'venues' ? 'none' : 'venues')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeModal === 'venues'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'text-[#E2E8F0] hover:bg-white/10'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            <span>Venues</span>
          </button>

          <span className="mx-0.5 h-5 w-px bg-white/12" />

          <button
            type="button"
            onClick={onQuickTestFire}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5A623]/18 px-3.5 py-2 text-xs font-bold text-[#FCD34D] ring-1 ring-[#F5A623]/40 transition-colors hover:bg-[#F5A623] hover:text-[#0A0E18] cursor-pointer"
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Test Fire</span>
          </button>
        </nav>
      </footer>
    </div>
  );
};
