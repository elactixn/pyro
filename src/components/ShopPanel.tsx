import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpCircle,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Infinity as InfinityIcon,
  Lock,
  Radio,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CALIBER_TIERS,
  CONTRACT_LADDER,
  DRONE_LICENSE_COST,
  DRONE_LICENSE_REQUIRED_STARS,
  getCaliberTierSpec,
  getReputationTitle,
  getRigTierSpec,
  getStaffEffectiveWage,
  getStaffUpgradeCost,
  getStoreTierSpec,
  RIG_TIERS,
  STORE_TIERS,
} from '../data/careerProgression';
import { FIREWORK_BY_ID, FIREWORK_CATALOG } from '../data/catalog';
import { CHEMICAL_SALTS } from '../data/chemicals';
import { CALENDAR_EVENTS } from '../data/storeLife';
import { SHOP_UPGRADE_SPECS, useGameStore } from '../state/useGameStore';
import { StaffRole } from '../types/pyro';

const ROLE_LABELS: Record<StaffRole, string> = {
  cashier: 'Cashier / Sales Clerk',
  stock_clerk: 'Warehouse Restocker',
  pyro_tech: 'Pyro Rigger / Technician',
  choreographer: 'Show Choreographer',
  store_manager: 'Store Manager (Auto-Restock)',
};

const STAFF_ROLE_ORDER: StaffRole[] = [
  'cashier',
  'stock_clerk',
  'pyro_tech',
  'choreographer',
  'store_manager',
];

interface ShopPanelProps {
  onEnterInsideShop: () => void;
}

type ShopTab = 'wholesale' | 'staff' | 'upgrades' | 'ledger';

export const ShopPanel: React.FC<ShopPanelProps> = ({ onEnterInsideShop }) => {
  const activeModal = useGameStore((s) => s.activeModal);
  const gameMode = useGameStore((s) => s.gameMode);
  const cash = useGameStore((s) => s.cash);
  const reputation = useGameStore((s) => s.reputation);
  const careerXp = useGameStore((s) => s.careerXp);
  const storeTier = useGameStore((s) => s.storeTier);
  const caliberTier = useGameStore((s) => s.caliberTier);
  const rigTier = useGameStore((s) => s.rigTier);
  const activeVipContract = useGameStore((s) => s.activeVipContract);
  const inventory = useGameStore((s) => s.inventory);
  const markupMultiplier = useGameStore((s) => s.markupMultiplier);
  const totalSalesCount = useGameStore((s) => s.totalSalesCount);
  const staff = useGameStore((s) => s.staff);
  const shopUpgrades = useGameStore((s) => s.shopUpgrades);
  const flashDeals = useGameStore((s) => s.flashDeals);
  const pendingShipments = useGameStore((s) => s.pendingShipments);
  const calendarDay = useGameStore((s) => s.calendarDay);
  const dailyLedger = useGameStore((s) => s.dailyLedger);
  const shopSim = useGameStore((s) => s.shopSim);
  const uiRouteHint = useGameStore((s) => s.uiRouteHint);
  const shopOpen = useGameStore((s) => s.shopOpen);
  const autoRestockThreshold = useGameStore((s) => s.autoRestockThreshold);
  const droneLicenseUnlocked = useGameStore((s) => s.droneLicenseUnlocked);
  const showsCompleted = useGameStore((s) => s.showsCompleted);

  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const setMarkupMultiplier = useGameStore((s) => s.setMarkupMultiplier);
  const setShopOpen = useGameStore((s) => s.setShopOpen);
  const setAutoRestockThreshold = useGameStore((s) => s.setAutoRestockThreshold);
  const autoFillDisplaySlots = useGameStore((s) => s.autoFillDisplaySlots);
  const orderWholesaleCrate = useGameStore((s) => s.orderWholesaleCrate);
  const buyFlashDeal = useGameStore((s) => s.buyFlashDeal);
  const advanceBusinessDay = useGameStore((s) => s.advanceBusinessDay);
  const hireStaff = useGameStore((s) => s.hireStaff);
  const upgradeStaff = useGameStore((s) => s.upgradeStaff);
  const fireStaff = useGameStore((s) => s.fireStaff);
  const toggleStaffAutoPilot = useGameStore((s) => s.toggleStaffAutoPilot);
  const upgradeStoreTier = useGameStore((s) => s.upgradeStoreTier);
  const unlockCaliberTier = useGameStore((s) => s.unlockCaliberTier);
  const upgradeRigTier = useGameStore((s) => s.upgradeRigTier);
  const buyDroneLicense = useGameStore((s) => s.buyDroneLicense);
  const buyShopUpgrade = useGameStore((s) => s.buyShopUpgrade);

  const [activeTab, setActiveTab] = useState<ShopTab>('wholesale');
  const [wholesaleSearch, setWholesaleSearch] = useState('');

  useEffect(() => {
    if (uiRouteHint?.shopTab) {
      setActiveTab(uiRouteHint.shopTab);
    }
  }, [uiRouteHint?.nonce, uiRouteHint?.shopTab]);

  const isSandbox = gameMode === 'sandbox';
  const maxCal = isSandbox ? 24 : getCaliberTierSpec(caliberTier).maxCaliberInches;

  const wholesaleCatalog = useMemo(() => {
    const q = wholesaleSearch.trim().toLowerCase();
    return FIREWORK_CATALOG.filter((fw) => {
      if (fw.caliberInches > maxCal) return false;
      if (!q) return true;
      return (
        fw.name.toLowerCase().includes(q) ||
        fw.origin.toLowerCase().includes(q) ||
        fw.effectType.toLowerCase().includes(q)
      );
    }).slice(0, 28);
  }, [maxCal, wholesaleSearch]);

  if (activeModal !== 'shop') return null;

  const currentStoreSpec = getStoreTierSpec(storeTier);
  const nextStoreSpec = storeTier < 6 ? STORE_TIERS[storeTier] : null;
  const currentCaliberSpec = getCaliberTierSpec(caliberTier);
  const nextCaliberSpec = caliberTier < 5 ? CALIBER_TIERS[caliberTier] : null;
  const currentRigSpec = getRigTierSpec(rigTier);
  const nextRigSpec = rigTier < 5 ? RIG_TIERS[rigTier] : null;
  const repTitle = getReputationTitle(reputation);
  const calSpec = CALENDAR_EVENTS[calendarDay.eventKind];
  const hiredStaffCount = STAFF_ROLE_ORDER.filter((r) => staff[r]?.hired).length;

  const storefrontProps = SHOP_UPGRADE_SPECS.filter((u) => u.category === 'storefront_prop');
  const showroomFixtures = SHOP_UPGRADE_SPECS.filter((u) => u.category !== 'storefront_prop');

  const todayBargeFees = dailyLedger.todayBargeFees ?? 0;
  const todayNet =
    dailyLedger.todayRevenue +
    dailyLedger.todayShowIncome -
    dailyLedger.todayCogs -
    dailyLedger.todayWages -
    todayBargeFees;
  const totalNet =
    dailyLedger.totalRevenue - dailyLedger.totalCogs - dailyLedger.totalWages;
  const topSellers = Object.values(dailyLedger.itemSalesCount)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);
  const isEveningRush =
    calendarDay.eventKind === 'fiesta_rush' || calendarDay.eventKind === 'nye_surge';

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
            <Store className="h-4 w-4 shrink-0 text-[#F5A623]" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="truncate text-sm font-bold text-[#F4F6FA]">
                  {isSandbox ? 'International Pavilion (Sandbox)' : currentStoreSpec.name}
                </h2>
                <span
                  className="shrink-0 rounded border border-white/12 bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-bold"
                  style={{ color: repTitle.accentHex }}
                >
                  T{storeTier}
                </span>
              </div>
              <p className="truncate text-[11px] text-[#9AA5B8]">
                {isSandbox ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#FFB84D]">
                    <InfinityIcon className="h-3 w-3" />
                    Sandbox Mode
                  </span>
                ) : (
                  <>
                    Day {calendarDay.dayNumber} · {calSpec.title} ·{' '}
                    <span className="font-mono-num font-semibold text-[#34D399]">${cash.toLocaleString()}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShopOpen(!shopOpen)}
              className={`rounded-lg border px-2 py-1.5 text-[10px] font-extrabold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                shopOpen
                  ? 'border-[#34D399]/50 bg-[#34D399]/18 text-[#6EE7B7] hover:bg-[#34D399]/28'
                  : 'border-[#FB7185]/50 bg-[#FB7185]/18 text-[#FDA4AF] hover:bg-[#FB7185]/28'
              }`}
              title={shopOpen ? 'Close shop doors to pause walk-in customers while restocking' : 'Open shop doors for walk-in buyers'}
            >
              {shopOpen ? 'OPEN' : 'CLOSED'}
            </button>
            <button
              type="button"
              onClick={onEnterInsideShop}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F5A623] px-2.5 py-1.5 text-[11px] font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] cursor-pointer whitespace-nowrap"
            >
              <Store className="h-3.5 w-3.5 shrink-0" />
              <span>3D Counter</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="rounded-xl p-1.5 text-[#9AA5B8] transition-colors hover:bg-white/10 hover:text-[#F4F6FA] cursor-pointer"
              aria-label="Close store operations"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Segmented Tabs */}
        <div className="shrink-0 grid grid-cols-2 gap-1.5 border-b border-white/10 bg-white/[0.03] px-4 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('wholesale')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer min-w-0 truncate ${
              activeTab === 'wholesale'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
          >
            <Truck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Wholesale{pendingShipments.length > 0 ? ` (${pendingShipments.length})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer min-w-0 truncate ${
              activeTab === 'staff'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Staff ({hiredStaffCount}/5)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('upgrades')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer min-w-0 truncate ${
              activeTab === 'upgrades'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Upgrades (T{storeTier}·C{caliberTier}·R{rigTier})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer min-w-0 truncate ${
              activeTab === 'ledger'
                ? 'bg-[#F5A623] text-[#0A0E18]'
                : 'bg-white/[0.04] text-[#9AA5B8] hover:bg-white/10 hover:text-[#F4F6FA]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Daily Ledger</span>
          </button>
        </div>

        {/* TAB 1: WHOLESALE SUPPLY, BULK IMPORT FREIGHT & DAILY FLASH DEALS */}
        {activeTab === 'wholesale' && (
          <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-4">
            {activeVipContract && (
              <div className="flex flex-col gap-2.5 rounded-2xl border border-[#F5A623]/55 bg-[#F5A623]/12 p-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#FCD34D]">
                    <Crown className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">VIP: {activeVipContract.eventTitle}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#F4F6FA]/85 break-words">
                    {activeVipContract.patronName} · Fire {activeVipContract.requiredMinShells}+ shells with{' '}
                    <span className="font-semibold text-[#FFB84D]">
                      {CHEMICAL_SALTS[activeVipContract.requiredChemical]?.colorName}
                    </span>{' '}
                    for{' '}
                    <span className="font-mono-num font-bold text-[#34D399]">
                      +${activeVipContract.bonusPayout.toLocaleString()}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('sequencer')}
                  className="w-full rounded-xl bg-[#F5A623] py-2 text-xs font-bold text-[#0A0E18] hover:bg-[#FFB84D] cursor-pointer"
                >
                  Open Sequencer
                </button>
              </div>
            )}

            {/* Rotating Daily Flash Deals */}
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Tag className="h-3.5 w-3.5 shrink-0 text-[#F5A623]" />
                  <h3 className="font-bold text-[#F4F6FA] truncate">
                    Day {calendarDay.dayNumber} Flash Deals
                  </h3>
                </div>
                <span className="text-[10px] text-[#9AA5B8] shrink-0">20–35% off</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {flashDeals.map((deal) => {
                  const item = FIREWORK_BY_ID[deal.itemId];
                  if (!item) return null;
                  const saltHex = CHEMICAL_SALTS[item.defaultChemical]?.hdrHex ?? '#F5A623';
                  const buyQty = Math.min(4, deal.stockRemaining);
                  const batchCost = deal.dealUnitCost * buyQty;
                  const canAfford = isSandbox || cash >= batchCost;
                  const soldOut = deal.stockRemaining <= 0;

                  return (
                    <div
                      key={deal.id}
                      className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-[#F5A623]/35 bg-[#F5A623]/[0.06] p-3 break-words"
                    >
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <span
                            className="mt-1 h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: saltHex }}
                          />
                          <span className="text-[11px] font-bold text-[#F4F6FA] flex-1 min-w-0 line-clamp-2 leading-snug">
                            {item.name}
                          </span>
                          <span className="shrink-0 rounded bg-[#34D399]/20 px-1 py-0.5 font-mono-num text-[9px] font-extrabold text-[#6EE7B7]">
                            -{deal.discountPct}%
                          </span>
                        </div>
                        <div className="text-[10px] text-[#FCD34D] font-semibold truncate">
                          {deal.tag} · {item.caliberInches}&quot;
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-1 text-xs font-mono-num">
                          <span className="line-through text-[#6B7280] text-[10px]">${item.wholesaleCost}</span>
                          <span className="font-bold text-[#FCD34D] text-[11px]">
                            ${deal.dealUnitCost}/ea · {deal.stockRemaining} left
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={soldOut || !canAfford}
                          onClick={() => buyFlashDeal(deal.id, buyQty)}
                          className="w-full rounded-lg bg-[#F5A623] py-1.5 text-[11px] font-bold text-[#0A0E18] hover:bg-[#FFB84D] disabled:opacity-35 cursor-pointer"
                        >
                          {soldOut
                            ? 'Sold Out'
                            : `Buy ${buyQty}× (${isSandbox ? 'Free' : `$${batchCost.toLocaleString()}`})`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Active Bulk Import Freight Shipments */}
            {pendingShipments.length > 0 && (
              <section className="rounded-2xl border border-[#38BDF8]/40 bg-[#38BDF8]/[0.07] p-4">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-[#67E8F9]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>In-Transit Bulk Freight Shipments ({pendingShipments.length})</span>
                </div>
                <div className="space-y-2">
                  {pendingShipments.map((sh) => {
                    const pct = Math.max(
                      4,
                      Math.min(100, Math.round(((sh.totalSec - sh.remainingSec) / Math.max(1, sh.totalSec)) * 100)),
                    );
                    return (
                      <div
                        key={sh.id}
                        className="rounded-xl border border-white/10 bg-black/25 px-3 py-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#F4F6FA]">
                            {sh.quantity}× {sh.itemName}{' '}
                            <span className="text-[11px] text-[#9AA5B8]">({sh.supplierName})</span>
                          </span>
                          <span className="font-mono-num text-[11px] font-bold text-[#67E8F9]">
                            {Math.ceil(sh.remainingSec)}s ETA
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {isEveningRush && (
              <div className="rounded-xl border border-[#F5A623]/45 bg-[#F5A623]/12 px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 font-bold text-[#FCD34D]">
                  <span>Evening Rush Hour Active · {calSpec.title}</span>
                  <span className="font-mono-num text-[10px]">{calSpec.demandLabel}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#F4F6FA]/85">
                  Keep shelves stocked to preserve Customer Rating ({reputation.toFixed(2)}★) and capture peak margin!
                </p>
              </div>
            )}

            {/* Default Retail Markup + Quick Shelf Stocking */}
            <section className="rounded-2xl border border-white/12 bg-white/[0.04] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-[#F4F6FA]">Default Store Retail Markup</h3>
                  <p className="text-[11px] text-[#9AA5B8]">
                    Applies to all items without a custom display-table price tag.
                  </p>
                </div>
                <span className="font-mono-num text-sm font-bold text-[#FFB84D]">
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
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#F5A623]"
              />
              <button
                type="button"
                onClick={autoFillDisplaySlots}
                className="w-full rounded-xl border border-[#34D399]/40 bg-[#34D399]/14 py-1.5 text-[11px] font-bold text-[#6EE7B7] hover:bg-[#34D399]/24 cursor-pointer"
              >
                Auto-Stock Empty 3D Display Shelves from Inventory
              </button>
            </section>

            <section className="flex flex-col gap-2">
              <div className="flex flex-col gap-1.5">
                <div>
                  <h3 className="text-xs font-bold text-[#F4F6FA]">
                    Direct Wholesale Suppliers
                  </h3>
                  <p className="text-[11px] text-[#9AA5B8]">
                    Instant local courier or -20% bulk freight timer.
                  </p>
                </div>
                <input
                  type="text"
                  value={wholesaleSearch}
                  onChange={(e) => setWholesaleSearch(e.target.value)}
                  placeholder="Filter unlocked stock…"
                  className="w-full rounded-xl border border-white/15 bg-[#0A0F1C] px-3 py-1.5 text-xs text-[#F4F6FA] placeholder:text-[#6B7280] focus:border-[#F5A623] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {wholesaleCatalog.map((fw) => {
                  const owned = isSandbox ? 99 : (inventory[fw.id] ?? 0);
                  const localCost = fw.wholesaleCost * 5;
                  const importCost = Math.round(fw.wholesaleCost * 0.8) * 10;
                  return (
                    <div
                      key={fw.id}
                      className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 break-words"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <p className="text-xs font-bold text-[#F4F6FA] line-clamp-2 leading-snug">{fw.name}</p>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-[#9AA5B8] font-mono-num">
                          <span>{fw.caliberInches}&quot; · {isSandbox ? '∞' : owned}×</span>
                          <span>${fw.wholesaleCost}/ea</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          disabled={!isSandbox && cash < localCost}
                          onClick={() => orderWholesaleCrate(fw.id, 5, 'local')}
                          className="w-full rounded-lg bg-white/[0.07] hover:bg-white/[0.15] border border-white/12 py-1.5 text-[10px] font-bold text-[#F4F6FA] disabled:opacity-35 cursor-pointer"
                        >
                          +5 Now (${isSandbox ? 0 : localCost})
                        </button>
                        <button
                          type="button"
                          disabled={!isSandbox && cash < importCost}
                          onClick={() => orderWholesaleCrate(fw.id, 10, 'bulk_import')}
                          className="w-full rounded-lg bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25 border border-[#38BDF8]/35 py-1.5 text-[10px] font-bold text-[#67E8F9] disabled:opacity-35 cursor-pointer"
                        >
                          +10 Freight (${isSandbox ? 0 : importCost})
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: HIREABLE & LEVELABLE 4-ROLE STAFF ROSTER */}
        {activeTab === 'staff' && (
          <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-3">
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Hire, train up to Level 5, and toggle per-role Auto-Pilot. Cashier handles checkout, Restocker fills shelves, Pyro Tech crafts shells, Choreographer boosts sync, and Store Manager auto-reorders wholesale crates.
            </p>
            <div className="grid grid-cols-1 gap-3">
              {STAFF_ROLE_ORDER.map((role) => {
                const member = staff[role];
                if (!member) return null;
                const managerLocked = !isSandbox && role === 'store_manager' && (storeTier < 4 || reputation < 3.2);
                const canAffordHire = (isSandbox || cash >= member.hireCost) && !managerLocked;
                const upgradeCost = getStaffUpgradeCost(member);
                const canAffordUpgrade = isSandbox || cash >= upgradeCost;
                const effectiveWage = getStaffEffectiveWage(member);
                const isMaxLevel = member.level >= member.maxLevel;
                const autoOn = member.autoPilotEnabled !== false;

                let liveTaskText = 'Idle';
                let liveProgress: number | null = null;
                if (member.hired) {
                  if (!autoOn) {
                    liveTaskText = 'Auto-Pilot paused · Manual control';
                  } else if (role === 'cashier') {
                    liveTaskText = shopSim.cashierActive
                      ? 'Auto-ringing checkout at counter'
                      : 'Monitoring register for walk-in buyers';
                    liveProgress = shopSim.cashierActive ? shopSim.cashierProgress : null;
                  } else if (role === 'stock_clerk') {
                    liveTaskText = shopSim.restockerStatusText || 'Scanning display slots for low stock';
                    liveProgress = shopSim.restockerState !== 'IDLE' ? shopSim.restockerProgress : null;
                  } else if (role === 'pyro_tech') {
                    liveTaskText = shopSim.pyroTechStatusText || 'Inspecting mortar racks · Batch crafting';
                    liveProgress = shopSim.pyroTechProgress ?? 0;
                  } else if (role === 'store_manager') {
                    liveTaskText = `Auto-reordering crates below ${autoRestockThreshold} units · -${Math.min(18, member.level * 3)}% wholesale`;
                  } else {
                    liveTaskText = `Beat-Sync +${member.level * 5}% · Show Payout +${member.level * 8}%`;
                  }
                }

                return (
                  <div
                    key={role}
                    className={`flex min-w-0 flex-col gap-2.5 rounded-2xl border p-3.5 break-words ${
                      member.hired
                        ? 'border-[#34D399]/45 bg-[#34D399]/[0.07]'
                        : 'border-white/12 bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex items-start gap-2 min-w-0">
                        <UserCheck
                          className={`mt-0.5 h-4 w-4 shrink-0 ${member.hired ? 'text-[#34D399]' : 'text-[#FFB84D]'}`}
                        />
                        <div className="min-w-0">
                          <h3 className="text-xs font-bold text-[#F4F6FA] break-words">
                            {member.name}
                          </h3>
                          <p className="text-[11px] font-semibold text-[#FFB84D]">
                            {member.roleTitle || ROLE_LABELS[role]}
                          </p>
                        </div>
                      </div>
                      {member.hired && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleStaffAutoPilot(role)}
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                              autoOn
                                ? 'border-[#34D399]/50 bg-[#34D399]/18 text-[#6EE7B7] hover:bg-[#34D399]/28'
                                : 'border-white/15 bg-white/[0.06] text-[#9AA5B8] hover:bg-white/12 hover:text-[#F4F6FA]'
                            }`}
                            title={autoOn ? 'Pause automated shifts for this specialist' : 'Enable Auto-Pilot for this specialist'}
                          >
                            Auto {autoOn ? 'ON' : 'OFF'}
                          </button>
                          <span className="font-mono-num shrink-0 rounded-md border border-[#22D3EE]/35 bg-[#22D3EE]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#67E8F9]">
                            Lv.{member.level}/{member.maxLevel}
                          </span>
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] leading-relaxed text-[#9AA5B8]">{member.description}</p>

                    {member.hired && (
                      <div className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className={autoOn ? 'font-semibold text-[#CBD5E1] truncate' : 'text-[#9AA5B8] truncate'}>
                            {liveTaskText}
                          </span>
                          {liveProgress !== null && (
                            <span className="font-mono-num shrink-0 font-bold text-[#67E8F9]">
                              {Math.round(liveProgress * 100)}%
                            </span>
                          )}
                        </div>
                        {liveProgress !== null && (
                          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-[#22D3EE] transition-all duration-200"
                              style={{ width: `${Math.max(4, Math.min(100, Math.round(liveProgress * 100)))}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
                      <span className="text-[#9AA5B8]">{member.hired ? 'Upkeep' : 'Signing Fee'}</span>
                      <span className="font-bold text-[#F4F6FA]">
                        {member.hired
                          ? (isSandbox ? '$0/min' : `$${effectiveWage}/min`)
                          : (isSandbox ? 'Free' : `$${member.hireCost.toLocaleString()}`)}
                      </span>
                    </div>

                    {role === 'store_manager' && member.hired && (
                      <div className="rounded-xl border border-[#22D3EE]/30 bg-[#22D3EE]/[0.07] px-3 py-2">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-[#67E8F9]">Auto-Restock Threshold</span>
                          <span className="font-mono-num font-bold text-[#F4F6FA]">
                            &lt; {autoRestockThreshold} units
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={20}
                          step={1}
                          value={autoRestockThreshold}
                          onChange={(e) => setAutoRestockThreshold(Number(e.target.value))}
                          className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#22D3EE]"
                        />
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                      {member.hired ? (
                        <>
                          {!isMaxLevel ? (
                            <button
                              type="button"
                              disabled={!canAffordUpgrade}
                              onClick={() => upgradeStaff(role)}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5A623] py-2 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                Train Lv.{member.level + 1} ({isSandbox ? 'Free' : `$${upgradeCost.toLocaleString()}`})
                              </span>
                            </button>
                          ) : (
                            <div className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-[#34D399]/35 bg-[#34D399]/12 py-2 text-xs font-bold text-[#34D399]">
                              <Award className="h-3.5 w-3.5" />
                              <span>Max Level</span>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => fireStaff(role)}
                            className="w-full rounded-xl border border-white/15 bg-white/[0.06] py-1.5 text-xs font-semibold text-[#FB7185] transition-colors hover:bg-[#FB7185]/15 cursor-pointer"
                          >
                            Release Staff
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAffordHire}
                          onClick={() => hireStaff(role)}
                          className="w-full rounded-xl bg-[#F5A623] py-2.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                        >
                          {managerLocked
                            ? 'Requires Tier 4 Store & 3.2★'
                            : `Hire ${member.name.split(' ')[0]} (${isSandbox ? 'Free' : `$${member.hireCost.toLocaleString()}`})`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: STOREFRONT TIERS, SHELL LICENSES, FIRING RIGS & VISIBLE 3D STOREFRONT PROPS */}
        {activeTab === 'upgrades' && (
          <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-4">
            {/* 1. Physical 3D Storefront Progression (Tier 1 -> 6) */}
            <section className="rounded-2xl border border-white/12 bg-white/[0.04] p-3.5 flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Building2 className="h-4 w-4 shrink-0 text-[#F5A623]" />
                    <h3 className="text-xs font-bold text-[#F4F6FA] truncate">
                      3D Storefront · Tier {storeTier}/6
                    </h3>
                  </div>
                  <span className="font-mono-num shrink-0 rounded bg-[#34D399]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#34D399]">
                    +{Math.round(currentStoreSpec.retailMarginBonus * 100)}% Margin
                  </span>
                </div>
                <p className="text-[11px] text-[#9AA5B8]">
                  <span className="font-semibold text-[#F4F6FA]">{currentStoreSpec.name}</span> — {currentStoreSpec.description}
                </p>
              </div>

              <div className="grid grid-cols-6 gap-1">
                {STORE_TIERS.map((spec) => {
                  const unlocked = isSandbox || storeTier >= spec.tier;
                  const current = !isSandbox && storeTier === spec.tier;
                  return (
                    <div
                      key={spec.tier}
                      className={`rounded-lg border px-1 py-1.5 text-center text-[10px] min-w-0 ${
                        current
                          ? 'border-[#F5A623] bg-[#F5A623]/18 font-bold text-[#FCD34D]'
                          : unlocked
                            ? 'border-[#34D399]/35 bg-[#34D399]/10 font-semibold text-[#34D399]'
                            : 'border-white/10 bg-white/[0.02] text-[#9AA5B8]'
                      }`}
                    >
                      <div className="font-mono-num font-bold">T{spec.tier}</div>
                    </div>
                  );
                })}
              </div>

              {nextStoreSpec ? (
                <div className="flex flex-col gap-2 rounded-xl border border-[#F5A623]/35 bg-[#0C1322]/85 p-3">
                  <p className="text-xs font-bold text-[#FCD34D]">
                    Next: Tier {nextStoreSpec.tier} — {nextStoreSpec.name}
                  </p>
                  <p className="text-[11px] text-[#9AA5B8]">
                    {nextStoreSpec.features.join(' · ')}
                  </p>
                  {!isSandbox && (
                    <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
                      <span className={cash >= nextStoreSpec.cost ? 'font-bold text-[#34D399]' : 'font-bold text-[#FB7185]'}>
                        ${nextStoreSpec.cost.toLocaleString()}
                      </span>
                      <span className={reputation >= nextStoreSpec.requiredStars ? 'text-[#FFB84D]' : 'text-[#FB7185]'}>
                        {nextStoreSpec.requiredStars.toFixed(2)}★ req
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={!isSandbox && (cash < nextStoreSpec.cost || reputation < nextStoreSpec.requiredStars)}
                    onClick={upgradeStoreTier}
                    className="w-full rounded-xl bg-[#F5A623] py-2 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                  >
                    {isSandbox ? 'Upgrade (Free)' : `Build Tier ${nextStoreSpec.tier}`}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#34D399]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>International Pyro Pavilion &amp; VIP Lounge fully built!</span>
                </div>
              )}
            </section>

            {/* 2. Shell Caliber Licenses & 3. Firing Rig / DMX Expansion */}
            <div className="grid grid-cols-1 gap-3">
              <section className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Flame className="h-4 w-4 text-[#F5A623]" />
                      <h3 className="text-sm font-bold text-[#F4F6FA]">Shell Caliber License</h3>
                    </div>
                    <span className="font-mono-num rounded-lg border border-[#F5A623]/35 bg-[#F5A623]/15 px-2 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                      Tier {caliberTier} / 5
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-[#F4F6FA]">
                    {currentCaliberSpec.name} ({currentCaliberSpec.rangeLabel})
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#9AA5B8]">
                    {currentCaliberSpec.description}
                  </p>
                </div>

                {nextCaliberSpec ? (
                  <div className="mt-4 rounded-xl border border-white/10 bg-[#0C1322]/80 p-3">
                    <p className="text-xs font-bold text-[#67E8F9]">
                      Next: {nextCaliberSpec.name} ({nextCaliberSpec.rangeLabel})
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#9AA5B8]">{nextCaliberSpec.description}</p>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="font-mono-num text-[11px]">
                        {isSandbox ? (
                          <span className="font-bold text-[#FFB84D]">Free (Sandbox)</span>
                        ) : (
                          <>
                            <span className={cash >= nextCaliberSpec.cost ? 'font-bold text-[#34D399]' : 'font-bold text-[#FB7185]'}>
                              ${nextCaliberSpec.cost.toLocaleString()}
                            </span>
                            {' · '}
                            <span className={reputation >= nextCaliberSpec.requiredStars ? 'text-[#FFB84D]' : 'text-[#FB7185]'}>
                              {nextCaliberSpec.requiredStars.toFixed(1)}★
                            </span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={!isSandbox && (cash < nextCaliberSpec.cost || reputation < nextCaliberSpec.requiredStars)}
                        onClick={unlockCaliberTier}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#F5A623] px-3.5 py-1.5 text-xs font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Unlock Tier {nextCaliberSpec.tier}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#34D399]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>All calibers up to 16&quot; Yonshakudama licensed!</span>
                  </div>
                )}
              </section>

              <section className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Radio className="h-4 w-4 text-[#22D3EE]" />
                      <h3 className="text-sm font-bold text-[#F4F6FA]">Firing Rig &amp; Barge Fleet</h3>
                    </div>
                    <span className="font-mono-num rounded-lg border border-[#22D3EE]/35 bg-[#22D3EE]/15 px-2 py-0.5 text-[10px] font-bold text-[#67E8F9]">
                      Rig {rigTier} / 5
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-[#F4F6FA]">
                    {currentRigSpec.name} · {currentRigSpec.controllerName}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#9AA5B8]">
                    {currentRigSpec.description}
                  </p>
                </div>

                {nextRigSpec ? (
                  <div className="mt-4 rounded-xl border border-white/10 bg-[#0C1322]/80 p-3">
                    <p className="text-xs font-bold text-[#67E8F9]">
                      Next: {nextRigSpec.name} ({nextRigSpec.controllerName})
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#9AA5B8]">{nextRigSpec.description}</p>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="font-mono-num text-[11px]">
                        {isSandbox ? (
                          <span className="font-bold text-[#FFB84D]">Free (Sandbox)</span>
                        ) : (
                          <>
                            <span className={cash >= nextRigSpec.cost ? 'font-bold text-[#34D399]' : 'font-bold text-[#FB7185]'}>
                              ${nextRigSpec.cost.toLocaleString()}
                            </span>
                            {' · '}
                            <span className={reputation >= nextRigSpec.requiredStars ? 'text-[#FFB84D]' : 'text-[#FB7185]'}>
                              {nextRigSpec.requiredStars.toFixed(1)}★
                            </span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={!isSandbox && (cash < nextRigSpec.cost || reputation < nextRigSpec.requiredStars)}
                        onClick={upgradeRigTier}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#22D3EE] px-3.5 py-1.5 text-xs font-bold text-[#051018] transition-colors hover:bg-[#67E8F9] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                      >
                        <Radio className="h-3.5 w-3.5" />
                        <span>Upgrade Rig {nextRigSpec.tier}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#34D399]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Championship 14-Barge Satellite SMPTE Fleet active!</span>
                  </div>
                )}
              </section>

              {/* 3b. DroneSwarmEmitter Commercial License */}
              <section className="flex flex-col justify-between rounded-2xl border border-[#22D3EE]/30 bg-[#22D3EE]/[0.05] p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#67E8F9]" />
                      <h3 className="text-sm font-bold text-[#F4F6FA]">DroneSwarmEmitter License</h3>
                    </div>
                    <span className="font-mono-num rounded-lg border border-[#22D3EE]/35 bg-[#22D3EE]/15 px-2 py-0.5 text-[10px] font-bold text-[#67E8F9]">
                      {isSandbox || droneLicenseUnlocked ? 'Licensed' : 'Locked'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#9AA5B8]">
                    Certifies synchronized sky-drone formations (Sampaguita, Haribon Eagle, 8-Ray Sun, PILIPINAS) for hybrid national celebrations &amp; VIP contracts.
                  </p>
                </div>
                {isSandbox || droneLicenseUnlocked ? (
                  <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#34D399]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Commercial Drone Swarm Fleet cleared for flight!</span>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0C1322]/80 p-2.5">
                    <div className="font-mono-num text-[11px]">
                      <span className={cash >= DRONE_LICENSE_COST ? 'font-bold text-[#34D399]' : 'font-bold text-[#FB7185]'}>
                        ${DRONE_LICENSE_COST.toLocaleString()}
                      </span>
                      {' · '}
                      <span className={reputation >= DRONE_LICENSE_REQUIRED_STARS ? 'text-[#FFB84D]' : 'text-[#FB7185]'}>
                        {DRONE_LICENSE_REQUIRED_STARS.toFixed(1)}★
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={cash < DRONE_LICENSE_COST || reputation < DRONE_LICENSE_REQUIRED_STARS}
                      onClick={buyDroneLicense}
                      className="rounded-xl bg-[#22D3EE] px-3 py-1.5 text-xs font-bold text-[#051018] hover:bg-[#67E8F9] disabled:opacity-35 cursor-pointer"
                    >
                      Buy License
                    </button>
                  </div>
                )}
              </section>

              {/* 3c. Contract & Reputation Prestige Ladder */}
              <section className="rounded-2xl border border-white/12 bg-white/[0.04] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Crown className="h-4 w-4 text-[#F5A623]" />
                    <h3 className="text-xs font-bold text-[#F4F6FA]">Contract &amp; Reputation Ladder</h3>
                  </div>
                  <span className="font-mono-num text-[10px] text-[#FFB84D]">
                    {reputation.toFixed(2)}★ · {showsCompleted} shows
                  </span>
                </div>
                <div className="space-y-1.5">
                  {CONTRACT_LADDER.map((stage) => {
                    const unlocked = isSandbox || reputation >= stage.requiredStars;
                    return (
                      <div
                        key={stage.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
                          unlocked
                            ? 'border-[#34D399]/35 bg-[#34D399]/[0.07]'
                            : 'border-white/10 bg-white/[0.02] opacity-70'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-[#F4F6FA]">
                            {unlocked ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                            ) : (
                              <Lock className="h-3 w-3 shrink-0 text-[#9AA5B8]" />
                            )}
                            <span className="truncate">{stage.title}</span>
                          </div>
                          <p className="text-[10px] text-[#9AA5B8] truncate">{stage.unlocksSummary}</p>
                        </div>
                        <span className="font-mono-num shrink-0 text-[10px] font-bold text-[#FFB84D]">
                          {stage.requiredStars.toFixed(1)}★
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* 4. Visible 3D Storefront Props (Appear Immediately on EVERY Store Tier 1-6) */}
            <div>
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[#F4F6FA]">
                  Visible 3D Storefront Props (All Tiers 1–6)
                </h4>
                <span className="text-[11px] text-[#34D399]">
                  Instantly placed around your physical counter &amp; display table
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {storefrontProps.map((spec) => {
                  const owned = shopUpgrades.includes(spec.id);
                  const canAfford = isSandbox || cash >= spec.cost;
                  return (
                    <div
                      key={spec.id}
                      className={`flex min-w-0 flex-col justify-between gap-2 rounded-xl border p-3 break-words ${
                        owned
                          ? 'border-[#34D399]/45 bg-[#34D399]/[0.08]'
                          : 'border-white/12 bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <h3 className="text-xs font-bold text-[#F4F6FA] leading-snug">{spec.name}</h3>
                        <p className="text-[10px] leading-snug text-[#9AA5B8]">{spec.bonusText}</p>
                        <span className="font-mono-num text-[11px] font-bold text-[#FFB84D]">
                          {owned ? 'Installed' : isSandbox ? 'Free' : `$${spec.cost.toLocaleString()}`}
                        </span>
                      </div>
                      {owned ? (
                        <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#34D399]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>In Shop</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => buyShopUpgrade(spec.id)}
                          className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#F5A623] py-1.5 text-[11px] font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                        >
                          {!canAfford && <Lock className="h-3 w-3 shrink-0" />}
                          <span>Install</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5. Luxury Showroom Fixtures */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <h4 className="font-bold text-[#F4F6FA]">Showroom Interior Fixtures</h4>
                <span className="text-[10px] text-[#9AA5B8] shrink-0">Active buffs</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {showroomFixtures.map((spec) => {
                  const owned = shopUpgrades.includes(spec.id);
                  const canAfford = isSandbox || cash >= spec.cost;
                  return (
                    <div
                      key={spec.id}
                      className={`flex min-w-0 flex-col justify-between gap-2 rounded-xl border p-3 break-words ${
                        owned
                          ? 'border-[#34D399]/45 bg-[#34D399]/[0.08]'
                          : 'border-white/12 bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <h3 className="text-xs font-bold text-[#F4F6FA] leading-snug">{spec.name}</h3>
                        <p className="text-[10px] leading-snug text-[#9AA5B8]">{spec.bonusText}</p>
                        <span className="font-mono-num text-[11px] font-bold text-[#FFB84D]">
                          {owned ? 'Installed' : isSandbox ? 'Free' : `$${spec.cost.toLocaleString()}`}
                        </span>
                      </div>
                      {owned ? (
                        <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#34D399]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>Installed</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => buyShopUpgrade(spec.id)}
                          className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#F5A623] py-1.5 text-[11px] font-bold text-[#0A0E18] transition-colors hover:bg-[#FFB84D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                        >
                          {!canAfford && <Lock className="h-3 w-3 shrink-0" />}
                          <span>Install</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DAILY LEDGER & BUSINESS CALENDAR */}
        {activeTab === 'ledger' && (
          <div className="pyro-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-4">
            {/* Business Calendar Card */}
            <div className="flex flex-col gap-3 rounded-2xl border border-white/12 bg-white/[0.04] p-3.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/30"
                  style={{ color: calSpec.accentHex }}
                >
                  <Calendar className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F4F6FA] truncate">
                      Day {calendarDay.dayNumber} · {calSpec.title}
                    </span>
                    <span className="shrink-0 rounded bg-white/[0.08] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#FCD34D]">
                      {calSpec.demandLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#9AA5B8]">{calSpec.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={advanceBusinessDay}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5A623] py-2.5 text-xs font-bold text-[#0A0E18] hover:bg-[#FFB84D] cursor-pointer"
              >
                <span>Advance to Day {calendarDay.dayNumber + 1}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Today & Lifetime P&L Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#9AA5B8]">Today Income</div>
                <div className="font-mono-num text-base font-extrabold text-[#34D399]">
                  +${(dailyLedger.todayRevenue + dailyLedger.todayShowIncome).toLocaleString()}
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#9AA5B8]">Stock &amp; Craft</div>
                <div className="font-mono-num text-base font-extrabold text-[#FB7185]">
                  -${dailyLedger.todayCogs.toLocaleString()}
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#9AA5B8]">Staff Wages</div>
                <div className="font-mono-num text-base font-extrabold text-[#FDBA74]">
                  -${dailyLedger.todayWages.toLocaleString()}
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#9AA5B8]">Barge Fees</div>
                <div className="font-mono-num text-base font-extrabold text-[#67E8F9]">
                  -${todayBargeFees.toLocaleString()}
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#9AA5B8]">Customer Rating</div>
                <div className="font-mono-num text-base font-extrabold text-[#FCD34D]">
                  {reputation.toFixed(2)}★
                </div>
                <div className="text-[10px] text-[#9AA5B8] truncate">{totalSalesCount} sales · {repTitle.title}</div>
              </div>
              <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-[#F5A623]/35 bg-[#F5A623]/[0.07] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#FCD34D]">Today Net</div>
                <div
                  className={`font-mono-num text-base font-extrabold ${
                    todayNet >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                  }`}
                >
                  {todayNet >= 0 ? '+' : '-'}${Math.abs(todayNet).toLocaleString()}
                </div>
                <div className="font-mono-num text-[10px] text-[#9AA5B8] truncate">
                  Life: {totalNet >= 0 ? '+' : '-'}${Math.abs(totalNet).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {/* Top Sellers */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h4 className="text-xs font-bold text-[#F4F6FA] mb-2.5">Top-Selling Fireworks &amp; Combos</h4>
                {topSellers.length === 0 ? (
                  <p className="text-xs text-[#9AA5B8] py-4 text-center">
                    No counter sales logged yet. Ring up walk-in buyers at the 3D counter!
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {topSellers.map((ts, idx) => (
                      <div
                        key={ts.name}
                        className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-num text-[10px] font-bold text-[#F5A623]">
                            #{idx + 1}
                          </span>
                          <span className="truncate font-semibold text-[#F4F6FA]">{ts.name}</span>
                        </div>
                        <span className="font-mono-num shrink-0 ml-2 text-[#34D399] font-bold">
                          {ts.units}× · ${ts.revenue.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Chronological Log */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h4 className="text-xs font-bold text-[#F4F6FA] mb-2.5">Recent Ledger Entries</h4>
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {dailyLedger.entries.slice(0, 24).map((ent) => (
                    <div
                      key={ent.id}
                      className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0 pr-2">
                        <span className="font-mono-num text-[10px] text-[#9AA5B8] mr-1.5">
                          D{ent.dayNumber}
                        </span>
                        <span className="text-[#E5E7EB] truncate">{ent.label}</span>
                      </div>
                      <span
                        className={`font-mono-num shrink-0 font-bold ${
                          ent.amount >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                        }`}
                      >
                        {ent.amount >= 0 ? '+' : '-'}${Math.abs(ent.amount).toLocaleString()}
                      </span>
                    </div>
                  ))}
                  {dailyLedger.entries.length === 0 && (
                    <p className="text-xs text-[#9AA5B8] py-4 text-center">
                      Transactions appear here as you sell fireworks, craft combos, or pay staff.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
