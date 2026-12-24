import React from 'react';
import { Check, Globe2, Infinity as InfinityIcon, Lock, MapPin, Star, X } from 'lucide-react';
import { VENUE_LIST } from '../data/venues';
import { getVenueBarges, useGameStore } from '../state/useGameStore';

export const VenueSelectModal: React.FC = () => {
  const activeModal = useGameStore((s) => s.activeModal);
  const gameMode = useGameStore((s) => s.gameMode);
  const activeVenueId = useGameStore((s) => s.activeVenueId);
  const unlockedVenues = useGameStore((s) => s.unlockedVenues);
  const customBargesByVenue = useGameStore((s) => s.customBargesByVenue);
  const rigTier = useGameStore((s) => s.rigTier);
  const cash = useGameStore((s) => s.cash);
  const reputation = useGameStore((s) => s.reputation);
  const uiRouteHint = useGameStore((s) => s.uiRouteHint);

  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const unlockVenue = useGameStore((s) => s.unlockVenue);
  const travelToVenue = useGameStore((s) => s.travelToVenue);

  if (activeModal !== 'venues') return null;

  const isSandbox = gameMode === 'sandbox';

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pyro-drawer fixed top-12 right-0 z-30 flex h-[calc(100vh-116px)] w-[min(460px,42vw)] min-w-[380px] max-md:w-[92vw] max-md:min-w-0 flex-col overflow-hidden text-[#F4F6FA]"
    >
      <div className="flex h-full w-full flex-col overflow-hidden min-w-0">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Globe2 className="h-4 w-4 shrink-0 text-[#F5A623]" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#F4F6FA]">Waterfront Venues</h2>
              <p className="truncate text-[11px] text-[#9AA5B8]">
                {isSandbox ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#FFB84D]">
                    <InfinityIcon className="h-3 w-3" />
                    All 5 iconic cities unlocked
                  </span>
                ) : (
                  '5-stage international festival circuit'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="shrink-0 rounded-lg p-1.5 text-[#9AA5B8] transition-colors hover:bg-white/10 hover:text-[#F4F6FA]"
            aria-label="Close venue selector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Venue Cards */}
        <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">
          <div className="grid grid-cols-1 gap-3">
            {VENUE_LIST.map((venue) => {
              const isUnlocked = isSandbox || unlockedVenues.includes(venue.id);
              const isCurrent = activeVenueId === venue.id;
              const meetsStars = reputation >= venue.requiredStars;
              const meetsCash = cash >= venue.unlockCost;
              const canUnlock = !isUnlocked && meetsStars && meetsCash;
              const rigCount = getVenueBarges({
                activeVenueId: venue.id,
                customBargesByVenue,
                gameMode,
                rigTier,
              }).length;

              const isHighlighted = uiRouteHint?.highlightVenueId === venue.id;

              return (
                <div
                  key={venue.id}
                  className={`flex min-w-0 flex-col gap-3 rounded-2xl border p-4 transition-colors break-words ${
                    isHighlighted
                      ? 'border-[#22D3EE] bg-[#22D3EE]/[0.09] ring-1 ring-[#22D3EE]/45'
                      : isCurrent
                        ? 'border-[#F5A623]/65 bg-[#F5A623]/[0.08]'
                        : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {venue.careerStageLabel && (
                            <span className="mb-1 inline-block rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/12 px-2 py-0.5 text-[10px] font-bold text-[#67E8F9]">
                              {venue.careerStageLabel}
                            </span>
                          )}
                          {isHighlighted && !isUnlocked && (
                            <span className="mb-1 inline-block rounded-md border border-[#F5A623]/45 bg-[#F5A623]/18 px-2 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                              Next Goal
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-[#9AA5B8]">
                          {venue.country} · {rigCount} {rigCount === 1 ? 'Launch Rig' : 'Launch Rigs'}
                        </p>
                        <h3 className="text-base font-bold text-[#F4F6FA] break-words">{venue.name}</h3>
                      </div>
                      {isCurrent ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#34D399]">
                          <Check className="h-3.5 w-3.5" />
                          Active
                        </span>
                      ) : !isUnlocked ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#9AA5B8]">
                          <Lock className="h-3.5 w-3.5" />
                          Locked
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs leading-relaxed text-[#9AA5B8]">{venue.description}</p>

                    <p className="text-[11px] font-medium text-[#9AA5B8]/80 break-words">
                      {venue.landmarks.join(' · ')}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5 border-t border-white/10 pt-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#9AA5B8]">
                        {isSandbox ? 'Sandbox Travel' : 'Contract Payout'}
                      </span>
                      <span className="font-mono-num font-bold text-[#34D399] shrink-0">
                        {isSandbox
                          ? 'Free'
                          : `$${venue.baseContractPayout.toLocaleString()}–$${(
                              venue.baseContractPayout + venue.maxBonusPayout
                            ).toLocaleString()}`}
                      </span>
                    </div>

                    {!isUnlocked && (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`font-mono-num font-semibold ${meetsCash ? 'text-[#F4F6FA]' : 'text-[#FB7185]'}`}>
                          Cost: ${venue.unlockCost.toLocaleString()}
                        </span>
                        <span className={`inline-flex items-center gap-1 font-mono-num ${meetsStars ? 'text-[#FFB84D]' : 'text-[#FB7185]'}`}>
                          <Star className="h-3 w-3 fill-current" />
                          {venue.requiredStars.toFixed(1)} req
                        </span>
                      </div>
                    )}

                    {isUnlocked ? (
                      <button
                        type="button"
                        disabled={isCurrent}
                        onClick={() => travelToVenue(venue.id)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5A623] py-2.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-default disabled:bg-white/10 disabled:text-[#9AA5B8]"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>{isCurrent ? 'Current Venue' : 'Travel Here'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canUnlock}
                        onClick={() => unlockVenue(venue.id)}
                        className="w-full rounded-xl bg-[#F5A623] py-2.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        Unlock Venue
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
