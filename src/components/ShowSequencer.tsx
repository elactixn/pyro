import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Compass,
  Layers,
  ListMusic,
  Music,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  getMaxBargesForRig,
  getRigTierSpec,
} from '../data/careerProgression';
import { CHEMICAL_SALTS } from '../data/chemicals';
import { SHOW_PRESETS } from '../data/showPresets';
import { FWsimTimelineWorkspace } from './FWsimTimelineWorkspace';
import { VENUES } from '../data/venues';
import { BUILT_IN_DEMO_TRACKS, DemoTrackId, lookupItunesPreview } from '../engine/PyroMusicSync';
import { getVenueBarges, useGameStore } from '../state/useGameStore';
import {
  AnalyzedTrack,
  BargeFormationPreset,
  ChemicalSaltId,
  ChoreoDensity,
  PresetMusicGenre,
  PyromusicalStyle,
  ShowCue,
  ShowPreset,
} from '../types/pyro';

interface ShowSequencerProps {
  onLaunchShow: () => void;
  onPlayPresetNow: (presetId: string) => void;
  pairedTracks: Record<string, { fileName: string; track: AnalyzedTrack }>;
  onPairPresetAudio: (
    presetId: string,
    file: File,
    onProgress: (stage: string, pct: number) => void,
  ) => Promise<void>;
  onClearPairedPreset: (presetId: string) => void;
  onUploadMusicFile: (file: File, onProgress: (stage: string, pct: number) => void) => Promise<void>;
  onLoadDemoTrack: (demoId: DemoTrackId, onProgress: (stage: string, pct: number) => void) => Promise<void>;
  onRegeneratePyromusical: (style: PyromusicalStyle, density?: ChoreoDensity) => void;
  onPlayPyromusical: (startAtSeconds?: number) => void;
  onTogglePause: () => void;
  onStopShow: () => void;
  onSeekShow: (seconds: number) => void;
  onClearPyromusical: () => void;
  onTestFire: (itemId: string, chemicalId: ChemicalSaltId) => void;
  onOpenExportVideo: () => void;
}

type SequencerTab = 'pyromusical' | 'presets' | 'barges' | 'timeline';

const FORMATION_OPTIONS: Array<{ id: BargeFormationPreset; label: string; desc: string }> = [
  { id: 'straight', label: 'Straight Fan', desc: 'Even waterfront line' },
  { id: 'v_shape', label: 'V-Shape', desc: 'Angled converging chevron' },
  { id: 'w_shape', label: 'W-Shape', desc: 'Alternating wave depth' },
  { id: 'cross_fire', label: 'Cross-Fire Arc', desc: 'Inward crossing trajectories' },
  { id: 'wide_panoramic', label: 'Wide Panoramic', desc: 'Full-harbor horizon sweep' },
  { id: 'layered_depth', label: 'Layered Depth', desc: 'Front aquatic & rear heavy rows' },
];

const PYROMUSICAL_STYLES: Array<{ id: PyromusicalStyle; label: string }> = [
  { id: 'balanced', label: 'Balanced Pyromusical' },
  { id: 'romantic_slow', label: 'Emotional / Hanabi (Spacious)' },
  { id: 'high_energy_edm', label: 'High-Energy Electronic (Dense Fans)' },
  { id: 'cinematic_gold', label: 'Classical Symphonic' },
];

const CHOREO_DENSITIES: Array<{ id: ChoreoDensity; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'standard', label: 'Standard' },
  { id: 'championship', label: 'Championship' },
];

function formatDuration(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface WaveformCanvasProps {
  track: AnalyzedTrack;
  cues: ShowCue[];
  currentTime: number;
  isPlaying: boolean;
  onSeek: (seconds: number) => void;
  compact?: boolean;
}

const WaveformTimelineCanvas: React.FC<WaveformCanvasProps> = ({
  track,
  cues,
  currentTime,
  isPlaying,
  onSeek,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const [hoverSec, setHoverSec] = useState<number | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    const cssW = rect.width;
    const cssH = rect.height;

    ctx.fillStyle = '#090E1A';
    ctx.fillRect(0, 0, cssW, cssH);

    const dur = Math.max(1, track.durationSeconds);

    // 1. Subtle BPM phase-locked beat-grid tick marks (downbeats every 4th beat slightly brighter)
    const beatInterval = 60 / Math.max(60, track.bpm || 120);
    const totalBeats = Math.ceil(dur / beatInterval);
    const beatStep = totalBeats > 320 ? 4 : totalBeats > 180 ? 2 : 1;
    const phaseOffset = track.beats.length > 0 ? track.beats[0].time % beatInterval : 0;

    for (let b = 0; b <= totalBeats; b += beatStep) {
      const bt = phaseOffset + b * beatInterval;
      if (bt < 0 || bt > dur) continue;
      const bx = (bt / dur) * cssW;
      const isDownbeat = b % 4 === 0;
      ctx.strokeStyle = isDownbeat ? 'rgba(255, 255, 255, 0.085)' : 'rgba(255, 255, 255, 0.032)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx, cssH);
      ctx.stroke();

      if (isDownbeat && !compact) {
        ctx.fillStyle = 'rgba(255, 184, 77, 0.34)';
        ctx.fillRect(bx - 0.5, 0, 1, 5);
      }
    }

    // Subtle horizontal altitude guide hairlines separating High / Mid / Low cue lanes
    const cueBandTop = compact ? 8 : 12;
    const cueBandBottom = cssH - (compact ? 6 : 10);
    const laneH = (cueBandBottom - cueBandTop) / 3;
    const laneYHigh = cueBandTop + laneH * 0.5;
    const laneYMid = cueBandTop + laneH * 1.5;
    const laneYLow = cueBandTop + laneH * 2.5;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, cueBandTop + laneH);
    ctx.lineTo(cssW, cueBandTop + laneH);
    ctx.moveTo(0, cueBandTop + laneH * 2);
    ctx.lineTo(cssW, cueBandTop + laneH * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center hairline axis behind waveform
    const midY = cssH * 0.5;
    ctx.strokeStyle = 'rgba(154, 165, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(cssW, midY);
    ctx.stroke();

    // 2. Crisp uniform waveform bars so color-coded cue dots pop clearly
    const peaks = track.waveformPeaks;
    const barW = cssW / Math.max(1, peaks.length);
    const maxAmpH = cssH * 0.38;

    for (let i = 0; i < peaks.length; i++) {
      const amp = Math.max(0.03, peaks[i]);
      const bh = amp * maxAmpH;
      const x = i * barW;
      ctx.fillStyle = amp > 0.72 ? '#6B88AD' : '#435A78';
      ctx.globalAlpha = 0.64;
      ctx.fillRect(x, midY - bh, Math.max(1, barW - 0.6), bh * 2);
    }
    ctx.globalAlpha = 1;

    // 3. Cue markers organized into 3 clean altitude rows (Low=bottom, Mid=middle, High=top) & colored by salt
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      const cx = (cue.timeSeconds / dur) * cssW;
      if (cx < 0 || cx > cssW) continue;
      const salt = CHEMICAL_SALTS[cue.chemicalId];
      const colorHex = salt?.hdrHex ?? '#FFB84D';
      const isHigh = cue.caliberInches >= 8;
      const isLow = cue.caliberInches <= 3.5;

      // Slight deterministic vertical jitter inside each lane so overlapping simultaneous shells stay legible
      const jitter = ((i % 3) - 1) * (compact ? 1.5 : 3.2);
      const cy = isHigh ? laneYHigh + jitter : isLow ? laneYLow + jitter : laneYMid + jitter;

      if (isHigh && !compact) {
        ctx.fillStyle = colorHex;
        ctx.globalAlpha = 0.24;
        ctx.beginPath();
        ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = colorHex;
      ctx.beginPath();
      ctx.arc(cx, cy, isHigh ? (compact ? 2.5 : 3.2) : isLow ? (compact ? 1.8 : 2.1) : (compact ? 2.1 : 2.6), 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle left-margin altitude lane tags on full-width timeline
    if (!compact) {
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(244, 246, 250, 0.42)';
      ctx.fillText('HI', 5, laneYHigh + 3);
      ctx.fillText('MID', 5, laneYMid + 3);
      ctx.fillText('LO', 5, laneYLow + 3);
    }

    // 5. Hover preview line
    if (hoverSec !== null) {
      const hx = (hoverSec / dur) * cssW;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, cssH);
      ctx.stroke();
    }

    // 6. Active Playhead Scrubber Line
    const playX = Math.max(0, Math.min(cssW, (currentTime / dur) * cssW));
    ctx.strokeStyle = isPlaying ? '#FFB84D' : '#F4F6FA';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, cssH);
    ctx.stroke();

    ctx.fillStyle = isPlaying ? '#FFB84D' : '#F4F6FA';
    ctx.beginPath();
    ctx.moveTo(playX - 5, 0);
    ctx.lineTo(playX + 5, 0);
    ctx.lineTo(playX, 7);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }, [track, cues, currentTime, isPlaying, hoverSec, compact]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onResize = () => draw();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [draw]);

  const timeFromClientX = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return frac * track.durationSeconds;
  };

  return (
    <div className="relative select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          const sec = timeFromClientX(e.clientX);
          onSeek(sec);
        }}
        onPointerMove={(e) => {
          const sec = timeFromClientX(e.clientX);
          setHoverSec(sec);
          if (draggingRef.current) {
            onSeek(sec);
          }
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerLeave={() => {
          draggingRef.current = false;
          setHoverSec(null);
        }}
        className={`w-full cursor-pointer rounded-xl border border-white/12 ${
          compact ? 'h-24' : 'h-40'
        }`}
      />
      {hoverSec !== null && (
        <div className="pointer-events-none absolute right-2.5 top-2 rounded-md bg-black/80 px-2 py-0.5 font-mono-num text-[10px] font-semibold text-[#F4F6FA]">
          Seek {formatDuration(hoverSec)}
        </div>
      )}
    </div>
  );
};

export const ShowSequencer: React.FC<ShowSequencerProps> = ({
  onLaunchShow,
  onPlayPresetNow,
  pairedTracks,
  onPairPresetAudio,
  onClearPairedPreset,
  onUploadMusicFile,
  onLoadDemoTrack,
  onRegeneratePyromusical,
  onPlayPyromusical,
  onTogglePause,
  onStopShow,
  onSeekShow,
  onClearPyromusical,
  onTestFire,
  onOpenExportVideo,
}) => {
  const activeModal = useGameStore((s) => s.activeModal);
  const gameMode = useGameStore((s) => s.gameMode);
  const rigTier = useGameStore((s) => s.rigTier);
  const activeVenueId = useGameStore((s) => s.activeVenueId);
  const customBargesByVenue = useGameStore((s) => s.customBargesByVenue);
  const cues = useGameStore((s) => s.cues);
  const activePresetId = useGameStore((s) => s.activePresetId);
  const analyzedTrack = useGameStore((s) => s.analyzedTrack);
  const pyromusicalStyle = useGameStore((s) => s.pyromusicalStyle);
  const pyroChoreoDensity = useGameStore((s) => s.pyroChoreoDensity);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const realisticSfxDelay = useGameStore((s) => s.realisticSfxDelay);
  const pyroSyncOffsetMs = useGameStore((s) => s.pyroSyncOffsetMs);
  const lastChoreoSeed = useGameStore((s) => s.lastChoreoSeed);
  const lastChoreoCueCount = useGameStore((s) => s.lastChoreoCueCount);
  const showPlayback = useGameStore((s) => s.showPlayback);

  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const loadFullShowPreset = useGameStore((s) => s.loadFullShowPreset);
  const applyBargeFormation = useGameStore((s) => s.applyBargeFormation);
  const addCustomBarge = useGameStore((s) => s.addCustomBarge);
  const removeCustomBarge = useGameStore((s) => s.removeCustomBarge);
  const updateBargePosition = useGameStore((s) => s.updateBargePosition);
  const cycleBargeFanMode = useGameStore((s) => s.cycleBargeFanMode);
  const updateBargeAngle = useGameStore((s) => s.updateBargeAngle);
  const travelToVenue = useGameStore((s) => s.travelToVenue);
  const setPyromusicalStyle = useGameStore((s) => s.setPyromusicalStyle);
  const setPyroChoreoDensity = useGameStore((s) => s.setPyroChoreoDensity);
  const setMusicVolume = useGameStore((s) => s.setMusicVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const setRealisticSfxDelay = useGameStore((s) => s.setRealisticSfxDelay);
  const setPyroSyncOffsetMs = useGameStore((s) => s.setPyroSyncOffsetMs);

  const [activeTab, setActiveTab] = useState<SequencerTab>('pyromusical');
  const [formationCount, setFormationCount] = useState<number>(6);
  const [formationStyle, setFormationStyle] = useState<BargeFormationPreset>('wide_panoramic');
  const [draggingBargeId, setDraggingBargeId] = useState<string | null>(null);

  // Pyromusical upload / analysis UI states
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [analyzingStage, setAnalyzingStage] = useState<string | null>(null);
  const [analyzingPct, setAnalyzingPct] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewCursorSec, setPreviewCursorSec] = useState<number>(0);

  // Preset genre filter, optional iTunes preview playback & per-preset MP3 pairing
  const [presetGenreFilter, setPresetGenreFilter] = useState<'all' | PresetMusicGenre>('all');
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const [previewNotice, setPreviewNotice] = useState<Record<string, string>>({});
  const [pairTargetPresetId, setPairTargetPresetId] = useState<string | null>(null);
  const [pairingPresetId, setPairingPresetId] = useState<string | null>(null);
  const [pairingProgress, setPairingProgress] = useState<{ stage: string; pct: number } | null>(null);

  const mapRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const presetFileInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreviewAudio = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current.src = '';
      previewAudioRef.current = null;
    }
    setPreviewPlayingId(null);
  }, []);

  useEffect(() => {
    if (activeModal !== 'sequencer') {
      stopPreviewAudio();
    }
    return () => {
      stopPreviewAudio();
    };
  }, [activeModal, stopPreviewAudio]);

  const venue = VENUES[activeVenueId];
  const isSandbox = gameMode === 'sandbox';
  const maxBargesAllowed = getMaxBargesForRig(rigTier, isSandbox);
  const activeRigSpec = getRigTierSpec(rigTier);
  const clampedFormationCount = Math.max(1, Math.min(maxBargesAllowed, formationCount));
  const barges = getVenueBarges({ activeVenueId, customBargesByVenue, gameMode, rigTier });
  const floatingBarges = barges.filter((b) => b.mountType === 'barge');

  const filteredPresets = useMemo(() => {
    if (presetGenreFilter === 'all') return SHOW_PRESETS;
    return SHOW_PRESETS.filter((p) => p.musicTrack.genre === presetGenreFilter);
  }, [presetGenreFilter]);

  if (activeModal !== 'sequencer') return null;

  const handleTogglePreviewTrack = async (preset: ShowPreset) => {
    if (previewPlayingId === preset.id) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    const query = preset.musicTrack.searchQuery || preset.musicTrack.suggestedTrackTitle;
    setPreviewLoadingId(preset.id);
    setPreviewNotice((prev) => ({ ...prev, [preset.id]: '' }));
    const hit = await lookupItunesPreview(query);
    setPreviewLoadingId(null);
    if (!hit) {
      setPreviewNotice((prev) => ({
        ...prev,
        [preset.id]: 'Offline / preview unavailable — built-in backing synth ready.',
      }));
      return;
    }
    try {
      const audio = new Audio(hit.previewUrl);
      audio.volume = Math.max(0, Math.min(1, musicVolume));
      audio.onended = () => {
        if (previewAudioRef.current === audio) {
          previewAudioRef.current = null;
          setPreviewPlayingId(null);
        }
      };
      audio.onerror = () => {
        if (previewAudioRef.current === audio) {
          previewAudioRef.current = null;
          setPreviewPlayingId(null);
          setPreviewNotice((prev) => ({
            ...prev,
            [preset.id]: 'Preview stream failed — built-in backing synth ready.',
          }));
        }
      };
      previewAudioRef.current = audio;
      await audio.play();
      setPreviewPlayingId(preset.id);
      setPreviewNotice((prev) => ({
        ...prev,
        [preset.id]: `Previewing: ${hit.trackName}${hit.artistName ? ` · ${hit.artistName}` : ''}`,
      }));
    } catch {
      setPreviewPlayingId(null);
      setPreviewNotice((prev) => ({
        ...prev,
        [preset.id]: 'Preview blocked by browser — built-in backing synth ready.',
      }));
    }
  };

  const handlePairPresetMp3Click = (preset: ShowPreset) => {
    stopPreviewAudio();
    setPairTargetPresetId(preset.id);
    presetFileInputRef.current?.click();
  };

  const handlePresetMp3Selected = async (file: File | undefined) => {
    const targetId = pairTargetPresetId;
    setPairTargetPresetId(null);
    if (!file || !targetId) return;

    // Stay strictly on the Presets tab and bind this MP3 directly to pairedTracks[targetId]!
    setPairingPresetId(targetId);
    setPairingProgress({ stage: 'Decoding & analyzing...', pct: 12 });
    setPreviewNotice((prev) => ({ ...prev, [targetId]: '' }));
    try {
      await onPairPresetAudio(targetId, file, (stage, pct) => {
        setPairingProgress({ stage, pct });
      });
    } catch (err) {
      setPreviewNotice((prev) => ({
        ...prev,
        [targetId]:
          err instanceof Error
            ? err.message
            : 'Could not decode audio file. Please try a standard .mp3, .wav, or .ogg file.',
      }));
    } finally {
      setPairingPresetId(null);
      setPairingProgress(null);
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setAnalyzingStage('Analyzing Beat & Drops...');
    setAnalyzingPct(8);
    try {
      await onUploadMusicFile(file, (stage, pct) => {
        setAnalyzingStage(stage);
        setAnalyzingPct(pct);
      });
      setPreviewCursorSec(0);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not decode audio file. Please try a standard .mp3, .wav, or .ogg file.',
      );
    } finally {
      setAnalyzingStage(null);
      setAnalyzingPct(0);
    }
  };

  const handleDemoClick = async (demoId: DemoTrackId) => {
    setUploadError(null);
    setAnalyzingStage('Analyzing Beat & Drops...');
    setAnalyzingPct(10);
    try {
      await onLoadDemoTrack(demoId, (stage, pct) => {
        setAnalyzingStage(stage);
        setAnalyzingPct(pct);
      });
      setPreviewCursorSec(0);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to synthesize demo track.');
    } finally {
      setAnalyzingStage(null);
      setAnalyzingPct(0);
    }
  };

  const handleWaveformSeek = (seconds: number) => {
    setPreviewCursorSec(seconds);
    if (showPlayback.isPlaying && showPlayback.isPyromusical) {
      onSeekShow(seconds);
    }
  };

  const handleMapPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingBargeId || !mapRef.current) return;
    const rect = mapRef.current.getBoundingClientRect();
    const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const worldX = -95 + normX * 190;
    const worldZ = -110 + normY * 78;
    updateBargePosition(draggingBargeId, worldX, worldZ);
  };

  const handleLoadPresetToEditor = (preset: ShowPreset) => {
    loadFullShowPreset(preset.id, true);
    setActiveTab('timeline');
  };

  const activeWaveformTime =
    showPlayback.isPlaying && showPlayback.isPyromusical ? showPlayback.elapsed : previewCursorSec;

  // Full-screen FWsim-style horizontal DAW studio when Timeline tab is active
  if (activeTab === 'timeline') {
    return (
      <FWsimTimelineWorkspace
        pairedTracks={pairedTracks}
        onLaunchShow={onLaunchShow}
        onPlayPyromusical={onPlayPyromusical}
        onTogglePause={onTogglePause}
        onStopShow={onStopShow}
        onSeekShow={onSeekShow}
        onTestFire={onTestFire}
        onSwitchDrawerTab={(tab) => setActiveTab(tab)}
        onMinimizeToPreview={() => setActiveModal('none')}
        onOpenExportVideo={onOpenExportVideo}
      />
    );
  }

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pyro-drawer fixed top-12 right-0 z-30 flex h-[calc(100vh-116px)] w-[min(460px,42vw)] min-w-[380px] max-md:w-[92vw] max-md:min-w-0 flex-col overflow-hidden text-[#F4F6FA]"
    >
      <div className="flex h-full w-full flex-col overflow-hidden min-w-0">
        {/* Drawer Group Tabs */}
        <div className="shrink-0 flex items-center gap-1 border-b border-white/10 bg-black/30 px-3 py-2">
          {(
            [
              { id: 'sequencer', label: 'Sequencer & Music' },
              { id: 'tournaments', label: 'Compete & Trophies' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveModal(g.id)}
              className={`flex-1 min-w-0 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                activeModal === g.id
                  ? 'bg-[#F5A623] text-[#0A0E18]'
                  : 'text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Layers className="h-4 w-4 shrink-0 text-[#F5A623]" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#F4F6FA]">Show Studio</h2>
              <p className="truncate text-[11px] text-[#9AA5B8]">
                {venue.name} · {barges.length} rigs · {cues.length} cues
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {analyzedTrack ? (
              <button
                type="button"
                onClick={() => onPlayPyromusical(previewCursorSec)}
                disabled={cues.length === 0 || Boolean(analyzingStage)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F5A623] px-2.5 py-1.5 text-[11px] font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Music className="h-3 w-3 shrink-0" />
                <span>Play</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onLaunchShow}
                disabled={cues.length === 0}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F5A623] px-2.5 py-1.5 text-[11px] font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Play className="h-3 w-3 fill-current shrink-0" />
                <span>Launch</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="rounded-lg p-1.5 text-[#9AA5B8] transition-colors hover:bg-white/10 hover:text-[#F4F6FA]"
              aria-label="Close sequencer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="shrink-0 grid grid-cols-2 gap-1.5 border-b border-white/10 bg-white/[0.03] px-4 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('pyromusical')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors min-w-0 truncate ${
              activeTab === 'pyromusical'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
          >
            <Music className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Auto-Sync</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('presets')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors min-w-0 truncate ${
              activeTab === 'presets'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Presets ({SHOW_PRESETS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('barges')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors min-w-0 truncate ${
              activeTab === 'barges'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
          >
            <Anchor className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Barges ({floatingBarges.length}/14)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-[#9AA5B8] transition-colors hover:bg-white/10 hover:text-[#F4F6FA] min-w-0 truncate"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FFB84D]" />
            <span className="truncate">Timeline Studio ({cues.length})</span>
          </button>
        </div>

        {/* TAB 0: PYROMUSICAL STUDIO & AUTO-SYNC */}
        {activeTab === 'pyromusical' && (
          <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-4">
            {/* Upload Dropzone + Demo Track Quick Launchers (Single-Column Stack) */}
            <div className="grid grid-cols-1 gap-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const file = e.dataTransfer.files?.[0];
                  void handleFileSelected(file);
                }}
                className={`flex flex-col justify-between rounded-2xl border-2 border-dashed p-4 transition-colors ${
                  isDraggingFile
                    ? 'border-[#F5A623] bg-[#F5A623]/12'
                    : 'border-white/18 bg-white/[0.04]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#F4F6FA]">
                      Upload Any Song for Beat-Synced Fireworks
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#9AA5B8]">
                      Drop an <span className="font-semibold text-[#F4F6FA]">.mp3, .wav, or .ogg</span> file here. Multi-band Web Audio DSP isolates kicks, vocals, and cymbals, detects drops, and schedules every shell with exact rise-time lead compensation so bursts explode dead-on the beat.
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      void handleFileSelected(file);
                      e.target.value = '';
                    }}
                  />
                </div>

                {analyzingStage ? (
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#FFB84D]">
                      <span>{analyzingStage}</span>
                      <span className="font-mono-num">{analyzingPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        className="h-full rounded-full bg-[#F5A623] transition-all duration-150"
                        style={{ width: `${analyzingPct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5A623] px-4 py-2 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Song (.mp3 / .wav / .ogg)</span>
                    </button>
                    {analyzedTrack && (
                      <button
                        type="button"
                        onClick={onClearPyromusical}
                        className="rounded-xl border border-white/12 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#9AA5B8] hover:bg-white/12 hover:text-[#F4F6FA]"
                      >
                        Clear Track
                      </button>
                    )}
                  </div>
                )}

                {uploadError && (
                  <p className="mt-3 text-xs font-semibold text-[#FB7185]">{uploadError}</p>
                )}
              </div>

              {/* Built-In Procedural Web Audio Demo Tracks */}
              <div className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#F4F6FA]">Instant Demo Tracks</h3>
                  <p className="mt-1 text-xs text-[#9AA5B8]">
                    Test full multi-band beat analysis &amp; auto-sync immediately with built-in Web Audio tracks.
                  </p>
                </div>

                <div className="mt-3 space-y-2">
                  {BUILT_IN_DEMO_TRACKS.map((demo) => (
                    <button
                      key={demo.id}
                      type="button"
                      disabled={Boolean(analyzingStage)}
                      onClick={() => void handleDemoClick(demo.id)}
                      className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-left transition-colors hover:border-[#F5A623]/60 hover:bg-white/[0.1] disabled:opacity-45"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-xs font-bold text-[#F4F6FA]">{demo.title}</p>
                        <p className="truncate text-[11px] text-[#9AA5B8]">{demo.subtitle}</p>
                      </div>
                      <span className="font-mono-num shrink-0 text-xs font-bold text-[#FFB84D]">
                        {formatDuration(demo.durationSeconds)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Detected Track Readout + Style Presets + Interactive Waveform */}
            {analyzedTrack ? (
              <div className="space-y-4 rounded-2xl border border-white/12 bg-white/[0.04] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div>
                    <h3 className="text-base font-bold text-[#F4F6FA]">{analyzedTrack.title}</h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono-num text-xs text-[#9AA5B8]">
                      <span>{formatDuration(analyzedTrack.durationSeconds)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-[#FFB84D]">{analyzedTrack.bpm} BPM</span>
                      <span aria-hidden="true">·</span>
                      <span>{analyzedTrack.beats.length} beat ticks</span>
                      <span aria-hidden="true">·</span>
                      <span>{cues.length} beat-synced cues</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayPyromusical(previewCursorSec)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5A623] px-4 py-2 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>
                          {previewCursorSec > 1
                            ? `Play from ${formatDuration(previewCursorSec)}`
                            : 'Play Synced Show'}
                        </span>
                      </button>
                    </div>
                    {lastChoreoSeed !== null && (
                      <p className="font-mono-num text-[11px] font-semibold text-[#34D399]">
                        Generated {lastChoreoCueCount} cues · Seed #{lastChoreoSeed}
                      </p>
                    )}
                  </div>
                </div>

                {/* Lightweight Choreography Fine-Tuning Bar right beside Re-Generate */}
                <div className="flex flex-wrap items-end gap-3 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5">
                  <label className="flex min-w-[190px] flex-1 flex-col gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#9AA5B8]">
                      Style Preset
                    </span>
                    <select
                      value={
                        PYROMUSICAL_STYLES.some((st) => st.id === pyromusicalStyle)
                          ? pyromusicalStyle
                          : 'balanced'
                      }
                      onChange={(e) => {
                        const nextStyle = e.target.value as PyromusicalStyle;
                        setPyromusicalStyle(nextStyle);
                        onRegeneratePyromusical(nextStyle, pyroChoreoDensity);
                      }}
                      className="h-9 rounded-lg border border-white/12 bg-[#0B101D] px-2.5 text-xs font-semibold text-[#F4F6FA] outline-none transition-colors hover:border-[#F5A623]/50 focus:border-[#F5A623]"
                      aria-label="Choreography Style Preset"
                    >
                      {PYROMUSICAL_STYLES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex w-[140px] flex-col gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#9AA5B8]">
                      Density
                    </span>
                    <select
                      value={pyroChoreoDensity}
                      onChange={(e) => {
                        const nextDensity = e.target.value as ChoreoDensity;
                        setPyroChoreoDensity(nextDensity);
                        onRegeneratePyromusical(pyromusicalStyle, nextDensity);
                      }}
                      className="h-9 rounded-lg border border-white/12 bg-[#0B101D] px-2.5 text-xs font-semibold text-[#F4F6FA] outline-none transition-colors hover:border-[#F5A623]/50 focus:border-[#F5A623]"
                      aria-label="Choreography Density"
                    >
                      {CHOREO_DENSITIES.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex min-w-[165px] flex-1 flex-col gap-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold uppercase tracking-wider text-[#9AA5B8]">
                        Beat Offset
                      </span>
                      <button
                        type="button"
                        onClick={() => setPyroSyncOffsetMs(0)}
                        className="font-mono-num font-bold text-[#FFB84D] hover:underline"
                        title="Reset beat offset to 0ms"
                      >
                        {pyroSyncOffsetMs >= 0 ? `+${pyroSyncOffsetMs}` : pyroSyncOffsetMs}ms
                      </button>
                    </div>
                    <div className="flex h-9 items-center">
                      <input
                        type="range"
                        min={-250}
                        max={250}
                        step={10}
                        value={pyroSyncOffsetMs}
                        onChange={(e) => setPyroSyncOffsetMs(Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623]"
                        aria-label="Beat Sync Offset (-250ms to +250ms)"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRegeneratePyromusical(pyromusicalStyle, pyroChoreoDensity)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.07] px-3.5 text-xs font-semibold text-[#F4F6FA] transition-colors hover:border-[#F5A623]/60 hover:bg-white/[0.14]"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[#FFB84D]" />
                    <span>Re-Generate Choreography</span>
                  </button>
                </div>

                {/* Interactive Canvas Waveform Timeline */}
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9AA5B8]">
                    <span className="font-bold text-[#F4F6FA]">
                      Interactive Waveform &amp; Beat-Grid Cue Map — Click Anywhere to Seek
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-mono-num text-[10.5px]">
                      <span className="text-[#CBD5E1]">HI · High Hero Shells</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#CBD5E1]">MID · Wing Pairs</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#CBD5E1]">LO · Sweeps &amp; Comets</span>
                    </div>
                  </div>
                  <WaveformTimelineCanvas
                    track={analyzedTrack}
                    cues={cues}
                    currentTime={activeWaveformTime}
                    isPlaying={showPlayback.isPlaying && showPlayback.isPyromusical}
                    onSeek={handleWaveformSeek}
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-center">
                <p className="text-sm font-semibold text-[#F4F6FA]">No track loaded yet</p>
                <p className="mt-1 text-xs text-[#9AA5B8]">
                  Upload an .mp3, .wav, or .ogg file above—or pick one of the built-in demo tracks—to see the beat grid and beat-locked fireworks choreography.
                </p>
              </div>
            )}

            {/* Independent Audio Mix Controls */}
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/12 bg-white/[0.04] p-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#F4F6FA]">
                    <Music className="h-3.5 w-3.5 text-[#FFB84D]" />
                    Music Volume
                  </span>
                  <span className="font-mono-num font-semibold text-[#9AA5B8]">
                    {Math.round(musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                  className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623]"
                  aria-label="Music Track Volume"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#F4F6FA]">
                    <Volume2 className="h-3.5 w-3.5 text-[#FFB84D]" />
                    Firework SFX
                  </span>
                  <span className="font-mono-num font-semibold text-[#9AA5B8]">
                    {Math.round(sfxVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={sfxVolume}
                  onChange={(e) => setSfxVolume(parseFloat(e.target.value))}
                  className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623]"
                  aria-label="Firework SFX Volume"
                />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11px]">
              <span className="text-[#9AA5B8]">
                Acoustic Timing:{' '}
                <strong className="text-[#F4F6FA]">
                  {realisticSfxDelay ? 'Speed-of-Sound Delay (343 m/s)' : 'Zero-Delay Arcade'}
                </strong>
              </span>
              <div className="flex overflow-hidden rounded-lg border border-white/12 bg-black/30 p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setRealisticSfxDelay(true)}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    realisticSfxDelay ? 'bg-[#F5A623] text-[#05070C]' : 'text-[#9AA5B8] hover:text-[#F4F6FA]'
                  }`}
                >
                  Realistic Delay
                </button>
                <button
                  type="button"
                  onClick={() => setRealisticSfxDelay(false)}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    !realisticSfxDelay ? 'bg-[#F5A623] text-[#05070C]' : 'text-[#9AA5B8] hover:text-[#F4F6FA]'
                  }`}
                >
                  Zero-Delay Arcade
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: FULL-LENGTH SHOW PRESETS (POP, CLASSICAL, ELECTRONIC, AMBIENT) */}
        {activeTab === 'presets' && (
          <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">
            <input
              ref={presetFileInputRef}
              type="file"
              accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                void handlePresetMp3Selected(file);
                e.target.value = '';
              }}
            />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#9AA5B8]">
                All {SHOW_PRESETS.length} presets run 4:00–12:00 across 7 choreographed acts with built-in genre-matched backing music, optional 30s previews, or local MP3 beat-sync.
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'pop', 'classical', 'electronic', 'ambient'] as const).map((g) => {
                  const count =
                    g === 'all'
                      ? SHOW_PRESETS.length
                      : SHOW_PRESETS.filter((p) => p.musicTrack.genre === g).length;
                  const label = g === 'all' ? 'All' : g.charAt(0).toUpperCase() + g.slice(1);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setPresetGenreFilter(g)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        presetGenreFilter === g
                          ? 'bg-[#F5A623] text-[#0A0E18]'
                          : 'border border-white/12 bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
                      }`}
                    >
                      {label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {!isSandbox && (
              <p className="mb-3 text-[11px] font-semibold text-[#FFB84D]">
                Presets fire directly using Festival Contract sponsorship in any mode.
              </p>
            )}

            <div className="grid grid-cols-1 gap-3">
              {filteredPresets.map((preset) => {
                const isLoaded = activePresetId === preset.id;
                const recVenue = preset.recommendedVenue ? VENUES[preset.recommendedVenue] : null;
                const isPreviewLoading = previewLoadingId === preset.id;
                const isPreviewPlaying = previewPlayingId === preset.id;
                const paired = pairedTracks[preset.id];
                const isPairingThis = pairingPresetId === preset.id;
                const notice = previewNotice[preset.id];
                return (
                  <div
                    key={preset.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                      isLoaded
                        ? 'border-[#F5A623]/75 bg-[#F5A623]/[0.10]'
                        : preset.isFlagship
                          ? 'border-[#FCD116]/45 bg-[#FCD116]/[0.05] hover:bg-[#FCD116]/[0.08]'
                          : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {preset.isFlagship && (
                            <span className="mb-1 inline-block text-[10px] font-bold uppercase tracking-wider text-[#FCD116]">
                              Flagship Showcase · Manila Bay
                            </span>
                          )}
                          <h3 className="text-sm font-bold text-[#F4F6FA]">{preset.name}</h3>
                        </div>
                        <span className="font-mono-num shrink-0 text-xs font-bold text-[#FFB84D]">
                          {formatDuration(paired ? paired.track.durationSeconds : preset.durationSeconds)}
                        </span>
                      </div>

                      <p className="mt-1 text-[11px] font-semibold text-[#E8C88B]">
                        {preset.blueprint.themeTitle}
                      </p>

                      <p className="mt-0.5 text-[11px] font-medium text-[#9AA5B8]">
                        {preset.recommendedBarges} barges · {preset.formation.replace('_', ' ')}
                        {recVenue ? ` · ${recVenue.name}` : ''}
                      </p>

                      <p className="mt-2 text-xs leading-relaxed text-[#9AA5B8]">
                        {preset.description}
                      </p>

                      <p className="mt-2 text-[11px] text-[#B8C4D9]">
                        <span className="font-semibold text-[#F4F6FA]">Finale:</span>{' '}
                        {preset.blueprint.finaleSignature.label} · {preset.blueprint.finaleSignature.silenceGapSec.toFixed(1)}s pause
                      </p>

                      <div className="mt-2.5 rounded-xl border border-white/10 bg-black/20 px-2.5 py-2 text-[11px]">
                        <div className="flex items-center gap-1.5 font-semibold text-[#F4F6FA]">
                          <Music className="h-3 w-3 shrink-0 text-[#FFB84D]" />
                          <span className="truncate">{preset.musicTrack.suggestedTrackTitle}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-[#9AA5B8]">
                          {preset.musicTrack.genre.charAt(0).toUpperCase() + preset.musicTrack.genre.slice(1)} ·{' '}
                          {preset.musicTrack.bpm} BPM · {preset.musicTrack.mood}
                        </p>
                      </div>

                      {isPairingThis && pairingProgress && (
                        <div className="mt-2 rounded-xl border border-[#F5A623]/40 bg-[#F5A623]/10 px-2.5 py-1.5 text-[10px]">
                          <div className="flex items-center justify-between font-semibold text-[#FFB84D]">
                            <span className="truncate">{pairingProgress.stage}</span>
                            <span className="font-mono-num ml-2">{pairingProgress.pct}%</span>
                          </div>
                          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-[#F5A623] transition-all"
                              style={{ width: `${pairingProgress.pct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {paired && !isPairingThis && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/12 px-2.5 py-1.5 text-[11px] text-[#E0F2FE]">
                          <span className="truncate font-semibold">
                            ♪ {paired.fileName} · {paired.track.bpm} BPM
                          </span>
                          <button
                            type="button"
                            onClick={() => onClearPairedPreset(preset.id)}
                            className="shrink-0 rounded p-0.5 text-[#BAE6FD] transition-colors hover:bg-white/15 hover:text-white"
                            title="Remove paired MP3"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      )}

                      {(preset.isFlagship || paired) && (
                        <div className="mt-2.5 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold uppercase tracking-wider text-[#9AA5B8]">
                              Live Beat Offset
                            </span>
                            <button
                              type="button"
                              onClick={() => setPyroSyncOffsetMs(0)}
                              className="font-mono-num font-bold text-[#FFB84D] hover:underline"
                              title="Reset beat offset to 0ms"
                            >
                              {pyroSyncOffsetMs >= 0 ? `+${pyroSyncOffsetMs}` : pyroSyncOffsetMs}ms
                            </button>
                          </div>
                          <input
                            type="range"
                            min={-250}
                            max={250}
                            step={5}
                            value={pyroSyncOffsetMs}
                            onChange={(e) => setPyroSyncOffsetMs(Number(e.target.value))}
                            className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#FCD116]"
                            aria-label="Live Beat Offset (-250ms to +250ms)"
                          />
                        </div>
                      )}

                      <p className="mt-2 text-[11px] font-medium text-[#9AA5B8]/80">
                        {preset.tags.join(' · ')}
                      </p>

                      {notice && (
                        <p className="mt-1.5 text-[10px] font-medium text-[#FFB84D]">
                          {notice}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            stopPreviewAudio();
                            onPlayPresetNow(preset.id);
                          }}
                          disabled={isPairingThis}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#F5A623] px-3 py-1.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:opacity-50"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>{paired ? 'Play with Paired MP3' : 'Play with Music'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadPresetToEditor(preset)}
                          className="rounded-xl border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[#F4F6FA] transition-colors hover:bg-white/[0.12]"
                        >
                          Edit Cues
                        </button>
                        {recVenue && recVenue.id !== activeVenueId && (
                          <button
                            type="button"
                            onClick={() => travelToVenue(recVenue.id)}
                            className="rounded-xl border border-white/12 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-[#FFB84D] transition-colors hover:bg-white/12"
                            title={`Travel to ${recVenue.name}`}
                          >
                            Go {recVenue.name.split(' ')[0]}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleTogglePreviewTrack(preset)}
                          disabled={isPreviewLoading}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-[#F4F6FA] transition-colors hover:bg-white/10 disabled:opacity-50"
                        >
                          {isPreviewPlaying ? (
                            <Square className="h-2.5 w-2.5 fill-current text-[#FFB84D]" />
                          ) : (
                            <Volume2 className="h-3 w-3 text-[#FFB84D]" />
                          )}
                          <span>
                            {isPreviewLoading
                              ? 'Looking up...'
                              : isPreviewPlaying
                                ? 'Stop Preview'
                                : 'Preview Track'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePairPresetMp3Click(preset)}
                          disabled={Boolean(pairingPresetId)}
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            preset.isFlagship && !paired
                              ? 'border-[#FCD116]/55 bg-[#FCD116]/15 text-[#FFF3B0] hover:bg-[#FCD116]/25'
                              : 'border-white/12 bg-white/[0.04] text-[#F4F6FA] hover:bg-white/10'
                          }`}
                          title={preset.pairAudioHint ?? 'Pair local audio file'}
                        >
                          <Upload className="h-3 w-3 text-[#FFB84D]" />
                          <span>
                            {paired
                              ? 'Replace MP3'
                              : preset.isFlagship
                                ? 'Pair Local MP3 (04:25)'
                                : 'Pair Local MP3'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: CUSTOM BARGE RIG & FORMATION STUDIO (1–14 BARGES) */}
        {activeTab === 'barges' && (
          <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-4">
                <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-3 py-2 text-[11px]">
                    <div>
                      <span className="font-bold text-[#67E8F9]">
                        {isSandbox ? 'Sandbox SMPTE Fleet' : `Rig Tier ${rigTier}/5 · ${activeRigSpec.name}`}
                      </span>
                      <span className="text-[#CBD5E1]">
                        {' '}· {isSandbox ? 'Satellite SMPTE Network (1–14 barges)' : `${activeRigSpec.controllerName} (max ${maxBargesAllowed} ${maxBargesAllowed === 1 ? 'rig' : 'barges'})`}
                      </span>
                    </div>
                    {!isSandbox && rigTier < 5 && (
                      <button
                        type="button"
                        onClick={() => setActiveModal('shop')}
                        className="rounded-lg bg-[#22D3EE] px-2.5 py-1 text-[10px] font-bold text-[#051018] hover:bg-[#67E8F9]"
                      >
                        Upgrade Rig in Shop
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-[#F4F6FA]">
                        Quick Formation Generator (1–{maxBargesAllowed} {maxBargesAllowed === 1 ? 'Rig' : 'Barges'})
                      </h3>
                      <p className="text-[11px] text-[#9AA5B8]">
                        Choose barge count and geometric rig layout, then fine-tune individual barge positions on the harbor map.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs font-bold text-[#FFB84D]">
                        {clampedFormationCount} {clampedFormationCount === 1 ? 'rig' : 'barges'}
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={maxBargesAllowed}
                        step={1}
                        value={clampedFormationCount}
                        disabled={maxBargesAllowed <= 1}
                        onChange={(e) => setFormationCount(Number(e.target.value))}
                        className="h-1.5 w-28 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623] disabled:opacity-40"
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {FORMATION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFormationStyle(opt.id);
                          applyBargeFormation(clampedFormationCount, opt.id);
                        }}
                        className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                          formationStyle === opt.id
                            ? 'border-[#F5A623] bg-[#F5A623] text-[#0A0E18]'
                            : 'border-white/10 bg-white/[0.05] text-[#F4F6FA] hover:bg-white/10'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div
                          className={`text-[10px] ${
                            formationStyle === opt.id ? 'text-[#0A0E18]/80' : 'text-[#9AA5B8]'
                          }`}
                        >
                          {opt.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Interactive Top-Down 2D Harbor Barge Map */}
                <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F4F6FA]">
                      <Compass className="h-3.5 w-3.5 text-[#FFB84D]" />
                      <span>Interactive Harbor Map — Drag Barges Live</span>
                    </span>
                    <button
                      type="button"
                      onClick={addCustomBarge}
                      disabled={floatingBarges.length >= maxBargesAllowed}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#F5A623] px-3 py-1 text-[11px] font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:opacity-35"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Barge</span>
                    </button>
                  </div>

                  <div
                    ref={mapRef}
                    onPointerMove={handleMapPointerMove}
                    onPointerUp={() => setDraggingBargeId(null)}
                    onPointerLeave={() => setDraggingBargeId(null)}
                    className="relative h-60 w-full select-none overflow-hidden rounded-xl border border-white/15 bg-[#081020]"
                  >
                    <div className="pointer-events-none absolute inset-0 opacity-20">
                      <div className="absolute inset-y-0 left-1/2 w-px bg-[#93C5FD]" />
                      <div className="absolute inset-x-0 top-1/3 h-px bg-[#93C5FD]" />
                      <div className="absolute inset-x-0 top-2/3 h-px bg-[#93C5FD]" />
                    </div>

                    <div className="pointer-events-none absolute left-3 top-2 text-[10px] font-semibold tracking-wide text-[#9AA5B8]">
                      OPEN BAY / SKYLINE HORIZON (Z = -110m)
                    </div>
                    <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-lg bg-white/10 px-3 py-0.5 text-[10px] font-semibold text-[#F4F6FA]">
                      WATERFRONT PROMENADE &amp; BOUTIQUE (VIEWPOINT)
                    </div>

                    {barges.map((b, idx) => {
                      const leftPct = Math.max(4, Math.min(96, ((b.position[0] + 95) / 190) * 100));
                      const topPct = Math.max(8, Math.min(86, ((b.position[2] + 110) / 78) * 100));
                      const isFloating = b.mountType === 'barge';
                      const isDragging = draggingBargeId === b.id;

                      return (
                        <div
                          key={b.id}
                          onPointerDown={(e) => {
                            if (!isFloating) return;
                            e.stopPropagation();
                            setDraggingBargeId(b.id);
                          }}
                          style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 select-none ${
                            isFloating ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                          }`}
                          title={`${b.label} (${Math.round(b.position[0])}m, ${Math.round(b.position[2])}m) · Fan: ${b.fanMode}`}
                        >
                          <div
                            className={`flex h-7 min-w-[28px] items-center justify-center rounded-lg border px-1.5 font-mono-num text-[10px] font-bold shadow-md transition-transform ${
                              isDragging
                                ? 'scale-115 border-[#FFB84D] bg-[#F5A623] text-[#0A0E18]'
                                : isFloating
                                  ? 'border-[#F5A623] bg-[#162033] text-[#FFB84D] hover:border-white'
                                  : 'border-[#38BDF8] bg-[#0F2942] text-[#BAE6FD]'
                            }`}
                          >
                            {isFloating ? `B${idx + 1}` : b.mountType === 'bridge' ? 'BR' : 'TW'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#F4F6FA]">
                    Active Launch Stations ({barges.length})
                  </h3>
                  <span className="text-[11px] text-[#9AA5B8]">Toggle angled fans per rig</span>
                </div>

                <div className="pyro-scroll max-h-[380px] space-y-2 overflow-y-auto pr-1">
                  {barges.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#F4F6FA]">{b.label}</p>
                          <p className="font-mono-num text-[10px] text-[#9AA5B8]">
                            X {Math.round(b.position[0])}m · Z {Math.round(b.position[2])}m · {b.mountType}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => cycleBargeFanMode(b.id)}
                            className="rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold text-[#F4F6FA] transition-colors hover:bg-white/12"
                            title="Cycle mortar rack fan mode"
                          >
                            {b.fanMode === 'straight'
                              ? 'Straight'
                              : b.fanMode === 'fan_out'
                                ? 'Fan Out'
                                : 'Cross In'}
                          </button>
                          {b.mountType === 'barge' && (
                            <button
                              type="button"
                              onClick={() => removeCustomBarge(b.id)}
                              disabled={floatingBarges.length <= 1}
                              className="rounded-lg p-1 text-[#9AA5B8] hover:bg-white/10 hover:text-[#FB7185] disabled:opacity-30"
                              aria-label={`Remove ${b.label}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-[10px] text-[#9AA5B8]">Angle</span>
                        <input
                          type="range"
                          min={-0.32}
                          max={0.32}
                          step={0.02}
                          value={b.angleOffset}
                          onChange={(e) => updateBargeAngle(b.id, parseFloat(e.target.value))}
                          className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623]"
                        />
                        <span className="font-mono-num w-10 text-right text-[10px] font-semibold text-[#F4F6FA]">
                          {Math.round(b.angleOffset * 57.3)}°
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
        {/* Sticky Primary Action Footer for Auto-Sync / Show Launch */}
        {activeTab === 'pyromusical' && (
          <div className="shrink-0 border-t border-white/10 bg-[#0A0F1A]/95 px-4 py-3">
            {analyzedTrack ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onRegeneratePyromusical(pyromusicalStyle, pyroChoreoDensity)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.07] py-2.5 text-xs font-semibold text-[#F4F6FA] transition-colors hover:border-[#F5A623]/60 hover:bg-white/[0.14]"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[#FFB84D]" />
                  <span>Re-Generate</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPlayPyromusical(previewCursorSec)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5A623] py-2.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D]"
                >
                  <Play className="h-3.5 w-3.5 fill-current shrink-0" />
                  <span>{previewCursorSec > 1 ? `Play ${formatDuration(previewCursorSec)}` : 'Play Synced'}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5A623] py-2.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D]"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" />
                <span>Pair Local MP3 / WAV / OGG</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
