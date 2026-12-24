import { FIREWORK_BY_ID, FIREWORK_CATALOG } from '../data/catalog';
import { InventoryMap, PartyComboBox } from '../types/pyro';

export type CustomerLifecycleState =
  | 'SPAWNING'
  | 'WALKING_TO_DISPLAY'
  | 'BROWSING_TABLE'
  | 'WAITING_AT_COUNTER'
  | 'CHECKING_OUT'
  | 'OUT_OF_STOCK_LEAVING'
  | 'LEAVING';

export type RestockerLifecycleState =
  | 'IDLE'
  | 'TO_STORAGE'
  | 'PICKING_STOCK'
  | 'TO_TABLE'
  | 'RESTOCKING';

export interface ShopSimSnapshot {
  customerState: CustomerLifecycleState;
  customerStateElapsed: number;
  customerStateDuration: number;
  customerStateProgress: number; // 0..1
  queueWaitingCount: number; // 0..3
  purchasedBagVisible: boolean;
  outOfStockMessage: string | null;
  cashierProgress: number; // 0..1 circular progress indicator for auto-checkout
  cashierActive: boolean;
  restockerState: RestockerLifecycleState;
  restockerElapsed: number;
  restockerDuration: number;
  restockerProgress: number; // 0..1
  restockerTargetSlot: number | null;
  restockerCarryingCrate: boolean;
  restockerStatusText: string | null;
  pyroTechProgress: number; // 0..1 automated workbench batch-craft & mortar inspection progress
  pyroTechStatusText: string | null;
  racksInspected: boolean;
}

export const CUSTOMER_STATE_DURATIONS: Record<CustomerLifecycleState, number> = {
  SPAWNING: 0.9,
  WALKING_TO_DISPLAY: 2.0,
  BROWSING_TABLE: 1.6,
  WAITING_AT_COUNTER: 999,
  CHECKING_OUT: 0.65,
  OUT_OF_STOCK_LEAVING: 2.4,
  LEAVING: 1.9,
};

export const RESTOCKER_STATE_DURATIONS: Record<RestockerLifecycleState, number> = {
  IDLE: 1.2,
  TO_STORAGE: 1.8,
  PICKING_STOCK: 0.7,
  TO_TABLE: 1.8,
  RESTOCKING: 0.65,
};

export function createInitialShopSim(hasInitialOrder = true): ShopSimSnapshot {
  return {
    customerState: hasInitialOrder ? 'WAITING_AT_COUNTER' : 'SPAWNING',
    customerStateElapsed: 0,
    customerStateDuration: hasInitialOrder
      ? CUSTOMER_STATE_DURATIONS.WAITING_AT_COUNTER
      : CUSTOMER_STATE_DURATIONS.SPAWNING,
    customerStateProgress: hasInitialOrder ? 1 : 0,
    queueWaitingCount: hasInitialOrder ? 1 : 0,
    purchasedBagVisible: false,
    outOfStockMessage: null,
    cashierProgress: 0,
    cashierActive: false,
    restockerState: 'IDLE',
    restockerElapsed: 0,
    restockerDuration: RESTOCKER_STATE_DURATIONS.IDLE,
    restockerProgress: 0,
    restockerTargetSlot: null,
    restockerCarryingCrate: false,
    restockerStatusText: null,
    pyroTechProgress: 0,
    pyroTechStatusText: null,
    racksInspected: false,
  };
}

/** Cashier checkout speed in seconds (~6.0s at Lv1 down to ~2.5s at Lv5, faster with 2nd POS terminal) */
export function computeCashierDurationSec(level: number, hasSecondTerminal: boolean): number {
  const base = Math.max(2.5, Math.min(6.0, 6.0 - (Math.max(1, level) - 1) * 0.85));
  return hasSecondTerminal ? base * 0.78 : base;
}

/** Checks whether at least one firework or combo box is available in stock on the table or shelves */
export function hasAnyShopStock(
  displayTableSlots: (string | null)[],
  inventory: InventoryMap,
  partyCombos: PartyComboBox[],
  isSandbox: boolean,
): boolean {
  if (isSandbox) return true;
  for (const id of displayTableSlots) {
    if (!id) continue;
    const combo = partyCombos.find((c) => c.id === id);
    if (combo && combo.stock > 0) return true;
    if ((inventory[id] ?? 0) > 0 && Boolean(FIREWORK_BY_ID[id])) return true;
  }
  for (const c of partyCombos) {
    if (c.stock > 0) return true;
  }
  for (const [id, qty] of Object.entries(inventory)) {
    if (qty > 0 && Boolean(FIREWORK_BY_ID[id])) return true;
  }
  return false;
}

export interface RestockJobPlan {
  slotIndex: number;
  itemId: string;
  itemName: string;
  action: 'assign_from_storage' | 'wholesale_refill';
  refillQty: number;
  wholesaleCost: number;
}

/**
 * Scans displayTableSlots for any empty slot or low stock (< 4).
 * Prioritizes filling from existing back-room inventory first, then affordable wholesale restock.
 */
export function planDisplayRestockJob(
  displayTableSlots: (string | null)[],
  inventory: InventoryMap,
  partyCombos: PartyComboBox[],
  maxCaliberInches: number,
  storeTier: number,
  cash: number,
  isSandbox: boolean,
  clerkLevel: number,
): RestockJobPlan | null {
  const targetStock = Math.min(8, 3 + clerkLevel);
  const usedIds = new Set(displayTableSlots.filter((s): s is string => Boolean(s)));

  // 1. Empty slot? Grab an already-stocked item from back-room inventory first!
  const emptyIdx = displayTableSlots.findIndex((s) => s === null);
  if (emptyIdx >= 0) {
    const stockedCombo = partyCombos.find((c) => c.stock > 0 && !usedIds.has(c.id));
    if (stockedCombo) {
      return {
        slotIndex: emptyIdx,
        itemId: stockedCombo.id,
        itemName: stockedCombo.name,
        action: 'assign_from_storage',
        refillQty: 0,
        wholesaleCost: 0,
      };
    }
    const stockedInvId = Object.keys(inventory).find(
      (id) => (inventory[id] ?? 0) > 0 && !usedIds.has(id) && Boolean(FIREWORK_BY_ID[id]),
    );
    if (stockedInvId && FIREWORK_BY_ID[stockedInvId]) {
      return {
        slotIndex: emptyIdx,
        itemId: stockedInvId,
        itemName: FIREWORK_BY_ID[stockedInvId].name,
        action: 'assign_from_storage',
        refillQty: 0,
        wholesaleCost: 0,
      };
    }
  }

  // 2. Existing table slot running low (< 4) -> refill from wholesale crate if affordable
  for (let i = 0; i < displayTableSlots.length; i++) {
    const id = displayTableSlots[i];
    if (!id) continue;
    const item = FIREWORK_BY_ID[id];
    if (!item) continue;
    const stock = inventory[id] ?? 0;
    if (stock < 4) {
      const wantQty = Math.max(1, Math.min(4, targetStock - stock));
      const unitCost = isSandbox ? 0 : item.wholesaleCost;
      const affordableQty = unitCost === 0 ? wantQty : Math.min(wantQty, Math.floor(cash / unitCost));
      if (affordableQty > 0) {
        return {
          slotIndex: i,
          itemId: item.id,
          itemName: item.name,
          action: 'wholesale_refill',
          refillQty: affordableQty,
          wholesaleCost: unitCost * affordableQty,
        };
      }
    }
  }

  // 3. Empty slot and back-room inventory is also depleted -> order an affordable starter consumer item
  if (emptyIdx >= 0) {
    const candidate = FIREWORK_CATALOG.find(
      (f) =>
        (f.category === 'consumer' || storeTier >= 3) &&
        f.caliberInches <= maxCaliberInches &&
        !usedIds.has(f.id) &&
        (isSandbox || cash >= f.wholesaleCost * 2),
    );
    if (candidate) {
      const qty = isSandbox ? 4 : Math.min(4, Math.max(2, Math.floor(cash / Math.max(1, candidate.wholesaleCost))));
      return {
        slotIndex: emptyIdx,
        itemId: candidate.id,
        itemName: candidate.name,
        action: 'wholesale_refill',
        refillQty: qty,
        wholesaleCost: isSandbox ? 0 : candidate.wholesaleCost * qty,
      };
    }
  }

  return null;
}
