import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Infinity as InfinityIcon,
  Lock,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  getCaliberTierSpec,
  getRequiredCaliberTier,
  isItemUnlockedForCaliberTier,
} from '../data/careerProgression';
import { FIREWORK_CATALOG, FIREWORK_ORIGINS } from '../data/catalog';
import { CHEMICAL_SALTS } from '../data/chemicals';
import { useGameStore } from '../state/useGameStore';
import { ChemicalSaltId, FireworkOrigin } from '../types/pyro';
import { CatalogThumb } from './CatalogThumb';

interface CatalogModalProps {
  onTestFire: (itemId: string, chemicalId: ChemicalSaltId) => void;
}

const ORIGIN_TABS: Array<'All' | FireworkOrigin> = ['All', ...FIREWORK_ORIGINS];
type CaliberFilter = 'all' | 'small' | 'medium' | 'large' | 'giant';
type CategoryFilter = 'all' | 'professional' | 'consumer';
type QuickFamilyTab = 'all' | 'shells' | 'slices' | 'custom' | 'drones' | 'favorites';

const QUICK_FAMILY_TABS: Array<{ id: QuickFamilyTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'shells', label: 'Shells' },
  { id: 'slices', label: 'W/V/Z Slices' },
  { id: 'custom', label: 'Custom PH' },
  { id: 'drones', label: 'Drone Icons' },
  { id: 'favorites', label: 'Favorites' },
];

const PAGE_SIZE = 24;

export const CatalogModal: React.FC<CatalogModalProps> = ({ onTestFire }) => {
  const activeModal = useGameStore((s) => s.activeModal);
  const gameMode = useGameStore((s) => s.gameMode);
  const cash = useGameStore((s) => s.cash);
  const caliberTier = useGameStore((s) => s.caliberTier);
  const inventory = useGameStore((s) => s.inventory);
  const favoriteItemIds = useGameStore((s) => s.favoriteItemIds);
  const uiRouteHint = useGameStore((s) => s.uiRouteHint);

  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const buyWholesale = useGameStore((s) => s.buyWholesale);
  const toggleFavoriteItem = useGameStore((s) => s.toggleFavoriteItem);

  const [quickTab, setQuickTab] = useState<QuickFamilyTab>('all');
  const [selectedOrigin, setSelectedOrigin] = useState<'All' | FireworkOrigin>('All');
  const [caliberFilter, setCaliberFilter] = useState<CaliberFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (uiRouteHint?.catalogFilter !== undefined) {
      setSearchQuery(uiRouteHint.catalogFilter);
      setPage(1);
    }
  }, [uiRouteHint?.nonce, uiRouteHint?.catalogFilter]);

  const isSandbox = gameMode === 'sandbox';
  const favoriteSet = useMemo(() => new Set(favoriteItemIds), [favoriteItemIds]);

  const items = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FIREWORK_CATALOG.filter((item) => {
      if (quickTab === 'drones' && item.effectType !== 'drone_formation') return false;
      if (quickTab === 'custom' && !item.id.startsWith('ph_')) return false;
      if (quickTab === 'favorites' && !favoriteSet.has(item.id)) return false;
      if (
        quickTab === 'slices' &&
        item.effectType !== 'comet_slice' &&
        item.effectType !== 'w_shape' &&
        item.effectType !== 'z_fan' &&
        item.id !== 'sp_stadium_comet_vwall'
      ) {
        return false;
      }
      if (
        quickTab === 'shells' &&
        (item.effectType === 'drone_formation' ||
          item.effectType === 'fountain' ||
          item.effectType === 'ground_mine' ||
          item.effectType === 'comet_slice' ||
          item.effectType === 'w_shape' ||
          item.effectType === 'z_fan')
      ) {
        return false;
      }
      if (selectedOrigin !== 'All' && item.origin !== selectedOrigin) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (caliberFilter === 'small' && item.caliberInches > 3) return false;
      if (caliberFilter === 'medium' && (item.caliberInches < 4 || item.caliberInches > 6)) return false;
      if (caliberFilter === 'large' && (item.caliberInches < 7 || item.caliberInches > 10)) return false;
      if (caliberFilter === 'giant' && item.caliberInches < 11) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.origin.toLowerCase().includes(q) ||
        (item.manufacturer?.toLowerCase().includes(q) ?? false) ||
        (item.modifier?.toLowerCase().includes(q) ?? false) ||
        `${item.caliberInches}"`.includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [quickTab, favoriteSet, selectedOrigin, caliberFilter, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = useMemo(() => items.slice(startIdx, startIdx + PAGE_SIZE), [items, startIdx]);

  if (activeModal !== 'catalog') return null;

  const totalCatalogCount = FIREWORK_CATALOG.length;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pyro-drawer fixed top-12 right-0 z-30 flex h-[calc(100vh-116px)] w-[min(460px,42vw)] min-w-[380px] max-md:w-[92vw] max-md:min-w-0 flex-col overflow-hidden text-[#F4F6FA]"
    >
      <div className="flex h-full w-full flex-col overflow-hidden min-w-0">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#F5A623]" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#F4F6FA]">
                Catalog ({totalCatalogCount.toLocaleString()})
              </h2>
              <p className="truncate text-[11px] text-[#9AA5B8]">
                {isSandbox ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#FFB84D]">
                    <InfinityIcon className="h-3 w-3" />
                    All shells unlocked &amp; free
                  </span>
                ) : (
                  <>
                    License: <span className="font-semibold text-[#FFB84D]">{getCaliberTierSpec(caliberTier).rangeLabel}</span> · Cash:{' '}
                    <span className="font-mono-num font-bold text-[#34D399]">${cash.toLocaleString()}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveModal('inventory')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-xs font-semibold text-[#F4F6FA] transition-colors hover:bg-white/[0.12] whitespace-nowrap"
            >
              <Package className="h-3.5 w-3.5 text-[#FFB84D]" />
              <span>Inventory</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="rounded-xl p-1.5 text-[#9AA5B8] transition-colors hover:bg-white/10 hover:text-[#F4F6FA]"
              aria-label="Close catalog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Quick Family Tabs + Origin Filter + Caliber/Category + Search */}
        <div className="shrink-0 flex flex-col gap-2 border-b border-white/10 bg-white/[0.03] px-4 py-3">
          <div className="flex flex-wrap items-center gap-1">
            {QUICK_FAMILY_TABS.map((tab) => {
              const active = quickTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setQuickTab(tab.id);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                    active
                      ? tab.id === 'drones'
                        ? 'bg-cyan-400 text-[#05101c]'
                        : 'bg-[#F5A623] text-[#0A0E18]'
                      : 'bg-white/[0.05] text-[#CBD5E1] hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {ORIGIN_TABS.map((origin) => {
              const active = selectedOrigin === origin;
              return (
                <button
                  key={origin}
                  type="button"
                  onClick={() => {
                    setSelectedOrigin(origin);
                    setPage(1);
                  }}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'text-[#9AA5B8] hover:bg-white/8 hover:text-[#F4F6FA]'
                  }`}
                >
                  {origin}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={caliberFilter}
              onChange={(e) => {
                setCaliberFilter(e.target.value as CaliberFilter);
                setPage(1);
              }}
              aria-label="Filter by caliber"
              className="w-full min-w-0 rounded-xl border border-white/12 bg-[#0F1626] px-2.5 py-1.5 text-xs font-medium text-[#F4F6FA] focus:border-[#F5A623] focus:outline-none"
            >
              <option value="all">All Calibers (2&quot;–16&quot;)</option>
              <option value="small">Small (2&quot;–3&quot;)</option>
              <option value="medium">Medium (4&quot;–6&quot;)</option>
              <option value="large">Large (7&quot;–10&quot;)</option>
              <option value="giant">Giant (12&quot;–16&quot;)</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as CategoryFilter);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="w-full min-w-0 rounded-xl border border-white/12 bg-[#0F1626] px-2.5 py-1.5 text-xs font-medium text-[#F4F6FA] focus:border-[#F5A623] focus:outline-none"
            >
              <option value="all">All Categories</option>
              <option value="professional">Professional</option>
              <option value="consumer">Consumer / Shop</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA5B8]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search shell, maker, effect, 12&quot;..."
                className="w-full rounded-xl border border-white/12 bg-white/[0.06] py-1.5 pl-8 pr-3 text-xs text-[#F4F6FA] placeholder:text-[#9AA5B8] focus:border-[#F5A623] focus:outline-none"
              />
            </div>

            {(quickTab !== 'all' || selectedOrigin !== 'All' || caliberFilter !== 'all' || categoryFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setQuickTab('all');
                  setSelectedOrigin('All');
                  setCaliberFilter('all');
                  setCategoryFilter('all');
                  setSearchQuery('');
                  setPage(1);
                }}
                className="shrink-0 rounded-xl border border-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FFB84D] hover:bg-white/[0.06] whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Grid of Paginated Pyrotechnic Products */}
        <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">
          {items.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#9AA5B8]">
              No firework items match your current filters or &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {pageItems.map((item) => {
                const owned = inventory[item.id] ?? 0;
                const salt1 = CHEMICAL_SALTS[item.primaryColor ?? item.defaultChemical];
                const salt2 = CHEMICAL_SALTS[item.secondaryColor ?? 'titanium'];
                const licensed = isItemUnlockedForCaliberTier(item.caliberInches, caliberTier, isSandbox);
                const reqTier = getRequiredCaliberTier(item.caliberInches);
                const canAfford1 = isSandbox || (licensed && cash >= item.wholesaleCost);
                const canAfford5 = isSandbox || (licensed && cash >= item.wholesaleCost * 5);
                const isFav = favoriteSet.has(item.id);

                return (
                  <div
                    key={item.id}
                    className={`group flex min-w-0 flex-col overflow-hidden rounded-xl border transition-colors ${
                      licensed
                        ? 'border-white/12 bg-[#0B1120] hover:border-[#F5A623]/45'
                        : 'border-white/8 bg-[#090D18] opacity-80'
                    }`}
                  >
                    {/* Top 70%: Fireworks Mania-style Dark-Sky Burst Preview Thumbnail */}
                    <div className="relative aspect-[4/3] w-full overflow-hidden">
                      <CatalogThumb item={item} className="h-full w-full" />

                      {/* Hover Overlay: Quick Test Fire + Favorite Star */}
                      <div className="absolute inset-0 flex items-end justify-between gap-1.5 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent p-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => onTestFire(item.id, item.defaultChemical)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#F5A623] px-2 py-1.5 text-[11px] font-bold text-[#0A0E18] shadow-lg transition-colors hover:bg-[#FFB84D]"
                          title="Launch a live preview over the harbor"
                        >
                          <Flame className="h-3 w-3" />
                          <span>Test Fire</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavoriteItem(item.id)}
                          className={`rounded-lg border p-1.5 backdrop-blur-sm transition-colors ${
                            isFav
                              ? 'border-amber-400/50 bg-amber-500/25 text-amber-300'
                              : 'border-white/20 bg-slate-950/75 text-slate-300 hover:text-amber-300'
                          }`}
                          title={isFav ? 'Remove from Favorites' : 'Save to Favorites'}
                        >
                          <Star className={`h-3 w-3 ${isFav ? 'fill-amber-300' : ''}`} />
                        </button>
                      </div>

                      {/* Persistent small favorite indicator when starred */}
                      {isFav && (
                        <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded bg-slate-950/75 p-0.5 text-amber-300 group-hover:opacity-0">
                          <Star className="h-2.5 w-2.5 fill-amber-300" />
                        </span>
                      )}
                    </div>

                    {/* Bottom 30%: Clean Title, Swatch Dots & Buy Strip */}
                    <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5">
                      <div className="min-w-0">
                        <h3 className="truncate text-[11px] font-bold text-[#F4F6FA]" title={item.name}>
                          {item.name}
                        </h3>
                        <div className="mt-1 flex items-center justify-between gap-1.5 text-[10px] text-[#9AA5B8]">
                          <div className="flex min-w-0 items-center gap-1">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full border border-white/25"
                              style={{ backgroundColor: salt1.hdrHex }}
                            />
                            <span
                              className="h-2 w-2 shrink-0 rounded-full border border-white/20"
                              style={{ backgroundColor: salt2.hdrHex }}
                            />
                            <span className="truncate">{item.origin}</span>
                          </div>
                          {licensed ? (
                            <span className="font-mono-num shrink-0 font-bold text-[#FFB84D]">
                              {isSandbox ? '∞' : `${owned}×`}
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-[9px] font-bold text-[#FCD34D]">
                              <Lock className="h-2.5 w-2.5" />T{reqTier}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 border-t border-white/10 pt-1.5">
                        {licensed ? (
                          <>
                            <button
                              type="button"
                              disabled={!canAfford1}
                              onClick={() => buyWholesale(item.id, 1)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-white/12 bg-white/[0.07] px-1.5 py-1 text-[10px] font-semibold text-[#F4F6FA] transition-colors hover:bg-white/[0.15] disabled:cursor-not-allowed disabled:opacity-35"
                              title={isSandbox ? 'Free in Sandbox' : `Wholesale $${item.wholesaleCost}`}
                            >
                              <ShoppingBag className="h-2.5 w-2.5" />
                              <span className="font-mono-num">{isSandbox ? '+1' : `$${item.wholesaleCost}`}</span>
                            </button>
                            <button
                              type="button"
                              disabled={!canAfford5}
                              onClick={() => buyWholesale(item.id, 5)}
                              className="font-mono-num rounded-md border border-white/12 bg-white/[0.05] px-1.5 py-1 text-[10px] font-semibold text-[#F4F6FA] transition-colors hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-35"
                              title="Buy 5 units"
                            >
                              +5
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveModal('shop')}
                            className="inline-flex w-full items-center justify-center gap-1 rounded-md border border-[#F5A623]/40 bg-[#F5A623]/12 px-1.5 py-1 text-[10px] font-bold text-[#FCD34D] transition-colors hover:bg-[#F5A623]/22"
                          >
                            <Lock className="h-2.5 w-2.5" />
                            <span>Unlock T{reqTier}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Pagination Footer */}
        <div className="shrink-0 flex flex-col gap-2 border-t border-white/10 bg-[#0A0F1A]/95 px-4 py-3 text-xs">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-mono-num text-[#9AA5B8]">
              {items.length === 0
                ? '0 results'
                : `${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, items.length)} of ${items.length.toLocaleString()}`}
            </span>
            <span className="font-mono-num font-semibold text-[#F4F6FA]">
              Page {safePage} / {totalPages}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-white/12 bg-white/[0.06] py-2 text-xs font-semibold text-[#F4F6FA] transition-colors hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-white/12 bg-white/[0.06] py-2 text-xs font-semibold text-[#F4F6FA] transition-colors hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
