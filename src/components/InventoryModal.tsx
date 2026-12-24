import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Infinity as InfinityIcon,
  Lock,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { getRequiredCaliberTier, isItemUnlockedForCaliberTier } from '../data/careerProgression';
import { FIREWORK_CATALOG, FIREWORK_ORIGINS } from '../data/catalog';
import { CHEMICAL_SALTS } from '../data/chemicals';
import { useGameStore } from '../state/useGameStore';
import { FireworkOrigin } from '../types/pyro';

const ORIGIN_TABS: Array<'All' | FireworkOrigin> = ['All', ...FIREWORK_ORIGINS];
const PAGE_SIZE = 24;

type StockFilter = 'all' | 'stocked' | 'low_out';

export const InventoryModal: React.FC = () => {
  const activeModal = useGameStore((s) => s.activeModal);
  const gameMode = useGameStore((s) => s.gameMode);
  const cash = useGameStore((s) => s.cash);
  const caliberTier = useGameStore((s) => s.caliberTier);
  const inventory = useGameStore((s) => s.inventory);
  const markupMultiplier = useGameStore((s) => s.markupMultiplier);
  const activeOrder = useGameStore((s) => s.activeOrder);

  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const setMarkupMultiplier = useGameStore((s) => s.setMarkupMultiplier);
  const buyWholesale = useGameStore((s) => s.buyWholesale);

  const [selectedOrigin, setSelectedOrigin] = useState<'All' | FireworkOrigin>('All');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const isSandbox = gameMode === 'sandbox';

  const stats = useMemo(() => {
    let totalUnits = 0;
    let stockedSkus = 0;
    let lowCount = 0;
    let outCount = 0;
    let retailValue = 0;

    for (const item of FIREWORK_CATALOG) {
      const qty = inventory[item.id] ?? 0;
      totalUnits += qty;
      if (qty > 0) {
        stockedSkus++;
        retailValue += qty * Math.round(item.retailPrice * markupMultiplier);
      }
      if (qty === 0) outCount++;
      else if (qty <= 2) lowCount++;
    }
    return { totalUnits, stockedSkus, lowCount, outCount, retailValue };
  }, [inventory, markupMultiplier]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FIREWORK_CATALOG.filter((item) => {
      if (selectedOrigin !== 'All' && item.origin !== selectedOrigin) return false;
      const qty = inventory[item.id] ?? 0;
      if (stockFilter === 'stocked' && qty <= 0) return false;
      if (stockFilter === 'low_out' && qty > 2) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.origin.toLowerCase().includes(q) ||
        (item.manufacturer?.toLowerCase().includes(q) ?? false) ||
        (item.modifier?.toLowerCase().includes(q) ?? false) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    }).sort((a, b) => {
      // Put active customer requested item first, then stocked items
      if (activeOrder?.requestedItemId === a.id) return -1;
      if (activeOrder?.requestedItemId === b.id) return 1;
      const qa = inventory[a.id] ?? 0;
      const qb = inventory[b.id] ?? 0;
      if (qb !== qa) return qb - qa;
      return a.wholesaleCost - b.wholesaleCost;
    });
  }, [selectedOrigin, stockFilter, searchQuery, inventory, activeOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = useMemo(() => filteredItems.slice(startIdx, startIdx + PAGE_SIZE), [filteredItems, startIdx]);
  const totalCount = FIREWORK_CATALOG.length;

  if (activeModal !== 'inventory') return null;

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
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Package className="h-4 w-4 shrink-0 text-[#F5A623]" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold tracking-tight text-[#F4F6FA]">
                Stock Inventory
              </h2>
              <p className="truncate text-[11px] text-[#9AA5B8]">
                {isSandbox ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#FFB84D]">
                    <InfinityIcon className="h-3 w-3" />
                    Infinite sandbox vault
                  </span>
                ) : (
                  <>
                    Cash:{' '}
                    <span className="font-mono-num font-bold text-[#34D399]">${cash.toLocaleString()}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveModal('shop')}
              className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-[#F4F6FA] transition-colors hover:bg-white/[0.12] whitespace-nowrap"
            >
              <span>Counter</span>
              <ArrowRight className="h-3 w-3 text-[#F5A623]" />
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="rounded-xl p-1.5 text-[#9AA5B8] transition-colors hover:bg-white/10 hover:text-[#F4F6FA]"
              aria-label="Close inventory"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Metrics + Retail Markup Control Strip (Single-Column Stack) */}
        <div className="shrink-0 flex flex-col gap-2.5 border-b border-white/10 bg-white/[0.03] px-4 py-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] font-medium text-[#9AA5B8]">Units in Stock</p>
              <p className="font-mono-num text-sm font-bold text-[#F4F6FA]">
                {isSandbox ? '∞' : stats.totalUnits}
              </p>
            </div>
            <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] font-medium text-[#9AA5B8]">Shelf Retail Value</p>
              <p className="font-mono-num text-sm font-bold text-[#34D399]">
                {isSandbox ? '∞' : `$${stats.retailValue.toLocaleString()}`}
              </p>
            </div>
            <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] font-medium text-[#9AA5B8]">Stocked Lines</p>
              <p className="font-mono-num text-sm font-bold text-[#F4F6FA]">
                {isSandbox ? `${totalCount}/${totalCount}` : `${stats.stockedSkus}/${totalCount}`}
              </p>
            </div>
            <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] font-medium text-[#9AA5B8]">Low / Out</p>
              <p className="font-mono-num text-sm font-bold text-[#FFB84D]">
                {isSandbox ? '0 / 0' : `${stats.lowCount} / ${stats.outCount}`}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#F4F6FA]">Boutique Retail Markup</span>
              <span className="font-mono-num font-bold text-[#FFB84D]">
                {Math.round(markupMultiplier * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.85}
              max={1.6}
              step={0.05}
              value={markupMultiplier}
              onChange={(e) => setMarkupMultiplier(parseFloat(e.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623]"
              aria-label="Boutique Retail Markup"
            />
            <div className="flex items-center justify-between gap-2 text-[10px] text-[#9AA5B8]">
              <span>85% Rep</span>
              <span>115% Balanced</span>
              <span>160% Margin</span>
            </div>
          </div>
        </div>

        {/* Filters Row */}
        <div className="shrink-0 flex flex-col gap-2 border-b border-white/10 px-4 py-2.5">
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
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#F5A623] text-[#0A0E18]'
                      : 'text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
                  }`}
                >
                  {origin}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-0.5 text-[11px] font-semibold">
              {(
                [
                  { id: 'all', label: `All (${totalCount})` },
                  { id: 'stocked', label: 'Stocked' },
                  { id: 'low_out', label: 'Low/Out' },
                ] as Array<{ id: StockFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStockFilter(tab.id);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2 py-1 transition-colors whitespace-nowrap ${
                    stockFilter === tab.id
                      ? 'bg-white/15 text-[#F4F6FA]'
                      : 'text-[#9AA5B8] hover:text-[#F4F6FA]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA5B8]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter stock..."
                className="w-full rounded-xl border border-white/12 bg-white/[0.06] py-1.5 pl-8 pr-3 text-xs text-[#F4F6FA] placeholder:text-[#9AA5B8] focus:border-[#F5A623] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Inventory Rows */}
        <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-[#F4F6FA]">No matching inventory items</p>
              <p className="mt-1 text-xs text-[#9AA5B8]">
                Try switching the origin or stock filter, or restock products in the Catalog.
              </p>
              <button
                type="button"
                onClick={() => setActiveModal('catalog')}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5A623] py-2.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Browse {totalCount.toLocaleString()}-Item Catalog</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {pageItems.map((item) => {
                const qty = inventory[item.id] ?? 0;
                const salt = CHEMICAL_SALTS[item.defaultChemical];
                const licensed = isItemUnlockedForCaliberTier(item.caliberInches, caliberTier, isSandbox);
                const reqTier = getRequiredCaliberTier(item.caliberInches);
                const retailAtMarkup = Math.round(item.retailPrice * markupMultiplier);
                const profitUnit = retailAtMarkup - item.wholesaleCost;
                const isRequested = activeOrder?.requestedItemId === item.id;
                const canAfford1 = isSandbox || (licensed && cash >= item.wholesaleCost);
                const canAfford5 = isSandbox || (licensed && cash >= item.wholesaleCost * 5);

                const statusLabel = isSandbox
                  ? 'Unlimited'
                  : !licensed
                    ? `Tier ${reqTier} License`
                    : qty === 0
                      ? 'Out of Stock'
                      : qty <= 2
                        ? 'Low Stock'
                        : 'In Stock';
                const statusColor = isSandbox
                  ? 'text-[#FFB84D]'
                  : !licensed
                    ? 'text-[#9AA5B8]'
                    : qty === 0
                      ? 'text-[#FB7185]'
                      : qty <= 2
                        ? 'text-[#FFB84D]'
                        : 'text-[#34D399]';

                return (
                  <div
                    key={item.id}
                    className={`flex min-w-0 flex-col gap-2 rounded-xl border p-3 transition-colors break-words ${
                      isRequested
                        ? 'border-[#F5A623]/55 bg-[#F5A623]/[0.08]'
                        : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        <span
                          className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                          style={{ backgroundColor: salt.hdrHex }}
                        />
                        <div className="min-w-0">
                          <h3 className="text-xs font-bold text-[#F4F6FA] break-words leading-snug">
                            {item.name}
                          </h3>
                          <p className="text-[11px] text-[#9AA5B8]">
                            {item.origin} · {item.caliberInches}&quot; ·{' '}
                            <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                          </p>
                        </div>
                      </div>
                      <span className={`font-mono-num shrink-0 text-sm font-bold ${statusColor}`}>
                        {isSandbox ? '∞' : `${qty}×`}
                      </span>
                    </div>

                    {isRequested && (
                      <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FFB84D]">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>Requested at Counter ({activeOrder.quantity}×)</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#9AA5B8]">Wholesale → Retail</span>
                      <span className="font-mono-num font-semibold text-[#F4F6FA] shrink-0">
                        {isSandbox ? 'Free' : `$${item.wholesaleCost}`} →{' '}
                        <span className="text-[#34D399]">${retailAtMarkup}</span>
                        {!isSandbox && (
                          <span className="ml-1 text-[10px] text-[#9AA5B8]">
                            ({profitUnit >= 0 ? `+$${profitUnit}` : `-$${Math.abs(profitUnit)}`})
                          </span>
                        )}
                      </span>
                    </div>

                    {licensed ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={!canAfford1}
                          onClick={() => buyWholesale(item.id, 1)}
                          className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#F5A623] py-1.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ShoppingBag className="h-3 w-3" />
                          <span>Order +1</span>
                        </button>
                        <button
                          type="button"
                          disabled={!canAfford5}
                          onClick={() => buyWholesale(item.id, 5)}
                          className="font-mono-num w-full rounded-lg border border-white/15 bg-white/[0.06] py-1.5 text-xs font-semibold text-[#F4F6FA] transition-colors hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          Order +5
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveModal('shop')}
                        className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[#F5A623]/40 bg-[#F5A623]/12 py-1.5 text-[11px] font-bold text-[#FCD34D] transition-colors hover:bg-[#F5A623]/22"
                      >
                        <Lock className="h-3 w-3" />
                        <span>Unlock Tier {reqTier} License</span>
                      </button>
                    )}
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
              {filteredItems.length === 0
                ? '0 results'
                : `${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filteredItems.length)} of ${filteredItems.length.toLocaleString()}`}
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
