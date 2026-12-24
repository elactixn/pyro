import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  Clipboard,
  Copy,
  Download,
  Film,
  Flame,
  GripHorizontal,
  Layers,
  Magnet,
  Maximize2,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Search,
  Sparkles,
  Square,
  Star,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FIREWORK_BY_ID, FIREWORK_CATALOG } from '../data/catalog';
import { CHEMICAL_SALT_LIST, CHEMICAL_SALTS } from '../data/chemicals';
import { SHOW_PRESET_BY_ID } from '../data/showPresets';
import { getVenueBarges, useGameStore } from '../state/useGameStore';
import {
  AnalyzedTrack,
  ChemicalSaltId,
  FireworkItem,
  ShowCue,
} from '../types/pyro';
import {
  buildPyroShowExportJson,
  validateAndParsePyroJson,
} from '../utils/securityValidators';
import { CatalogThumb } from './CatalogThumb';

type SnapDivision = 'off' | '1/4' | '1/8' | '1/16';
type TrayTab = 'shells' | 'slices' | 'custom' | 'drones' | 'favorites';
type CaliberChip = 'all' | 'small' | 'medium' | 'large' | 'giant';

interface FWsimTimelineWorkspaceProps {
  pairedTracks: Record<string, { fileName: string; track: AnalyzedTrack }>;
  onLaunchShow: () => void;
  onPlayPyromusical: (startAtSeconds?: number) => void;
  onTogglePause: () => void;
  onStopShow: () => void;
  onSeekShow: (seconds: number) => void;
  onTestFire: (itemId: string, chemicalId: ChemicalSaltId) => void;
  onSwitchDrawerTab: (tab: 'pyromusical' | 'presets' | 'barges') => void;
  onMinimizeToPreview: () => void;
  onOpenExportVideo: () => void;
}

const GROUND_INSTANT_EFFECTS = new Set([
  'ground_mine',
  'fountain',
  'comet_slice',
  'z_fan',
  'w_shape',
  'cake_25',
  'cake_49',
  'cake_100',
  'cake_200',
  'roman_candle',
  'drone_formation',
]);

function computeItemRiseSec(item: FireworkItem | undefined): number {
  if (!item || GROUND_INSTANT_EFFECTS.has(item.effectType)) return 0;
  const ballistic = Math.sqrt((2 * Math.max(24, item.burstAltitude)) / 9.8);
  return Number(Math.max(1.35, Math.min(3.75, ballistic * 0.58)).toFixed(3));
}

function isSliceCue(cue: ShowCue, item: FireworkItem | undefined): boolean {
  return Boolean(
    cue.emitterPattern ||
      item?.effectType === 'comet_slice' ||
      item?.effectType === 'w_shape' ||
      item?.effectType === 'z_fan' ||
      item?.id === 'sp_stadium_comet_vwall',
  );
}

function isDroneCue(cue: ShowCue, item: FireworkItem | undefined): boolean {
  return Boolean(cue.droneFormation || item?.effectType === 'drone_formation' || item?.droneFormation);
}

function formatTimecodeMs(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function formatShortSec(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const DRONE_LABELS: Record<string, string> = {
  dove: 'Golden Dove',
  sampaguita: 'Sampaguita',
  barong_salakot: 'Barong & Salakot',
  haribon: 'Haribon Eagle',
  philippine_sun: '8-Ray Sun',
  three_stars: 'Three Stars',
  pilipinas_text: 'PILIPINAS',
  off: 'Disperse',
};

const TRAY_TABS: Array<{ id: TrayTab; label: string }> = [
  { id: 'shells', label: 'Shells' },
  { id: 'slices', label: 'W/V/Z Slices' },
  { id: 'custom', label: 'Custom Effects' },
  { id: 'drones', label: 'Drone Icons' },
  { id: 'favorites', label: 'Favorites' },
];

const HEADER_COL_W = 152;
const LANE_H = 34;

export const FWsimTimelineWorkspace: React.FC<FWsimTimelineWorkspaceProps> = ({
  pairedTracks,
  onLaunchShow,
  onPlayPyromusical,
  onTogglePause,
  onStopShow,
  onSeekShow,
  onTestFire,
  onSwitchDrawerTab,
  onMinimizeToPreview,
  onOpenExportVideo,
}) => {
  const activeVenueId = useGameStore((s) => s.activeVenueId);
  const customBargesByVenue = useGameStore((s) => s.customBargesByVenue);
  const gameMode = useGameStore((s) => s.gameMode);
  const rigTier = useGameStore((s) => s.rigTier);
  const cues = useGameStore((s) => s.cues);
  const activePresetId = useGameStore((s) => s.activePresetId);
  const activeActs = useGameStore((s) => s.activeActs);
  const analyzedTrack = useGameStore((s) => s.analyzedTrack);
  const showPlayback = useGameStore((s) => s.showPlayback);
  const favoriteItemIds = useGameStore((s) => s.favoriteItemIds);

  const setCues = useGameStore((s) => s.setCues);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const toggleFavoriteItem = useGameStore((s) => s.toggleFavoriteItem);
  const saveTimelineDraft = useGameStore((s) => s.saveTimelineDraft);
  const importValidatedShow = useGameStore((s) => s.importValidatedShow);
  const setStatusMessage = useGameStore((s) => s.setStatusMessage);

  const barges = useMemo(
    () =>
      getVenueBarges({ activeVenueId, customBargesByVenue, gameMode, rigTier })
        .slice()
        .sort((a, b) => a.position[0] - b.position[0]),
    [activeVenueId, customBargesByVenue, gameMode, rigTier],
  );

  const activePreset = activePresetId ? SHOW_PRESET_BY_ID[activePresetId] : null;
  const pairedForPreset = activePresetId ? pairedTracks[activePresetId] : undefined;
  const effectiveTrack = analyzedTrack ?? pairedForPreset?.track ?? null;
  const effectiveActs = activeActs.length > 0 ? activeActs : activePreset?.acts ?? [];
  const cameraKeyframes = activePreset?.cameraKeyframes ?? [];
  const bpm = effectiveTrack?.bpm ?? activePreset?.musicTrack.bpm ?? 122;

  const totalDuration = useMemo(() => {
    const presetDur = activePreset?.durationSeconds ?? 0;
    const trackDur = effectiveTrack?.durationSeconds ?? 0;
    const lastCueSec = cues.reduce((m, c) => Math.max(m, c.beatTime ?? c.timeSeconds), 30);
    return Math.max(60, Math.ceil(Math.max(presetDur, trackDur, lastCueSec + 10)));
  }, [activePreset, effectiveTrack, cues]);

  // Split-screen preview height (% of viewport, resizable)
  const [previewHeightPct, setPreviewHeightPct] = useState(34);
  const [isMinimizedBar, setIsMinimizedBar] = useState(false);

  // Transport, Zoom, Beat Snap, Loop & Local Cursor
  const [zoom, setZoom] = useState(2); // 1..8
  const [snapDiv, setSnapDiv] = useState<SnapDivision>('1/4');
  const [localPlayhead, setLocalPlayhead] = useState(0);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStart, setLoopStart] = useState(91);
  const [loopEnd, setLoopEnd] = useState(120);

  // Undo / Redo & Selection / Clipboard
  const [undoStack, setUndoStack] = useState<ShowCue[][]>([]);
  const [redoStack, setRedoStack] = useState<ShowCue[][]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [clipboardCues, setClipboardCues] = useState<ShowCue[]>([]);

  // Bottom Catalog Tray Filters & Armed Brush
  const [trayTab, setTrayTab] = useState<TrayTab>('shells');
  const [caliberChip, setCaliberChip] = useState<CaliberChip>('all');
  const [colorFilter, setColorFilter] = useState<ChemicalSaltId | 'all'>('all');
  const [traySearch, setTraySearch] = useState('');
  const [armedItemId, setArmedItemId] = useState<string>('ph_parol_kaleidoscope');

  // Dragging state for moving cues directly on timeline
  const [dragState, setDragState] = useState<{
    leadCueId: string;
    startClientX: number;
    startClientY: number;
    deltaSec: number;
    deltaBargeIdx: number;
    isSliceOrDrone: boolean;
  } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const splitDraggingRef = useRef(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const initialCuesCountRef = useRef(cues.length);

  // Auto-save timeline draft on edits (debounced 2.5s) for crash recovery
  useEffect(() => {
    if (cues.length === 0) return;
    if (cues.length === initialCuesCountRef.current && undoStack.length === 0) return;
    const timer = window.setTimeout(() => {
      saveTimelineDraft();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [cues, undoStack.length, saveTimelineDraft]);

  const handleExportPyroJson = useCallback(() => {
    const title = activePreset?.name ?? effectiveTrack?.title ?? 'Custom Pyro Empire Show';
    const json = buildPyroShowExportJson({
      title,
      venueId: activeVenueId,
      audioFileName: effectiveTrack?.title ?? pairedForPreset?.fileName ?? null,
      cues,
    });
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) || 'pyro-show';
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}.pyro.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage(`Exported ${cues.length} cues to ${slug}.pyro.json`);
  }, [
    activePreset?.name,
    effectiveTrack?.title,
    activeVenueId,
    cues,
    pairedForPreset?.fileName,
    setStatusMessage,
  ]);

  const handleImportPyroFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) {
        setStatusMessage('Import rejected: .pyro.json file exceeds 4 MB limit.');
        return;
      }
      try {
        const text = await file.text();
        const result = validateAndParsePyroJson(text, barges);
        if (!result.ok) {
          setStatusMessage(`Import blocked: ${result.error}`);
          return;
        }
        setUndoStack((prev) => [...prev.slice(-29), cues]);
        setRedoStack([]);
        importValidatedShow(result.data, Boolean(effectiveTrack));
      } catch {
        setStatusMessage('Unable to read the selected .pyro.json file.');
      }
    },
    [barges, cues, effectiveTrack, importValidatedShow, setStatusMessage],
  );

  const pxPerSec = 18 * zoom;
  const timelineWidthPx = Math.max(960, Math.ceil(totalDuration * pxPerSec) + 80);
  const currentTime = showPlayback.isPlaying ? showPlayback.elapsed : localPlayhead;
  const favoriteSet = useMemo(() => new Set(favoriteItemIds), [favoriteItemIds]);

  // Keep local playhead aligned when live playback advances
  useEffect(() => {
    if (showPlayback.isPlaying) {
      setLocalPlayhead(showPlayback.elapsed);
    }
  }, [showPlayback.isPlaying, showPlayback.elapsed]);

  // Loop Region enforcement during playback
  useEffect(() => {
    if (!loopEnabled || !showPlayback.isPlaying || showPlayback.isPaused) return;
    if (loopEnd > loopStart + 0.5 && showPlayback.elapsed >= loopEnd) {
      onSeekShow(loopStart);
    }
  }, [loopEnabled, loopStart, loopEnd, showPlayback.isPlaying, showPlayback.isPaused, showPlayback.elapsed, onSeekShow]);

  // Beat snap quantization helper
  const quantizeSec = useCallback(
    (rawSec: number): number => {
      const clamped = Math.max(0, Math.min(totalDuration - 0.1, rawSec));
      if (snapDiv === 'off') return Number(clamped.toFixed(3));
      const beatSec = 60 / Math.max(60, Math.min(200, bpm));
      const step =
        snapDiv === '1/4' ? beatSec : snapDiv === '1/8' ? beatSec * 0.5 : beatSec * 0.25;
      return Number((Math.round(clamped / step) * step).toFixed(3));
    },
    [bpm, snapDiv, totalDuration],
  );

  const commitCuesWithHistory = useCallback(
    (nextCues: ShowCue[]) => {
      setUndoStack((prev) => [...prev.slice(-29), cues]);
      setRedoStack([]);
      setCues(nextCues, true);
    },
    [cues, setCues],
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r.slice(-29), cues]);
    setCues(prev, true);
  }, [undoStack, cues, setCues]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u.slice(-29), cues]);
    setCues(next, true);
  }, [redoStack, cues, setCues]);

  // Insert an item at a given burst timestamp & target barge
  const insertItemAt = useCallback(
    (itemId: string, targetBurstTime: number, targetBargeId?: string) => {
      const item = FIREWORK_BY_ID[itemId] ?? FIREWORK_CATALOG[0];
      if (!item) return;
      const snappedBurst = quantizeSec(targetBurstTime);
      const rise = computeItemRiseSec(item);
      const isGround = rise <= 0.05;
      const effectiveRise = isGround ? 0 : Math.min(rise, Math.max(0.35, snappedBurst));
      const launchTime = isGround ? snappedBurst : Math.max(0, Number((snappedBurst - effectiveRise).toFixed(3)));
      const midBarge = barges[Math.floor(barges.length / 2)] ?? barges[0];
      const bargeId = targetBargeId ?? midBarge?.id ?? 'barge_0';

      const inferredPattern =
        item.effectType === 'w_shape' || item.id === 'us_w_shape_zipper'
          ? 'W_SHAPE'
          : item.effectType === 'z_fan' || item.id === 'us_z_fan_comet_zipper'
            ? 'Z_ZIPPER'
            : item.id === 'sp_stadium_comet_vwall'
              ? 'V_SHAPE'
              : undefined;

      const newCue: ShowCue = {
        id: `fw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        bargeId,
        timeSeconds: launchTime,
        launchTime,
        beatTime: snappedBurst,
        riseTime: isGround ? undefined : effectiveRise,
        itemId: item.id,
        chemicalId: item.defaultChemical,
        caliberInches: item.caliberInches,
        emitterPattern: inferredPattern,
        patternColors: inferredPattern ? [item.defaultChemical, item.secondaryColor ?? 'sodium', 'titanium'] : undefined,
        zipperStepMs: inferredPattern === 'Z_ZIPPER' ? 80 : undefined,
        droneFormation: item.droneFormation,
        droneDurationSec: item.droneFormation ? item.duration : undefined,
      };
      commitCuesWithHistory([...cues, newCue]);
      setSelectedIds(new Set([newCue.id]));
    },
    [barges, cues, commitCuesWithHistory, quantizeSec],
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    commitCuesWithHistory(cues.filter((c) => !selectedIds.has(c.id)));
    setSelectedIds(new Set());
  }, [selectedIds, cues, commitCuesWithHistory]);

  const handleDeleteOne = useCallback(
    (cueId: string) => {
      commitCuesWithHistory(cues.filter((c) => c.id !== cueId));
      setSelectedIds((prev) => {
        if (!prev.has(cueId)) return prev;
        const next = new Set(prev);
        next.delete(cueId);
        return next;
      });
    },
    [cues, commitCuesWithHistory],
  );

  const handleCopySelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    const picked = cues.filter((c) => selectedIds.has(c.id));
    if (picked.length > 0) setClipboardCues(picked);
  }, [selectedIds, cues]);

  const handlePasteAtPlayhead = useCallback(() => {
    if (clipboardCues.length === 0) return;
    const minBurst = clipboardCues.reduce((m, c) => Math.min(m, c.beatTime ?? c.timeSeconds), Infinity);
    const offset = quantizeSec(currentTime) - minBurst;
    const created: ShowCue[] = clipboardCues.map((c) => {
      const oldBurst = c.beatTime ?? c.timeSeconds;
      const newBurst = Math.max(0, Math.min(totalDuration - 0.1, Number((oldBurst + offset).toFixed(3))));
      const rise = c.riseTime ?? computeItemRiseSec(FIREWORK_BY_ID[c.itemId]);
      const newLaunch = rise > 0 ? Math.max(0, Number((newBurst - rise).toFixed(3))) : newBurst;
      return {
        ...c,
        id: `fw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        timeSeconds: newLaunch,
        launchTime: newLaunch,
        beatTime: newBurst,
      };
    });
    commitCuesWithHistory([...cues, ...created]);
    setSelectedIds(new Set(created.map((c) => c.id)));
  }, [clipboardCues, currentTime, totalDuration, cues, commitCuesWithHistory, quantizeSec]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    const picked = cues.filter((c) => selectedIds.has(c.id));
    const beatShift = Number((60 / Math.max(60, bpm)).toFixed(3));
    const created: ShowCue[] = picked.map((c) => {
      const oldBurst = c.beatTime ?? c.timeSeconds;
      const newBurst = Math.min(totalDuration - 0.1, Number((oldBurst + beatShift).toFixed(3)));
      const rise = c.riseTime ?? computeItemRiseSec(FIREWORK_BY_ID[c.itemId]);
      const newLaunch = rise > 0 ? Math.max(0, Number((newBurst - rise).toFixed(3))) : newBurst;
      return {
        ...c,
        id: `fw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        timeSeconds: newLaunch,
        launchTime: newLaunch,
        beatTime: newBurst,
      };
    });
    commitCuesWithHistory([...cues, ...created]);
    setSelectedIds(new Set(created.map((c) => c.id)));
  }, [selectedIds, cues, bpm, totalDuration, commitCuesWithHistory]);

  // Keyboard shortcuts (Ctrl/Cmd+Z, Y, C, V, D, Delete, Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopySelected();
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePasteAtPlayhead();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.size > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleCopySelected, handlePasteAtPlayhead, handleDuplicateSelected, handleDeleteSelected, selectedIds.size]);

  // Split divider drag handlers
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!splitDraggingRef.current) return;
      const pct = (e.clientY / Math.max(400, window.innerHeight)) * 100;
      setPreviewHeightPct(Math.max(16, Math.min(62, pct)));
    };
    const onUp = () => {
      splitDraggingRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  // Cue drag-to-move (horizontal time + vertical barge lane)
  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - dragState.startClientX;
      const dy = e.clientY - dragState.startClientY;
      const rawDeltaSec = dx / pxPerSec;
      const deltaBargeIdx = dragState.isSliceOrDrone ? 0 : Math.round(dy / LANE_H);
      setDragState((prev) => (prev ? { ...prev, deltaSec: rawDeltaSec, deltaBargeIdx } : null));
    };
    const onUp = () => {
      if (Math.abs(dragState.deltaSec) > 0.02 || dragState.deltaBargeIdx !== 0) {
        const moveSet = selectedIds.has(dragState.leadCueId)
          ? selectedIds
          : new Set([dragState.leadCueId]);
        const nextCues = cues.map((c) => {
          if (!moveSet.has(c.id)) return c;
          const oldBurst = c.beatTime ?? c.timeSeconds;
          const newBurst = quantizeSec(oldBurst + dragState.deltaSec);
          const rise = c.riseTime ?? computeItemRiseSec(FIREWORK_BY_ID[c.itemId]);
          const newLaunch = rise > 0 ? Math.max(0, Number((newBurst - rise).toFixed(3))) : newBurst;
          let nextBargeId = c.bargeId;
          if (!dragState.isSliceOrDrone && dragState.deltaBargeIdx !== 0 && barges.length > 0) {
            const curIdx = barges.findIndex((b) => b.id === c.bargeId);
            if (curIdx >= 0) {
              const nextIdx = Math.max(0, Math.min(barges.length - 1, curIdx + dragState.deltaBargeIdx));
              nextBargeId = barges[nextIdx].id;
            }
          }
          return {
            ...c,
            bargeId: nextBargeId,
            timeSeconds: newLaunch,
            launchTime: newLaunch,
            beatTime: newBurst,
          };
        });
        commitCuesWithHistory(nextCues);
      }
      setDragState(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, pxPerSec, selectedIds, cues, barges, quantizeSec, commitCuesWithHistory]);

  // Partition cues cleanly into Barge lanes, W/V/Z Slices lane, and Drone Swarm lane
  const { bargeCueMap, sliceCues, droneCues } = useMemo(() => {
    const map: Record<string, ShowCue[]> = {};
    for (const b of barges) map[b.id] = [];
    const slices: ShowCue[] = [];
    const drones: ShowCue[] = [];
    const fallbackBarge = barges[0]?.id ?? '';

    for (const cue of cues) {
      const item = FIREWORK_BY_ID[cue.itemId];
      if (isDroneCue(cue, item)) {
        drones.push(cue);
      } else if (isSliceCue(cue, item)) {
        slices.push(cue);
      } else {
        const key = map[cue.bargeId] ? cue.bargeId : fallbackBarge;
        if (key && map[key]) map[key].push(cue);
      }
    }
    return { bargeCueMap: map, sliceCues: slices, droneCues: drones };
  }, [cues, barges]);

  // Filtered Bottom Catalog Tray items (capped at 72 cards for instant 60fps horizontal scrolling)
  const trayItems = useMemo(() => {
    const q = traySearch.trim().toLowerCase();
    return FIREWORK_CATALOG.filter((item) => {
      if (trayTab === 'drones' && item.effectType !== 'drone_formation') return false;
      if (trayTab === 'custom' && !item.id.startsWith('ph_')) return false;
      if (trayTab === 'favorites' && !favoriteSet.has(item.id)) return false;
      if (
        trayTab === 'slices' &&
        item.effectType !== 'comet_slice' &&
        item.effectType !== 'w_shape' &&
        item.effectType !== 'z_fan' &&
        item.id !== 'sp_stadium_comet_vwall'
      ) {
        return false;
      }
      if (
        trayTab === 'shells' &&
        (item.effectType === 'drone_formation' ||
          item.effectType === 'comet_slice' ||
          item.effectType === 'w_shape' ||
          item.effectType === 'z_fan' ||
          item.id === 'sp_stadium_comet_vwall')
      ) {
        return false;
      }
      if (caliberChip === 'small' && item.caliberInches > 3) return false;
      if (caliberChip === 'medium' && (item.caliberInches < 4 || item.caliberInches > 6)) return false;
      if (caliberChip === 'large' && (item.caliberInches < 7 || item.caliberInches > 10)) return false;
      if (caliberChip === 'giant' && item.caliberInches < 11) return false;
      if (colorFilter !== 'all' && item.defaultChemical !== colorFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.origin.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    }).slice(0, 72);
  }, [trayTab, caliberChip, colorFilter, traySearch, favoriteSet]);

  // Waveform peaks (uses real analyzed audio peaks or deterministic musical contour)
  const waveformPeaks = useMemo(() => {
    if (effectiveTrack?.waveformPeaks && effectiveTrack.waveformPeaks.length > 0) {
      return effectiveTrack.waveformPeaks;
    }
    const count = 240;
    const arr: number[] = [];
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const env =
        u < 0.08 ? 0.25 + u * 5 : u > 0.92 ? 0.95 : 0.45 + 0.35 * Math.sin(u * Math.PI * 7) + 0.18 * Math.cos(u * 39);
      arr.push(Math.max(0.12, Math.min(1, env)));
    }
    return arr;
  }, [effectiveTrack]);

  const handleScrubTime = (sec: number) => {
    const clamped = Math.max(0, Math.min(totalDuration - 0.1, sec));
    setLocalPlayhead(clamped);
    if (showPlayback.isPlaying) {
      onSeekShow(clamped);
    }
  };

  const handlePlayButton = () => {
    if (showPlayback.isPlaying) {
      onTogglePause();
    } else if (analyzedTrack) {
      onPlayPyromusical(localPlayhead);
    } else {
      onLaunchShow();
    }
  };

  const secFromLanePointerEvent = (e: React.MouseEvent<HTMLDivElement>): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    return x / pxPerSec;
  };

  // Minimized floating strip mode so director can inspect the full-screen 3D bay & jump right back into DAW
  if (isMinimizedBar) {
    return (
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-white/15 bg-[#080d1a]/92 px-4 py-2 text-xs text-slate-100 shadow-2xl backdrop-blur-xl"
      >
        <span className="font-bold text-amber-300">FWsim Sequencer</span>
        <span className="font-mono-num text-slate-300">{formatTimecodeMs(currentTime)}</span>
        <button
          type="button"
          onClick={handlePlayButton}
          className="inline-flex items-center gap-1 rounded-lg bg-[#F5A623] px-2.5 py-1 font-bold text-[#0A0E18] hover:bg-[#FFB84D]"
        >
          {showPlayback.isPlaying && !showPlayback.isPaused ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>{showPlayback.isPlaying && !showPlayback.isPaused ? 'Pause' : 'Play'}</span>
        </button>
        <button
          type="button"
          onClick={() => setIsMinimizedBar(false)}
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Expand Studio</span>
        </button>
        <button
          type="button"
          onClick={onMinimizeToPreview}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          title="Exit Sequencer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // Compute beat tick intervals for ruler
  const majorTickSec = zoom >= 5 ? 2 : zoom >= 3 ? 5 : zoom >= 2 ? 10 : 15;
  const beatStepSec = 60 / Math.max(60, Math.min(200, bpm));

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col overflow-hidden text-[#F4F6FA]">
      {/* TOP HALF — Live 3D WebGPU Bay Preview Cutout (pointer-events-none lets user orbit camera live!) */}
      <div
        className="relative flex flex-col justify-between"
        style={{ height: `${previewHeightPct}%`, minHeight: '110px' }}
      >
        {/* Slim Frosted Studio Header Bar */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center justify-between gap-2 border-b border-white/10 bg-[#070b16]/88 px-3.5 py-2 backdrop-blur-md"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Layers className="h-4 w-4 shrink-0 text-[#F5A623]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-xs font-bold text-white">
                  {activePreset?.name ?? effectiveTrack?.title ?? 'Custom Show Timeline'}
                </span>
                <span className="font-mono-num shrink-0 text-[11px] font-semibold text-amber-300">
                  {cues.length} cues · {bpm} BPM · {formatShortSec(totalDuration)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSwitchDrawerTab('pyromusical')}
              className="rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/12"
            >
              Pyromusical
            </button>
            <button
              type="button"
              onClick={() => onSwitchDrawerTab('presets')}
              className="rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/12"
            >
              Presets
            </button>
            <button
              type="button"
              onClick={() => onSwitchDrawerTab('barges')}
              className="rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/12"
            >
              Barges
            </button>
            <div className="mx-1 h-4 w-px bg-white/15" />
            <button
              type="button"
              onClick={onOpenExportVideo}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/18 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/28"
              title="Export frame-accurate MP4 video offline"
            >
              <Film className="h-3.5 w-3.5" />
              <span>Export MP4</span>
            </button>
            <button
              type="button"
              onClick={() => setIsMinimizedBar(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
              title="Minimize Sequencer to watch full-screen 3D bay"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Minimize</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/15"
              title="Back to 3D Bay Preview"
            >
              <X className="h-3.5 w-3.5" />
              <span>Back to Preview</span>
            </button>
          </div>
        </div>

        {/* Subtle bottom hint over transparent 3D preview */}
        <div className="pointer-events-none flex items-center justify-between px-4 pb-1.5 text-[10px] font-medium text-slate-300/80">
          <span>Live 3D WebGPU Preview · Drag divider below to resize viewport</span>
          <span className="font-mono-num text-amber-300/90">
            Click lane to insert · Drag cards from tray · Right-click cue to delete
          </span>
        </div>
      </div>

      {/* RESIZABLE DIVIDER HANDLE */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          splitDraggingRef.current = true;
        }}
        className="pointer-events-auto flex h-2.5 shrink-0 cursor-row-resize items-center justify-center border-y border-white/15 bg-[#0e1528] hover:bg-amber-500/25"
        title="Drag to resize Live Preview vs Timeline"
      >
        <GripHorizontal className="h-3.5 w-3.5 text-slate-400" />
      </div>

      {/* BOTTOM STUDIO WORKSPACE (Transport + Horizontal DAW Timeline + Catalog Tray) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto flex min-h-0 flex-1 flex-col bg-[#080d1a]/96 backdrop-blur-xl"
      >
        {/* TRANSPORT BAR */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0b1222] px-3 py-1.5">
          {/* Playback + Timecode + Loop */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePlayButton}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5A623] px-3 py-1.5 text-xs font-bold text-[#0A0E18] hover:bg-[#FFB84D]"
            >
              {showPlayback.isPlaying && !showPlayback.isPaused ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>{showPlayback.isPlaying && !showPlayback.isPaused ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onStopShow();
                setLocalPlayhead(0);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/12"
              title="Stop Show"
            >
              <Square className="h-3 w-3" />
              <span>Stop</span>
            </button>

            <div className="mx-1 rounded-lg border border-amber-400/25 bg-[#050914] px-2.5 py-1 font-mono-num text-xs font-bold tracking-wider text-amber-300">
              {formatTimecodeMs(currentTime)}
            </div>

            {/* Loop Region Toggle + Bounds */}
            <button
              type="button"
              onClick={() => setLoopEnabled((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                loopEnabled
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/12 bg-white/[0.05] text-slate-300 hover:bg-white/10'
              }`}
              title="Toggle Loop Region playback"
            >
              <Repeat className="h-3 w-3" />
              <span>Loop</span>
            </button>
            {loopEnabled && (
              <div className="flex items-center gap-1 text-[10px] font-mono-num text-slate-300">
                <input
                  type="number"
                  min={0}
                  max={Math.max(1, loopEnd - 1)}
                  step={1}
                  value={Math.round(loopStart)}
                  onChange={(e) => setLoopStart(Math.max(0, Number(e.target.value)))}
                  aria-label="Loop start seconds"
                  className="w-12 rounded border border-white/15 bg-slate-950 px-1 py-0.5 text-center text-amber-200"
                />
                <span>–</span>
                <input
                  type="number"
                  min={loopStart + 1}
                  max={totalDuration}
                  step={1}
                  value={Math.round(loopEnd)}
                  onChange={(e) => setLoopEnd(Math.min(totalDuration, Math.max(loopStart + 1, Number(e.target.value))))}
                  aria-label="Loop end seconds"
                  className="w-12 rounded border border-white/15 bg-slate-950 px-1 py-0.5 text-center text-amber-200"
                />
                <span>s</span>
              </div>
            )}
          </div>

          {/* Edit Tools: Undo / Redo / Copy / Paste / Duplicate / Delete */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className="rounded-lg border border-white/10 bg-white/[0.05] p-1.5 text-slate-200 hover:bg-white/12 disabled:opacity-30"
              title="Undo (Ctrl/Cmd+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              className="rounded-lg border border-white/10 bg-white/[0.05] p-1.5 text-slate-200 hover:bg-white/12 disabled:opacity-30"
              title="Redo (Ctrl/Cmd+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <div className="mx-1 h-4 w-px bg-white/12" />
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleCopySelected}
              className="rounded-lg border border-white/10 bg-white/[0.05] p-1.5 text-slate-200 hover:bg-white/12 disabled:opacity-30"
              title="Copy selected cues (Ctrl/Cmd+C)"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={clipboardCues.length === 0}
              onClick={handlePasteAtPlayhead}
              className="rounded-lg border border-white/10 bg-white/[0.05] p-1.5 text-slate-200 hover:bg-white/12 disabled:opacity-30"
              title="Paste at Playhead (Ctrl/Cmd+V)"
            >
              <Clipboard className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleDuplicateSelected}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/12 disabled:opacity-30"
              title="Duplicate selected cues +1 beat (Ctrl/Cmd+D)"
            >
              <Plus className="h-3 w-3" />
              <span>Dup</span>
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleDeleteSelected}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/12 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-30"
              title="Delete selected cues (Del)"
            >
              <Trash2 className="h-3 w-3" />
              {selectedIds.size > 0 && <span className="font-mono-num">{selectedIds.size}</span>}
            </button>
            <div className="mx-1 h-4 w-px bg-white/12" />
            <button
              type="button"
              onClick={handleExportPyroJson}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/12 cursor-pointer"
              title="Export validated .pyro.json show file"
            >
              <Download className="h-3 w-3 text-[#67E8F9]" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/12 cursor-pointer"
              title="Import validated .pyro.json show file"
            >
              <Upload className="h-3 w-3 text-[#FFB84D]" />
              <span>Import</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".pyro.json,.json,application/json"
              onChange={(e) => void handleImportPyroFile(e)}
              className="hidden"
            />
          </div>

          {/* Beat Snap & Zoom Controls */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-slate-950/70 px-1.5 py-0.5">
              <Magnet className="h-3 w-3 text-amber-300" />
              {(['off', '1/4', '1/8', '1/16'] as SnapDivision[]).map((div) => (
                <button
                  key={div}
                  type="button"
                  onClick={() => setSnapDiv(div)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                    snapDiv === div ? 'bg-[#F5A623] text-[#0A0E18]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {div === 'off' ? 'Off' : div}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 1).toFixed(0))))}
                className="rounded-md border border-white/10 bg-white/[0.05] p-1 text-slate-300 hover:bg-white/12"
                title="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-7 text-center font-mono-num text-[11px] font-bold text-slate-200">
                {zoom}x
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(8, Number((z + 1).toFixed(0))))}
                className="rounded-md border border-white/10 bg-white/[0.05] p-1 text-slate-300 hover:bg-white/12"
                title="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* CENTER — HORIZONTAL MULTI-TRACK DAW TIMELINE */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden border-b border-white/12">
          <div
            ref={scrollContainerRef}
            className="pyro-scroll relative flex-1 overflow-x-auto overflow-y-auto bg-[#060a14]"
          >
            <div style={{ width: `${HEADER_COL_W + timelineWidthPx}px` }} className="relative min-h-full">
              {/* STICKY TOP RULER + SECTION MARKERS + AUDIO WAVEFORM */}
              <div className="sticky top-0 z-20 flex border-b border-white/15 bg-[#0a1020]">
                <div
                  style={{ width: `${HEADER_COL_W}px` }}
                  className="sticky left-0 z-30 flex shrink-0 flex-col justify-between border-r border-white/15 bg-[#0b1224] px-2.5 py-1.5"
                >
                  <span className="text-[10px] font-bold tracking-wide text-amber-300 uppercase">
                    Audio &amp; Acts
                  </span>
                  <span className="truncate text-[10px] text-slate-400">
                    {effectiveTrack ? effectiveTrack.title : 'Beat Grid Master'}
                  </span>
                </div>

                {/* Ruler + Section Markers + Waveform Canvas */}
                <div
                  style={{ width: `${timelineWidthPx}px`, height: '66px' }}
                  onClick={(e) => handleScrubTime(secFromLanePointerEvent(e))}
                  className="relative cursor-pointer select-none overflow-hidden"
                >
                  {/* Time Ticks */}
                  {Array.from({ length: Math.ceil(totalDuration / majorTickSec) + 1 }).map((_, idx) => {
                    const sec = idx * majorTickSec;
                    return (
                      <div
                        key={sec}
                        style={{ left: `${sec * pxPerSec}px` }}
                        className="pointer-events-none absolute top-0 bottom-0 border-l border-white/10"
                      >
                        <span className="ml-1 font-mono-num text-[9px] text-slate-400">
                          {formatShortSec(sec)}
                        </span>
                      </div>
                    );
                  })}

                  {/* Labeled Section Markers (Acts) */}
                  {effectiveActs.map((act, idx) => {
                    const left = act.startSec * pxPerSec;
                    const width = Math.max(24, (act.endSec - act.startSec) * pxPerSec);
                    const palette = [
                      'bg-sky-500/20 border-sky-400/40 text-sky-200',
                      'bg-amber-500/20 border-amber-400/40 text-amber-200',
                      'bg-emerald-500/20 border-emerald-400/40 text-emerald-200',
                      'bg-rose-500/20 border-rose-400/40 text-rose-200',
                    ];
                    return (
                      <button
                        key={`${act.name}_${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleScrubTime(act.startSec);
                        }}
                        style={{ left: `${left}px`, width: `${width - 2}px` }}
                        className={`absolute top-3.5 h-4.5 truncate rounded border px-1.5 text-left text-[9px] font-bold hover:brightness-125 ${palette[idx % palette.length]}`}
                        title={`${act.name} (${formatShortSec(act.startSec)} – ${formatShortSec(act.endSec)})`}
                      >
                        {act.name}
                      </button>
                    );
                  })}

                  {/* Waveform Peak Bars */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0.5 flex h-7 items-end gap-px px-0.5 opacity-65">
                    {waveformPeaks.map((pk, idx) => {
                      const xPos = (idx / waveformPeaks.length) * totalDuration * pxPerSec;
                      const barW = Math.max(1.5, (totalDuration * pxPerSec) / waveformPeaks.length - 1);
                      return (
                        <div
                          key={idx}
                          style={{
                            position: 'absolute',
                            left: `${xPos}px`,
                            width: `${barW}px`,
                            height: `${Math.max(15, Math.round(pk * 100))}%`,
                          }}
                          className="rounded-t-xs bg-gradient-to-t from-amber-500/60 to-sky-300/70"
                        />
                      );
                    })}
                  </div>

                  {/* Loop Region Bracket Overlay */}
                  {loopEnabled && (
                    <div
                      style={{
                        left: `${loopStart * pxPerSec}px`,
                        width: `${Math.max(8, (loopEnd - loopStart) * pxPerSec)}px`,
                      }}
                      className="pointer-events-none absolute top-0 bottom-0 border-x-2 border-amber-400 bg-amber-400/12"
                    />
                  )}
                </div>
              </div>

              {/* BARGE 1..N HORIZONTAL LANES */}
              {barges.map((barge, bargeIdx) => {
                const laneCues = bargeCueMap[barge.id] ?? [];
                return (
                  <div
                    key={barge.id}
                    style={{ height: `${LANE_H}px` }}
                    className="flex border-b border-white/8"
                  >
                    <div
                      style={{ width: `${HEADER_COL_W}px` }}
                      className="sticky left-0 z-10 flex shrink-0 items-center justify-between border-r border-white/12 bg-[#0a1020] px-2.5 text-[11px]"
                    >
                      <span className="truncate font-semibold text-slate-200">{barge.label}</span>
                      <span className="font-mono-num text-[10px] text-slate-500">
                        B{bargeIdx + 1} · {laneCues.length}
                      </span>
                    </div>

                    <div
                      style={{ width: `${timelineWidthPx}px` }}
                      onClick={(e) => {
                        if (e.target !== e.currentTarget) return;
                        insertItemAt(armedItemId, secFromLanePointerEvent(e), barge.id);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const droppedId = e.dataTransfer.getData('text/pyro-item');
                        if (droppedId) {
                          insertItemAt(droppedId, secFromLanePointerEvent(e), barge.id);
                        }
                      }}
                      className={`relative cursor-crosshair ${bargeIdx % 2 === 0 ? 'bg-[#070c18]' : 'bg-[#090f1d]'}`}
                    >
                      {/* Beat grid vertical hairlines (shown cleanly when zoomed in >= 2x) */}
                      {zoom >= 2 &&
                        Array.from({ length: Math.min(600, Math.ceil(totalDuration / beatStepSec)) }).map((_, bi) => (
                          <div
                            key={bi}
                            style={{ left: `${bi * beatStepSec * pxPerSec}px` }}
                            className={`pointer-events-none absolute top-0 bottom-0 border-l ${
                              bi % 4 === 0 ? 'border-white/[0.06]' : 'border-white/[0.025]'
                            }`}
                          />
                        ))}

                      {laneCues.map((cue) => {
                        const item = FIREWORK_BY_ID[cue.itemId];
                        const isSelected = selectedIds.has(cue.id);
                        const isDraggingThis =
                          dragState !== null &&
                          (dragState.leadCueId === cue.id ||
                            (selectedIds.has(dragState.leadCueId) && isSelected));
                        const shiftSec = isDraggingThis ? dragState.deltaSec : 0;

                        const burstSec = (cue.beatTime ?? cue.timeSeconds) + shiftSec;
                        const riseSec = cue.riseTime ?? computeItemRiseSec(item);
                        const launchSec = Math.max(0, burstSec - riseSec);

                        const launchPx = launchSec * pxPerSec;
                        const burstPx = burstSec * pxPerSec;
                        const leadWidthPx = Math.max(0, burstPx - launchPx);
                        const colorHex = cue.customHex ?? CHEMICAL_SALTS[cue.chemicalId]?.hdrHex ?? '#F5A623';

                        return (
                          <React.Fragment key={cue.id}>
                            {/* Prefire Lift-Delay Lead-In Bar (launchTime -> burstTime) */}
                            {leadWidthPx > 3 && (
                              <div
                                style={{
                                  left: `${launchPx}px`,
                                  width: `${leadWidthPx}px`,
                                  borderColor: `${colorHex}80`,
                                  backgroundColor: `${colorHex}1A`,
                                }}
                                className="pointer-events-none absolute top-3.5 h-2 rounded-l border-y border-l border-dashed"
                                title={`Prefire launch ${formatShortSec(launchSec)} → burst ${formatShortSec(burstSec)} (rise ${riseSec.toFixed(2)}s)`}
                              />
                            )}

                            {/* Colored Burst Pill */}
                            <div
                              onPointerDown={(e) => {
                                if (e.button !== 0) return;
                                e.stopPropagation();
                                if (e.shiftKey) {
                                  setSelectedIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(cue.id)) next.delete(cue.id);
                                    else next.add(cue.id);
                                    return next;
                                  });
                                } else if (!selectedIds.has(cue.id)) {
                                  setSelectedIds(new Set([cue.id]));
                                }
                                setDragState({
                                  leadCueId: cue.id,
                                  startClientX: e.clientX,
                                  startClientY: e.clientY,
                                  deltaSec: 0,
                                  deltaBargeIdx: 0,
                                  isSliceOrDrone: false,
                                });
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleDeleteOne(cue.id);
                              }}
                              style={{
                                left: `${burstPx}px`,
                                backgroundColor: `${colorHex}36`,
                                borderColor: isSelected ? '#FFFFFF' : colorHex,
                              }}
                              className={`absolute top-1 flex h-6 max-w-[130px] cursor-grab items-center gap-1 rounded border px-1.5 text-[10px] font-bold text-white shadow-sm select-none active:cursor-grabbing ${
                                isSelected ? 'z-20 ring-1 ring-white' : 'z-10 hover:brightness-125'
                              }`}
                              title={`${item?.name ?? cue.itemId} · Launch ${formatTimecodeMs(launchSec)} · Burst ${formatTimecodeMs(burstSec)} (Right-click to delete)`}
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: colorHex }}
                              />
                              <span className="truncate">{item?.caliberInches ?? cue.caliberInches}&quot;</span>
                              {zoom >= 2 && (
                                <span className="truncate font-medium opacity-85">
                                  {(item?.name ?? cue.itemId).replace(/^\d+"\s*/, '').slice(0, 14)}
                                </span>
                              )}
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* DEDICATED W / V / Z SLICES LANE */}
              <div style={{ height: `${LANE_H}px` }} className="flex border-b border-indigo-400/20">
                <div
                  style={{ width: `${HEADER_COL_W}px` }}
                  className="sticky left-0 z-10 flex shrink-0 items-center justify-between border-r border-white/12 bg-[#0c1129] px-2.5 text-[11px]"
                >
                  <span className="truncate font-bold text-indigo-300">W / V / Z Slices</span>
                  <span className="font-mono-num text-[10px] text-indigo-300/70">{sliceCues.length}</span>
                </div>
                <div
                  style={{ width: `${timelineWidthPx}px` }}
                  onClick={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const chosen = FIREWORK_BY_ID[armedItemId];
                    const sliceId =
                      chosen &&
                      (chosen.effectType === 'w_shape' ||
                        chosen.effectType === 'z_fan' ||
                        chosen.effectType === 'comet_slice')
                        ? chosen.id
                        : 'us_w_shape_zipper';
                    insertItemAt(sliceId, secFromLanePointerEvent(e));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedId = e.dataTransfer.getData('text/pyro-item');
                    if (droppedId) insertItemAt(droppedId, secFromLanePointerEvent(e));
                  }}
                  className="relative cursor-crosshair bg-[#0a0f24]"
                >
                  {sliceCues.map((cue) => {
                    const isSelected = selectedIds.has(cue.id);
                    const isDraggingThis =
                      dragState !== null &&
                      (dragState.leadCueId === cue.id ||
                        (selectedIds.has(dragState.leadCueId) && isSelected));
                    const sec = (cue.beatTime ?? cue.timeSeconds) + (isDraggingThis ? dragState.deltaSec : 0);
                    const badge =
                      cue.emitterPattern === 'W_SHAPE'
                        ? 'W-FAN'
                        : cue.emitterPattern === 'V_SHAPE'
                          ? 'V-WING'
                          : cue.emitterPattern === 'Z_ZIPPER'
                            ? 'Z-ZIP'
                            : 'SLICE';
                    return (
                      <div
                        key={cue.id}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          setSelectedIds(new Set([cue.id]));
                          setDragState({
                            leadCueId: cue.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            deltaSec: 0,
                            deltaBargeIdx: 0,
                            isSliceOrDrone: true,
                          });
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDeleteOne(cue.id);
                        }}
                        style={{ left: `${sec * pxPerSec}px` }}
                        className={`absolute top-1 flex h-6 cursor-grab items-center gap-1 rounded border px-1.5 text-[10px] font-bold text-indigo-100 select-none ${
                          isSelected
                            ? 'z-20 border-white bg-indigo-500/70'
                            : 'z-10 border-indigo-400/70 bg-indigo-500/35 hover:bg-indigo-500/55'
                        }`}
                        title={`${badge} at ${formatTimecodeMs(sec)} (Right-click to delete)`}
                      >
                        <span>{badge}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* DEDICATED HYBRID DRONE SWARM LANE */}
              <div style={{ height: `${LANE_H}px` }} className="flex border-b border-cyan-400/20">
                <div
                  style={{ width: `${HEADER_COL_W}px` }}
                  className="sticky left-0 z-10 flex shrink-0 items-center justify-between border-r border-white/12 bg-[#071624] px-2.5 text-[11px]"
                >
                  <span className="inline-flex items-center gap-1 truncate font-bold text-cyan-300">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span>Drone Swarm</span>
                  </span>
                  <span className="font-mono-num text-[10px] text-cyan-300/70">{droneCues.length}</span>
                </div>
                <div
                  style={{ width: `${timelineWidthPx}px` }}
                  onClick={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const chosen = FIREWORK_BY_ID[armedItemId];
                    const droneId = chosen?.effectType === 'drone_formation' ? chosen.id : 'drone_dove';
                    insertItemAt(droneId, secFromLanePointerEvent(e));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedId = e.dataTransfer.getData('text/pyro-item');
                    if (droppedId) insertItemAt(droppedId, secFromLanePointerEvent(e));
                  }}
                  className="relative cursor-crosshair bg-[#06121f]"
                >
                  {droneCues.map((cue) => {
                    const item = FIREWORK_BY_ID[cue.itemId];
                    const isSelected = selectedIds.has(cue.id);
                    const isDraggingThis =
                      dragState !== null &&
                      (dragState.leadCueId === cue.id ||
                        (selectedIds.has(dragState.leadCueId) && isSelected));
                    const sec = (cue.launchTime ?? cue.timeSeconds) + (isDraggingThis ? dragState.deltaSec : 0);
                    const dur = cue.droneDurationSec ?? item?.duration ?? 10.0;
                    const form = cue.droneFormation ?? item?.droneFormation ?? 'dove';
                    return (
                      <div
                        key={cue.id}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          setSelectedIds(new Set([cue.id]));
                          setDragState({
                            leadCueId: cue.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            deltaSec: 0,
                            deltaBargeIdx: 0,
                            isSliceOrDrone: true,
                          });
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDeleteOne(cue.id);
                        }}
                        style={{
                          left: `${sec * pxPerSec}px`,
                          width: `${Math.max(44, dur * pxPerSec)}px`,
                        }}
                        className={`absolute top-1 flex h-6 cursor-grab items-center justify-between gap-1 rounded border px-2 text-[10px] font-bold text-cyan-100 select-none ${
                          isSelected
                            ? 'z-20 border-white bg-cyan-500/55'
                            : 'z-10 border-cyan-400/70 bg-cyan-500/25 hover:bg-cyan-500/40'
                        }`}
                        title={`Drone Swarm: ${DRONE_LABELS[form] ?? form} (${formatShortSec(sec)} · ${dur.toFixed(1)}s)`}
                      >
                        <span className="truncate">{DRONE_LABELS[form] ?? form}</span>
                        <span className="font-mono-num shrink-0 text-[9px] text-cyan-200/80">
                          {dur.toFixed(0)}s
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* DEDICATED CAMERA KEYFRAMES LANE */}
              <div style={{ height: '30px' }} className="flex border-b border-white/10">
                <div
                  style={{ width: `${HEADER_COL_W}px` }}
                  className="sticky left-0 z-10 flex shrink-0 items-center justify-between border-r border-white/12 bg-[#0c101d] px-2.5 text-[11px]"
                >
                  <span className="inline-flex items-center gap-1 truncate font-semibold text-amber-300">
                    <Camera className="h-3 w-3 shrink-0" />
                    <span>Camera Keys</span>
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-500">{cameraKeyframes.length}</span>
                </div>
                <div
                  style={{ width: `${timelineWidthPx}px` }}
                  className="relative bg-[#070b15]"
                >
                  {cameraKeyframes.map((kf, idx) => (
                    <button
                      key={`${kf.timeSec}_${idx}`}
                      type="button"
                      onClick={() => handleScrubTime(kf.timeSec)}
                      style={{ left: `${kf.timeSec * pxPerSec}px` }}
                      className="absolute top-1.5 flex -translate-x-1/2 items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 hover:bg-amber-500/40"
                      title={`Camera K${idx + 1} @ ${formatShortSec(kf.timeSec)} · Y:${kf.heightY}m · Dist:${kf.distScale}x · FOV:${kf.fov ?? 54}°`}
                    >
                      <span className="h-1.5 w-1.5 rotate-45 bg-amber-300" />
                      <span>K{idx + 1}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* FULL-HEIGHT PLAYHEAD LINE */}
              <div
                style={{ left: `${HEADER_COL_W + currentTime * pxPerSec}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-[#F5A623] shadow-[0_0_8px_rgba(245,166,35,0.85)]"
              >
                <div className="h-2.5 w-2.5 -translate-x-[4px] rotate-45 bg-[#F5A623]" />
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM DOCK — FILTERABLE VISUAL CATALOG TRAY (Fireworks Mania-style visual burst cards) */}
        <div className="flex h-[184px] shrink-0 flex-col bg-[#090e1c]">
          {/* Tray Filter Strip */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
            <div className="flex items-center gap-1">
              {TRAY_TABS.map((tab) => {
                const active = trayTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTrayTab(tab.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      active
                        ? tab.id === 'drones'
                          ? 'bg-cyan-400 text-[#04101d]'
                          : 'bg-[#F5A623] text-[#0A0E18]'
                        : 'bg-white/[0.05] text-slate-300 hover:bg-white/12 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              {/* Caliber Quick Chips */}
              <div className="hidden items-center gap-1 sm:flex">
                {(
                  [
                    ['all', 'All'],
                    ['small', '2–3"'],
                    ['medium', '4–6"'],
                    ['large', '7–10"'],
                    ['giant', '12–16"'],
                  ] as Array<[CaliberChip, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCaliberChip(id)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      caliberChip === id
                        ? 'bg-white/20 text-white'
                        : 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Color Salt Dots */}
              <div className="hidden items-center gap-1 md:flex">
                <button
                  type="button"
                  onClick={() => setColorFilter('all')}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    colorFilter === 'all' ? 'bg-white/20 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All
                </button>
                {CHEMICAL_SALT_LIST.map((salt) => (
                  <button
                    key={salt.id}
                    type="button"
                    onClick={() => setColorFilter((c) => (c === salt.id ? 'all' : salt.id))}
                    className={`h-3.5 w-3.5 rounded-full border transition-transform ${
                      colorFilter === salt.id
                        ? 'scale-125 border-white ring-1 ring-white'
                        : 'border-white/30 opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: salt.hdrHex }}
                    title={salt.colorName}
                  />
                ))}
              </div>

              {/* Search */}
              <div className="relative w-40">
                <Search className="pointer-events-none absolute top-1/2 left-2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={traySearch}
                  onChange={(e) => setTraySearch(e.target.value)}
                  placeholder="Search effects..."
                  className="w-full rounded-lg border border-white/12 bg-slate-950/80 py-1 pr-2 pl-6 text-[11px] text-white placeholder:text-slate-500 focus:border-[#F5A623] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Horizontal Scrollable Visual Burst Cards */}
          <div className="pyro-scroll flex flex-1 items-center gap-2 overflow-x-auto overflow-y-hidden px-3 py-2">
            {trayItems.length === 0 ? (
              <div className="w-full text-center text-xs text-slate-400">
                No catalog items match your active filters.
              </div>
            ) : (
              trayItems.map((item) => {
                const isArmed = armedItemId === item.id;
                const isFav = favoriteSet.has(item.id);
                const salt1 = CHEMICAL_SALTS[item.primaryColor ?? item.defaultChemical];
                const salt2 = CHEMICAL_SALTS[item.secondaryColor ?? 'titanium'];

                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/pyro-item', item.id);
                      e.dataTransfer.effectAllowed = 'copy';
                      setArmedItemId(item.id);
                    }}
                    onClick={() => setArmedItemId(item.id)}
                    className={`group relative flex h-[132px] w-[150px] shrink-0 cursor-grab flex-col overflow-hidden rounded-xl border transition-colors active:cursor-grabbing ${
                      isArmed
                        ? 'border-[#F5A623] bg-[#121a2f] ring-1 ring-[#F5A623]/60'
                        : 'border-white/12 bg-[#0c1222] hover:border-white/25'
                    }`}
                  >
                    {/* Top 70%: Visual Dark-Sky Preview Thumbnail */}
                    <div className="relative h-[90px] w-full shrink-0 overflow-hidden">
                      <CatalogThumb item={item} className="h-full w-full" />

                      {/* Hover Overlay: Test Fire + Insert at Playhead */}
                      <div className="absolute inset-0 flex items-end justify-between gap-1 bg-gradient-to-t from-slate-950/92 via-slate-950/25 to-transparent p-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTestFire(item.id, item.defaultChemical);
                          }}
                          className="inline-flex items-center justify-center rounded-md border border-white/20 bg-slate-900/90 p-1 text-amber-300 hover:bg-slate-800"
                          title="Test Fire over Manila Bay"
                        >
                          <Flame className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            insertItemAt(item.id, currentTime);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-0.5 rounded-md bg-[#F5A623] px-1.5 py-1 text-[10px] font-bold text-[#0A0E18] hover:bg-[#FFB84D]"
                          title="Insert at Playhead"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Insert</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteItem(item.id);
                          }}
                          className={`rounded-md border p-1 ${
                            isFav
                              ? 'border-amber-400/50 bg-amber-500/25 text-amber-300'
                              : 'border-white/15 bg-slate-900/80 text-slate-300 hover:text-amber-300'
                          }`}
                          title="Toggle Favorite"
                        >
                          <Star className={`h-2.5 w-2.5 ${isFav ? 'fill-amber-300' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {/* Bottom 30%: Clean Name & Color Swatch Dots */}
                    <div className="flex flex-1 flex-col justify-center px-2 py-1">
                      <div className="truncate text-[10px] font-bold text-slate-100" title={item.name}>
                        {item.name}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[9px] text-slate-400">
                        <div className="flex items-center gap-1">
                          <span
                            className="h-2 w-2 rounded-full border border-white/25"
                            style={{ backgroundColor: salt1.hdrHex }}
                          />
                          <span
                            className="h-2 w-2 rounded-full border border-white/20"
                            style={{ backgroundColor: salt2.hdrHex }}
                          />
                          <span className="truncate">{salt1.colorName}</span>
                        </div>
                        <span className="font-mono-num text-slate-500">{item.burstAltitude}m</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
