import React, { useMemo, useState } from 'react';
import { Check, Flame, Gift, Hammer, Package, Sparkles, X } from 'lucide-react';
import { getCaliberTierSpec } from '../data/careerProgression';
import { FIREWORK_BY_ID, FIREWORK_CATALOG } from '../data/catalog';
import { CHEMICAL_SALT_LIST, CHEMICAL_SALTS } from '../data/chemicals';
import { COMBO_BOX_TEMPLATES } from '../data/storeLife';
import { useGameStore } from '../state/useGameStore';
import { ChemicalSaltId, FireworkEffectType } from '../types/pyro';

interface WorkbenchModalProps {
  onPlayCraftSfx?: () => void;
}

const RIBBON_SWATCHES = ['#F5A623', '#FB7185', '#38BDF8', '#34D399', '#A78BFA', '#FCD34D'];

const CRAFT_EFFECTS: Array<{ id: FireworkEffectType; label: string }> = [
  { id: 'peony', label: 'Peony' },
  { id: 'chrysanthemum', label: 'Chrysanthemum' },
  { id: 'willow', label: 'Weeping Willow' },
  { id: 'kamuro', label: 'Kamuro Gold' },
  { id: 'crossette', label: '4-Way Crossette' },
  { id: 'brocade_crown', label: 'Brocade Crown' },
  { id: 'palm', label: 'Golden Palm' },
  { id: 'saturn', label: 'Saturn Ring' },
  { id: 'heart', label: 'Heart Pattern' },
  { id: 'fountain', label: 'Ground Fountain' },
  { id: 'cake_25', label: 'Multi-Shot Cake' },
  { id: 'philippine_sunburst', label: 'Philippine Sunburst (8-Ray)' },
  { id: 'three_stars_katamono', label: 'Three Stars Katamono' },
  { id: 'archipelago_wave', label: 'Archipelago Wave Curtain' },
  { id: 'sampaguita_waterfall', label: 'Sampaguita Waterfall' },
  { id: 'parol_kaleidoscope', label: 'Parol Kaleidoscope' },
  { id: 'moonlight_crescent', label: 'Moonlight Crescent Arc' },
  { id: 'bahaghari_arch', label: 'Bahaghari Rainbow Arch' },
  { id: 'pearl_of_the_orient', label: 'Pearl of the Orient (Perlas)' },
  { id: 'fiesta_bandera_streamers', label: 'Fiesta Bandera Streamers' },
  { id: 'perlas_strobe_curtain', label: 'Perlas Strobe Curtain' },
  { id: 'pilipinas_tricolor_text', label: 'PILIPINAS Tricolor Sky-Text' },
  { id: 'philippine_hero_silhouettes', label: 'Philippine Hero Silhouettes' },
];

export const WorkbenchModal: React.FC<WorkbenchModalProps> = ({ onPlayCraftSfx }) => {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const gameMode = useGameStore((s) => s.gameMode);
  const cash = useGameStore((s) => s.cash);
  const caliberTier = useGameStore((s) => s.caliberTier);
  const inventory = useGameStore((s) => s.inventory);
  const partyCombos = useGameStore((s) => s.partyCombos);
  const craftPartyCombo = useGameStore((s) => s.craftPartyCombo);
  const craftWorkbenchShell = useGameStore((s) => s.craftWorkbenchShell);

  const [tab, setTab] = useState<'combos' | 'shells'>('combos');

  // Party Combo Box builder state
  const [comboName, setComboName] = useState('Fiesta Starter Pack');
  const [comboAccent, setComboAccent] = useState('#F5A623');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([
    'us_roman_candle',
    'us_fountain',
    'jp_peony_3',
  ]);
  const [comboRetailPrice, setComboRetailPrice] = useState(88);

  // Back-Room Shell Crafter state
  const [shellName, setShellName] = useState('Harbor Gold Peony');
  const [shellEffect, setShellEffect] = useState<FireworkEffectType>('peony');
  const [primarySalt, setPrimarySalt] = useState<ChemicalSaltId>('strontium');
  const [secondarySalt, setSecondarySalt] = useState<ChemicalSaltId>('sodium');
  const [shellCaliber, setShellCaliber] = useState(3);
  const [crackleCore, setCrackleCore] = useState(true);
  const [batchQty, setBatchQty] = useState(4);

  const isSandbox = gameMode === 'sandbox';
  const maxCaliber = isSandbox ? 16 : getCaliberTierSpec(caliberTier).maxCaliberInches;

  const unlockedFireworks = useMemo(() => {
    return FIREWORK_CATALOG.filter((f) => f.caliberInches <= maxCaliber).slice(0, 36);
  }, [maxCaliber]);

  if (activeModal !== 'workbench') return null;

  // Combo cost calculation
  const comboCraftCost = selectedItemIds.reduce((sum, id) => {
    const fw = FIREWORK_BY_ID[id];
    if (!fw) return sum;
    return sum + Math.round(fw.wholesaleCost * 0.85);
  }, 4);
  const comboBatchCost = comboCraftCost * 2; // crafts 2 boxes per batch
  const suggestedRetail = Math.max(comboCraftCost + 14, Math.round(comboCraftCost * 1.62));
  const comboProfitPerBox = comboRetailPrice - comboCraftCost;

  // Shell craft cost calculation (~35% cheaper than wholesale)
  const clampedCaliber = Math.min(maxCaliber, Math.max(1.5, shellCaliber));
  const unitShellCost = Math.max(6, Math.round(clampedCaliber * 11 + (crackleCore ? 4 : 0)));
  const totalShellBatchCost = unitShellCost * batchQty;
  const estRetailShell = Math.round(unitShellCost * 2.15);

  const toggleComboIngredient = (id: string) => {
    setSelectedItemIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 2 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const applyTemplate = (tpl: (typeof COMBO_BOX_TEMPLATES)[number]) => {
    const valid = tpl.suggestedItemIds.filter(
      (id) => FIREWORK_BY_ID[id] && FIREWORK_BY_ID[id].caliberInches <= maxCaliber,
    );
    const chosen = valid.length >= 2 ? valid : unlockedFireworks.slice(0, 3).map((f) => f.id);
    setComboName(tpl.name);
    setComboAccent(tpl.accentHex);
    setSelectedItemIds(chosen);
    const estCost = chosen.reduce((s, id) => s + Math.round((FIREWORK_BY_ID[id]?.wholesaleCost ?? 12) * 0.85), 4);
    setComboRetailPrice(Math.round(estCost * 1.65));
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
              { id: 'shop', label: 'Store Ops' },
              { id: 'inventory', label: 'Inventory' },
              { id: 'workbench', label: 'Workbench' },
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
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 bg-white/[0.02] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Hammer className="h-4 w-4 shrink-0 text-[#F5A623]" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#F4F6FA]">Crafting Workbench</h2>
              <p className="truncate text-[11px] text-[#9CA3AF]">
                Combo Boxes &amp; signature shells
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono-num text-xs font-bold text-[#FCD34D]">
              {isSandbox ? '∞' : `$${cash.toLocaleString()}`}
            </span>
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Close workbench"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="shrink-0 grid grid-cols-2 gap-1.5 border-b border-white/10 bg-black/20 px-4 py-2">
          <button
            type="button"
            onClick={() => setTab('combos')}
            className={`px-2.5 py-2 text-xs font-bold rounded-xl border flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'combos'
                ? 'border-[#F5A623]/60 text-[#FCD34D] bg-[#F5A623]/12'
                : 'border-white/10 text-[#9CA3AF] hover:text-white bg-white/[0.03]'
            }`}
          >
            <Gift className="w-3.5 h-3.5 shrink-0" />
            <span>Combo Boxes</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('shells')}
            className={`px-2.5 py-2 text-xs font-bold rounded-xl border flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'shells'
                ? 'border-[#F5A623]/60 text-[#FCD34D] bg-[#F5A623]/12'
                : 'border-white/10 text-[#9CA3AF] hover:text-white bg-white/[0.03]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Craft Shells</span>
          </button>
        </div>

        {/* Scrollable Body (Strict Single-Column Vertical Flow) */}
        <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-4">
          {tab === 'combos' ? (
            <div className="flex flex-col gap-4 min-w-0">
              {/* Quick Presets */}
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Quick Bundle Presets
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COMBO_BOX_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.name}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[11px] font-semibold text-[#E5E7EB] flex items-center gap-1.5 cursor-pointer"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: tpl.accentHex }}
                      />
                      <span>{tpl.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Packaging & Pricing Form */}
              <div className="rounded-2xl bg-white/[0.03] border border-white/12 p-3.5 flex flex-col gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[#9CA3AF] font-bold mb-1">
                    Combo Box Name
                  </label>
                  <input
                    type="text"
                    value={comboName}
                    onChange={(e) => setComboName(e.target.value)}
                    maxLength={32}
                    className="w-full rounded-lg bg-[#0A0F1C] border border-white/15 px-3 py-2 text-xs font-semibold text-[#F4F6FA] focus:outline-none focus:border-[#F5A623]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[#9CA3AF] font-bold mb-1.5">
                    Ribbon &amp; Box Accent
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {RIBBON_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setComboAccent(hex)}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          comboAccent === hex ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Select ribbon color ${hex}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#9CA3AF]">Retail Price per Box</span>
                    <span className="font-mono-num font-bold text-[#FCD34D]">
                      ${comboRetailPrice}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.max(15, comboCraftCost + 4)}
                    max={Math.max(120, Math.round(comboCraftCost * 2.6))}
                    value={comboRetailPrice}
                    onChange={(e) => setComboRetailPrice(Number(e.target.value))}
                    className="w-full accent-[#F5A623] cursor-pointer"
                  />
                  <div className="flex items-center justify-between gap-2 text-xs text-[#9CA3AF] font-mono-num">
                    <span>Suggested: ${suggestedRetail}</span>
                    <span className={comboProfitPerBox >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      +${comboProfitPerBox}/box
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-black/30 p-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
                    <span>Batch Output</span>
                    <span className="font-mono-num font-bold text-[#F4F6FA]">2 Boxes</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
                    <span>Materials Cost</span>
                    <span className="font-mono-num font-bold text-[#FCD34D]">
                      {isSandbox ? 'Free' : `$${comboBatchCost.toLocaleString()}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Ingredient Picker */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[#9CA3AF] text-[11px]">
                    Pick 2–4 Fireworks ({selectedItemIds.length}/4)
                  </span>
                  <span className="text-[10px] text-[#9CA3AF] shrink-0">Shelf stock first</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {unlockedFireworks.map((fw) => {
                    const active = selectedItemIds.includes(fw.id);
                    const stock = isSandbox ? 99 : (inventory[fw.id] ?? 0);
                    const saltHex = CHEMICAL_SALTS[fw.defaultChemical]?.hdrHex ?? '#F5A623';
                    return (
                      <button
                        key={fw.id}
                        type="button"
                        onClick={() => toggleComboIngredient(fw.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 min-w-0 break-words ${
                          active
                            ? 'bg-[#F5A623]/15 border-[#F5A623] text-white'
                            : 'bg-white/[0.03] border-white/10 hover:border-white/25 text-[#D1D5DB]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: saltHex }}
                          />
                          <span className="text-[11px] font-semibold flex-1 min-w-0 truncate">{fw.name}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#F5A623] shrink-0" />}
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-[#9CA3AF] font-mono-num">
                          <span>{fw.caliberInches}&quot; · {isSandbox ? '∞' : stock}×</span>
                          <span className="text-[#FCD34D]">${fw.wholesaleCost}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Existing Crafted Combos */}
              {partyCombos.length > 0 && (
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3 flex flex-col gap-2">
                  <div className="text-[10px] uppercase tracking-wider text-[#9CA3AF] font-bold">
                    Your House Party Combos ({partyCombos.length})
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {partyCombos.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 text-xs bg-white/[0.04] rounded-lg px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.accentHex }}
                          />
                          <span className="text-[#F4F6FA] font-semibold truncate">{c.name}</span>
                        </div>
                        <span className="font-mono-num text-[#FCD34D] shrink-0">
                          ×{c.stock} · ${c.retailPrice}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* TAB 2: BACK-ROOM SIGNATURE SHELL CRAFTER */
            <div className="flex flex-col gap-4 min-w-0">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#9CA3AF] font-bold mb-1">
                  Signature Firework Name
                </label>
                <input
                  type="text"
                  value={shellName}
                  onChange={(e) => setShellName(e.target.value)}
                  maxLength={32}
                  className="w-full rounded-lg bg-[#0A0F1C] border border-white/15 px-3 py-2 text-xs font-semibold text-[#F4F6FA] focus:outline-none focus:border-[#F5A623]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#9CA3AF] font-bold mb-1.5">
                  3D Burst Geometry Family
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CRAFT_EFFECTS.map((ef) => (
                    <button
                      key={ef.id}
                      type="button"
                      onClick={() => setShellEffect(ef.id)}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer text-left min-w-0 truncate ${
                        shellEffect === ef.id
                          ? 'bg-[#F5A623]/18 border-[#F5A623] text-[#FCD34D]'
                          : 'bg-white/[0.04] border-white/10 text-[#D1D5DB] hover:border-white/25'
                      }`}
                    >
                      {ef.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[#9CA3AF] font-bold mb-1.5">
                    Primary Chemical Salt
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CHEMICAL_SALT_LIST.map((salt) => (
                      <button
                        key={salt.id}
                        type="button"
                        onClick={() => setPrimarySalt(salt.id)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                          primarySalt === salt.id
                            ? 'border-white bg-white/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-[#CBD5E1]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: salt.hdrHex }}
                        />
                        <span>{salt.name.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[#9CA3AF] font-bold mb-1.5">
                    Secondary Tip Salt
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CHEMICAL_SALT_LIST.map((salt) => (
                      <button
                        key={salt.id}
                        type="button"
                        onClick={() => setSecondarySalt(salt.id)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                          secondarySalt === salt.id
                            ? 'border-white bg-white/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-[#CBD5E1]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: salt.hdrHex }}
                        />
                        <span>{salt.name.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.03] border border-white/12 p-3.5 flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#9CA3AF]">Shell Caliber (Max {maxCaliber}&quot;)</span>
                    <span className="font-mono-num font-bold text-[#FCD34D]">
                      {clampedCaliber}&quot;
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={Math.max(2, maxCaliber)}
                    step={0.5}
                    value={clampedCaliber}
                    onChange={(e) => setShellCaliber(Number(e.target.value))}
                    className="w-full accent-[#F5A623] cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#9CA3AF]">Batch Quantity</span>
                    <span className="font-mono-num font-bold text-[#F4F6FA]">{batchQty} units</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[2, 4, 6, 8].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setBatchQty(q)}
                        className={`py-1.5 rounded-lg border text-xs font-mono-num font-bold cursor-pointer ${
                          batchQty === q
                            ? 'bg-[#F5A623]/20 border-[#F5A623] text-[#FCD34D]'
                            : 'bg-white/[0.04] border-white/10 text-[#CBD5E1]'
                        }`}
                      >
                        {q}×
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 cursor-pointer">
                  <span className="text-xs font-semibold text-[#E5E7EB]">
                    Add Dragon-Egg Crackle Core
                  </span>
                  <input
                    type="checkbox"
                    checked={crackleCore}
                    onChange={(e) => setCrackleCore(e.target.checked)}
                    className="accent-[#F5A623] w-4 h-4 shrink-0"
                  />
                </label>

                <div className="rounded-xl bg-black/30 p-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
                    <span>Craft Cost / Unit</span>
                    <span className="font-mono-num text-emerald-300 font-bold">
                      ${unitShellCost} (-35%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
                    <span>Est. Counter Retail</span>
                    <span className="font-mono-num text-[#FCD34D] font-bold">
                      ${estRetailShell}/ea
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#F4F6FA] pt-1.5 border-t border-white/10 font-bold">
                    <span>Total Batch Cost</span>
                    <span className="font-mono-num text-[#FCD34D]">
                      {isSandbox ? 'Free' : `$${totalShellBatchCost.toLocaleString()}`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Primary Action Footer */}
        <div className="shrink-0 border-t border-white/10 bg-[#0A0F1A]/95 px-4 py-3">
          {tab === 'combos' ? (
            <button
              type="button"
              disabled={selectedItemIds.length < 2 || (!isSandbox && cash < comboBatchCost)}
              onClick={() => {
                const created = craftPartyCombo(
                  comboName.trim() || 'House Party Combo',
                  selectedItemIds,
                  comboRetailPrice,
                  comboAccent,
                );
                if (created) onPlayCraftSfx?.();
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#FBBF24] hover:brightness-110 disabled:opacity-40 text-[#0B0F1A] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Package className="w-4 h-4 shrink-0" />
              <span>Package 2× &amp; Stock on 3D Table</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!isSandbox && cash < totalShellBatchCost}
              onClick={() => {
                const created = craftWorkbenchShell(
                  {
                    name: shellName.trim() || 'Workbench Custom Shell',
                    effectType: shellEffect,
                    chemicalId: primarySalt,
                    secondaryChemicalId: secondarySalt,
                    caliberInches: clampedCaliber,
                    crackle: crackleCore,
                    duration: Number((2.6 + clampedCaliber * 0.25).toFixed(1)),
                  },
                  batchQty,
                );
                if (created) onPlayCraftSfx?.();
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#FBBF24] hover:brightness-110 disabled:opacity-40 text-[#0B0F1A] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Flame className="w-4 h-4 shrink-0" />
              <span>Craft {batchQty}× &amp; Stock on 3D Table</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
