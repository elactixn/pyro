import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Film,
  Loader2,
  Music2,
  Sliders,
  Sparkles,
  Square,
  Video,
  X,
} from 'lucide-react';
import {
  EXPORT_QUALITIES,
  EXPORT_RESOLUTIONS,
  ExportCapabilityReport,
  ExportFps,
  ExportQualityId,
  ExportResolutionId,
  OfflineExportProgress,
  OfflineExportResult,
  probeExportCapabilities,
} from '../engine/OfflineVideoExporter';

export interface ExportVideoRequest {
  startSec: number;
  endSec: number;
  resolution: ExportResolutionId;
  fps: ExportFps;
  quality: ExportQualityId;
  includeAudio: boolean;
}

interface ExportVideoModalProps {
  open: boolean;
  isExporting: boolean;
  progress: OfflineExportProgress | null;
  lastResult: OfflineExportResult | null;
  errorMessage: string | null;
  showTitle: string;
  showDurationSec: number;
  cueCount: number;
  audioTrackLabel: string | null;
  onClose: () => void;
  onStartExport: (request: ExportVideoRequest) => void;
  onCancelExport: () => void;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const ExportVideoModal: React.FC<ExportVideoModalProps> = ({
  open,
  isExporting,
  progress,
  lastResult,
  errorMessage,
  showTitle,
  showDurationSec,
  cueCount,
  audioTrackLabel,
  onClose,
  onStartExport,
  onCancelExport,
}) => {
  const maxDuration = Math.max(5, Math.ceil(showDurationSec));
  const [rangeMode, setRangeMode] = useState<'full' | 'custom'>('full');
  const [inSec, setInSec] = useState<number>(0);
  const [outSec, setOutSec] = useState<number>(maxDuration);
  const [resolution, setResolution] = useState<ExportResolutionId>('1080p');
  const [fps, setFps] = useState<ExportFps>(60);
  const [quality, setQuality] = useState<ExportQualityId>('high');
  const [includeAudio, setIncludeAudio] = useState<boolean>(true);
  const [capability, setCapability] = useState<ExportCapabilityReport | null>(null);

  useEffect(() => {
    setOutSec(maxDuration);
    setInSec(0);
  }, [maxDuration, open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void probeExportCapabilities(resolution, fps, quality).then((report) => {
      if (active) setCapability(report);
    });
    return () => {
      active = false;
    };
  }, [open, resolution, fps, quality]);

  const effectiveStart = rangeMode === 'full' ? 0 : Math.max(0, Math.min(maxDuration - 1, inSec));
  const effectiveEnd =
    rangeMode === 'full'
      ? maxDuration
      : Math.max(effectiveStart + 1, Math.min(maxDuration, outSec));
  const clipDuration = Math.max(1, effectiveEnd - effectiveStart);

  const estimatedSizeMb = useMemo(() => {
    const videoBitrate = EXPORT_QUALITIES[quality].bitrate;
    const audioBitrate = includeAudio ? 192_000 : 0;
    return (((videoBitrate + audioBitrate) * clipDuration) / 8 / (1024 * 1024)).toFixed(1);
  }, [quality, includeAudio, clipDuration]);

  // While actively rendering, display a compact floating glass progress HUD so the user can watch
  // the clean full-frame offline render live and cancel anytime (DOM overlays are never captured in the MP4!).
  if (isExporting && progress) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[95] flex justify-center px-4">
        <div className="pointer-events-auto w-full max-w-lg rounded-2xl border border-amber-400/35 bg-[#090d16]/88 p-4 text-slate-100 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Offline Performance Render · {progress.encoderMode === 'webcodecs_mp4' ? 'MP4 (H.264)' : 'WebM Fallback'}
                </div>
                <div className="text-xs text-slate-300">{progress.statusText}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancelExport}
              className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
            >
              <Square className="h-3 w-3 fill-current" />
              Cancel
            </button>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-sky-400 transition-all duration-150"
              style={{ width: `${Math.max(2, Math.min(100, progress.percent))}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>
              Frame {progress.currentFrame.toLocaleString()} / {progress.totalFrames.toLocaleString()} ({progress.percent}%)
            </span>
            <span>
              Elapsed {formatClock(progress.elapsedRealSec)}
              {progress.etaSec !== null ? ` · ETA ${formatClock(progress.etaSec)}` : ''}
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (!open) return null;

  const canStart = cueCount > 0 && capability?.recommendedMode !== 'unsupported';

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/72 p-4 backdrop-blur-md">
      <div className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b101b]/95 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
              <Film className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-white">Export Show Video (Offline MP4)</h2>
              <p className="text-xs text-slate-400">
                Frame-accurate zero-drop render · {showTitle} ({cueCount} cues)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Close export dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {/* Encoder capability summary */}
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-200">
              <Video className="h-3.5 w-3.5 text-sky-400" />
              <span>{capability ? capability.detailLabel : 'Probing browser WebCodecs hardware encoder…'}</span>
            </div>
            <span className="font-mono text-[11px] text-amber-300">~{estimatedSizeMb} MB</span>
          </div>

          {/* Range selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">Export Range</label>
              <div className="flex items-center gap-1.5">
                {maxDuration >= 250 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRangeMode('custom');
                      setInSec(153);
                      setOutSec(Math.min(maxDuration, 265));
                    }}
                    className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20"
                  >
                    Grand Finale (2:33–4:25)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRangeMode('custom');
                    setInSec(0);
                    setOutSec(Math.min(maxDuration, 31));
                  }}
                  className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-300 transition hover:bg-white/10"
                >
                  Intro Clip (0:00–0:31)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRangeMode('full')}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  rangeMode === 'full'
                    ? 'border-amber-400/60 bg-amber-500/15 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                <div className="font-semibold">Full Show</div>
                <div className="text-[11px] text-slate-400">
                  0:00 – {formatClock(maxDuration)} ({maxDuration}s)
                </div>
              </button>
              <button
                type="button"
                onClick={() => setRangeMode('custom')}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  rangeMode === 'custom'
                    ? 'border-amber-400/60 bg-amber-500/15 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                <div className="font-semibold">Custom In / Out</div>
                <div className="text-[11px] text-slate-400">
                  {formatClock(effectiveStart)} – {formatClock(effectiveEnd)} ({clipDuration}s)
                </div>
              </button>
            </div>

            {rangeMode === 'custom' && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Start (seconds)</label>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, maxDuration - 1)}
                    value={inSec}
                    onChange={(e) => setInSec(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-white/15 bg-slate-900/80 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">End (seconds)</label>
                  <input
                    type="number"
                    min={1}
                    max={maxDuration}
                    value={outSec}
                    onChange={(e) => setOutSec(Math.min(maxDuration, Math.max(1, Number(e.target.value) || 1)))}
                    className="w-full rounded-lg border border-white/15 bg-slate-900/80 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Resolution */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">Resolution & Aspect</label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(EXPORT_RESOLUTIONS) as ExportResolutionId[]).map((id) => {
                const spec = EXPORT_RESOLUTIONS[id];
                const active = resolution === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setResolution(id)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'border-amber-400/60 bg-amber-500/15 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="font-semibold">{spec.label}</div>
                    <div className="text-[11px] text-slate-400">
                      {spec.width}×{spec.height} · {spec.aspectLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Frame Rate & Quality */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">Frame Rate</label>
              <div className="grid grid-cols-2 gap-2">
                {([30, 60] as ExportFps[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFps(f)}
                    className={`rounded-xl border px-3 py-2 text-center text-xs font-semibold transition ${
                      fps === f
                        ? 'border-amber-400/60 bg-amber-500/15 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    {f} FPS
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Sliders className="h-3 w-3" /> Bitrate Quality
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(EXPORT_QUALITIES) as ExportQualityId[]).map((qId) => {
                  const q = EXPORT_QUALITIES[qId];
                  return (
                    <button
                      key={qId}
                      type="button"
                      onClick={() => setQuality(qId)}
                      title={q.subtitle}
                      className={`rounded-xl border px-2 py-2 text-center text-xs font-semibold transition ${
                        quality === qId
                          ? 'border-amber-400/60 bg-amber-500/15 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Synced Audio Toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Music2 className="h-4 w-4 text-amber-300" />
              <div>
                <div className="text-xs font-semibold text-white">Mux Synced Music & Pyrotechnic SFX</div>
                <div className="text-[11px] text-slate-400">
                  {audioTrackLabel
                    ? `Paired track: ${audioTrackLabel} + synthesized firework booms`
                    : 'Synthesized mortar thumps & starburst booms (pair an MP3 in Music Sync to include soundtrack)'}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={includeAudio}
              onChange={(e) => setIncludeAudio(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
          </label>

          {/* Status / Last Result / Errors */}
          {errorMessage && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

          {lastResult && !errorMessage && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Saved <strong>{lastResult.fileName}</strong> ({(lastResult.byteLength / (1024 * 1024)).toFixed(1)} MB ·{' '}
                {lastResult.totalFrames.toLocaleString()} frames)
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-black/25 px-5 py-3.5">
          <div className="text-[11px] text-slate-400">
            UI overlays are automatically hidden in the exported video.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/10"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!canStart}
              onClick={() =>
                onStartExport({
                  startSec: effectiveStart,
                  endSec: effectiveEnd,
                  resolution,
                  fps,
                  quality,
                  includeAudio,
                })
              }
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Start Offline Render ({formatClock(clipDuration)})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
