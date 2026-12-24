import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Radio, Sparkles } from 'lucide-react';
import { LIVE_FIRE_PADS, LiveFirePadDef } from '../engine/ShowJudge';
import { useGameStore } from '../state/useGameStore';

interface LiveFireDeckProps {
  onFirePad: (pad: LiveFirePadDef) => void;
}

export const LiveFireDeck: React.FC<LiveFireDeckProps> = ({ onFirePad }) => {
  const liveDeckOpen = useGameStore((s) => s.liveDeckOpen);
  const setLiveDeckOpen = useGameStore((s) => s.setLiveDeckOpen);
  const armedLivePadIdx = useGameStore((s) => s.armedLivePadIdx);
  const setArmedLivePadIdx = useGameStore((s) => s.setArmedLivePadIdx);
  const isPlaying = useGameStore((s) => s.showPlayback.isPlaying);
  const activeModal = useGameStore((s) => s.activeModal);
  const [pulseId, setPulseId] = useState<string | null>(null);

  if (activeModal !== 'none') return null;

  const triggerPad = (pad: LiveFirePadDef, idx: number) => {
    setArmedLivePadIdx(idx);
    setPulseId(pad.id);
    window.setTimeout(() => {
      setPulseId((prev) => (prev === pad.id ? null : prev));
    }, 260);
    onFirePad(pad);
  };

  if (!liveDeckOpen) {
    return (
      <button
        type="button"
        onClick={() => setLiveDeckOpen(true)}
        className="pyro-glass pointer-events-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-[11px] font-bold text-[#F4F6FA] shadow-lg transition-colors hover:bg-white/15"
        title="Open Live Fire Manual Cue Pad (Keys 1–8 / Space)"
      >
        <Radio className="h-3 w-3 text-[#22D3EE]" />
        <span>Live Deck (1–8)</span>
        <ChevronUp className="h-3 w-3 text-[#9AA5B8]" />
      </button>
    );
  }

  return (
    <div className="pyro-glass pointer-events-auto w-full max-w-3xl rounded-2xl px-2.5 py-2 text-[#F4F6FA] shadow-2xl">
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-[#9AA5B8]">
          <span className="inline-flex items-center gap-1 text-[#22D3EE]">
            <Sparkles className="h-3 w-3" />
            LIVE FIRE DECK
          </span>
          <span>
            {isPlaying ? 'Quantized to next beat · Live Bonus active' : 'Instant Free-Play · Keys 1–8 & Space'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setLiveDeckOpen(false)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]"
        >
          <span>Collapse</span>
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
        {LIVE_FIRE_PADS.map((pad, idx) => {
          const isArmed = armedLivePadIdx === idx;
          const isPulsing = pulseId === pad.id;
          return (
            <button
              key={pad.id}
              type="button"
              onClick={() => triggerPad(pad, idx)}
              style={{
                borderColor: isPulsing || isArmed ? pad.accentHex : 'rgba(255,255,255,0.12)',
                boxShadow: isPulsing ? `0 0 16px ${pad.accentHex}80` : undefined,
              }}
              className={`group flex flex-col items-start justify-between rounded-xl border bg-white/[0.05] px-2 py-1.5 text-left transition-all hover:bg-white/[0.12] ${
                isPulsing ? 'scale-95' : ''
              }`}
              title={`${pad.label} (Key ${pad.keyNum})`}
            >
              <span
                className="font-mono-num text-[9px] font-bold"
                style={{ color: pad.accentHex }}
              >
                [{pad.keyNum}]
              </span>
              <span className="mt-1 truncate text-[10px] font-bold leading-tight text-[#F4F6FA]">
                {pad.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
