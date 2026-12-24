import { getCaliberTierSpec } from './careerProgression';
import { FIREWORK_BY_ID, FIREWORK_CATALOG } from './catalog';
import { CHEMICAL_SALTS } from './chemicals';
import {
  BusinessDayState,
  CaliberTier,
  CalendarEventKind,
  CalendarEventSpec,
  CustomerArchetype,
  DailyLedgerSummary,
  FireworkItem,
  FlashDeal,
  InventoryMap,
  PartyComboBox,
  RegularCustomerProfile,
} from '../types/pyro';

export const DISPLAY_SLOT_COUNT = 8;

export const CALENDAR_EVENTS: Record<CalendarEventKind, CalendarEventSpec> = {
  quiet_weekday: {
    kind: 'quiet_weekday',
    dayLabel: 'Tue · Quiet Shift',
    title: 'Quiet Weekday',
    subtitle: 'Steady neighborhood walk-ins and relaxed browsing — great time to craft combos or restock.',
    trafficMultiplier: 0.9,
    budgetMultiplier: 1.0,
    demandLabel: 'Normal demand',
    weatherHint: 'clear',
    accentHex: '#94A3B8',
  },
  payday_friday: {
    kind: 'payday_friday',
    dayLabel: 'Fri · Payday Night',
    title: 'Payday Friday',
    subtitle: 'Higher disposable budgets and eager weekend party buyers along the promenade.',
    trafficMultiplier: 1.25,
    budgetMultiplier: 1.12,
    demandLabel: '+12% buyer budgets',
    weatherHint: 'clear',
    accentHex: '#34D399',
  },
  fiesta_rush: {
    kind: 'fiesta_rush',
    dayLabel: 'Sat · Fiesta Rush',
    title: 'Fiesta Rush Day',
    subtitle: 'Event organizers and families crowd the waterfront looking for cakes, combos, and aerial shells.',
    trafficMultiplier: 1.45,
    budgetMultiplier: 1.18,
    demandLabel: '+18% demand · Fiesta surge',
    weatherHint: 'clear',
    accentHex: '#F5A623',
  },
  nye_surge: {
    kind: 'nye_surge',
    dayLabel: 'Sun · Festival Eve',
    title: "New Year's Eve Surge",
    subtitle: 'Peak pyrotechnic frenzy! Premium shells and Party Combo Boxes fly off the counter.',
    trafficMultiplier: 1.7,
    budgetMultiplier: 1.28,
    demandLabel: '+28% premium budgets',
    weatherHint: 'clear',
    accentHex: '#FCD34D',
  },
  rainy_evening: {
    kind: 'rainy_evening',
    dayLabel: 'Thu · Misty Harbor',
    title: 'Rainy Evening',
    subtitle: 'Light coastal mist slows casual foot traffic, while loyal regulars & VIP planners still drop in.',
    trafficMultiplier: 0.78,
    budgetMultiplier: 1.04,
    demandLabel: 'More Regulars & VIPs',
    weatherHint: 'humid_haze',
    accentHex: '#38BDF8',
  },
};

const CALENDAR_ROTATION: CalendarEventKind[] = [
  'quiet_weekday',
  'payday_friday',
  'fiesta_rush',
  'rainy_evening',
  'nye_surge',
];

export function getCalendarEventForDay(dayNumber: number): CalendarEventSpec {
  const kind = CALENDAR_ROTATION[(Math.max(1, dayNumber) - 1) % CALENDAR_ROTATION.length];
  return CALENDAR_EVENTS[kind];
}

export function createInitialBusinessDay(): BusinessDayState {
  return {
    dayNumber: 1,
    eventKind: 'payday_friday',
    shiftElapsedSec: 0,
    shiftDurationSec: 210, // 3.5 min per shift (or click Next Day anytime)
  };
}

export function createInitialLedger(): DailyLedgerSummary {
  return {
    todayRevenue: 0,
    todayCogs: 0,
    todayWages: 0,
    todayBargeFees: 0,
    todayShowIncome: 0,
    totalRevenue: 0,
    totalCogs: 0,
    totalWages: 0,
    itemSalesCount: {},
    entries: [],
  };
}

export function createInitialRegulars(): Record<string, RegularCustomerProfile> {
  const list: RegularCustomerProfile[] = [
    {
      id: 'reg_mateo',
      name: 'Mateo Cruz',
      title: 'Barangay Fiesta Regular',
      favoriteEffect: 'peony',
      favoriteChemical: 'strontium',
      visits: 1,
      loyaltyLevel: 1,
      lastBoughtName: null,
    },
    {
      id: 'reg_claire',
      name: 'Claire Bouchard',
      title: 'Harbour Club Regular',
      favoriteEffect: 'willow',
      favoriteChemical: 'sodium',
      visits: 1,
      loyaltyLevel: 1,
      lastBoughtName: null,
    },
    {
      id: 'reg_kenji',
      name: 'Kenji Takahashi',
      title: 'Hanabi Collector',
      favoriteEffect: 'chrysanthemum',
      favoriteChemical: 'copper',
      visits: 1,
      loyaltyLevel: 1,
      lastBoughtName: null,
    },
    {
      id: 'reg_sofia',
      name: 'Sofia Lind',
      title: 'Yacht Marina Host',
      favoriteEffect: 'cake_25',
      favoriteChemical: 'titanium',
      visits: 1,
      loyaltyLevel: 1,
      lastBoughtName: null,
    },
  ];
  const map: Record<string, RegularCustomerProfile> = {};
  for (const r of list) map[r.id] = r;
  return map;
}

export const ARCHETYPE_BADGE: Record<
  CustomerArchetype,
  { label: string; colorHex: string; bgClass: string }
> = {
  walk_in: {
    label: 'Street Buyer',
    colorHex: '#CBD5E1',
    bgClass: 'border-white/15 bg-white/[0.07] text-[#E2E8F0]',
  },
  bargain_hunter: {
    label: 'Bargain Hunter',
    colorHex: '#67E8F9',
    bgClass: 'border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#67E8F9]',
  },
  fiesta_buyer: {
    label: 'Fiesta Buyer',
    colorHex: '#FB923C',
    bgClass: 'border-[#FB923C]/40 bg-[#FB923C]/12 text-[#FDBA74]',
  },
  regular: {
    label: 'Loyal Regular',
    colorHex: '#34D399',
    bgClass: 'border-[#34D399]/40 bg-[#34D399]/12 text-[#6EE7B7]',
  },
  vip_planner: {
    label: 'VIP Planner',
    colorHex: '#FCD34D',
    bgClass: 'border-[#F5A623]/55 bg-[#F5A623]/18 text-[#FCD34D]',
  },
  safety_inspector: {
    label: 'Safety Inspector',
    colorHex: '#F472B6',
    bgClass: 'border-[#F472B6]/50 bg-[#F472B6]/15 text-[#F9A8D4]',
  },
};

export interface ResolvedDisplayProduct {
  id: string;
  name: string;
  isCombo: boolean;
  stock: number;
  baseRetailPrice: number;
  wholesaleCost: number;
  caliberInches: number;
  origin: string;
  accentHex: string;
  propShape: 'sparkler' | 'fountain' | 'cake' | 'mortar' | 'katamono' | 'combo';
  fireworkItem: FireworkItem | null;
  comboBox: PartyComboBox | null;
}

export function classifyPropShape(item: FireworkItem): ResolvedDisplayProduct['propShape'] {
  if (item.effectType === 'fountain') return 'fountain';
  if (item.effectType === 'roman_candle' || item.caliberInches <= 1.2) return 'sparkler';
  if (
    item.effectType === 'cake_25' ||
    item.effectType === 'cake_49' ||
    item.effectType === 'cake_100' ||
    item.effectType === 'cake_200'
  ) {
    return 'cake';
  }
  if (
    item.geometryType === 'katamono_heart' ||
    item.geometryType === 'katamono_star' ||
    item.geometryType === 'katamono_smiley' ||
    item.geometryType === 'katamono_saturn' ||
    item.geometryType === 'katamono_double_ring' ||
    item.origin === 'Japan'
  ) {
    return item.caliberInches >= 5 ? 'katamono' : 'mortar';
  }
  return 'mortar';
}

export function resolveDisplayProduct(
  itemId: string | null,
  inventory: InventoryMap,
  partyCombos: PartyComboBox[],
): ResolvedDisplayProduct | null {
  if (!itemId) return null;
  const combo = partyCombos.find((c) => c.id === itemId);
  if (combo) {
    const leadItem = FIREWORK_BY_ID[combo.itemIds[0]] ?? null;
    return {
      id: combo.id,
      name: combo.name,
      isCombo: true,
      stock: combo.stock,
      baseRetailPrice: combo.retailPrice,
      wholesaleCost: combo.craftCost,
      caliberInches: leadItem?.caliberInches ?? 2,
      origin: 'House Combo',
      accentHex: combo.accentHex,
      propShape: 'combo',
      fireworkItem: leadItem,
      comboBox: combo,
    };
  }
  const fw = FIREWORK_BY_ID[itemId];
  if (!fw) return null;
  const salt = CHEMICAL_SALTS[fw.defaultChemical];
  return {
    id: fw.id,
    name: fw.name,
    isCombo: false,
    stock: inventory[fw.id] ?? 0,
    baseRetailPrice: fw.retailPrice,
    wholesaleCost: fw.wholesaleCost,
    caliberInches: fw.caliberInches,
    origin: fw.origin,
    accentHex: salt?.hdrHex ?? '#F5A623',
    propShape: classifyPropShape(fw),
    fireworkItem: fw,
    comboBox: null,
  };
}

export function createInitialDisplaySlots(inventory: InventoryMap): (string | null)[] {
  const slots: (string | null)[] = new Array(DISPLAY_SLOT_COUNT).fill(null);
  const owned = Object.entries(inventory)
    .filter(([id, qty]) => qty > 0 && Boolean(FIREWORK_BY_ID[id]))
    .map(([id]) => id);

  for (let i = 0; i < Math.min(DISPLAY_SLOT_COUNT, owned.length); i++) {
    slots[i] = owned[i];
  }
  return slots;
}

export function generateDailyFlashDeals(caliberTier: CaliberTier, dayNumber: number): FlashDeal[] {
  const maxCal = getCaliberTierSpec(caliberTier).maxCaliberInches;
  const pool = FIREWORK_CATALOG.filter((f) => f.caliberInches <= maxCal);
  if (pool.length === 0) return [];

  const deals: FlashDeal[] = [];
  const used = new Set<string>();
  const tags = [
    'Hanabi Crate Drop',
    'Crackling Rain Clearance',
    'Direct Pier Freight',
    'Fiesta Bulk Special',
  ];

  // Deterministic-feeling daily seed mixed with catalog length
  let seed = dayNumber * 9301 + caliberTier * 49297 + 233;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed & 0x7fffffff) / 2147483647;
  };

  let guard = 0;
  while (deals.length < 4 && guard < 80) {
    guard++;
    const idx = Math.floor(nextRand() * pool.length);
    const item = pool[idx];
    if (!item || used.has(item.id)) continue;
    used.add(item.id);
    const discountPct = 20 + Math.floor(nextRand() * 16); // 20%..35% off
    const dealUnitCost = Math.max(4, Math.round(item.wholesaleCost * (1 - discountPct / 100)));
    deals.push({
      id: `deal_d${dayNumber}_${deals.length}`,
      itemId: item.id,
      discountPct,
      dealUnitCost,
      stockRemaining: 6 + Math.floor(nextRand() * 10),
      tag: tags[deals.length % tags.length],
    });
  }
  return deals;
}

export const COMBO_BOX_TEMPLATES: Array<{
  name: string;
  accentHex: string;
  suggestedItemIds: string[];
}> = [
  {
    name: 'Fiesta Starter Pack',
    accentHex: '#F5A623',
    suggestedItemIds: ['us_roman_candle', 'us_fountain', 'jp_peony_3'],
  },
  {
    name: 'Backyard Crackle Bundle',
    accentHex: '#FB7185',
    suggestedItemIds: ['us_fountain', 'cn_cake_25'],
  },
  {
    name: 'Midnight Bay Celebration Box',
    accentHex: '#38BDF8',
    suggestedItemIds: ['jp_peony_3', 'cn_cake_25', 'us_roman_candle'],
  },
];
