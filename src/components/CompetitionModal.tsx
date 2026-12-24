import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CloudSun,
  Copy,
  Download,
  Flame,
  Lock,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { CHEMICAL_SALT_LIST, CHEMICAL_SALTS } from '../data/chemicals';
import { VENUES } from '../data/venues';
import {
  CITY_LICENSES,
  exportShowCode,
  importShowCode,
  WORLD_TOURNAMENTS,
} from '../engine/ShowJudge';
import { useGameStore } from '../state/useGameStore';
import { ChemicalSaltId, FireworkEffectType, JudgeGrade } from '../types/pyro';

interface CompetitionModalProps {
  onTestFireCustom: (itemId: string, chemicalId: ChemicalSaltId) => void;
}

type CompTab = 'tournaments' | 'custom_shells' | 'trophies' | 'share';

const EFFECT_CHOICES: Array<{ id: FireworkEffectType; label: string }> = [
  { id: 'peony', label: 'Peony Sphere' },
  { id: 'chrysanthemum', label: 'Chrysanthemum' },
  { id: 'kamuro', label: 'Kamuro Willow' },
  { id: 'brocade_crown', label: 'Brocade Crown' },
  { id: 'double_ring', label: 'Double Ring' },
  { id: 'crossette', label: 'Crossette Split' },
  { id: 'heart', label: 'Heart Katamono' },
  { id: 'saturn', label: 'Saturn Ring' },
  { id: 'dahlia', label: 'Dahlia Burst' },
  { id: 'strobe', label: 'Twinkle Strobe' },
  { id: 'palm', label: 'Palm Tree' },
];

const GRADE_STYLE: Record<JudgeGrade, string> = {
  S: 'border-[#FCD34D] bg-[#F5A623]/20 text-[#FCD34D]',
  A: 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#67E8F9]',
  B: 'border-[#34D399] bg-[#34D399]/15 text-[#6EE7B7]',
  C: 'border-white/20 bg-white/10 text-[#CBD5E1]',
};

export const CompetitionModal: React.FC<CompetitionModalProps> = ({ onTestFireCustom }) => {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const activeVenueId = useGameStore((s) => s.activeVenueId);
  const unlockPoints = useGameStore((s) => s.unlockPoints);
  const activeTournamentId = useGameStore((s) => s.activeTournamentId);
  const completedTournamentIds = useGameStore((s) => s.completedTournamentIds);
  const nightEvent = useGameStore((s) => s.nightEvent);
  const customShells = useGameStore((s) => s.customShells);
  const trophies = useGameStore((s) => s.trophies);
  const favoriteSnapshots = useGameStore((s) => s.favoriteSnapshots);
  const cues = useGameStore((s) => s.cues);
  const activeActs = useGameStore((s) => s.activeActs);

  const selectTournament = useGameStore((s) => s.selectTournament);
  const rotateNightEvent = useGameStore((s) => s.rotateNightEvent);
  const saveCustomShell = useGameStore((s) => s.saveCustomShell);
  const deleteCustomShell = useGameStore((s) => s.deleteCustomShell);
  const deleteFavoriteSnapshot = useGameStore((s) => s.deleteFavoriteSnapshot);
  const importSharedShow = useGameStore((s) => s.importSharedShow);
  const travelToVenue = useGameStore((s) => s.travelToVenue);

  const [tab, setTab] = useState<CompTab>('tournaments');

  // Custom Shell Lab form state
  const [shellName, setShellName] = useState('Imperial Cyan Kamuro');
  const [effectType, setEffectType] = useState<FireworkEffectType>('kamuro');
  const [chemicalId, setChemicalId] = useState<ChemicalSaltId>('sodium');
  const [secondaryChemicalId, setSecondaryChemicalId] = useState<ChemicalSaltId>('copper');
  const [caliberInches, setCaliberInches] = useState(8);
  const [crackle, setCrackle] = useState(false);
  const [duration, setDuration] = useState(4.6);

  // Share Show JSON state
  const [shareName, setShareName] = useState(`${VENUES[activeVenueId].name} Custom Show`);
  const [importText, setImportText] = useState('');
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const currentLicense = useMemo(() => {
    let best = CITY_LICENSES[0];
    for (const lic of CITY_LICENSES) {
      if (unlockPoints >= lic.requiredUnlockPoints) best = lic;
    }
    return best;
  }, [unlockPoints]);

  const exportedJson = useMemo(
    () =>
      exportShowCode({
        v: 1,
        name: shareName || `${VENUES[activeVenueId].name} Show`,
        venueId: activeVenueId,
        cues,
        acts: activeActs,
        customShells,
      }),
    [shareName, activeVenueId, cues, activeActs, customShells],
  );

  if (activeModal !== 'tournaments') return null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(exportedJson);
      setCopyFeedback(true);
      window.setTimeout(() => setCopyFeedback(false), 1800);
    } catch {
      setImportError('Clipboard blocked — select and copy the JSON text manually.');
    }
  };

  const handleImport = () => {
    setImportError(null);
    setImportSuccess(null);
    const res = importShowCode(importText);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    importSharedShow(res.data);
    setImportSuccess(`Loaded "${res.data.name}" (${res.data.cues.length} cues)!`);
    setImportText('');
  };

  const handleCreateCustomShell = () => {
    const clean = shellName.trim() || 'Signature Shell';
    const created = saveCustomShell({
      name: clean,
      effectType,
      chemicalId,
      secondaryChemicalId,
      caliberInches,
      crackle,
      duration,
    });
    onTestFireCustom(created.id, created.chemicalId);
  };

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
            <Trophy className="h-4 w-4 shrink-0 text-[#F5A623]" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#F4F6FA]">Championships &amp; Lab</h2>
              <p className="truncate text-[11px] text-[#9AA5B8]">
                {currentLicense.title} · <span className="font-mono-num text-[#FFB84D]">{unlockPoints} Pts</span> · {trophies.length} Trophies
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="shrink-0 rounded-lg p-1.5 text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]"
            aria-label="Close tournaments modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="shrink-0 grid grid-cols-2 gap-1.5 border-b border-white/10 bg-black/20 px-4 py-2 text-[11px]">
          {(
            [
              { id: 'tournaments', label: 'Tournaments', icon: Trophy },
              { id: 'custom_shells', label: 'Custom Shell Lab', icon: Sparkles },
              { id: 'trophies', label: `Trophies (${trophies.length})`, icon: Award },
              { id: 'share', label: 'Share JSON', icon: Share2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition-colors min-w-0 truncate ${
                  active ? 'bg-[#F5A623] text-[#05070C]' : 'bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-4">
          {tab === 'tournaments' && (
            <div className="space-y-5">
              {/* Active Night World Event */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-4 py-3">
                <div className="flex items-start gap-2.5">
                  <CloudSun className="mt-0.5 h-5 w-5 shrink-0 text-[#22D3EE]" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#F4F6FA]">
                      <span>Tonight&apos;s Conditions: {nightEvent.title}</span>
                      <span className="rounded-md bg-[#22D3EE]/20 px-2 py-0.5 text-[10px] text-[#67E8F9]">
                        {nightEvent.bonusLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#CBD5E1]">{nightEvent.subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={rotateNightEvent}
                  className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#F4F6FA] hover:bg-white/20"
                >
                  Roll Next Event
                </button>
              </div>

              {/* World Championship Rotating Contracts */}
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#9AA5B8]">
                  World Championship Tournaments
                </h3>
                <div className="grid grid-cols-1 gap-3">
                  {WORLD_TOURNAMENTS.map((tour) => {
                    const isActive = activeTournamentId === tour.id;
                    const isWon = completedTournamentIds.includes(tour.id);
                    const venue = VENUES[tour.venueId];
                    return (
                      <div
                        key={tour.id}
                        className={`rounded-2xl border p-4 transition-colors ${
                          isActive
                            ? 'border-[#F5A623]/70 bg-[#F5A623]/10'
                            : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-[#F4F6FA]">{tour.title}</span>
                              {isWon && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#34D399]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#34D399]">
                                  <Check className="h-3 w-3" /> Won
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#9AA5B8]">
                              {venue.name} · Min {tour.targetDurationSec}s · Target {tour.minScoreForMedal}/100
                            </div>
                          </div>
                          <span className="shrink-0 rounded-lg border border-white/12 bg-black/30 px-2 py-0.5 text-[10px] font-bold text-[#FFB84D]">
                            {tour.badge}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-[#CBD5E1]">{tour.description}</p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-num text-[11px] font-bold text-[#34D399]">
                            +${tour.rewardCash.toLocaleString()} · +{tour.rewardStars.toFixed(2)}★ · +{tour.rewardUnlockPoints} pts
                          </span>
                          <div className="flex gap-1.5">
                            {activeVenueId !== tour.venueId && (
                              <button
                                type="button"
                                onClick={() => travelToVenue(tour.venueId)}
                                className="rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#F4F6FA] hover:bg-white/[0.14]"
                              >
                                Travel
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => selectTournament(isActive ? null : tour.id)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                isActive
                                  ? 'bg-[#F5A623] text-[#05070C]'
                                  : 'border border-[#F5A623]/50 text-[#FFB84D] hover:bg-[#F5A623]/20'
                              }`}
                            >
                              {isActive ? 'Active Target' : 'Select'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* City License Progression */}
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#9AA5B8]">
                  City Performance Licenses
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {CITY_LICENSES.map((lic) => {
                    const unlocked = unlockPoints >= lic.requiredUnlockPoints;
                    return (
                      <div
                        key={lic.id}
                        className={`rounded-2xl border p-3.5 ${
                          unlocked
                            ? 'border-[#34D399]/40 bg-[#34D399]/10'
                            : 'border-white/10 bg-white/[0.03] opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-[#F4F6FA]">Lv.{lic.level}</span>
                          {unlocked ? (
                            <ShieldCheck className="h-4 w-4 text-[#34D399]" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 text-[#9AA5B8]" />
                          )}
                        </div>
                        <div className="mt-1 text-xs font-bold text-[#F4F6FA]">{lic.title}</div>
                        <div className="mt-0.5 text-[11px] text-[#FFB84D]">Up to {lic.maxBarges} barges</div>
                        <p className="mt-1 text-[10px] leading-snug text-[#9AA5B8]">{lic.description}</p>
                        {!unlocked && (
                          <div className="font-mono-num mt-2 text-[10px] font-bold text-[#CBD5E1]">
                            Requires {lic.requiredUnlockPoints} pts
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'custom_shells' && (
            <div className="flex flex-col gap-4 min-w-0">
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <h3 className="text-sm font-bold text-[#F4F6FA]">Craft Signature Custom Shell</h3>
                <p className="mt-0.5 text-xs text-[#9AA5B8]">
                  Saved recipes are added directly to your live Catalog &amp; Show Sequencer.
                </p>

                <div className="mt-3 flex flex-col gap-3 text-xs">
                  <label className="block">
                    <span className="text-[#9AA5B8]">Shell Name</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={shellName}
                      onChange={(e) => setShellName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-[#F4F6FA] outline-none focus:border-[#F5A623]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[#9AA5B8]">Geometry</span>
                    <select
                      value={effectType}
                      onChange={(e) => setEffectType(e.target.value as FireworkEffectType)}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#0E131F] px-3 py-2 text-[#F4F6FA]"
                    >
                      {EFFECT_CHOICES.map((ef) => (
                        <option key={ef.id} value={ef.id}>
                          {ef.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[#9AA5B8]">Primary Chemical</span>
                    <select
                      value={chemicalId}
                      onChange={(e) => setChemicalId(e.target.value as ChemicalSaltId)}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#0E131F] px-3 py-2 text-[#F4F6FA]"
                    >
                      {CHEMICAL_SALT_LIST.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.colorName} ({s.name})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[#9AA5B8]">Tip / Secondary Accent</span>
                    <select
                      value={secondaryChemicalId}
                      onChange={(e) => setSecondaryChemicalId(e.target.value as ChemicalSaltId)}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#0E131F] px-3 py-2 text-[#F4F6FA]"
                    >
                      {CHEMICAL_SALT_LIST.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.colorName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#9AA5B8]">Caliber</span>
                      <span className="font-mono-num font-bold text-[#FCD34D]">{caliberInches}&quot;</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={16}
                      step={1}
                      value={caliberInches}
                      onChange={(e) => setCaliberInches(Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623]"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#9AA5B8]">Burn Duration</span>
                      <span className="font-mono-num font-bold text-[#FCD34D]">{duration.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={2.0}
                      max={8.0}
                      step={0.2}
                      value={duration}
                      onChange={(e) => setDuration(Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623]"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <span className="font-semibold text-[#F4F6FA]">Add Crackling Rain Tail</span>
                    <input
                      type="checkbox"
                      checked={crackle}
                      onChange={(e) => setCrackle(e.target.checked)}
                      className="h-4 w-4 accent-[#F5A623] shrink-0"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#9AA5B8]">
                  Saved Atelier Shells ({customShells.length})
                </h3>
                {customShells.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-6 text-center text-xs text-[#9AA5B8]">
                    No custom shells saved yet. Design your signature shell on the left!
                  </div>
                ) : (
                  customShells.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: CHEMICAL_SALTS[r.chemicalId].hdrHex }}
                          />
                          <span className="truncate text-xs font-bold text-[#F4F6FA]">{r.name}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#9AA5B8]">
                          {r.caliberInches}&quot; · {r.crackle ? 'Crackling Rain' : r.effectType} · {r.duration.toFixed(1)}s
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onTestFireCustom(r.id, r.chemicalId)}
                          className="rounded-lg border border-[#F5A623]/50 bg-[#F5A623]/15 px-2.5 py-1 text-[11px] font-bold text-[#FFB84D] hover:bg-[#F5A623]/25"
                        >
                          Fire
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCustomShell(r.id)}
                          className="rounded-lg p-1.5 text-[#9AA5B8] hover:bg-white/10 hover:text-[#FB7185]"
                          aria-label="Delete custom shell"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'trophies' && (
            <div className="space-y-5">
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#9AA5B8]">
                  Boutique Trophy Wall (also displayed in 3D inside your shop!)
                </h3>
                {trophies.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-6 text-center text-xs text-[#9AA5B8]">
                    Complete a festival or tournament show to earn your first Trophy!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5">
                    {trophies.map((tr) => (
                      <div
                        key={tr.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#F4F6FA]">{tr.title}</div>
                          <div className="mt-0.5 text-[11px] text-[#9AA5B8]">
                            {tr.venueName} · {tr.score}/100
                          </div>
                        </div>
                        <span
                          className={`font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-base font-black ${GRADE_STYLE[tr.grade]}`}
                        >
                          {tr.grade}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#9AA5B8]">
                  Favorite Moment Snapshots ({favoriteSnapshots.length}/8)
                </h3>
                {favoriteSnapshots.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-5 text-center text-xs text-[#9AA5B8]">
                    Click &quot;Save Snapshot&quot; on any post-show scorecard to pin your favorite burst moment here.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {favoriteSnapshots.map((sn) => (
                      <div key={sn.id} className="overflow-hidden rounded-2xl border border-white/12 bg-black/30">
                        <img src={sn.dataUrl} alt={sn.label} className="h-24 w-full object-cover" />
                        <div className="flex items-center justify-between gap-1 px-2.5 py-1.5 text-[10px]">
                          <span className="truncate font-semibold text-[#F4F6FA]">{sn.label}</span>
                          <button
                            type="button"
                            onClick={() => deleteFavoriteSnapshot(sn.id)}
                            className="text-[#9AA5B8] hover:text-[#FB7185]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'share' && (
            <div className="grid grid-cols-1 gap-4">
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[#F4F6FA]">
                  <Download className="h-4 w-4 text-[#FFB84D]" />
                  Export Current Show JSON
                </div>
                <p className="mt-1 text-xs text-[#9AA5B8]">
                  Copy and send this code to friends — includes {cues.length} cues &amp; {customShells.length} custom shells.
                </p>
                <input
                  type="text"
                  maxLength={50}
                  value={shareName}
                  onChange={(e) => setShareName(e.target.value)}
                  className="mt-3 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-xs text-[#F4F6FA]"
                  placeholder="Show Title"
                />
                <textarea
                  readOnly
                  value={exportedJson}
                  rows={7}
                  className="mt-2.5 w-full rounded-xl border border-white/12 bg-black/45 p-2.5 font-mono text-[10px] text-[#CBD5E1]"
                />
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5A623] px-3 py-2 text-xs font-bold text-[#05070C] hover:bg-[#FFB84D]"
                >
                  {copyFeedback ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copyFeedback ? 'Copied to Clipboard!' : 'Copy Show Code'}</span>
                </button>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[#F4F6FA]">
                  <Upload className="h-4 w-4 text-[#22D3EE]" />
                  Import Shared Show Code
                </div>
                <p className="mt-1 text-xs text-[#9AA5B8]">
                  Paste a friend&apos;s JSON show code to load its venue, cues, and custom shells directly into your Sequencer.
                </p>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  rows={8}
                  placeholder='{"v":1,"name":"...","venueId":"manila_bay","cues":[...]}'
                  className="mt-3 w-full rounded-xl border border-white/12 bg-black/45 p-2.5 font-mono text-[10px] text-[#F4F6FA]"
                />
                {importError && <p className="mt-1.5 text-[11px] font-semibold text-[#FB7185]">{importError}</p>}
                {importSuccess && <p className="mt-1.5 text-[11px] font-semibold text-[#34D399]">{importSuccess}</p>}
                <button
                  type="button"
                  onClick={handleImport}
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#22D3EE]/50 bg-[#22D3EE]/15 px-3 py-2 text-xs font-bold text-[#67E8F9] hover:bg-[#22D3EE]/25"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Load Shared Show</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Primary Action Footer for Custom Shell Lab */}
        {tab === 'custom_shells' && (
          <div className="shrink-0 border-t border-white/10 bg-[#0A0F1A]/95 px-4 py-3">
            <button
              type="button"
              onClick={handleCreateCustomShell}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5A623] py-2.5 text-xs font-bold text-[#05070C] hover:bg-[#FFB84D] cursor-pointer"
            >
              <Flame className="h-4 w-4 shrink-0" />
              <span>Save to Catalog &amp; Test-Fire</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
