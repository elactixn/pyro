import { create } from 'zustand';
import {
  CALIBER_TIERS,
  DRONE_LICENSE_COST,
  DRONE_LICENSE_REQUIRED_STARS,
  getCaliberTierSpec,
  getMaxBargesForRig,
  getRequiredCaliberTier,
  getRigTierSpec,
  getStaffEffectiveWage,
  getStaffUpgradeCost,
  getStoreTierSpec,
  isItemUnlockedForCaliberTier,
  RIG_TIERS,
  STORE_TIERS,
} from '../data/careerProgression';
import {
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
  ValidatedPyroImport,
} from '../utils/securityValidators';
import { FIREWORK_BY_ID, FIREWORK_CATALOG, syncCustomShellsToCatalog } from '../data/catalog';
import { CHEMICAL_SALT_LIST, CHEMICAL_SALTS } from '../data/chemicals';
import { SHOW_PRESET_BY_ID } from '../data/showPresets';
import { buildBargeFormation, VENUES } from '../data/venues';
import {
  createRandomRushOrder,
  NIGHT_EVENTS,
  rollNightEvent,
  ShareableShowPayload,
  WORLD_TOURNAMENTS,
} from '../engine/ShowJudge';
import {
  CALENDAR_EVENTS,
  createInitialBusinessDay,
  createInitialDisplaySlots,
  createInitialLedger,
  createInitialRegulars,
  DISPLAY_SLOT_COUNT,
  generateDailyFlashDeals,
  getCalendarEventForDay,
  resolveDisplayProduct,
} from '../data/storeLife';
import {
  computeCashierDurationSec,
  createInitialShopSim,
  CUSTOMER_STATE_DURATIONS,
  hasAnyShopStock,
  planDisplayRestockJob,
  RESTOCKER_STATE_DURATIONS,
  RestockJobPlan,
  ShopSimSnapshot,
} from '../engine/ShopSimulation';
import {
  ActiveModal,
  AnalyzedTrack,
  AudioPlaybackSnapshot,
  BargeFanMode,
  BargeFormationPreset,
  BargeRack,
  BusinessDayState,
  CaliberTier,
  CameraMode,
  CameraPresetId,
  ChemicalSaltId,
  ChoreoDensity,
  CustomerArchetype,
  CustomerMood,
  CustomShellRecipe,
  CustomerOrder,
  DailyLedgerEntry,
  DailyLedgerSummary,
  FlashDeal,
  GameMode,
  GameState,
  GraphicsQuality,
  InventoryMap,
  PartyComboBox,
  PhotoModeSettings,
  PyromusicalStyle,
  RecoverableTimelineDraft,
  RegularCustomerProfile,
  RigTier,
  SavedMomentSnapshot,
  ShopUpgradeId,
  ShopUpgradeSpec,
  ShowAct,
  ShowCue,
  ShowJudgeScores,
  ShowPlaybackState,
  ShowReport,
  StaffMemberState,
  StaffRole,
  StoreTier,
  TrophyRecord,
  UiRouteHint,
  VenueId,
  VIPContract,
  WeatherPreset,
  WholesaleShipment,
} from '../types/pyro';

const SAVE_VERSION = 3;
const STORAGE_KEY = 'pyro_empire_save_v3';
const LEGACY_STORAGE_KEY = 'pyro_empire_save_v2';
const TIMELINE_DRAFT_KEY = 'pyro_empire_timeline_draft_v1';

export const SHOP_UPGRADE_SPECS: ShopUpgradeSpec[] = [
  {
    id: 'fire_extinguisher',
    name: 'Safety Fire Extinguishers',
    cost: 140,
    category: 'storefront_prop',
    description: 'Pressurized red CO2 safety cylinders mounted visibly beside your counter & back-room bench.',
    bonusText: 'Passes Safety Inspections (+$120 bonus & +0.12★) and prevents compliance fines',
  },
  {
    id: 'neon_sign',
    name: 'Neon Exterior Sign',
    cost: 240,
    category: 'storefront_prop',
    description: 'Warm amber & cyan glowing exterior neon tube sign drawing waterfront walkers from afar.',
    bonusText: '+18% walk-in foot traffic & stronger Fiesta Buyer turnout',
  },
  {
    id: 'wider_awning',
    name: 'Wider Weather Awning',
    cost: 340,
    category: 'storefront_prop',
    description: 'Extended striped canvas & steel overhang shielding browsing customers from harbor mist.',
    bonusText: '+18s buyer patience & cancels Rainy Evening foot-traffic penalties',
  },
  {
    id: 'trophy_shelf',
    name: 'Illuminated Trophy Shelf',
    cost: 520,
    category: 'storefront_prop',
    description: 'Walnut & brass display ledge behind your counter showcasing festival medals & show ribbons.',
    bonusText: '+14% Upsell success rate & +0.02★ reputation bonus on counter sales',
  },
  {
    id: 'vip_velvet_rope',
    name: 'VIP Velvet Rope Stanchions',
    cost: 760,
    category: 'storefront_prop',
    description: 'Polished brass stanchions & crimson velvet queue ropes framing your front counter approach.',
    bonusText: '+12% VIP Planner spawn chance & +10% VIP budget tolerance',
  },
  {
    id: 'shelf_lighting',
    name: 'Glass Display Case Lighting',
    cost: 1200,
    category: 'showroom_fixture',
    description: 'Warm gallery LED accent bars and recessed brass spotlights across your display table & shelves.',
    bonusText: '+10% customer budget tolerance & glowing display showcase',
  },
  {
    id: 'second_terminal',
    name: 'Second Checkout Terminal',
    cost: 2400,
    category: 'showroom_fixture',
    description: 'Adds a second marble checkout counter & POS terminal for rapid queue clearing.',
    bonusText: '+30% Cashier auto-serve speed & +15s buyer patience',
  },
  {
    id: 'feature_wall',
    name: 'Neon & Brass Feature Wall',
    cost: 4200,
    category: 'showroom_fixture',
    description: 'Sculptural glowing brass-fin feature wall with illuminated Pyro Empire Atelier emblem.',
    bonusText: 'Higher VIP Event Planner spawn rate & +0.02★ bonus per sale',
  },
  {
    id: 'vip_vitrines',
    name: 'Expanded VIP Display Vitrines',
    cost: 6800,
    category: 'showroom_fixture',
    description: 'Two freestanding museum-grade glass & brass collector vitrines showcasing 12" Yonshakudama gold shells.',
    bonusText: '+20% VIP contract payouts & higher average order size',
  },
];

export function createInitialStaff(): Record<StaffRole, StaffMemberState> {
  return {
    cashier: {
      role: 'cashier',
      name: 'Camille Navarro',
      roleTitle: 'Cashier / Sales Clerk',
      hired: false,
      autoPilotEnabled: true,
      level: 1,
      maxLevel: 5,
      hireCost: 260,
      upgradeBaseCost: 340,
      wagePerMin: 18,
      description: 'Speeds up customer checkout, boosts buyer patience, and keeps retail sales flowing automatically.',
    },
    stock_clerk: {
      role: 'stock_clerk',
      name: 'Rico Mendoza',
      roleTitle: 'Warehouse Packer / Restocker',
      hired: false,
      autoPilotEnabled: true,
      level: 1,
      maxLevel: 5,
      hireCost: 380,
      upgradeBaseCost: 480,
      wagePerMin: 24,
      description: 'Carries crates from storage and automatically refills low shelves from wholesale so sales never stall.',
    },
    pyro_tech: {
      role: 'pyro_tech',
      name: 'Kenji Sato',
      roleTitle: 'Pyro Rigger / Technician',
      hired: false,
      autoPilotEnabled: true,
      level: 1,
      maxLevel: 5,
      hireCost: 620,
      upgradeBaseCost: 750,
      wagePerMin: 36,
      description: 'Auto-crafts workshop shells, inspects mortar racks for misfire-free reliability, and boosts contract payouts (+6% per level).',
    },
    choreographer: {
      role: 'choreographer',
      name: 'Elena Varga',
      roleTitle: 'Show Choreographer / Engineer',
      hired: false,
      autoPilotEnabled: true,
      level: 1,
      maxLevel: 5,
      hireCost: 980,
      upgradeBaseCost: 1150,
      wagePerMin: 52,
      description: 'Boosts Beat Sync precision, slows Crowd Hype decay during gaps, and multiplies show payouts (+8% per level).',
    },
    store_manager: {
      role: 'store_manager',
      name: 'Mateo Alvarez',
      roleTitle: 'Store Manager (Auto-Wholesale)',
      hired: false,
      autoPilotEnabled: true,
      level: 1,
      maxLevel: 5,
      hireCost: 2400,
      upgradeBaseCost: 2600,
      wagePerMin: 78,
      description: 'Unlocks at Tier 4 (3.2★). Automatically orders wholesale restocks whenever stocked shelves dip below your minimum threshold while you direct shows.',
    },
  };
}

const VIP_PROFILES: Array<{ patronName: string; eventTitle: string; note: string; description: string }> = [
  {
    patronName: 'Mayor Isabella Delgado',
    eventTitle: 'Civic Waterfront Gala',
    note: 'Commissioning a signature city waterfront display — impress the harbor crowd!',
    description: 'Include vibrant aerial shells in the requested color salt across a choreographed waterfront show.',
  },
  {
    patronName: 'Sheikh Tariq Al-Fayed',
    eventTitle: 'Royal Marina Jubilee',
    note: 'Spare no expense for our midnight marina celebration.',
    description: 'Deliver a grand multi-barge display featuring our signature chemical palette.',
  },
  {
    patronName: 'Victoria Sterling',
    eventTitle: 'Grand Opera Centennial',
    note: 'We want sweeping golden and jewel-toned symmetry above the water.',
    description: 'Stage a refined festival spectacle hitting both shell count and duration targets.',
  },
  {
    patronName: 'Hiroshi Watanabe',
    eventTitle: 'International Hanabi Cup',
    note: 'Judges are watching pacing, shell density, and pure salt luminosity.',
    description: 'Complete a full display highlighting the requested pyrotechnic salt.',
  },
];

const INITIAL_INVENTORY: InventoryMap = {
  us_roman_candle: 6,
  us_fountain: 5,
  jp_peony_3: 4,
  cn_cake_25: 2,
};

function generateId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

const STREET_BUYERS: Array<{ name: string; title: string; note: string }> = [
  { name: 'David Reyes', title: 'Promenade Stroller', note: 'Just grabbing something bright for the kids tonight!' },
  { name: 'Lina Morales', title: 'Local Neighbor', note: 'Looking for a quick fountain or roman candle to light after dinner.' },
  { name: 'Paolo Garcia', title: 'Night Market Regular', note: 'Got any snappy starter fireworks ready on the table?' },
  { name: 'Hannah Park', title: 'Waterfront Tourist', note: 'First time by the bay — what looks best right off the pier?' },
];

const BARGAIN_HUNTERS: Array<{ name: string; title: string; note: string }> = [
  { name: 'Tito Ramon', title: 'Savvy Bulk Shopper', note: 'Come on boss, give me a friendly bundle price if I take multiple!' },
  { name: 'Vince Tan', title: 'Street Deal Seeker', note: 'I saw another stall down the road — can you sharpen that price?' },
  { name: 'Gina Alvarez', title: 'Club Treasurer', note: 'Buying for the whole block — meet me on a bulk discount?' },
];

const FIESTA_BUYERS: Array<{ name: string; title: string; note: string }> = [
  { name: 'Marco Bellini', title: 'Fiesta Committee Lead', note: 'We need matching crackle cakes & aerial shells for our street fiesta!' },
  { name: 'Amina Al-Mansoor', title: 'Rooftop Gala Host', note: 'Building a mini backyard show — bright cakes or party combos work best.' },
  { name: 'Elena Santos', title: 'Birthday Organizer', note: 'Guests arrive at 9pm — looking for a colorful crowd-pleaser!' },
];

const INSPECTOR_PROFILES: Array<{ name: string; title: string; note: string }> = [
  {
    name: 'Inspector Morales',
    title: 'Harbor Pyrotechnic Safety Officer',
    note: 'Routine safety audit — checking fire extinguishers, stocked counter hygiene, and permit standing.',
  },
  {
    name: 'Officer K. Sato',
    title: 'Municipal Fire Marshal',
    note: 'Random compliance sweep! Let us verify your fire safety equipment and retail storage.',
  },
];

const VIP_PALETTES: Array<[ChemicalSaltId, ChemicalSaltId]> = [
  ['sodium', 'titanium'],
  ['strontium', 'titanium'],
  ['copper', 'sodium'],
  ['barium', 'magnesium'],
  ['potassium', 'sodium'],
];

function computeUnitRetailPrice(
  baseRetailPrice: number,
  itemId: string,
  markupMultiplier: number,
  itemPriceOverrides: Record<string, number>,
  storeTier: StoreTier,
): number {
  const tierSpec = getStoreTierSpec(storeTier);
  const effectiveMarkup = itemPriceOverrides[itemId] ?? markupMultiplier;
  return Math.max(4, Math.round(baseRetailPrice * effectiveMarkup * (1 + tierSpec.retailMarginBonus * 0.35)));
}

function appendLedger(
  ledger: DailyLedgerSummary,
  entry: Omit<DailyLedgerEntry, 'id' | 'timestamp'>,
  soldItem?: { itemId: string; name: string; units: number; revenue: number },
): DailyLedgerSummary {
  const fullEntry: DailyLedgerEntry = {
    ...entry,
    id: generateId('ldg'),
    timestamp: Date.now(),
  };
  const nextSales = { ...ledger.itemSalesCount };
  if (soldItem) {
    const prev = nextSales[soldItem.itemId] ?? { name: soldItem.name, units: 0, revenue: 0 };
    nextSales[soldItem.itemId] = {
      name: soldItem.name,
      units: prev.units + soldItem.units,
      revenue: prev.revenue + soldItem.revenue,
    };
  }
  const isSale = entry.kind === 'sale';
  const isCogs = entry.kind === 'wholesale' || entry.kind === 'craft';
  const isWage = entry.kind === 'wage';
  const isShowIncome = entry.kind === 'show' && entry.amount > 0;
  const isBargeFee = entry.kind === 'show' && entry.amount < 0;

  return {
    todayRevenue: ledger.todayRevenue + (isSale ? entry.amount : 0),
    todayCogs: ledger.todayCogs + (isCogs ? Math.abs(entry.amount) : 0),
    todayWages: ledger.todayWages + (isWage ? Math.abs(entry.amount) : 0),
    todayBargeFees: (ledger.todayBargeFees ?? 0) + (isBargeFee ? Math.abs(entry.amount) : 0),
    todayShowIncome: ledger.todayShowIncome + (isShowIncome ? entry.amount : 0),
    totalRevenue: ledger.totalRevenue + (isSale || isShowIncome ? Math.max(0, entry.amount) : 0),
    totalCogs: ledger.totalCogs + (isCogs ? Math.abs(entry.amount) : 0),
    totalWages: ledger.totalWages + (isWage ? Math.abs(entry.amount) : 0),
    itemSalesCount: nextSales,
    entries: [fullEntry, ...ledger.entries].slice(0, 60),
  };
}

let customerSpawnCounter = 0;

export function createCustomerOrder(
  reputation: number,
  inventory: InventoryMap,
  upgrades: ShopUpgradeId[] = [],
  hasActiveVipContract = false,
  storeTier: StoreTier = 1,
  caliberTier: CaliberTier = 1,
  cashierLevel = 0,
  options?: {
    calendarDay?: BusinessDayState;
    regularCustomers?: Record<string, RegularCustomerProfile>;
    partyCombos?: PartyComboBox[];
    displayTableSlots?: (string | null)[];
    markupMultiplier?: number;
    itemPriceOverrides?: Record<string, number>;
    allowInspector?: boolean;
    isSandbox?: boolean;
  },
): CustomerOrder {
  customerSpawnCounter++;
  const hasFeatureWall = upgrades.includes('feature_wall');
  const hasShelfLighting = upgrades.includes('shelf_lighting');
  const hasSecondTerminal = upgrades.includes('second_terminal');
  const hasVipVitrines = upgrades.includes('vip_vitrines');
  const hasWiderAwning = upgrades.includes('wider_awning');
  const hasVelvetRope = upgrades.includes('vip_velvet_rope');
  const tierSpec = getStoreTierSpec(storeTier);
  const maxCaliber = getCaliberTierSpec(caliberTier).maxCaliberInches;

  const calEvent = options?.calendarDay
    ? CALENDAR_EVENTS[options.calendarDay.eventKind]
    : CALENDAR_EVENTS.payday_friday;
  const partyCombos = options?.partyCombos ?? [];
  const displaySlots = options?.displayTableSlots ?? [];
  const isSandbox = Boolean(options?.isSandbox);
  const regulars = Object.values(options?.regularCustomers ?? {});
  const markup = options?.markupMultiplier ?? 1.15;
  const overrides = options?.itemPriceOverrides ?? {};

  // Roll archetype cleanly across all 6 distinct customer personalities
  const vipChance = hasActiveVipContract
    ? 0.04
    : Math.min(
        0.38,
        (storeTier === 1 ? 0.07 : 0.13) +
          tierSpec.vipChanceBonus +
          (hasFeatureWall ? 0.08 : 0) +
          (hasVelvetRope ? 0.1 : 0) +
          (calEvent.kind === 'rainy_evening' ? 0.06 : 0),
      );
  const inspectorChance = options?.allowInspector !== false && customerSpawnCounter > 2 && customerSpawnCounter % 7 === 0 ? 0.85 : 0.06;
  const regularChance = regulars.length > 0 ? (calEvent.kind === 'rainy_evening' ? 0.28 : 0.2) : 0;
  const fiestaChance = calEvent.kind === 'fiesta_rush' || calEvent.kind === 'nye_surge' ? 0.28 : 0.17;
  const bargainChance = 0.18;

  let archetype: CustomerArchetype = 'walk_in';
  const r = Math.random();
  if (r < inspectorChance && customerSpawnCounter > 2) {
    archetype = 'safety_inspector';
  } else if (r < inspectorChance + vipChance) {
    archetype = 'vip_planner';
  } else if (r < inspectorChance + vipChance + regularChance) {
    archetype = 'regular';
  } else if (r < inspectorChance + vipChance + regularChance + fiestaChance) {
    archetype = 'fiesta_buyer';
  } else if (r < inspectorChance + vipChance + regularChance + fiestaChance + bargainChance) {
    archetype = 'bargain_hunter';
  }

  // Strictly prioritize items ACTUALLY stocked on the physical 3D display table, then any stocked inventory item
  const stockedTableIds = displaySlots.filter((id): id is string => {
    if (!id) return false;
    const prod = resolveDisplayProduct(id, inventory, partyCombos);
    return Boolean(prod && (isSandbox || prod.stock > 0));
  });
  const stockedCombos = partyCombos.filter((c) => isSandbox || c.stock > 0);
  const ownedIds = Object.keys(inventory).filter(
    (id) => (inventory[id] ?? 0) > 0 && Boolean(FIREWORK_BY_ID[id]),
  );
  const eligible = FIREWORK_CATALOG.filter((item) => {
    if (item.caliberInches > maxCaliber) return false;
    if (storeTier === 1) return item.wholesaleCost <= 65;
    if (storeTier === 2) return item.wholesaleCost <= 130;
    if (storeTier === 3) return item.wholesaleCost <= 240;
    return true;
  });

  let pickedId: string;
  if (
    stockedCombos.length > 0 &&
    (archetype === 'fiesta_buyer' || archetype === 'regular' || calEvent.kind === 'nye_surge') &&
    Math.random() < 0.45
  ) {
    pickedId = stockedCombos[Math.floor(Math.random() * stockedCombos.length)].id;
  } else if (stockedTableIds.length > 0) {
    pickedId = stockedTableIds[Math.floor(Math.random() * stockedTableIds.length)];
  } else if (ownedIds.length > 0) {
    pickedId = ownedIds[Math.floor(Math.random() * ownedIds.length)];
  } else {
    pickedId =
      eligible[Math.floor(Math.random() * eligible.length)]?.id ??
      FIREWORK_BY_ID.us_fountain?.id ??
      FIREWORK_CATALOG[0].id;
  }

  const resolved = resolveDisplayProduct(pickedId, inventory, partyCombos);
  const baseRetail = resolved?.baseRetailPrice ?? 36;
  const leadItem = resolved?.fireworkItem ?? FIREWORK_BY_ID.us_fountain ?? FIREWORK_CATALOG[0];

  const chemical =
    Math.random() < 0.68
      ? leadItem.defaultChemical
      : CHEMICAL_SALT_LIST[Math.floor(Math.random() * CHEMICAL_SALT_LIST.length)].id;

  const tierQtyCap = storeTier >= 4 ? 5 : storeTier >= 2 ? 4 : 3;
  let quantity = 1;
  if (archetype === 'bargain_hunter') {
    quantity = Math.max(2, Math.min(4, 2 + Math.floor(Math.random() * 2)));
  } else if (archetype === 'fiesta_buyer') {
    quantity = resolved?.isCombo ? 1 : Math.max(2, Math.min(tierQtyCap, 2 + Math.floor(Math.random() * 2)));
  } else if (archetype === 'regular') {
    quantity = Math.max(1, Math.min(tierQtyCap, 1 + Math.floor(Math.random() * 3)));
  } else if (archetype === 'vip_planner') {
    quantity = Math.max(2, Math.min(tierQtyCap + (hasVipVitrines ? 1 : 0), 2 + Math.floor(Math.random() * 3)));
  } else {
    quantity = Math.max(1, Math.min(2, 1 + Math.floor(Math.random() * 2)));
  }

  // Clamp requested quantity to what is actually in stock so counter checkout never fails unexpectedly
  if (!isSandbox && resolved && resolved.stock > 0) {
    quantity = Math.max(1, Math.min(quantity, resolved.stock));
  }

  const lightingBonus = hasShelfLighting ? 0.1 : 0;
  const velvetBonus = hasVelvetRope && archetype === 'vip_planner' ? 0.1 : 0;
  const tolerance =
    (1.2 +
      tierSpec.retailMarginBonus * 0.45 +
      lightingBonus +
      velvetBonus +
      Math.min(0.18, (reputation - 1) * 0.045) +
      Math.random() * 0.1) *
    calEvent.budgetMultiplier;

  const maxUnitBudget = Math.round(
    baseRetail * (archetype === 'vip_planner' ? tolerance + 0.16 : archetype === 'bargain_hunter' ? tolerance - 0.08 : tolerance),
  );
  const patienceSeconds =
    (archetype === 'vip_planner' ? 135 : archetype === 'safety_inspector' ? 140 : 100) +
    tierSpec.patienceBonusSec +
    (hasSecondTerminal ? 15 : 0) +
    (hasWiderAwning ? 18 : 0) +
    cashierLevel * 8;

  if (archetype === 'safety_inspector') {
    const insp = INSPECTOR_PROFILES[Math.floor(Math.random() * INSPECTOR_PROFILES.length)];
    return {
      id: generateId('ord'),
      archetype: 'safety_inspector',
      customerName: insp.name,
      customerTitle: insp.title,
      requestedItemId: pickedId,
      requestedChemical: chemical,
      quantity: 1,
      maxUnitBudget,
      mood: 'neutral',
      note: insp.note,
      inspectorNote:
        'Checks: (1) Fire Extinguisher installed, (2) At least 2 stocked table items, (3) Active retail storefront.',
      patienceSeconds,
      patienceRemaining: patienceSeconds,
      isVip: false,
      createdAt: Date.now(),
    };
  }

  if (archetype === 'vip_planner') {
    const vip = VIP_PROFILES[Math.floor(Math.random() * VIP_PROFILES.length)];
    const palette = VIP_PALETTES[Math.floor(Math.random() * VIP_PALETTES.length)];
    const reqSalt = palette[0];
    const minShells = Math.min(26, 8 + storeTier * 3 + Math.floor(Math.random() * 6));
    const minDur = Math.min(45, 14 + storeTier * 4 + Math.floor(Math.random() * 10));
    const baseBonus = Math.round(
      (320 + storeTier * 380 + reputation * 220 + minShells * 24) * (hasVipVitrines ? 1.2 : 1),
    );
    const vipContractOffer: VIPContract | undefined = hasActiveVipContract
      ? undefined
      : {
          id: generateId('vip'),
          patronName: vip.patronName,
          eventTitle: storeTier === 1 ? 'Barangay Fiesta Commission' : vip.eventTitle,
          description: `${vip.description} Fire at least ${minShells} shells including ${CHEMICAL_SALTS[reqSalt].colorName} (${CHEMICAL_SALTS[reqSalt].formula}) in a ${minDur}s+ display.`,
          requiredChemical: reqSalt,
          requiredMinShells: minShells,
          requiredMinDurationSec: minDur,
          bonusPayout: baseBonus,
          bonusReputation: 0.22,
        };

    const p1 = CHEMICAL_SALTS[palette[0]].colorName;
    const p2 = CHEMICAL_SALTS[palette[1]].colorName;
    return {
      id: generateId('ord'),
      archetype: 'vip_planner',
      customerName: vip.patronName,
      customerTitle: `VIP Event Planner · ${vipContractOffer?.eventTitle ?? vip.eventTitle}`,
      requestedItemId: pickedId,
      requestedChemical: reqSalt,
      requestedPalette: palette,
      quantity,
      maxUnitBudget,
      mood: 'happy',
      note: `${vip.note} Our guests love a ${p1} & ${p2} palette!`,
      patienceSeconds,
      patienceRemaining: patienceSeconds,
      isVip: true,
      vipContractOffer,
      createdAt: Date.now(),
    };
  }

  if (archetype === 'regular' && regulars.length > 0) {
    const reg = regulars[Math.floor(Math.random() * regulars.length)];
    const loyaltyBonus = 1 + (reg.loyaltyLevel - 1) * 0.08;
    const rememberLine = reg.lastBoughtName
      ? `Loved the ${reg.lastBoughtName} last time! Back for ${quantity}× ${resolved?.name ?? leadItem.name} today.`
      : `Heard great things about your counter — I'd love ${quantity}× ${resolved?.name ?? leadItem.name}!`;
    return {
      id: generateId('ord'),
      archetype: 'regular',
      customerName: reg.name,
      customerTitle: `${reg.title} · Loyalty Lv.${reg.loyaltyLevel}`,
      requestedItemId: pickedId,
      requestedChemical: reg.favoriteChemical,
      quantity,
      maxUnitBudget: Math.round(maxUnitBudget * loyaltyBonus),
      mood: 'happy',
      regularId: reg.id,
      loyaltyLevel: reg.loyaltyLevel,
      note: rememberLine,
      patienceSeconds: patienceSeconds + reg.loyaltyLevel * 6,
      patienceRemaining: patienceSeconds + reg.loyaltyLevel * 6,
      isVip: false,
      createdAt: Date.now(),
    };
  }

  if (archetype === 'bargain_hunter') {
    const bh = BARGAIN_HUNTERS[Math.floor(Math.random() * BARGAIN_HUNTERS.length)];
    const askingUnit = computeUnitRetailPrice(baseRetail, pickedId, markup, overrides, storeTier);
    const askingTotal = askingUnit * quantity;
    const discountOffer = Math.max(quantity * 5, Math.round(askingTotal * (0.76 + Math.random() * 0.08)));
    return {
      id: generateId('ord'),
      archetype: 'bargain_hunter',
      customerName: bh.name,
      customerTitle: bh.title,
      requestedItemId: pickedId,
      requestedChemical: chemical,
      quantity,
      maxUnitBudget: Math.max(maxUnitBudget, Math.round(askingUnit * 1.05)),
      haggleOfferTotal: discountOffer,
      haggleRoundsLeft: 2,
      mood: 'neutral',
      note: `I'll take ${quantity}× ${resolved?.name ?? leadItem.name} right now if you do $${discountOffer.toLocaleString()} total!`,
      patienceSeconds,
      patienceRemaining: patienceSeconds,
      isVip: false,
      createdAt: Date.now(),
    };
  }

  if (archetype === 'fiesta_buyer') {
    const fb = FIESTA_BUYERS[Math.floor(Math.random() * FIESTA_BUYERS.length)];
    return {
      id: generateId('ord'),
      archetype: 'fiesta_buyer',
      customerName: fb.name,
      customerTitle: fb.title,
      requestedItemId: pickedId,
      requestedChemical: chemical,
      quantity,
      maxUnitBudget: Math.round(maxUnitBudget * 1.08),
      mood: 'happy',
      note: fb.note,
      patienceSeconds,
      patienceRemaining: patienceSeconds,
      isVip: false,
      createdAt: Date.now(),
    };
  }

  const sb = STREET_BUYERS[Math.floor(Math.random() * STREET_BUYERS.length)];
  return {
    id: generateId('ord'),
    archetype: 'walk_in',
    customerName: sb.name,
    customerTitle: sb.title,
    requestedItemId: pickedId,
    requestedChemical: chemical,
    quantity,
    maxUnitBudget,
    mood: 'happy',
    note: sb.note,
    patienceSeconds,
    patienceRemaining: patienceSeconds,
    isVip: false,
    createdAt: Date.now(),
  };
}

function createInitialCues(barges: BargeRack[]): ShowCue[] {
  const b0 = barges[0]?.id ?? 'mb_pier_1';
  const b1 = barges[Math.min(1, barges.length - 1)]?.id ?? b0;
  const b2 = barges[Math.min(2, barges.length - 1)]?.id ?? b0;

  return [
    { id: generateId('cue'), bargeId: b0, timeSeconds: 0.5, itemId: 'us_fountain', chemicalId: 'titanium', caliberInches: 2 },
    { id: generateId('cue'), bargeId: b0, timeSeconds: 2.2, itemId: 'us_roman_candle', chemicalId: 'copper', caliberInches: 2 },
    { id: generateId('cue'), bargeId: b1, timeSeconds: 4.0, itemId: 'jp_peony_3', chemicalId: 'strontium', caliberInches: 3 },
    { id: generateId('cue'), bargeId: b2, timeSeconds: 5.8, itemId: 'jp_peony_3', chemicalId: 'sodium', caliberInches: 3 },
    { id: generateId('cue'), bargeId: b0, timeSeconds: 7.8, itemId: 'cn_cake_25', chemicalId: 'copper', caliberInches: 2.5 },
  ];
}

interface PersistedSnapshot {
  saveVersion?: number;
  gameMode: GameMode;
  cash: number;
  reputation: number;
  careerXp?: number;
  storeTier?: StoreTier;
  caliberTier?: CaliberTier;
  rigTier?: RigTier;
  aRankWins?: number;
  totalSalesCount: number;
  showsCompleted: number;
  inventory: InventoryMap;
  markupMultiplier: number;
  activeVenueId: VenueId;
  unlockedVenues: VenueId[];
  customBargesByVenue: Partial<Record<VenueId, BargeRack[]>>;
  weatherPreset: WeatherPreset;
  nightDepth: number;
  windStrength: number;
  hiredStaffRoles?: StaffRole[];
  staffLevels?: Partial<Record<StaffRole, number>>;
  staffAutoPilot?: Partial<Record<StaffRole, boolean>>;
  shopUpgrades?: ShopUpgradeId[];
  pyroSyncOffsetMs?: number;
  realisticSfxDelay?: boolean;
  unlockPoints?: number;
  completedTournamentIds?: string[];
  customShells?: CustomShellRecipe[];
  trophies?: TrophyRecord[];
  displayTableSlots?: (string | null)[];
  itemPriceOverrides?: Record<string, number>;
  partyCombos?: PartyComboBox[];
  regularCustomers?: Record<string, RegularCustomerProfile>;
  pendingShipments?: WholesaleShipment[];
  flashDeals?: FlashDeal[];
  calendarDay?: BusinessDayState;
  dailyLedger?: DailyLedgerSummary;
  favoriteItemIds?: string[];
  graphicsQuality?: GraphicsQuality;
  shopOpen?: boolean;
  autoRestockThreshold?: number;
  droneLicenseUnlocked?: boolean;
  cues: ShowCue[];
  savedAt: number;
}

function clampStoreTier(val: unknown): StoreTier {
  const n = typeof val === 'number' ? Math.round(val) : 1;
  return (Math.max(1, Math.min(6, n)) as StoreTier);
}

function clampFiveTier(val: unknown): CaliberTier {
  const n = typeof val === 'number' ? Math.round(val) : 1;
  return (Math.max(1, Math.min(5, n)) as CaliberTier);
}

function clampGraphicsQuality(val: unknown): GraphicsQuality {
  if (val === 'low' || val === 'medium' || val === 'high' || val === 'ultra') return val;
  return 'high';
}

function readRecoverableTimelineDraft(): RecoverableTimelineDraft | null {
  try {
    const raw = safeStorageGet(TIMELINE_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RecoverableTimelineDraft>;
    if (!parsed || !Array.isArray(parsed.cues) || parsed.cues.length === 0) return null;
    const venueId: VenueId = parsed.venueId && VENUES[parsed.venueId] ? parsed.venueId : 'manila_bay';
    return {
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 100) : 'Unsaved Show Draft',
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : null,
      venueId,
      cueCount: parsed.cues.length,
      cues: parsed.cues.slice(0, 1200),
    };
  } catch {
    safeStorageRemove(TIMELINE_DRAFT_KEY);
    return null;
  }
}

function writeTimelineDraftSnapshot(state: GameState, titleOverride?: string): RecoverableTimelineDraft | null {
  if (state.cues.length === 0) return null;
  const presetName = state.activePresetId ? SHOW_PRESET_BY_ID[state.activePresetId]?.name : null;
  const draft: RecoverableTimelineDraft = {
    savedAt: Date.now(),
    title: titleOverride ?? presetName ?? `Custom Show (${state.cues.length} cues)`,
    presetId: state.activePresetId,
    venueId: state.activeVenueId,
    cueCount: state.cues.length,
    cues: state.cues.slice(0, 1200),
  };
  safeStorageSet(TIMELINE_DRAFT_KEY, JSON.stringify(draft));
  return draft;
}

function readSavedSnapshot(): PersistedSnapshot | null {
  try {
    const raw = safeStorageGet(STORAGE_KEY) ?? safeStorageGet(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSnapshot>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.cash !== 'number' || typeof parsed.reputation !== 'number') {
      return null;
    }
    if (!Number.isFinite(parsed.cash) || !Number.isFinite(parsed.reputation)) {
      return null;
    }
    const validVenue: VenueId =
      parsed.activeVenueId && VENUES[parsed.activeVenueId] ? parsed.activeVenueId : 'manila_bay';
    const inv = parsed.inventory && typeof parsed.inventory === 'object' ? parsed.inventory : { ...INITIAL_INVENTORY };
    const calTier = clampFiveTier(parsed.caliberTier ?? 1);
    const calDay = parsed.calendarDay ?? createInitialBusinessDay();
    const rawLedger = parsed.dailyLedger ?? createInitialLedger();
    const migratedLedger: DailyLedgerSummary = {
      ...createInitialLedger(),
      ...rawLedger,
      todayBargeFees: typeof rawLedger.todayBargeFees === 'number' ? rawLedger.todayBargeFees : 0,
    };
    return {
      saveVersion: SAVE_VERSION,
      gameMode: parsed.gameMode === 'sandbox' ? 'sandbox' : 'tycoon',
      cash: Math.max(0, parsed.cash),
      reputation: Math.max(1, Math.min(5, parsed.reputation)),
      careerXp: typeof parsed.careerXp === 'number' ? parsed.careerXp : 0,
      storeTier: clampStoreTier(parsed.storeTier ?? 1),
      caliberTier: calTier,
      rigTier: clampFiveTier(parsed.rigTier ?? 1),
      aRankWins: typeof parsed.aRankWins === 'number' ? parsed.aRankWins : 0,
      totalSalesCount: parsed.totalSalesCount ?? 0,
      showsCompleted: parsed.showsCompleted ?? 0,
      inventory: inv,
      markupMultiplier: Math.max(0.75, Math.min(2.2, parsed.markupMultiplier ?? 1.15)),
      activeVenueId: validVenue,
      unlockedVenues:
        Array.isArray(parsed.unlockedVenues) && parsed.unlockedVenues.length > 0
          ? parsed.unlockedVenues
          : ['manila_bay'],
      customBargesByVenue: parsed.customBargesByVenue ?? {},
      weatherPreset: parsed.weatherPreset ?? 'clear',
      nightDepth: typeof parsed.nightDepth === 'number' ? parsed.nightDepth : 0.72,
      windStrength: typeof parsed.windStrength === 'number' ? parsed.windStrength : 0.25,
      hiredStaffRoles: Array.isArray(parsed.hiredStaffRoles) ? parsed.hiredStaffRoles : [],
      staffLevels: parsed.staffLevels ?? {},
      staffAutoPilot: parsed.staffAutoPilot ?? {},
      shopUpgrades: Array.isArray(parsed.shopUpgrades) ? parsed.shopUpgrades : [],
      pyroSyncOffsetMs: typeof parsed.pyroSyncOffsetMs === 'number' ? parsed.pyroSyncOffsetMs : 0,
      realisticSfxDelay: typeof parsed.realisticSfxDelay === 'boolean' ? parsed.realisticSfxDelay : true,
      unlockPoints: typeof parsed.unlockPoints === 'number' ? parsed.unlockPoints : 0,
      completedTournamentIds: Array.isArray(parsed.completedTournamentIds) ? parsed.completedTournamentIds : [],
      customShells: Array.isArray(parsed.customShells) ? parsed.customShells : [],
      trophies: Array.isArray(parsed.trophies) ? parsed.trophies : [],
      displayTableSlots:
        Array.isArray(parsed.displayTableSlots) && parsed.displayTableSlots.length === DISPLAY_SLOT_COUNT
          ? parsed.displayTableSlots
          : createInitialDisplaySlots(inv),
      itemPriceOverrides: parsed.itemPriceOverrides ?? {},
      partyCombos: Array.isArray(parsed.partyCombos) ? parsed.partyCombos : [],
      regularCustomers: parsed.regularCustomers ?? createInitialRegulars(),
      pendingShipments: Array.isArray(parsed.pendingShipments) ? parsed.pendingShipments : [],
      flashDeals:
        Array.isArray(parsed.flashDeals) && parsed.flashDeals.length > 0
          ? parsed.flashDeals
          : generateDailyFlashDeals(calTier, calDay.dayNumber),
      calendarDay: calDay,
      dailyLedger: migratedLedger,
      graphicsQuality: clampGraphicsQuality(parsed.graphicsQuality),
      shopOpen: typeof parsed.shopOpen === 'boolean' ? parsed.shopOpen : true,
      autoRestockThreshold:
        typeof parsed.autoRestockThreshold === 'number'
          ? Math.max(1, Math.min(20, Math.round(parsed.autoRestockThreshold)))
          : 4,
      droneLicenseUnlocked: Boolean(parsed.droneLicenseUnlocked),
      favoriteItemIds: Array.isArray(parsed.favoriteItemIds)
        ? parsed.favoriteItemIds
        : [
            'ph_sunburst_16',
            'ph_pilipinas_tricolor_text',
            'ph_parol_kaleidoscope',
            'drone_dove',
            'drone_pilipinas',
            'jp_kamuro',
            'sp_comet_slice',
          ],
      cues: Array.isArray(parsed.cues) ? parsed.cues : createInitialCues(VENUES[validVenue].barges),
      savedAt: parsed.savedAt ?? Date.now(),
    };
  } catch {
    // Corrupted JSON — clear bad key gracefully so fresh start never crashes
    safeStorageRemove(STORAGE_KEY);
    return null;
  }
}

function writeSnapshot(state: GameState): number {
  const savedAt = Date.now();
  const roles = Object.keys(state.staff) as StaffRole[];
  const hiredStaffRoles = roles.filter((r) => state.staff[r].hired);
  const staffLevels: Partial<Record<StaffRole, number>> = {};
  const staffAutoPilot: Partial<Record<StaffRole, boolean>> = {};
  for (const r of roles) {
    staffLevels[r] = state.staff[r].level;
    staffAutoPilot[r] = state.staff[r].autoPilotEnabled !== false;
  }
  const payload: PersistedSnapshot = {
    saveVersion: SAVE_VERSION,
    gameMode: state.gameMode,
    cash: state.cash,
    reputation: state.reputation,
    careerXp: state.careerXp,
    storeTier: state.storeTier,
    caliberTier: state.caliberTier,
    rigTier: state.rigTier,
    aRankWins: state.aRankWins,
    totalSalesCount: state.totalSalesCount,
    showsCompleted: state.showsCompleted,
    inventory: state.inventory,
    markupMultiplier: state.markupMultiplier,
    activeVenueId: state.activeVenueId,
    unlockedVenues: state.unlockedVenues,
    customBargesByVenue: state.customBargesByVenue,
    weatherPreset: state.weatherPreset,
    nightDepth: state.nightDepth,
    windStrength: state.windStrength,
    hiredStaffRoles,
    staffLevels,
    staffAutoPilot,
    shopUpgrades: state.shopUpgrades,
    pyroSyncOffsetMs: state.pyroSyncOffsetMs,
    realisticSfxDelay: state.realisticSfxDelay,
    unlockPoints: state.unlockPoints,
    completedTournamentIds: state.completedTournamentIds,
    customShells: state.customShells.slice(0, 24),
    trophies: state.trophies.slice(0, 30),
    displayTableSlots: state.displayTableSlots,
    itemPriceOverrides: state.itemPriceOverrides,
    partyCombos: state.partyCombos.slice(0, 12),
    regularCustomers: state.regularCustomers,
    pendingShipments: state.pendingShipments.slice(0, 12),
    flashDeals: state.flashDeals,
    calendarDay: state.calendarDay,
    dailyLedger: {
      ...state.dailyLedger,
      entries: state.dailyLedger.entries.slice(0, 40),
    },
    graphicsQuality: state.graphicsQuality,
    shopOpen: state.shopOpen,
    autoRestockThreshold: state.autoRestockThreshold,
    droneLicenseUnlocked: state.droneLicenseUnlocked,
    favoriteItemIds: state.favoriteItemIds.slice(0, 120),
    cues: state.cues.slice(0, 650),
    savedAt,
  };
  safeStorageSet(STORAGE_KEY, JSON.stringify(payload));
  return savedAt;
}

const DEFAULT_PLAYBACK: ShowPlaybackState = {
  isPlaying: false,
  isPaused: false,
  isPyromusical: false,
  elapsed: 0,
  totalDuration: 0,
  cuesFired: 0,
  totalCues: 0,
  liveSpectacle: 0,
  speedMultiplier: 1,
  currentActName: '',
  presetName: null,
  acts: [],
};

const DEFAULT_PHOTO_SETTINGS: PhotoModeSettings = {
  exposure: 1.16,
  bloomIntensity: 0.85,
  shutterTrail: 1.0,
};

export function getVenueBarges(
  state: Pick<GameState, 'activeVenueId' | 'customBargesByVenue'> &
    Partial<Pick<GameState, 'gameMode' | 'rigTier'>>,
): BargeRack[] {
  const raw = state.customBargesByVenue[state.activeVenueId] ?? VENUES[state.activeVenueId].barges;
  const isSandbox = state.gameMode === 'sandbox';
  if (isSandbox || !state.rigTier) return raw;

  const maxBarges = getMaxBargesForRig(state.rigTier, false);
  const floating = raw.filter((b) => b.mountType === 'barge' || b.mountType === 'pier');
  const special = raw.filter((b) => b.mountType !== 'barge' && b.mountType !== 'pier');

  if (maxBarges <= 1) {
    // Tier 1 starter rig: single centered local pier tube rack
    const center = floating[Math.floor(floating.length / 2)] ?? floating[0];
    return [
      {
        id: center?.id ?? `${state.activeVenueId}_pier_1`,
        label: 'Local Pier Tube Rack',
        position: [0, 0.8, -56],
        angleOffset: 0,
        fanMode: 'straight',
        mountType: 'barge',
      },
    ];
  }

  const cappedFloating = floating.slice(0, maxBarges);
  // Unlock venue special bridge/tower mounts once player reaches Rig Tier 3+
  return state.rigTier >= 3 ? [...cappedFloating, ...special] : cappedFloating;
}

export function findActForTime(acts: ShowAct[], elapsed: number): string {
  for (let i = 0; i < acts.length; i++) {
    if (elapsed >= acts[i].startSec && elapsed <= acts[i].endSec) {
      return acts[i].name;
    }
  }
  return acts[acts.length - 1]?.name ?? 'Live Festival Show';
}

// Module-level timers & active restock plan (never leaks outside store tick)
let activeRestockPlan: RestockJobPlan | null = null;
let wageTimer = 0;
let rushSpawnTimer = 0;
let nightEventTimer = 0;

interface GameStore extends GameState {
  enterGameMode: (mode: GameMode) => void;
  toggleGameMode: () => void;
  setCameraMode: (mode: CameraMode) => void;
  setAutoDirector: (enabled: boolean) => void;
  setActiveCameraPreset: (preset: CameraPresetId | null) => void;
  setPhotoMode: (enabled: boolean) => void;
  setPhotoSettings: (partial: Partial<PhotoModeSettings>) => void;
  setActiveModal: (modal: ActiveModal) => void;
  toggleMuted: () => void;
  setMarkupMultiplier: (value: number) => void;
  setWeatherPreset: (preset: WeatherPreset) => void;
  setNightDepth: (val: number) => void;
  setWindStrength: (val: number) => void;
  setStatusMessage: (msg: string | null) => void;
  dismissShowReport: () => void;

  // Retail, Physical Storefront Counter, Display Table, Workbench, Wholesale & Calendar
  buyWholesale: (itemId: string, quantity: number) => boolean;
  orderWholesaleCrate: (itemId: string, quantity: number, speed: 'local' | 'bulk_import') => boolean;
  buyFlashDeal: (dealId: string, quantity: number) => boolean;
  fulfillCustomerOrder: (
    automatedByCashier?: boolean,
    overrideItemId?: string,
  ) => { ok: boolean; revenue: number; stars: number; message: string };
  attemptUpsellCustomer: (upsellItemId: string) => { ok: boolean; message: string };
  haggleCustomerOrder: (stance: 'accept_discount' | 'meet_middle' | 'hold_firm') => {
    ok: boolean;
    agreed: boolean;
    walked: boolean;
    message: string;
  };
  resolveSafetyInspection: () => { passed: boolean; deltaCash: number; message: string };
  skipCustomerOrder: () => void;
  setItemMarkupOverride: (itemId: string, multiplier: number) => void;
  assignDisplaySlot: (slotIndex: number, itemId: string | null) => void;
  autoFillDisplaySlots: () => void;
  craftPartyCombo: (name: string, itemIds: string[], retailPrice: number, accentHex: string) => PartyComboBox | null;
  craftWorkbenchShell: (recipe: Omit<CustomShellRecipe, 'id' | 'createdAt'>, batchQty?: number) => CustomShellRecipe | null;
  advanceBusinessDay: () => void;
  acceptVipContract: () => void;
  declineVipContract: () => void;
  hireStaff: (role: StaffRole) => boolean;
  upgradeStaff: (role: StaffRole) => boolean;
  fireStaff: (role: StaffRole) => void;
  toggleStaffAutoPilot: (role: StaffRole) => void;
  setUiRouteHint: (hint: Omit<UiRouteHint, 'nonce'> | null) => void;
  setAudioPlayback: (partial: Partial<AudioPlaybackSnapshot>) => void;
  buyShopUpgrade: (upgradeId: ShopUpgradeId) => boolean;
  upgradeStoreTier: () => boolean;
  unlockCaliberTier: () => boolean;
  upgradeRigTier: () => boolean;
  tickBusinessSimulation: (dt: number) => { autoSold: boolean; orderExpired: boolean };

  // Dynamic Barge & Rig Management (1 to 14+ barges)
  applyBargeFormation: (bargeCount: number, formation: BargeFormationPreset) => BargeRack[];
  addCustomBarge: () => void;
  removeCustomBarge: (bargeId: string) => void;
  updateBargePosition: (bargeId: string, x: number, z: number) => void;
  cycleBargeFanMode: (bargeId: string) => void;
  updateBargeAngle: (bargeId: string, angleOffset: number) => void;

  // Sequencer, Full-Length Presets & Pyromusical Auto-Sync
  addCue: (cue: Omit<ShowCue, 'id'>) => void;
  setCues: (cues: ShowCue[], preservePreset?: boolean) => void;
  removeCue: (cueId: string) => void;
  clearCues: () => void;
  toggleFavoriteItem: (itemId: string) => void;
  loadPresetFinale: () => void;
  loadFullShowPreset: (presetId: string, applyFormation?: boolean) => ShowCue[];
  setPyromusicalStyle: (style: PyromusicalStyle) => void;
  setPyroChoreoDensity: (density: ChoreoDensity) => void;
  setPyroSyncOffsetMs: (offsetMs: number) => void;
  setMusicVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
  setRealisticSfxDelay: (enabled: boolean) => void;
  setAnalyzedTrackAndCues: (track: AnalyzedTrack, cues: ShowCue[], acts: ShowAct[], seed?: number) => void;
  clearPyromusicalTrack: () => void;

  // Venues
  unlockVenue: (venueId: VenueId) => boolean;
  travelToVenue: (venueId: VenueId) => void;

  // Show Playback
  startShowPlayback: (
    totalDuration: number,
    totalCues: number,
    presetName: string | null,
    acts: ShowAct[],
    bypassInventoryCheck?: boolean,
    isPyromusical?: boolean,
  ) => boolean;
  updateShowPlayback: (partial: Partial<ShowPlaybackState>) => void;
  setShowPaused: (paused: boolean) => void;
  setShowSpeed: (speed: 1 | 2 | 4) => void;
  stopShowPlayback: () => void;
  completeShowPlayback: (cuesFiredList: ShowCue[], judgeScores?: ShowJudgeScores) => ShowReport;

  // Competition, Night Events, Rush Orders, Custom Shells, Live Deck, Snapshots & Sharing
  setLiveHype: (hype: number, comboLabel: string | null) => void;
  selectTournament: (tournamentId: string | null) => void;
  rotateNightEvent: () => void;
  fulfillRushOrder: () => boolean;
  dismissRushOrder: () => void;
  saveCustomShell: (recipe: Omit<CustomShellRecipe, 'id' | 'createdAt'>) => CustomShellRecipe;
  deleteCustomShell: (recipeId: string) => void;
  addFavoriteSnapshot: (snap: Omit<SavedMomentSnapshot, 'id' | 'timestamp'>) => void;
  deleteFavoriteSnapshot: (snapId: string) => void;
  setLiveDeckOpen: (open: boolean) => void;
  setArmedLivePadIdx: (idx: number) => void;
  importSharedShow: (payload: ShareableShowPayload) => void;

  // Production Quality, Supermarket Controls, Diagnostics & Crash Recovery
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setShopOpen: (open: boolean) => void;
  setAutoRestockThreshold: (threshold: number) => void;
  buyDroneLicense: () => boolean;
  setDiagnosticsOpen: (open: boolean) => void;
  setCleanCaptureMode: (enabled: boolean) => void;
  saveTimelineDraft: (titleOverride?: string) => void;
  restoreTimelineDraft: () => boolean;
  dismissTimelineDraft: () => void;
  importValidatedShow: (imported: ValidatedPyroImport, hasPairedAudio: boolean) => void;

  // Save/Load/Reset
  saveGame: (silent?: boolean) => void;
  loadGame: () => boolean;
  resetGame: () => void;
}

const initialSaved = typeof window !== 'undefined' ? readSavedSnapshot() : null;
const startInventory = initialSaved ? initialSaved.inventory : { ...INITIAL_INVENTORY };
const startRep = initialSaved ? initialSaved.reputation : 1.0;
const startVenue: VenueId = initialSaved ? initialSaved.activeVenueId : 'manila_bay';
const startCustomBarges = initialSaved ? initialSaved.customBargesByVenue : {};
const startStoreTier: StoreTier = initialSaved?.storeTier ?? 1;
const startCaliberTier: CaliberTier = initialSaved?.caliberTier ?? 1;
const startRigTier: RigTier = initialSaved?.rigTier ?? 1;
const startMode: GameMode = initialSaved ? initialSaved.gameMode : 'tycoon';
const initialBarges = getVenueBarges({
  activeVenueId: startVenue,
  customBargesByVenue: startCustomBarges,
  gameMode: startMode,
  rigTier: startRigTier,
});
const startUpgrades: ShopUpgradeId[] = initialSaved?.shopUpgrades ?? [];
const startStaff = createInitialStaff();
if (initialSaved?.hiredStaffRoles) {
  for (const r of initialSaved.hiredStaffRoles) {
    if (startStaff[r]) startStaff[r].hired = true;
  }
}
if (initialSaved?.staffLevels) {
  for (const [role, lv] of Object.entries(initialSaved.staffLevels)) {
    const r = role as StaffRole;
    if (startStaff[r] && typeof lv === 'number') {
      startStaff[r].level = Math.max(1, Math.min(startStaff[r].maxLevel, Math.round(lv)));
    }
  }
}
if (initialSaved?.staffAutoPilot) {
  for (const [role, enabled] of Object.entries(initialSaved.staffAutoPilot)) {
    const r = role as StaffRole;
    if (startStaff[r] && typeof enabled === 'boolean') {
      startStaff[r].autoPilotEnabled = enabled;
    }
  }
}
const startCustomShells: CustomShellRecipe[] = initialSaved?.customShells ?? [];
if (startCustomShells.length > 0) {
  syncCustomShellsToCatalog(startCustomShells);
}
const startDisplaySlots: (string | null)[] =
  initialSaved?.displayTableSlots ?? createInitialDisplaySlots(startInventory);
const startItemOverrides: Record<string, number> = initialSaved?.itemPriceOverrides ?? {};
const startPartyCombos: PartyComboBox[] = initialSaved?.partyCombos ?? [];
const startRegulars: Record<string, RegularCustomerProfile> =
  initialSaved?.regularCustomers ?? createInitialRegulars();
const startShipments: WholesaleShipment[] = initialSaved?.pendingShipments ?? [];
const startCalendarDay: BusinessDayState = initialSaved?.calendarDay ?? createInitialBusinessDay();
const startFlashDeals: FlashDeal[] =
  initialSaved?.flashDeals ?? generateDailyFlashDeals(startCaliberTier, startCalendarDay.dayNumber);
const startLedger: DailyLedgerSummary = initialSaved?.dailyLedger ?? createInitialLedger();

export const useGameStore = create<GameStore>((set, get) => ({
  gameMode: startMode,
  showStartOverlay: true,
  cash: initialSaved ? initialSaved.cash : 300,
  reputation: startRep,
  careerXp: initialSaved?.careerXp ?? 0,
  storeTier: startStoreTier,
  caliberTier: startCaliberTier,
  rigTier: startRigTier,
  aRankWins: initialSaved?.aRankWins ?? 0,
  totalSalesCount: initialSaved ? initialSaved.totalSalesCount : 0,
  showsCompleted: initialSaved ? initialSaved.showsCompleted : 0,
  inventory: startInventory,
  markupMultiplier: initialSaved ? initialSaved.markupMultiplier : 1.15,
  activeVenueId: startVenue,
  unlockedVenues: initialSaved ? initialSaved.unlockedVenues : ['manila_bay'],
  customBargesByVenue: startCustomBarges,
  weatherPreset: initialSaved ? initialSaved.weatherPreset : 'clear',
  nightDepth: initialSaved ? initialSaved.nightDepth : 0.72,
  windStrength: initialSaved ? initialSaved.windStrength : 0.25,
  activeOrder: createCustomerOrder(
    startRep,
    startInventory,
    startUpgrades,
    false,
    startStoreTier,
    startCaliberTier,
    startStaff.cashier.hired ? startStaff.cashier.level : 0,
    {
      calendarDay: startCalendarDay,
      regularCustomers: startRegulars,
      partyCombos: startPartyCombos,
      displayTableSlots: startDisplaySlots,
      markupMultiplier: initialSaved ? initialSaved.markupMultiplier : 1.15,
      itemPriceOverrides: startItemOverrides,
      allowInspector: false,
      isSandbox: startMode === 'sandbox',
    },
  ),
  lastSaleFeedback: null,
  staff: startStaff,
  shopUpgrades: startUpgrades,
  activeVipContract: null,
  cues: initialSaved ? initialSaved.cues : createInitialCues(initialBarges),
  activePresetId: null,
  activeActs: [],
  analyzedTrack: null,
  pyromusicalStyle: 'balanced',
  pyroChoreoDensity: 'standard',
  pyroSyncOffsetMs: Math.max(-250, Math.min(250, initialSaved?.pyroSyncOffsetMs ?? 0)),
  lastChoreoSeed: null,
  lastChoreoCueCount: 0,
  musicVolume: 0.85,
  sfxVolume: 0.82,
  realisticSfxDelay: initialSaved?.realisticSfxDelay ?? true,
  cameraMode: 'walk',
  autoDirector: false,
  activeCameraPreset: null,
  photoMode: false,
  photoSettings: { ...DEFAULT_PHOTO_SETTINGS },
  activeModal: 'none',
  muted: false,
  showPlayback: { ...DEFAULT_PLAYBACK },
  lastShowReport: null,
  statusMessage: null,
  lastSavedAt: initialSaved ? initialSaved.savedAt : null,
  crowdHype: 42,
  hypeComboLabel: null,
  unlockPoints: initialSaved?.unlockPoints ?? 0,
  activeTournamentId: WORLD_TOURNAMENTS[0]?.id ?? null,
  completedTournamentIds: initialSaved?.completedTournamentIds ?? [],
  nightEvent: NIGHT_EVENTS[0],
  activeRushOrder: null,
  customShells: startCustomShells,
  trophies: initialSaved?.trophies ?? [],
  favoriteSnapshots: [],
  favoriteItemIds: initialSaved?.favoriteItemIds ?? [
    'ph_sunburst_16',
    'ph_pilipinas_tricolor_text',
    'ph_parol_kaleidoscope',
    'drone_dove',
    'drone_pilipinas',
    'jp_kamuro',
    'sp_comet_slice',
  ],
  liveDeckOpen: false,
  armedLivePadIdx: 0,
  displayTableSlots: startDisplaySlots,
  itemPriceOverrides: startItemOverrides,
  partyCombos: startPartyCombos,
  regularCustomers: startRegulars,
  pendingShipments: startShipments,
  flashDeals: startFlashDeals,
  calendarDay: startCalendarDay,
  dailyLedger: startLedger,
  lastCounterActionFeedback: null,
  shopSim: createInitialShopSim(true),
  uiRouteHint: null,
  audioPlayback: {
    isPlaying: false,
    currentTime: 0,
    trackName: null,
    duration: 0,
  },
  graphicsQuality: initialSaved?.graphicsQuality ?? 'high',
  shopOpen: initialSaved?.shopOpen ?? true,
  autoRestockThreshold: initialSaved?.autoRestockThreshold ?? 4,
  droneLicenseUnlocked: initialSaved?.droneLicenseUnlocked ?? false,
  diagnosticsOpen: false,
  cleanCaptureMode: false,
  recoverableDraft: typeof window !== 'undefined' ? readRecoverableTimelineDraft() : null,

  enterGameMode: (mode) => {
    set({
      gameMode: mode,
      showStartOverlay: false,
      statusMessage:
        mode === 'sandbox'
          ? 'Sandbox Mode active — unlimited budget, all 1,000+ shells, all 5 cities, Tier 5 HQ & 14 barges unlocked.'
          : 'Tycoon Career active — grow from a $300 Sidewalk Stall into a Grand Pyromusical Maestro!',
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  toggleGameMode: () => {
    const next: GameMode = get().gameMode === 'sandbox' ? 'tycoon' : 'sandbox';
    set({
      gameMode: next,
      statusMessage:
        next === 'sandbox'
          ? 'Switched to Sandbox Mode — unlimited budget, all venues & full 1,000+ shell access.'
          : 'Switched to Tycoon Career Mode.',
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  setCameraMode: (mode) => set({ cameraMode: mode, activeCameraPreset: null }),
  setAutoDirector: (enabled) => set({ autoDirector: enabled, activeCameraPreset: null }),
  setActiveCameraPreset: (preset) => set({ activeCameraPreset: preset, autoDirector: false }),
  setPhotoMode: (enabled) => set({ photoMode: enabled }),
  setPhotoSettings: (partial) =>
    set((s) => ({
      photoSettings: { ...s.photoSettings, ...partial },
    })),
  setActiveModal: (modal) => set({ activeModal: modal }),
  toggleMuted: () => set((s) => ({ muted: !s.muted })),

  setMarkupMultiplier: (value) => {
    const clamped = Math.round(Math.max(0.85, Math.min(1.6, value)) * 100) / 100;
    set({ markupMultiplier: clamped });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  setWeatherPreset: (weatherPreset) => {
    const wind = weatherPreset === 'light_wind' ? 0.68 : weatherPreset === 'humid_haze' ? 0.16 : 0.28;
    set({ weatherPreset, windStrength: wind });
  },
  setNightDepth: (val) => set({ nightDepth: Math.max(0, Math.min(1, val)) }),
  setWindStrength: (val) => set({ windStrength: Math.max(0, Math.min(1, val)) }),

  setStatusMessage: (msg) => set({ statusMessage: msg }),
  dismissShowReport: () => set({ lastShowReport: null }),

  buyWholesale: (itemId, quantity) => {
    return get().orderWholesaleCrate(itemId, quantity, 'local');
  },

  orderWholesaleCrate: (itemId, quantity, speed) => {
    const item = FIREWORK_BY_ID[itemId];
    if (!item || quantity <= 0) return false;
    const state = get();
    const isSandbox = state.gameMode === 'sandbox';

    if (!isItemUnlockedForCaliberTier(item.caliberInches, state.caliberTier, isSandbox)) {
      const reqTier = getRequiredCaliberTier(item.caliberInches);
      const spec = getCaliberTierSpec(reqTier);
      set({
        statusMessage: `Locked — unlock ${spec.name} (${spec.rangeLabel}) in Store Ops → Licenses first.`,
      });
      return false;
    }

    const discount = speed === 'bulk_import' ? 0.8 : 1.0;
    const unitCost = Math.max(2, Math.round(item.wholesaleCost * discount));
    const totalCost = isSandbox ? 0 : unitCost * quantity;

    if (!isSandbox && state.cash < totalCost) {
      set({ statusMessage: `Insufficient funds — need $${totalCost.toLocaleString()}.` });
      return false;
    }

    const nextLedger =
      totalCost > 0
        ? appendLedger(state.dailyLedger, {
            dayNumber: state.calendarDay.dayNumber,
            kind: 'wholesale',
            label: `${speed === 'bulk_import' ? 'Import Crate' : 'Local Courier'}: ${quantity}× ${item.name}`,
            amount: -totalCost,
            itemId,
            quantity,
          })
        : state.dailyLedger;

    if (speed === 'bulk_import' && !isSandbox) {
      const transitSec = 32 + Math.min(28, quantity * 2);
      const shipment: WholesaleShipment = {
        id: generateId('ship'),
        itemId,
        itemName: item.name,
        quantity,
        supplierName: item.origin === 'Japan' ? 'Osaka Hanabi Freight' : item.origin === 'China' ? 'Liuyang Port Cargo' : 'Harbor Bulk Depot',
        speed: 'bulk_import',
        totalCost,
        remainingSec: transitSec,
        totalSec: transitSec,
        createdAt: Date.now(),
      };
      set({
        cash: state.cash - totalCost,
        pendingShipments: [shipment, ...state.pendingShipments].slice(0, 10),
        dailyLedger: nextLedger,
        statusMessage: `Ordered ${quantity}× ${item.name} (-20% Import Freight: $${totalCost.toLocaleString()} · arrives in ${transitSec}s).`,
      });
      const savedAt = writeSnapshot(get());
      set({ lastSavedAt: savedAt });
      return true;
    }

    const nextInventory: InventoryMap = {
      ...state.inventory,
      [itemId]: (state.inventory[itemId] ?? 0) + quantity,
    };
    // Auto-place onto an empty display table slot if not already showcased
    const nextSlots = [...state.displayTableSlots];
    if (!nextSlots.includes(itemId)) {
      const emptyIdx = nextSlots.findIndex((s) => s === null);
      if (emptyIdx >= 0) nextSlots[emptyIdx] = itemId;
    }
    set({
      cash: state.cash - totalCost,
      inventory: nextInventory,
      displayTableSlots: nextSlots,
      dailyLedger: nextLedger,
      statusMessage: isSandbox
        ? `Added ${quantity}× ${item.name} (Sandbox Free).`
        : `Stocked ${quantity}× ${item.name} (-$${totalCost.toLocaleString()}).`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  buyFlashDeal: (dealId, quantity) => {
    const state = get();
    const deal = state.flashDeals.find((d) => d.id === dealId);
    if (!deal || deal.stockRemaining <= 0) return false;
    const item = FIREWORK_BY_ID[deal.itemId];
    if (!item) return false;
    const qty = Math.max(1, Math.min(deal.stockRemaining, quantity));
    const isSandbox = state.gameMode === 'sandbox';
    const totalCost = isSandbox ? 0 : deal.dealUnitCost * qty;
    if (!isSandbox && state.cash < totalCost) {
      set({ statusMessage: `Need $${totalCost.toLocaleString()} for this Flash Deal.` });
      return false;
    }
    const nextInventory: InventoryMap = {
      ...state.inventory,
      [item.id]: (state.inventory[item.id] ?? 0) + qty,
    };
    const nextSlots = [...state.displayTableSlots];
    if (!nextSlots.includes(item.id)) {
      const emptyIdx = nextSlots.findIndex((s) => s === null);
      if (emptyIdx >= 0) nextSlots[emptyIdx] = item.id;
    }
    const nextDeals = state.flashDeals.map((d) =>
      d.id === dealId ? { ...d, stockRemaining: Math.max(0, d.stockRemaining - qty) } : d,
    );
    const nextLedger =
      totalCost > 0
        ? appendLedger(state.dailyLedger, {
            dayNumber: state.calendarDay.dayNumber,
            kind: 'wholesale',
            label: `Flash Deal (-${deal.discountPct}%): ${qty}× ${item.name}`,
            amount: -totalCost,
            itemId: item.id,
            quantity: qty,
          })
        : state.dailyLedger;
    set({
      cash: state.cash - totalCost,
      inventory: nextInventory,
      displayTableSlots: nextSlots,
      flashDeals: nextDeals,
      dailyLedger: nextLedger,
      statusMessage: `Flash Deal claimed: ${qty}× ${item.name} (-${deal.discountPct}% · $${totalCost.toLocaleString()})!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  fulfillCustomerOrder: (automatedByCashier = false, overrideItemId) => {
    const state = get();
    const order = state.activeOrder;
    if (!order) return { ok: false, revenue: 0, stars: 0, message: 'No customer at the counter.' };
    if (order.archetype === 'safety_inspector') {
      return { ok: false, revenue: 0, stars: 0, message: 'Complete the Safety Inspection instead of ringing up.' };
    }

    const targetItemId = overrideItemId ?? order.requestedItemId;
    const product = resolveDisplayProduct(targetItemId, state.inventory, state.partyCombos);
    if (!product) return { ok: false, revenue: 0, stars: 0, message: 'Unknown display item.' };

    const isSandbox = state.gameMode === 'sandbox';
    const qtyNeeded = overrideItemId && overrideItemId !== order.requestedItemId ? 1 : order.quantity;
    if (!isSandbox && product.stock < qtyNeeded) {
      const msg = `Need ${qtyNeeded}× ${product.name} in stock (have ${product.stock}). Click an empty table slot or Wholesale to restock.`;
      if (!automatedByCashier) {
        set({
          statusMessage: msg,
          lastCounterActionFeedback: { text: msg, tone: 'warn', timestamp: Date.now() },
        });
      }
      return { ok: false, revenue: 0, stars: 0, message: msg };
    }

    const standardUnitPrice = computeUnitRetailPrice(
      product.baseRetailPrice,
      product.id,
      state.markupMultiplier,
      state.itemPriceOverrides,
      state.storeTier,
    );

    const agreedTotal =
      !overrideItemId && typeof order.haggleAcceptedTotal === 'number'
        ? order.haggleAcceptedTotal
        : standardUnitPrice * qtyNeeded;
    const effectiveUnit = Math.round(agreedTotal / Math.max(1, qtyNeeded));

    const maxAllowedUnit =
      overrideItemId && overrideItemId !== order.requestedItemId
        ? Math.round(product.baseRetailPrice * 1.38)
        : order.maxUnitBudget;

    if (!isSandbox && typeof order.haggleAcceptedTotal !== 'number' && effectiveUnit > maxAllowedUnit) {
      const msg = `${order.customerName} hesitated — $${effectiveUnit}/ea exceeds their $${maxAllowedUnit} budget. Lower item price or Haggle!`;
      if (!automatedByCashier) {
        set({
          statusMessage: msg,
          lastCounterActionFeedback: { text: msg, tone: 'warn', timestamp: Date.now() },
        });
      }
      return { ok: false, revenue: 0, stars: 0, message: msg };
    }

    const revenue = agreedTotal;
    const patienceRatio = Math.max(0, Math.min(1, order.patienceRemaining / Math.max(1, order.patienceSeconds)));
    const priceRatio = effectiveUnit / Math.max(1, maxAllowedUnit);
    const stars = Math.max(
      2,
      Math.min(
        5,
        Math.round(
          5 -
            (priceRatio > 0.94 ? 1 : 0) -
            (patienceRatio < 0.35 ? 1 : 0) -
            (order.mood === 'impatient' ? 1 : 0),
        ),
      ),
    );

    const featureWallBonus = state.shopUpgrades.includes('feature_wall') ? 0.02 : 0;
    const trophyShelfBonus = state.shopUpgrades.includes('trophy_shelf') ? 0.02 : 0;
    const baseRepGain = stars >= 5 ? 0.05 : stars === 4 ? 0.03 : stars === 3 ? 0.02 : 0.01;
    const repGain = baseRepGain + featureWallBonus + trophyShelfBonus;
    const xpGain = 8 + stars * 3 + (product.isCombo ? 6 : 0);

    let nextInventory = state.inventory;
    let nextCombos = state.partyCombos;
    if (!isSandbox) {
      if (product.isCombo) {
        nextCombos = state.partyCombos.map((c) =>
          c.id === product.id ? { ...c, stock: Math.max(0, c.stock - qtyNeeded) } : c,
        );
      } else {
        nextInventory = {
          ...state.inventory,
          [product.id]: Math.max(0, (state.inventory[product.id] ?? 0) - qtyNeeded),
        };
      }
    }

    // Update Regular Customer loyalty progression
    let nextRegulars = state.regularCustomers;
    if (order.regularId && state.regularCustomers[order.regularId]) {
      const reg = state.regularCustomers[order.regularId];
      const nextVisits = reg.visits + 1;
      const nextLoyalty = Math.min(5, 1 + Math.floor(nextVisits / 2));
      nextRegulars = {
        ...state.regularCustomers,
        [order.regularId]: {
          ...reg,
          visits: nextVisits,
          loyaltyLevel: nextLoyalty,
          lastBoughtName: product.name,
        },
      };
    }

    const nextRep = Math.min(5.0, Math.round((state.reputation + repGain) * 100) / 100);
    const nextLedger = appendLedger(
      state.dailyLedger,
      {
        dayNumber: state.calendarDay.dayNumber,
        kind: 'sale',
        label: `${order.customerName} · ${qtyNeeded}× ${product.name}`,
        amount: revenue,
        itemId: product.id,
        quantity: qtyNeeded,
      },
      { itemId: product.id, name: product.name, units: qtyNeeded, revenue },
    );

    const feedbackMsg = automatedByCashier
      ? `Cashier ${state.staff.cashier.name.split(' ')[0]} served ${order.customerName} (+$${revenue.toLocaleString()} · ${'★'.repeat(stars)}).`
      : `Sold ${qtyNeeded}× ${product.name} to ${order.customerName} (+$${revenue.toLocaleString()} · ${'★'.repeat(stars)}).`;

    const nextQueueCount = Math.max(0, state.shopSim.queueWaitingCount - 1);
    const nextShopSim: ShopSimSnapshot = {
      ...state.shopSim,
      customerState: 'CHECKING_OUT',
      customerStateElapsed: 0,
      customerStateDuration: CUSTOMER_STATE_DURATIONS.CHECKING_OUT,
      customerStateProgress: 0,
      queueWaitingCount: nextQueueCount,
      purchasedBagVisible: true,
      outOfStockMessage: null,
      cashierProgress: 0,
      cashierActive: false,
    };

    set({
      cash: isSandbox ? state.cash : state.cash + revenue,
      reputation: nextRep,
      careerXp: state.careerXp + xpGain,
      totalSalesCount: state.totalSalesCount + 1,
      inventory: nextInventory,
      partyCombos: nextCombos,
      regularCustomers: nextRegulars,
      dailyLedger: nextLedger,
      activeOrder: null,
      shopSim: nextShopSim,
      lastSaleFeedback: {
        customerName: order.customerName,
        stars,
        revenue,
        timestamp: Date.now(),
      },
      lastCounterActionFeedback: { text: feedbackMsg, tone: 'success', timestamp: Date.now() },
      statusMessage: feedbackMsg,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return { ok: true, revenue, stars, message: feedbackMsg };
  },

  attemptUpsellCustomer: (upsellItemId) => {
    const state = get();
    const order = state.activeOrder;
    if (!order || order.archetype === 'safety_inspector') {
      return { ok: false, message: 'No buyer to upsell.' };
    }
    if (order.upsellAttempted) {
      return { ok: false, message: `${order.customerName} already considered your recommendation.` };
    }
    const candidate = resolveDisplayProduct(upsellItemId, state.inventory, state.partyCombos);
    if (!candidate || (state.gameMode !== 'sandbox' && candidate.stock <= 0)) {
      return { ok: false, message: 'That item is out of stock.' };
    }

    const trophyBonus = state.shopUpgrades.includes('trophy_shelf') ? 0.14 : 0;
    const lightingBonus = state.shopUpgrades.includes('shelf_lighting') ? 0.08 : 0;
    const repFactor = Math.min(0.28, (state.reputation - 1) * 0.07);
    const fairPriceFactor = state.markupMultiplier <= 1.2 ? 0.12 : state.markupMultiplier > 1.38 ? -0.15 : 0;
    const archetypeFactor =
      order.archetype === 'vip_planner' || order.archetype === 'fiesta_buyer'
        ? 0.14
        : order.archetype === 'bargain_hunter'
          ? -0.14
          : 0.04;
    const chance = Math.max(0.22, Math.min(0.92, 0.46 + repFactor + trophyBonus + lightingBonus + fairPriceFactor + archetypeFactor));
    const accepted = Math.random() < chance;

    if (accepted) {
      const unitPrice = computeUnitRetailPrice(
        candidate.baseRetailPrice,
        candidate.id,
        state.markupMultiplier,
        state.itemPriceOverrides,
        state.storeTier,
      );
      const nextQty = Math.min(order.quantity, Math.max(1, state.gameMode === 'sandbox' ? order.quantity : candidate.stock));
      const msg = `${order.customerName} loved your pitch and upgraded to ${nextQty}× ${candidate.name}!`;
      set({
        activeOrder: {
          ...order,
          requestedItemId: candidate.id,
          quantity: nextQty,
          maxUnitBudget: Math.max(order.maxUnitBudget, Math.round(unitPrice * 1.12)),
          haggleOfferTotal: undefined,
          haggleAcceptedTotal: undefined,
          upsellAttempted: true,
          mood: 'happy',
          note: `"Ooh, ${candidate.name} looks incredible — let's ring that up instead!"`,
        },
        lastCounterActionFeedback: { text: msg, tone: 'success', timestamp: Date.now() },
        statusMessage: msg,
      });
      return { ok: true, message: msg };
    }

    const nextMood: CustomerMood = order.mood === 'happy' ? 'neutral' : 'impatient';
    const msg = `${order.customerName} politely declined the upsell and prefers their original pick.`;
    set({
      activeOrder: {
        ...order,
        upsellAttempted: true,
        mood: nextMood,
        patienceRemaining: Math.max(8, order.patienceRemaining - 10),
        note: `"Nice showcase, but I'll stick with what I asked for."`,
      },
      lastCounterActionFeedback: { text: msg, tone: 'info', timestamp: Date.now() },
      statusMessage: msg,
    });
    return { ok: false, message: msg };
  },

  haggleCustomerOrder: (stance) => {
    const state = get();
    const order = state.activeOrder;
    if (!order || order.archetype === 'safety_inspector') {
      return { ok: false, agreed: false, walked: false, message: 'No negotiation active.' };
    }
    const product = resolveDisplayProduct(order.requestedItemId, state.inventory, state.partyCombos);
    if (!product) {
      return { ok: false, agreed: false, walked: false, message: 'Item unavailable.' };
    }

    const askingUnit = computeUnitRetailPrice(
      product.baseRetailPrice,
      product.id,
      state.markupMultiplier,
      state.itemPriceOverrides,
      state.storeTier,
    );
    const askingTotal = askingUnit * order.quantity;
    const buyerOffer = order.haggleOfferTotal ?? Math.round(askingTotal * 0.82);

    if (stance === 'accept_discount') {
      const msg = `Agreed to ${order.customerName}'s offer of $${buyerOffer.toLocaleString()}! Ring it up now.`;
      set({
        activeOrder: {
          ...order,
          haggleAcceptedTotal: buyerOffer,
          haggleRoundsLeft: 0,
          mood: 'happy',
          note: `"Deal! $${buyerOffer.toLocaleString()} is fair — wrap it up!"`,
        },
        lastCounterActionFeedback: { text: msg, tone: 'success', timestamp: Date.now() },
        statusMessage: msg,
      });
      return { ok: true, agreed: true, walked: false, message: msg };
    }

    if (stance === 'meet_middle') {
      const midPrice = Math.round((askingTotal + buyerOffer) * 0.52);
      const acceptChance = Math.min(0.9, 0.62 + (state.reputation - 1) * 0.08 + (order.mood === 'happy' ? 0.1 : 0));
      if (Math.random() < acceptChance) {
        const msg = `${order.customerName} shook hands on $${midPrice.toLocaleString()}!`;
        set({
          activeOrder: {
            ...order,
            haggleAcceptedTotal: midPrice,
            haggleRoundsLeft: 0,
            mood: 'happy',
            note: `"Alright, $${midPrice.toLocaleString()} works for me. Ring it up!"`,
          },
          lastCounterActionFeedback: { text: msg, tone: 'success', timestamp: Date.now() },
          statusMessage: msg,
        });
        return { ok: true, agreed: true, walked: false, message: msg };
      }
      const nextOffer = Math.round((buyerOffer + midPrice) * 0.5);
      const roundsLeft = Math.max(0, (order.haggleRoundsLeft ?? 1) - 1);
      const msg = `${order.customerName} countered with $${nextOffer.toLocaleString()} (${roundsLeft} round left).`;
      set({
        activeOrder: {
          ...order,
          haggleOfferTotal: nextOffer,
          haggleRoundsLeft: roundsLeft,
          mood: roundsLeft === 0 ? 'impatient' : 'neutral',
          note: `"Hmm, meet me at $${nextOffer.toLocaleString()} and we have a deal."`,
        },
        lastCounterActionFeedback: { text: msg, tone: 'info', timestamp: Date.now() },
        statusMessage: msg,
      });
      return { ok: true, agreed: false, walked: false, message: msg };
    }

    // Hold firm at full asking price
    const firmChance = Math.min(
      0.78,
      0.34 + (state.reputation - 1) * 0.09 + (order.mood === 'happy' ? 0.12 : order.mood === 'impatient' ? -0.2 : 0),
    );
    if (Math.random() < firmChance) {
      const msg = `${order.customerName} respected your firm price of $${askingTotal.toLocaleString()}!`;
      set({
        activeOrder: {
          ...order,
          haggleAcceptedTotal: askingTotal,
          haggleRoundsLeft: 0,
          mood: 'neutral',
          note: `"Fair enough, quality pyro isn't cheap. I'll pay $${askingTotal.toLocaleString()}."`,
        },
        lastCounterActionFeedback: { text: msg, tone: 'success', timestamp: Date.now() },
        statusMessage: msg,
      });
      return { ok: true, agreed: true, walked: false, message: msg };
    }

    // Walked away -> transition shopper smoothly to LEAVING
    const msg = `${order.customerName} passed on the firm price and walked out. Next shopper approaching!`;
    set({
      activeOrder: null,
      shopSim: {
        ...state.shopSim,
        customerState: 'LEAVING',
        customerStateElapsed: 0,
        customerStateDuration: CUSTOMER_STATE_DURATIONS.LEAVING,
        customerStateProgress: 0,
        queueWaitingCount: Math.max(0, state.shopSim.queueWaitingCount - 1),
        purchasedBagVisible: false,
        outOfStockMessage: null,
        cashierProgress: 0,
        cashierActive: false,
      },
      lastCounterActionFeedback: { text: msg, tone: 'warn', timestamp: Date.now() },
      statusMessage: msg,
    });
    return { ok: false, agreed: false, walked: true, message: msg };
  },

  resolveSafetyInspection: () => {
    const state = get();
    const order = state.activeOrder;
    if (!order || order.archetype !== 'safety_inspector') {
      return { passed: false, deltaCash: 0, message: 'No safety inspector waiting.' };
    }
    const isSandbox = state.gameMode === 'sandbox';
    const hasExtinguisher = isSandbox || state.shopUpgrades.includes('fire_extinguisher');
    const stockedSlots = state.displayTableSlots.filter((id) => {
      const p = resolveDisplayProduct(id, state.inventory, state.partyCombos);
      return Boolean(p && (isSandbox || p.stock > 0));
    }).length;
    const passed = hasExtinguisher && stockedSlots >= 2;
    const deltaCash = isSandbox ? 0 : passed ? 120 + state.storeTier * 40 : -Math.min(state.cash, 75 + state.storeTier * 25);
    const repDelta = passed ? 0.12 : -0.05;
    const nextRep = Math.max(1.0, Math.min(5.0, Math.round((state.reputation + repDelta) * 100) / 100));

    const msg = passed
      ? `Safety Inspection PASSED! Fire extinguishers & counter storage verified (+$${deltaCash} safety grant, +0.12★).`
      : `Safety Citation: ${!hasExtinguisher ? 'Install Safety Fire Extinguishers ($140 in Store Ops)' : 'Keep at least 2 display slots stocked'} (-$${Math.abs(deltaCash)} fine).`;

    const nextLedger =
      deltaCash !== 0
        ? appendLedger(state.dailyLedger, {
            dayNumber: state.calendarDay.dayNumber,
            kind: 'inspection',
            label: passed ? `Safety Inspection Grant (${order.customerName})` : `Safety Citation Fine (${order.customerName})`,
            amount: deltaCash,
          })
        : state.dailyLedger;

    set({
      cash: Math.max(0, state.cash + deltaCash),
      reputation: nextRep,
      careerXp: state.careerXp + (passed ? 35 : 5),
      dailyLedger: nextLedger,
      activeOrder: null,
      shopSim: {
        ...state.shopSim,
        customerState: 'LEAVING',
        customerStateElapsed: 0,
        customerStateDuration: CUSTOMER_STATE_DURATIONS.LEAVING,
        customerStateProgress: 0,
        queueWaitingCount: Math.max(0, state.shopSim.queueWaitingCount - 1),
        purchasedBagVisible: false,
        outOfStockMessage: null,
        cashierProgress: 0,
        cashierActive: false,
      },
      lastCounterActionFeedback: { text: msg, tone: passed ? 'success' : 'warn', timestamp: Date.now() },
      statusMessage: msg,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return { passed, deltaCash, message: msg };
  },

  skipCustomerOrder: () => {
    const state = get();
    set({
      activeOrder: null,
      shopSim: {
        ...state.shopSim,
        customerState: 'LEAVING',
        customerStateElapsed: 0,
        customerStateDuration: CUSTOMER_STATE_DURATIONS.LEAVING,
        customerStateProgress: 0,
        queueWaitingCount: Math.max(0, state.shopSim.queueWaitingCount - 1),
        purchasedBagVisible: false,
        outOfStockMessage: null,
        cashierProgress: 0,
        cashierActive: false,
      },
      lastCounterActionFeedback: { text: 'Politely excused guest — next shopper stepping up.', tone: 'info', timestamp: Date.now() },
      statusMessage: 'Next shopper approaching the counter.',
    });
  },

  setItemMarkupOverride: (itemId, multiplier) => {
    const clamped = Math.round(Math.max(0.8, Math.min(1.65, multiplier)) * 100) / 100;
    set((s) => ({
      itemPriceOverrides: { ...s.itemPriceOverrides, [itemId]: clamped },
    }));
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  assignDisplaySlot: (slotIndex, itemId) => {
    if (slotIndex < 0 || slotIndex >= DISPLAY_SLOT_COUNT) return;
    set((s) => {
      const next = [...s.displayTableSlots];
      next[slotIndex] = itemId;
      return { displayTableSlots: next };
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  autoFillDisplaySlots: () => {
    const state = get();
    const next: (string | null)[] = [...state.displayTableSlots];
    const used = new Set(next.filter((x): x is string => Boolean(x)));
    const candidates: string[] = [
      ...state.partyCombos.filter((c) => c.stock > 0).map((c) => c.id),
      ...Object.entries(state.inventory)
        .filter(([id, qty]) => qty > 0 && Boolean(FIREWORK_BY_ID[id]))
        .map(([id]) => id),
    ];
    for (let i = 0; i < DISPLAY_SLOT_COUNT; i++) {
      const current = next[i];
      const curProd = resolveDisplayProduct(current, state.inventory, state.partyCombos);
      if (!curProd || (state.gameMode !== 'sandbox' && curProd.stock <= 0)) {
        const pick = candidates.find((id) => !used.has(id));
        if (pick) {
          next[i] = pick;
          used.add(pick);
        }
      }
    }
    set({
      displayTableSlots: next,
      statusMessage: 'Restocked physical display table slots with available inventory.',
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  craftPartyCombo: (name, itemIds, retailPrice, accentHex) => {
    const state = get();
    const cleanIds = itemIds.filter((id) => Boolean(FIREWORK_BY_ID[id])).slice(0, 4);
    if (cleanIds.length < 2) {
      set({ statusMessage: 'Select at least 2 fireworks to bundle into a Party Combo Box.' });
      return null;
    }
    const isSandbox = state.gameMode === 'sandbox';
    const nextInv = { ...state.inventory };
    let craftCost = 0;

    // Pull from inventory if owned, otherwise pay discounted back-room component cost (75% wholesale)
    for (const id of cleanIds) {
      const fw = FIREWORK_BY_ID[id];
      if (!fw) continue;
      if (!isSandbox && (nextInv[id] ?? 0) > 0) {
        nextInv[id] = Math.max(0, (nextInv[id] ?? 0) - 1);
      } else if (!isSandbox) {
        craftCost += Math.max(3, Math.round(fw.wholesaleCost * 0.75));
      }
    }
    // Packaging box cost
    if (!isSandbox) craftCost += 4;
    if (!isSandbox && state.cash < craftCost) {
      set({ statusMessage: `Need $${craftCost.toLocaleString()} for back-room packaging & components.` });
      return null;
    }

    const trimmedName = name.trim() || 'House Party Combo';
    const existing = state.partyCombos.find((c) => c.name.toLowerCase() === trimmedName.toLowerCase());
    let comboObj: PartyComboBox;
    let nextCombos: PartyComboBox[];
    if (existing) {
      comboObj = {
        ...existing,
        itemIds: cleanIds,
        retailPrice: Math.max(15, Math.round(retailPrice)),
        stock: existing.stock + 2,
        accentHex,
      };
      nextCombos = state.partyCombos.map((c) => (c.id === existing.id ? comboObj : c));
    } else {
      comboObj = {
        id: `combo_${Date.now().toString(36)}`,
        name: trimmedName,
        itemIds: cleanIds,
        retailPrice: Math.max(15, Math.round(retailPrice)),
        craftCost,
        stock: 2,
        accentHex,
        createdAt: Date.now(),
      };
      nextCombos = [comboObj, ...state.partyCombos].slice(0, 12);
    }

    // Automatically place onto an empty display table slot so it physically appears on the counter!
    const nextSlots = [...state.displayTableSlots];
    if (!nextSlots.includes(comboObj.id)) {
      const emptyIdx = nextSlots.findIndex((s) => s === null);
      if (emptyIdx >= 0) nextSlots[emptyIdx] = comboObj.id;
      else nextSlots[DISPLAY_SLOT_COUNT - 1] = comboObj.id;
    }

    const nextLedger =
      craftCost > 0
        ? appendLedger(state.dailyLedger, {
            dayNumber: state.calendarDay.dayNumber,
            kind: 'craft',
            label: `Workbench Combo: 2× ${comboObj.name}`,
            amount: -craftCost,
          })
        : state.dailyLedger;

    set({
      cash: state.cash - craftCost,
      inventory: nextInv,
      partyCombos: nextCombos,
      displayTableSlots: nextSlots,
      dailyLedger: nextLedger,
      careerXp: state.careerXp + 18,
      statusMessage: `Packaged 2× "${comboObj.name}" ($${comboObj.retailPrice} retail) & placed on your 3D Display Table!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return comboObj;
  },

  craftWorkbenchShell: (recipe, batchQty = 4) => {
    const state = get();
    const isSandbox = state.gameMode === 'sandbox';
    const qty = Math.max(1, Math.min(10, Math.round(batchQty)));
    // Back-room crafting saves ~35% over wholesale!
    const unitMaterialCost = Math.max(4, Math.round(recipe.caliberInches * 4.5 + (recipe.crackle ? 3 : 0)));
    const totalCost = isSandbox ? 0 : unitMaterialCost * qty;
    if (!isSandbox && state.cash < totalCost) {
      set({ statusMessage: `Need $${totalCost.toLocaleString()} for chemical salts, lift powder & casings.` });
      return null;
    }

    const created: CustomShellRecipe = {
      ...recipe,
      id: `custom_${Date.now().toString(36)}`,
      createdAt: Date.now(),
    };
    const nextShells = [created, ...state.customShells].slice(0, 24);
    syncCustomShellsToCatalog(nextShells);

    const nextInv: InventoryMap = {
      ...state.inventory,
      [created.id]: (state.inventory[created.id] ?? 0) + qty,
    };
    const nextSlots = [...state.displayTableSlots];
    const emptyIdx = nextSlots.findIndex((s) => s === null);
    if (emptyIdx >= 0) nextSlots[emptyIdx] = created.id;

    const nextLedger =
      totalCost > 0
        ? appendLedger(state.dailyLedger, {
            dayNumber: state.calendarDay.dayNumber,
            kind: 'craft',
            label: `Crafted ${qty}× ${created.name} (${created.caliberInches}")`,
            amount: -totalCost,
            itemId: created.id,
            quantity: qty,
          })
        : state.dailyLedger;

    set({
      cash: state.cash - totalCost,
      customShells: nextShells,
      inventory: nextInv,
      displayTableSlots: nextSlots,
      dailyLedger: nextLedger,
      careerXp: state.careerXp + 24,
      statusMessage: `Crafted ${qty}× "${created.name}" at your workbench (-$${totalCost.toLocaleString()}) & stocked on counter!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return created;
  },

  advanceBusinessDay: () => {
    const state = get();
    const nextDayNum = state.calendarDay.dayNumber + 1;
    const nextSpec = getCalendarEventForDay(nextDayNum);
    const nextCal: BusinessDayState = {
      dayNumber: nextDayNum,
      eventKind: nextSpec.kind,
      shiftElapsedSec: 0,
      shiftDurationSec: 210,
    };
    const nextDeals = generateDailyFlashDeals(state.caliberTier, nextDayNum);
    const nextWeather = nextSpec.weatherHint;

    set({
      calendarDay: nextCal,
      flashDeals: nextDeals,
      weatherPreset: nextWeather,
      dailyLedger: {
        ...state.dailyLedger,
        todayRevenue: 0,
        todayCogs: 0,
        todayWages: 0,
        todayShowIncome: 0,
      },
      statusMessage: `Day ${nextDayNum}: ${nextSpec.title} (${nextSpec.demandLabel}) · New Daily Flash Deals live!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  acceptVipContract: () => {
    const state = get();
    const offer = state.activeOrder?.vipContractOffer;
    if (!offer) return;
    set({
      activeVipContract: offer,
      statusMessage: `Accepted VIP Contract: ${offer.eventTitle} (+$${offer.bonusPayout.toLocaleString()} bonus on completion).`,
    });
  },

  declineVipContract: () => {
    const state = get();
    if (!state.activeVipContract) return;
    set({
      activeVipContract: null,
      statusMessage: 'Cleared active VIP contract.',
    });
  },

  hireStaff: (role) => {
    const state = get();
    const member = state.staff[role];
    if (!member || member.hired) return false;
    const isSandbox = state.gameMode === 'sandbox';
    if (!isSandbox && role === 'store_manager' && (state.storeTier < 4 || state.reputation < 3.2)) {
      set({
        statusMessage: 'Store Manager unlocks at Tier 4 Flagship Boutique and 3.2★ reputation.',
      });
      return false;
    }
    const cost = isSandbox ? 0 : member.hireCost;
    if (!isSandbox && state.cash < cost) {
      set({ statusMessage: `Need $${cost.toLocaleString()} signing fee to hire ${member.name}.` });
      return false;
    }
    set({
      cash: state.cash - cost,
      staff: {
        ...state.staff,
        [role]: { ...member, hired: true },
      },
      statusMessage: `Hired ${member.name} (${member.roleTitle}) — now active at your storefront.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  upgradeStaff: (role) => {
    const state = get();
    const member = state.staff[role];
    if (!member || !member.hired || member.level >= member.maxLevel) return false;
    const isSandbox = state.gameMode === 'sandbox';
    const cost = isSandbox ? 0 : getStaffUpgradeCost(member);
    if (!isSandbox && state.cash < cost) {
      set({ statusMessage: `Need $${cost.toLocaleString()} to train ${member.name} to Lv.${member.level + 1}.` });
      return false;
    }
    const nextLevel = member.level + 1;
    set({
      cash: state.cash - cost,
      staff: {
        ...state.staff,
        [role]: { ...member, level: nextLevel },
      },
      statusMessage: `Promoted ${member.name} (${member.roleTitle}) to Level ${nextLevel}!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  fireStaff: (role) => {
    const state = get();
    const member = state.staff[role];
    if (!member || !member.hired) return;
    set({
      staff: {
        ...state.staff,
        [role]: { ...member, hired: false },
      },
      statusMessage: `Released ${member.name} from staff roster.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  toggleStaffAutoPilot: (role) => {
    const state = get();
    const member = state.staff[role];
    if (!member) return;
    const nextEnabled = member.autoPilotEnabled === false;
    set({
      staff: {
        ...state.staff,
        [role]: { ...member, autoPilotEnabled: nextEnabled },
      },
      statusMessage: `${member.name} Auto-Pilot ${nextEnabled ? 'enabled' : 'paused'}.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  setUiRouteHint: (hint) => {
    if (!hint) {
      set({ uiRouteHint: null });
      return;
    }
    set({ uiRouteHint: { ...hint, nonce: Date.now() + Math.random() } });
  },

  setAudioPlayback: (partial) => {
    set((s) => ({
      audioPlayback: { ...s.audioPlayback, ...partial },
    }));
  },

  buyShopUpgrade: (upgradeId) => {
    const state = get();
    if (state.shopUpgrades.includes(upgradeId)) return false;
    const spec = SHOP_UPGRADE_SPECS.find((u) => u.id === upgradeId);
    if (!spec) return false;
    const isSandbox = state.gameMode === 'sandbox';
    const cost = isSandbox ? 0 : spec.cost;
    if (!isSandbox && state.cash < cost) {
      set({ statusMessage: `Need $${cost.toLocaleString()} to install ${spec.name}.` });
      return false;
    }
    const nextUpgrades = [...state.shopUpgrades, upgradeId];
    set({
      cash: state.cash - cost,
      shopUpgrades: nextUpgrades,
      statusMessage: `Installed ${spec.name} in your 3D storefront!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  upgradeStoreTier: () => {
    const state = get();
    if (state.storeTier >= 6) return false;
    const nextTier = (state.storeTier + 1) as StoreTier;
    const spec = STORE_TIERS[nextTier - 1];
    const isSandbox = state.gameMode === 'sandbox';
    if (!isSandbox && state.reputation < spec.requiredStars) {
      set({ statusMessage: `Requires ${spec.requiredStars.toFixed(1)}★ reputation to expand to ${spec.name}.` });
      return false;
    }
    const cost = isSandbox ? 0 : spec.cost;
    if (!isSandbox && state.cash < cost) {
      set({ statusMessage: `Requires $${cost.toLocaleString()} to construct ${spec.name}.` });
      return false;
    }
    set({
      cash: state.cash - cost,
      storeTier: nextTier,
      careerXp: state.careerXp + nextTier * 60,
      statusMessage: `Upgraded storefront to Tier ${nextTier}: ${spec.name}! Walk outside to see your expanded 3D building.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  unlockCaliberTier: () => {
    const state = get();
    if (state.caliberTier >= 5) return false;
    const nextTier = (state.caliberTier + 1) as CaliberTier;
    const spec = CALIBER_TIERS[nextTier - 1];
    const isSandbox = state.gameMode === 'sandbox';
    if (!isSandbox && state.reputation < spec.requiredStars) {
      set({ statusMessage: `Requires ${spec.requiredStars.toFixed(1)}★ reputation for ${spec.name}.` });
      return false;
    }
    const cost = isSandbox ? 0 : spec.cost;
    if (!isSandbox && state.cash < cost) {
      set({ statusMessage: `Requires $${cost.toLocaleString()} for ${spec.name}.` });
      return false;
    }
    set({
      cash: state.cash - cost,
      caliberTier: nextTier,
      careerXp: state.careerXp + nextTier * 45,
      statusMessage: `Unlocked ${spec.name} (${spec.rangeLabel})! New shells available in Catalog.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  upgradeRigTier: () => {
    const state = get();
    if (state.rigTier >= 5) return false;
    const nextTier = (state.rigTier + 1) as RigTier;
    const spec = RIG_TIERS[nextTier - 1];
    const isSandbox = state.gameMode === 'sandbox';
    if (!isSandbox && state.reputation < spec.requiredStars) {
      set({ statusMessage: `Requires ${spec.requiredStars.toFixed(1)}★ reputation for ${spec.name}.` });
      return false;
    }
    const cost = isSandbox ? 0 : spec.cost;
    if (!isSandbox && state.cash < cost) {
      set({ statusMessage: `Requires $${cost.toLocaleString()} for ${spec.name}.` });
      return false;
    }
    // Automatically expand active venue barges to showcase the upgraded firing rig!
    const nextCount = Math.min(spec.maxBarges, nextTier === 2 ? 2 : nextTier === 3 ? 4 : nextTier === 4 ? 6 : 8);
    const expandedBarges = buildBargeFormation(state.activeVenueId, nextCount, 'wide_panoramic');
    set({
      cash: state.cash - cost,
      rigTier: nextTier,
      careerXp: state.careerXp + nextTier * 50,
      customBargesByVenue: {
        ...state.customBargesByVenue,
        [state.activeVenueId]: expandedBarges,
      },
      statusMessage: `Upgraded Firing Rig to ${spec.name} (${spec.controllerName})!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  tickBusinessSimulation: (dt) => {
    const state = get();
    if (state.showStartOverlay) return { autoSold: false, orderExpired: false };

    let autoSold = false;
    let orderExpired = false;

    // 0a. Advance Business Day Shift timer gently when not in a show
    if (!state.showPlayback.isPlaying) {
      const nextShift = state.calendarDay.shiftElapsedSec + dt;
      if (nextShift >= state.calendarDay.shiftDurationSec) {
        get().advanceBusinessDay();
      } else if (Math.floor(nextShift / 5) !== Math.floor(state.calendarDay.shiftElapsedSec / 5)) {
        set({
          calendarDay: { ...state.calendarDay, shiftElapsedSec: nextShift },
        });
      }
    }

    // 0b. Tick pending Wholesale Bulk Import Freight shipments
    if (state.pendingShipments.length > 0) {
      const arrived: WholesaleShipment[] = [];
      const stillInTransit: WholesaleShipment[] = [];
      let changedWholeSec = false;
      for (const sh of state.pendingShipments) {
        const nextRem = Math.max(0, sh.remainingSec - dt);
        if (nextRem <= 0) {
          arrived.push(sh);
        } else {
          if (Math.floor(nextRem) !== Math.floor(sh.remainingSec)) changedWholeSec = true;
          stillInTransit.push({ ...sh, remainingSec: nextRem });
        }
      }
      if (arrived.length > 0) {
        const nextInv = { ...state.inventory };
        const nextSlots = [...state.displayTableSlots];
        for (const a of arrived) {
          nextInv[a.itemId] = (nextInv[a.itemId] ?? 0) + a.quantity;
          if (!nextSlots.includes(a.itemId)) {
            const emptyIdx = nextSlots.findIndex((s) => s === null);
            if (emptyIdx >= 0) nextSlots[emptyIdx] = a.itemId;
          }
        }
        const summary = arrived.map((a) => `${a.quantity}× ${a.itemName}`).join(', ');
        set({
          inventory: nextInv,
          displayTableSlots: nextSlots,
          pendingShipments: stillInTransit,
          statusMessage: `Wholesale Freight Delivered: ${summary}!`,
        });
      } else if (changedWholeSec) {
        set({ pendingShipments: stillInTransit });
      }
    }

    // 1. Deterministic Shop Customer Lifecycle & Queue State Machine (runs continuously every 250ms)
    const freshAfterShip = get();
    const isSandbox = freshAfterShip.gameMode === 'sandbox';
    let sim: ShopSimSnapshot = { ...freshAfterShip.shopSim };
    let nextActiveOrder: CustomerOrder | null = freshAfterShip.activeOrder;
    let simDirty = false;
    let repPenalty = 0;
    let simStatusMsg: string | null = null;

    const calSpec = CALENDAR_EVENTS[freshAfterShip.calendarDay.eventKind];
    const ambientExtraQueue =
      calSpec.kind === 'nye_surge' || calSpec.kind === 'fiesta_rush'
        ? Math.min(2, freshAfterShip.storeTier >= 2 ? 2 : 1)
        : freshAfterShip.storeTier >= 3
          ? 1
          : 0;

    if (sim.customerState === 'WAITING_AT_COUNTER') {
      if (!nextActiveOrder) {
        // Recover cleanly if activeOrder was cleared unexpectedly
        sim = {
          ...sim,
          customerState: 'SPAWNING',
          customerStateElapsed: 0,
          customerStateDuration: CUSTOMER_STATE_DURATIONS.SPAWNING,
          customerStateProgress: 0,
          queueWaitingCount: ambientExtraQueue,
          cashierProgress: 0,
          cashierActive: false,
        };
        simDirty = true;
      } else {
        const desiredQueue = 1 + ambientExtraQueue;
        if (sim.queueWaitingCount !== desiredQueue) {
          sim.queueWaitingCount = desiredQueue;
          simDirty = true;
        }

        // Patience decay (slower during live shows, with Wider Awning & Cashier)
        const cashierPatienceFactor = freshAfterShip.staff.cashier.hired
          ? Math.max(0.55, 1 - freshAfterShip.staff.cashier.level * 0.08)
          : 1.0;
        const awningFactor = freshAfterShip.shopUpgrades.includes('wider_awning') ? 0.88 : 1.0;
        const decayRate = (freshAfterShip.showPlayback.isPlaying ? 0.2 : 1.0) * cashierPatienceFactor * awningFactor;
        const nextPatience = Math.max(0, nextActiveOrder.patienceRemaining - dt * decayRate);
        const ratio = nextPatience / Math.max(1, nextActiveOrder.patienceSeconds);
        const moodFromPatience: CustomerMood =
          ratio < 0.28 ? 'impatient' : ratio < 0.55 && nextActiveOrder.mood === 'happy' ? 'neutral' : nextActiveOrder.mood;

        if (nextPatience <= 0) {
          simStatusMsg = `${nextActiveOrder.customerName} grew tired of waiting and left (-0.02★).`;
          nextActiveOrder = null;
          repPenalty = 0.02;
          orderExpired = true;
          sim = {
            ...sim,
            customerState: 'LEAVING',
            customerStateElapsed: 0,
            customerStateDuration: CUSTOMER_STATE_DURATIONS.LEAVING,
            customerStateProgress: 0,
            queueWaitingCount: Math.max(0, desiredQueue - 1),
            purchasedBagVisible: false,
            outOfStockMessage: null,
            cashierProgress: 0,
            cashierActive: false,
          };
          simDirty = true;
        } else {
          if (Math.floor(nextPatience) !== Math.floor(nextActiveOrder.patienceRemaining)) {
            nextActiveOrder = { ...nextActiveOrder, patienceRemaining: nextPatience, mood: moodFromPatience };
            simDirty = true;
          }

          // 2. Hired Cashier Automation with Live Progress Ring (serves walk-ins/fiesta/regulars, rescues urgent orders)
          const cashier = freshAfterShip.staff.cashier;
          const canCashierServe =
            cashier.hired &&
            cashier.autoPilotEnabled !== false &&
            nextActiveOrder.archetype !== 'safety_inspector' &&
            (nextActiveOrder.archetype === 'walk_in' ||
              nextActiveOrder.archetype === 'fiesta_buyer' ||
              (cashier.level >= 2 && nextActiveOrder.archetype === 'regular') ||
              (nextActiveOrder.patienceRemaining < 22 && nextActiveOrder.archetype !== 'vip_planner'));

          if (canCashierServe) {
            const targetSec = computeCashierDurationSec(
              cashier.level,
              freshAfterShip.shopUpgrades.includes('second_terminal'),
            );
            const nextProg = Math.min(1, sim.cashierProgress + dt / targetSec);
            sim.cashierActive = true;
            sim.cashierProgress = nextProg;
            simDirty = true;

            if (nextProg >= 1) {
              // Ensure order price fits budget for automatic cashier checkout when markup is high
              const res = get().fulfillCustomerOrder(true);
              if (res.ok) {
                autoSold = true;
                // fulfillCustomerOrder already updated store state & shopSim cleanly!
                sim = { ...get().shopSim };
                nextActiveOrder = get().activeOrder;
                simDirty = false;
              } else {
                // If customer's requested item ran out right before checkout, transition smoothly out of stock!
                sim = {
                  ...sim,
                  customerState: 'OUT_OF_STOCK_LEAVING',
                  customerStateElapsed: 0,
                  customerStateDuration: CUSTOMER_STATE_DURATIONS.OUT_OF_STOCK_LEAVING,
                  customerStateProgress: 0,
                  outOfStockMessage: 'Out of stock!',
                  purchasedBagVisible: false,
                  cashierProgress: 0,
                  cashierActive: false,
                };
                nextActiveOrder = null;
                simDirty = true;
              }
            }
          } else if (sim.cashierActive || sim.cashierProgress > 0) {
            sim.cashierActive = false;
            sim.cashierProgress = 0;
            simDirty = true;
          }
        }
      }
    } else {
      // Advance timed customer walk / browse / checkout / leaving states deterministically
      const nextElapsed = sim.customerStateElapsed + dt;
      const dur = Math.max(0.25, sim.customerStateDuration);
      const nextProgress = Math.min(1, nextElapsed / dur);
      sim.customerStateElapsed = nextElapsed;
      sim.customerStateProgress = nextProgress;
      sim.cashierActive = false;
      sim.cashierProgress = 0;
      simDirty = true;

      if (nextElapsed >= dur) {
        if (sim.customerState === 'SPAWNING') {
          if (!freshAfterShip.shopOpen) {
            sim.customerStateElapsed = 0;
            sim.customerStateProgress = 0;
            sim.queueWaitingCount = 0;
          } else {
            sim.customerState = 'WALKING_TO_DISPLAY';
            sim.customerStateElapsed = 0;
            sim.customerStateDuration = CUSTOMER_STATE_DURATIONS.WALKING_TO_DISPLAY;
            sim.customerStateProgress = 0;
            sim.purchasedBagVisible = false;
            sim.outOfStockMessage = null;
            sim.queueWaitingCount = Math.max(ambientExtraQueue, 1);
          }
        } else if (sim.customerState === 'WALKING_TO_DISPLAY') {
          sim.customerState = 'BROWSING_TABLE';
          sim.customerStateElapsed = 0;
          sim.customerStateDuration = CUSTOMER_STATE_DURATIONS.BROWSING_TABLE;
          sim.customerStateProgress = 0;
        } else if (sim.customerState === 'BROWSING_TABLE') {
          // Check actual stock on display table / shelves!
          const stocked = hasAnyShopStock(
            freshAfterShip.displayTableSlots,
            freshAfterShip.inventory,
            freshAfterShip.partyCombos,
            isSandbox,
          );
          if (!stocked) {
            // Never freeze or stall when empty — show polite "Out of stock!" bubble and exit
            sim.customerState = 'OUT_OF_STOCK_LEAVING';
            sim.customerStateElapsed = 0;
            sim.customerStateDuration = CUSTOMER_STATE_DURATIONS.OUT_OF_STOCK_LEAVING;
            sim.customerStateProgress = 0;
            sim.outOfStockMessage = 'Out of stock!';
            sim.purchasedBagVisible = false;
            sim.queueWaitingCount = 0;
            nextActiveOrder = null;
          } else {
            nextActiveOrder = createCustomerOrder(
              freshAfterShip.reputation,
              freshAfterShip.inventory,
              freshAfterShip.shopUpgrades,
              Boolean(freshAfterShip.activeVipContract),
              freshAfterShip.storeTier,
              freshAfterShip.caliberTier,
              freshAfterShip.staff.cashier.hired ? freshAfterShip.staff.cashier.level : 0,
              {
                calendarDay: freshAfterShip.calendarDay,
                regularCustomers: freshAfterShip.regularCustomers,
                partyCombos: freshAfterShip.partyCombos,
                displayTableSlots: freshAfterShip.displayTableSlots,
                markupMultiplier: freshAfterShip.markupMultiplier,
                itemPriceOverrides: freshAfterShip.itemPriceOverrides,
                isSandbox,
              },
            );
            sim.customerState = 'WAITING_AT_COUNTER';
            sim.customerStateElapsed = 0;
            sim.customerStateDuration = CUSTOMER_STATE_DURATIONS.WAITING_AT_COUNTER;
            sim.customerStateProgress = 1;
            sim.outOfStockMessage = null;
            sim.queueWaitingCount = 1 + ambientExtraQueue;
          }
        } else if (sim.customerState === 'CHECKING_OUT' || sim.customerState === 'OUT_OF_STOCK_LEAVING') {
          sim.customerState = 'LEAVING';
          sim.customerStateElapsed = 0;
          sim.customerStateDuration = CUSTOMER_STATE_DURATIONS.LEAVING;
          sim.customerStateProgress = 0;
          sim.outOfStockMessage = null;
        } else if (sim.customerState === 'LEAVING') {
          sim.customerState = 'SPAWNING';
          sim.customerStateElapsed = 0;
          sim.customerStateDuration = CUSTOMER_STATE_DURATIONS.SPAWNING;
          sim.customerStateProgress = 0;
          sim.purchasedBagVisible = false;
          sim.outOfStockMessage = null;
        }
      }
    }

    // 3. Hired Restocker (Warehouse Packer) physical storage-to-table automation loop
    let restockCashDelta = 0;
    let restockInvPatch: InventoryMap | null = null;
    let restockSlotsPatch: (string | null)[] | null = null;
    let restockLedgerPatch: DailyLedgerSummary | null = null;

    if (freshAfterShip.staff.stock_clerk.hired && freshAfterShip.staff.stock_clerk.autoPilotEnabled !== false) {
      const speedScale = 1 + (freshAfterShip.staff.stock_clerk.level - 1) * 0.14;
      sim.restockerElapsed += dt * speedScale;
      const rDur = Math.max(0.3, sim.restockerDuration);
      sim.restockerProgress = Math.min(1, sim.restockerElapsed / rDur);
      simDirty = true;

      if (sim.restockerElapsed >= rDur) {
        if (sim.restockerState === 'IDLE') {
          const maxCal = getCaliberTierSpec(freshAfterShip.caliberTier).maxCaliberInches;
          const job = planDisplayRestockJob(
            freshAfterShip.displayTableSlots,
            freshAfterShip.inventory,
            freshAfterShip.partyCombos,
            maxCal,
            freshAfterShip.storeTier,
            freshAfterShip.cash,
            isSandbox,
            freshAfterShip.staff.stock_clerk.level,
          );
          if (job) {
            activeRestockPlan = job;
            sim.restockerState = 'TO_STORAGE';
            sim.restockerElapsed = 0;
            sim.restockerDuration = RESTOCKER_STATE_DURATIONS.TO_STORAGE;
            sim.restockerProgress = 0;
            sim.restockerTargetSlot = job.slotIndex;
            sim.restockerCarryingCrate = false;
            sim.restockerStatusText = `Heading to storage for ${job.itemName}`;
          } else {
            sim.restockerElapsed = 0;
            sim.restockerProgress = 0;
            sim.restockerCarryingCrate = false;
            sim.restockerStatusText = 'Display table fully stocked';
          }
        } else if (sim.restockerState === 'TO_STORAGE') {
          sim.restockerState = 'PICKING_STOCK';
          sim.restockerElapsed = 0;
          sim.restockerDuration = RESTOCKER_STATE_DURATIONS.PICKING_STOCK;
          sim.restockerProgress = 0;
          sim.restockerCarryingCrate = false;
          sim.restockerStatusText = activeRestockPlan
            ? `Grabbing ${activeRestockPlan.itemName} crate`
            : 'Picking stock crate';
        } else if (sim.restockerState === 'PICKING_STOCK') {
          sim.restockerState = 'TO_TABLE';
          sim.restockerElapsed = 0;
          sim.restockerDuration = RESTOCKER_STATE_DURATIONS.TO_TABLE;
          sim.restockerProgress = 0;
          sim.restockerCarryingCrate = true;
          sim.restockerStatusText = activeRestockPlan
            ? `Carrying ${activeRestockPlan.itemName} to Slot #${activeRestockPlan.slotIndex + 1}`
            : 'Carrying stock to table';
        } else if (sim.restockerState === 'TO_TABLE') {
          sim.restockerState = 'RESTOCKING';
          sim.restockerElapsed = 0;
          sim.restockerDuration = RESTOCKER_STATE_DURATIONS.RESTOCKING;
          sim.restockerProgress = 0;
          sim.restockerCarryingCrate = true;
          sim.restockerStatusText = activeRestockPlan
            ? `Stocking Slot #${activeRestockPlan.slotIndex + 1}…`
            : 'Stocking display table…';
        } else if (sim.restockerState === 'RESTOCKING') {
          const latest = get();
          const job = activeRestockPlan;
          if (job) {
            const nextSlots = [...latest.displayTableSlots];
            nextSlots[job.slotIndex] = job.itemId;
            restockSlotsPatch = nextSlots;

            if (job.action === 'wholesale_refill' && job.refillQty > 0) {
              const canAfford = isSandbox || latest.cash >= job.wholesaleCost;
              if (canAfford) {
                restockCashDelta = -job.wholesaleCost;
                restockInvPatch = {
                  ...latest.inventory,
                  [job.itemId]: (latest.inventory[job.itemId] ?? 0) + job.refillQty,
                };
                if (job.wholesaleCost > 0) {
                  restockLedgerPatch = appendLedger(latest.dailyLedger, {
                    dayNumber: latest.calendarDay.dayNumber,
                    kind: 'wholesale',
                    label: `Restocker Refill: ${job.refillQty}× ${job.itemName}`,
                    amount: -job.wholesaleCost,
                    itemId: job.itemId,
                    quantity: job.refillQty,
                  });
                }
              }
            }
          }
          activeRestockPlan = null;
          sim.restockerState = 'IDLE';
          sim.restockerElapsed = 0;
          sim.restockerDuration = RESTOCKER_STATE_DURATIONS.IDLE;
          sim.restockerProgress = 0;
          sim.restockerTargetSlot = null;
          sim.restockerCarryingCrate = false;
          sim.restockerStatusText = 'Display table restocked';
        }
      }
    } else if (
      sim.restockerState !== 'IDLE' ||
      sim.restockerCarryingCrate ||
      (freshAfterShip.staff.stock_clerk.hired && sim.restockerStatusText !== 'Auto-Pilot paused')
    ) {
      activeRestockPlan = null;
      sim.restockerState = 'IDLE';
      sim.restockerElapsed = 0;
      sim.restockerProgress = 0;
      sim.restockerTargetSlot = null;
      sim.restockerCarryingCrate = false;
      sim.restockerStatusText = freshAfterShip.staff.stock_clerk.hired ? 'Auto-Pilot paused' : null;
      simDirty = true;
    }

    // 3b. Hired Pyro Technician Auto-Pilot: inspects mortar racks & batch-crafts workshop/pro shells
    const pyroTech = freshAfterShip.staff.pyro_tech;
    if (pyroTech.hired && pyroTech.autoPilotEnabled !== false) {
      const cycleSec = Math.max(7.0, 16.5 - (pyroTech.level - 1) * 2.2);
      const nextTechProg = (sim.pyroTechProgress ?? 0) + dt / cycleSec;
      sim.racksInspected = true;
      simDirty = true;

      if (nextTechProg >= 1) {
        sim.pyroTechProgress = 0;
        const latest = get();
        const workingInv = restockInvPatch ? { ...restockInvPatch } : { ...latest.inventory };
        const maxCal = isSandbox ? 24 : getCaliberTierSpec(latest.caliberTier).maxCaliberInches;
        // Prefer low-stock custom workbench recipe first, else low-stock unlocked pro shell
        const customCandidate = latest.customShells.find((cs) => (workingInv[cs.id] ?? 0) < 6);
        const targetItem = customCandidate
          ? FIREWORK_BY_ID[customCandidate.id]
          : FIREWORK_CATALOG.find(
              (fw) =>
                fw.category === 'professional' &&
                fw.caliberInches <= maxCal &&
                (workingInv[fw.id] ?? 0) < 4,
            ) ?? FIREWORK_CATALOG.find((fw) => fw.caliberInches <= maxCal);

        if (targetItem) {
          const batchQty = Math.min(3, 1 + Math.floor(pyroTech.level / 2));
          const craftCost = isSandbox ? 0 : Math.round(targetItem.wholesaleCost * 0.55) * batchQty;
          const availableCash = latest.cash + restockCashDelta;
          if (isSandbox || availableCash >= craftCost) {
            restockCashDelta -= craftCost;
            workingInv[targetItem.id] = (workingInv[targetItem.id] ?? 0) + batchQty;
            restockInvPatch = workingInv;
            if (craftCost > 0) {
              restockLedgerPatch = appendLedger(restockLedgerPatch ?? latest.dailyLedger, {
                dayNumber: latest.calendarDay.dayNumber,
                kind: 'craft',
                label: `Pyro Tech Batch: ${batchQty}× ${targetItem.name}`,
                amount: -craftCost,
                itemId: targetItem.id,
                quantity: batchQty,
              });
            }
            sim.pyroTechStatusText = `Racks inspected · +${batchQty} ${targetItem.name}`;
          } else {
            sim.pyroTechStatusText = 'Mortar racks inspected · awaiting craft funds';
          }
        } else {
          sim.pyroTechStatusText = 'Mortar racks inspected & ready';
        }
      } else {
        sim.pyroTechProgress = nextTechProg;
        if (!sim.pyroTechStatusText || sim.pyroTechStatusText === 'Auto-Pilot paused') {
          sim.pyroTechStatusText = 'Inspecting mortar racks · Batch crafting';
        }
      }
    } else if (
      (sim.pyroTechProgress ?? 0) > 0 ||
      (pyroTech.hired && sim.pyroTechStatusText !== 'Auto-Pilot paused')
    ) {
      sim.pyroTechProgress = 0;
      sim.pyroTechStatusText = pyroTech.hired ? 'Auto-Pilot paused' : null;
      simDirty = true;
    }

    // 3c. Hired Store Manager Auto-Wholesale Ordering (reorders low shelf items while you direct shows!)
    const manager = freshAfterShip.staff.store_manager;
    if (manager?.hired && manager.autoPilotEnabled !== false) {
      const latest = get();
      const threshold = Math.max(1, latest.autoRestockThreshold);
      const pendingSet = new Set(latest.pendingShipments.map((sh) => sh.itemId));
      const lowItemId = latest.displayTableSlots.find((id): id is string => {
        if (!id || !FIREWORK_BY_ID[id] || pendingSet.has(id)) return false;
        const owned = (restockInvPatch ?? latest.inventory)[id] ?? 0;
        return owned < threshold;
      });
      if (lowItemId && latest.pendingShipments.length < 4) {
        const fw = FIREWORK_BY_ID[lowItemId];
        const qty = Math.max(4, Math.min(12, threshold + manager.level));
        const unitCost = Math.max(4, Math.round(fw.wholesaleCost * (1 - Math.min(0.18, manager.level * 0.03))));
        const totalCost = isSandbox ? 0 : unitCost * qty;
        const availableCash = latest.cash + restockCashDelta;
        if (isSandbox || availableCash >= totalCost) {
          restockCashDelta -= totalCost;
          const deliverySec = Math.max(5, 11 - manager.level);
          const shipment: WholesaleShipment = {
            id: generateId('ship'),
            itemId: fw.id,
            itemName: fw.name,
            quantity: qty,
            supplierName: 'Auto-Wholesale (Store Manager)',
            speed: 'local',
            totalCost,
            remainingSec: deliverySec,
            totalSec: deliverySec,
            createdAt: Date.now(),
          };
          set((s) => ({
            pendingShipments: [...s.pendingShipments, shipment],
          }));
          if (totalCost > 0) {
            restockLedgerPatch = appendLedger(restockLedgerPatch ?? latest.dailyLedger, {
              dayNumber: latest.calendarDay.dayNumber,
              kind: 'wholesale',
              label: `Manager Auto-Order: ${qty}× ${fw.name}`,
              amount: -totalCost,
              itemId: fw.id,
              quantity: qty,
            });
          }
          simStatusMsg = `Store Manager ordered ${qty}× ${fw.name} (arriving in ${deliverySec}s).`;
        }
      }
    }

    if (simDirty || restockSlotsPatch || restockInvPatch || repPenalty > 0 || simStatusMsg) {
      const latest = get();
      set({
        shopSim: sim,
        activeOrder: nextActiveOrder,
        ...(repPenalty > 0 ? { reputation: Math.max(1.0, Math.round((latest.reputation - repPenalty) * 100) / 100) } : {}),
        ...(restockCashDelta !== 0 ? { cash: Math.max(0, latest.cash + restockCashDelta) } : {}),
        ...(restockInvPatch ? { inventory: restockInvPatch } : {}),
        ...(restockSlotsPatch ? { displayTableSlots: restockSlotsPatch } : {}),
        ...(restockLedgerPatch ? { dailyLedger: restockLedgerPatch } : {}),
        ...(simStatusMsg ? { statusMessage: simStatusMsg } : {}),
      });
    }

    // 4. Modest periodic staff upkeep every 60 seconds in Tycoon mode
    const hiredStaff = (Object.values(state.staff) as StaffMemberState[]).filter((s) => s.hired);
    if (hiredStaff.length > 0 && state.gameMode === 'tycoon') {
      wageTimer += dt;
      if (wageTimer >= 60.0) {
        wageTimer = 0;
        const totalWage = hiredStaff.reduce((sum, m) => sum + getStaffEffectiveWage(m), 0);
        const fresh = get();
        set({
          cash: Math.max(0, fresh.cash - totalWage),
          dailyLedger: appendLedger(fresh.dailyLedger, {
            dayNumber: fresh.calendarDay.dayNumber,
            kind: 'wage',
            label: `Staff Payroll (${hiredStaff.length} active)`,
            amount: -totalWage,
          }),
        });
      }
    } else {
      wageTimer = 0;
    }

    // 5. Dynamic Night Weather Events & Tier-Aware Surprise Rush Orders
    const rush = state.activeRushOrder;
    if (rush) {
      const nextRem = Math.max(0, rush.remainingSec - dt);
      if (nextRem <= 0) {
        set({
          activeRushOrder: null,
          statusMessage: `Rush event "${rush.title}" expired.`,
        });
      } else if (Math.floor(nextRem) !== Math.floor(rush.remainingSec)) {
        set({ activeRushOrder: { ...rush, remainingSec: nextRem } });
      }
    } else {
      rushSpawnTimer += dt;
      if (rushSpawnTimer >= 58.0) {
        rushSpawnTimer = 0;
        const freshRush = createRandomRushOrder(state.caliberTier);
        set({
          activeRushOrder: freshRush,
          statusMessage: `Surprise Rush: ${freshRush.title} — $${freshRush.payout.toLocaleString()} payout!`,
        });
      }
    }

    nightEventTimer += dt;
    if (!state.showPlayback.isPlaying && nightEventTimer >= 120.0) {
      nightEventTimer = 0;
      const nextEvt = rollNightEvent(state.nightEvent.kind);
      set({
        nightEvent: nextEvt,
        weatherPreset: nextEvt.weatherPreset,
        nightDepth: nextEvt.nightDepth,
        windStrength: nextEvt.windStrength,
        statusMessage: `Night Shift: ${nextEvt.title} — ${nextEvt.bonusLabel}`,
      });
    }

    return { autoSold, orderExpired };
  },

  applyBargeFormation: (bargeCount, formation) => {
    const state = get();
    const maxAllowed = getMaxBargesForRig(state.rigTier, state.gameMode === 'sandbox');
    const clampedCount = Math.max(1, Math.min(maxAllowed, Math.round(bargeCount)));
    const nextBarges = buildBargeFormation(state.activeVenueId, clampedCount, formation);
    const remappedCues = state.cues.map((cue, idx) => ({
      ...cue,
      bargeId: nextBarges[idx % nextBarges.length].id,
    }));
    set({
      customBargesByVenue: {
        ...state.customBargesByVenue,
        [state.activeVenueId]: nextBarges,
      },
      cues: remappedCues,
      statusMessage:
        clampedCount < bargeCount
          ? `Rig Tier ${state.rigTier} supports up to ${maxAllowed} barges — configured ${clampedCount} in ${formation.replace('_', ' ')} formation.`
          : `Configured ${clampedCount} barges in ${formation.replace('_', ' ')} formation.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return nextBarges;
  },

  addCustomBarge: () => {
    const state = get();
    const current = getVenueBarges(state);
    const floatingCount = current.filter((b) => b.mountType === 'barge').length;
    const maxAllowed = getMaxBargesForRig(state.rigTier, state.gameMode === 'sandbox');
    if (floatingCount >= maxAllowed) {
      set({
        statusMessage:
          state.gameMode === 'sandbox'
            ? 'Maximum 14 floating barges per venue reached.'
            : `Your current Firing Rig supports up to ${maxAllowed} barge${maxAllowed === 1 ? '' : 's'}. Upgrade Firing Rig in Shop!`,
      });
      return;
    }
    const offset = ((floatingCount % 2 === 0 ? 1 : -1) * Math.ceil((floatingCount + 1) / 2)) * 14;
    const newBarge: BargeRack = {
      id: `${state.activeVenueId}_barge_${Date.now().toString(36)}`,
      label: `Barge ${floatingCount + 1}`,
      position: [Math.max(-92, Math.min(92, offset)), 0.8, -62 - (floatingCount % 3) * 10],
      angleOffset: Math.round((offset / 600) * 100) / 100,
      fanMode: 'fan_out',
      mountType: 'barge',
    };
    const next = [...current, newBarge];
    set({
      customBargesByVenue: {
        ...state.customBargesByVenue,
        [state.activeVenueId]: next,
      },
      statusMessage: `Added ${newBarge.label} (${floatingCount + 1}/${maxAllowed} barges active).`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  removeCustomBarge: (bargeId) => {
    const state = get();
    const current = getVenueBarges(state);
    const target = current.find((b) => b.id === bargeId);
    if (!target || target.mountType !== 'barge') return;
    const floatingCount = current.filter((b) => b.mountType === 'barge').length;
    if (floatingCount <= 1) {
      set({ statusMessage: 'At least one firing barge must remain in the harbor.' });
      return;
    }
    const next = current.filter((b) => b.id !== bargeId);
    const remappedCues = state.cues.map((c, idx) =>
      c.bargeId === bargeId ? { ...c, bargeId: next[idx % next.length].id } : c,
    );
    set({
      customBargesByVenue: {
        ...state.customBargesByVenue,
        [state.activeVenueId]: next,
      },
      cues: remappedCues,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  updateBargePosition: (bargeId, x, z) => {
    const state = get();
    const current = getVenueBarges(state);
    const clampedX = Math.round(Math.max(-95, Math.min(95, x)) * 10) / 10;
    const clampedZ = Math.round(Math.max(-110, Math.min(-32, z)) * 10) / 10;
    const next = current.map((b) =>
      b.id === bargeId && b.mountType === 'barge'
        ? { ...b, position: [clampedX, b.position[1], clampedZ] as [number, number, number] }
        : b,
    );
    set({
      customBargesByVenue: {
        ...state.customBargesByVenue,
        [state.activeVenueId]: next,
      },
    });
  },

  cycleBargeFanMode: (bargeId) => {
    const order: BargeFanMode[] = ['straight', 'fan_out', 'cross_in'];
    const state = get();
    const current = getVenueBarges(state);
    const next = current.map((b) => {
      if (b.id !== bargeId) return b;
      const nextMode = order[(order.indexOf(b.fanMode) + 1) % order.length];
      const baseAngle = b.position[0] * 0.0022;
      const nextAngle =
        nextMode === 'straight' ? 0 : nextMode === 'fan_out' ? baseAngle : -baseAngle * 1.4;
      return { ...b, fanMode: nextMode, angleOffset: Math.round(nextAngle * 1000) / 1000 };
    });
    set({
      customBargesByVenue: {
        ...state.customBargesByVenue,
        [state.activeVenueId]: next,
      },
    });
  },

  updateBargeAngle: (bargeId, angleOffset) => {
    const state = get();
    const current = getVenueBarges(state);
    const next = current.map((b) =>
      b.id === bargeId ? { ...b, angleOffset: Math.max(-0.35, Math.min(0.35, angleOffset)) } : b,
    );
    set({
      customBargesByVenue: {
        ...state.customBargesByVenue,
        [state.activeVenueId]: next,
      },
    });
  },

  addCue: (cue) => {
    set((state) => ({
      cues: [...state.cues, { ...cue, id: generateId('cue') }].sort(
        (a, b) => a.timeSeconds - b.timeSeconds,
      ),
      activePresetId: null,
    }));
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  setCues: (cues, preservePreset = true) => {
    const sorted = cues.slice().sort((a, b) => (a.launchTime ?? a.timeSeconds) - (b.launchTime ?? b.timeSeconds));
    set((state) => ({
      cues: sorted,
      activePresetId: preservePreset ? state.activePresetId : null,
    }));
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  removeCue: (cueId) => {
    set((state) => ({
      cues: state.cues.filter((c) => c.id !== cueId),
    }));
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  clearCues: () => {
    set({ cues: [], activePresetId: null, activeActs: [] });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  toggleFavoriteItem: (itemId) => {
    set((state) => {
      const exists = state.favoriteItemIds.includes(itemId);
      const next = exists
        ? state.favoriteItemIds.filter((id) => id !== itemId)
        : [itemId, ...state.favoriteItemIds];
      return { favoriteItemIds: next };
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  loadPresetFinale: () => {
    const state = get();
    const barges = getVenueBarges(state);
    const isSandbox = state.gameMode === 'sandbox';

    if (isSandbox) {
      get().loadFullShowPreset('manila_grand_fiesta', false);
      return;
    }

    const ownedEntries = Object.entries(state.inventory)
      .filter(([id, qty]) => qty > 0 && Boolean(FIREWORK_BY_ID[id]))
      .map(([id, qty]) => ({ item: FIREWORK_BY_ID[id], qty }));

    const generated: ShowCue[] = [];
    const saltCycle: ChemicalSaltId[] = ['strontium', 'sodium', 'copper', 'barium', 'potassium', 'titanium', 'magnesium'];

    if (ownedEntries.length > 0) {
      const remaining: Record<string, number> = {};
      for (const e of ownedEntries) remaining[e.item.id] = e.qty;

      const pickShell = (preferPro: boolean) => {
        const candidates = ownedEntries.filter((e) => (remaining[e.item.id] ?? 0) > 0);
        if (candidates.length === 0) return null;
        candidates.sort((a, b) =>
          preferPro ? b.item.caliberInches - a.item.caliberInches : a.item.caliberInches - b.item.caliberInches,
        );
        const chosen = candidates[0];
        remaining[chosen.item.id] -= 1;
        return chosen.item;
      };

      for (let i = 0; i < Math.min(barges.length, 5); i++) {
        const shell = pickShell(false);
        if (!shell) break;
        generated.push({
          id: generateId('cue'),
          bargeId: barges[i % barges.length].id,
          timeSeconds: Number((0.5 + i * 1.1).toFixed(1)),
          itemId: shell.id,
          chemicalId: saltCycle[i % saltCycle.length],
          caliberInches: shell.caliberInches,
        });
      }

      let t = 6.5;
      let step = 0;
      while (t <= 16.0) {
        const shell = pickShell(step % 2 === 1);
        if (!shell) break;
        generated.push({
          id: generateId('cue'),
          bargeId: barges[step % barges.length].id,
          timeSeconds: Number(t.toFixed(1)),
          itemId: shell.id,
          chemicalId: saltCycle[(step + 2) % saltCycle.length],
          caliberInches: shell.caliberInches,
        });
        t += 1.25;
        step++;
      }

      let ft = 17.5;
      let fIdx = 0;
      while (fIdx < 10) {
        const shell = pickShell(true);
        if (!shell) break;
        generated.push({
          id: generateId('cue'),
          bargeId: barges[fIdx % barges.length].id,
          timeSeconds: Number(ft.toFixed(1)),
          itemId: shell.id,
          chemicalId: fIdx >= 4 ? 'sodium' : saltCycle[fIdx % saltCycle.length],
          caliberInches: shell.caliberInches,
        });
        ft += 0.35;
        fIdx++;
      }
    }

    if (generated.length === 0) {
      set({ statusMessage: 'Buy shells in the Catalog first (or toggle Sandbox Mode for unlimited presets).' });
      return;
    }

    generated.sort((a, b) => a.timeSeconds - b.timeSeconds);
    set({
      cues: generated,
      activePresetId: null,
      activeActs: [{ name: 'Custom Inventory Finale', startSec: 0, endSec: 25 }],
      statusMessage: `Built ${generated.length}-cue Inventory Finale.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  loadFullShowPreset: (presetId, applyFormation = true) => {
    const preset = SHOW_PRESET_BY_ID[presetId];
    if (!preset) return [];
    const state = get();

    let barges = getVenueBarges(state);
    if (applyFormation) {
      barges = buildBargeFormation(state.activeVenueId, preset.recommendedBarges, preset.formation);
      set({
        customBargesByVenue: {
          ...state.customBargesByVenue,
          [state.activeVenueId]: barges,
        },
      });
    }

    const generated = preset.generateCues(barges);
    set({
      cues: generated,
      activePresetId: preset.id,
      activeActs: preset.acts,
      statusMessage: `Loaded "${preset.name}" (${Math.floor(preset.durationSeconds / 60)}:${String(preset.durationSeconds % 60).padStart(2, '0')} · ${generated.length} cues).`,
    });
    return generated;
  },

  setPyromusicalStyle: (style) => set({ pyromusicalStyle: style }),
  setPyroChoreoDensity: (density) => set({ pyroChoreoDensity: density }),
  setPyroSyncOffsetMs: (offsetMs) => {
    const clamped = Math.round(Math.max(-250, Math.min(250, offsetMs)));
    set({ pyroSyncOffsetMs: clamped });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },
  setMusicVolume: (volume) => set({ musicVolume: Math.max(0, Math.min(1, volume)) }),
  setSfxVolume: (volume) => set({ sfxVolume: Math.max(0, Math.min(1, volume)) }),
  setRealisticSfxDelay: (enabled) => {
    set({ realisticSfxDelay: enabled });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  setAnalyzedTrackAndCues: (track, cues, acts, seed) => {
    const effectiveSeed = seed ?? Math.floor(1000 + Math.random() * 8999);
    set({
      analyzedTrack: track,
      cues,
      activePresetId: null,
      activeActs: acts,
      lastChoreoSeed: effectiveSeed,
      lastChoreoCueCount: cues.length,
      statusMessage: `Generated ${cues.length} beat-synced cues for "${track.title}" · Seed #${effectiveSeed}`,
    });
  },

  clearPyromusicalTrack: () => {
    set({
      analyzedTrack: null,
      lastChoreoSeed: null,
      lastChoreoCueCount: 0,
      statusMessage: 'Cleared loaded pyromusical track.',
    });
  },

  unlockVenue: (venueId) => {
    const state = get();
    const venue = VENUES[venueId];
    if (!venue) return false;
    if (state.gameMode === 'sandbox' || state.unlockedVenues.includes(venueId)) {
      if (!state.unlockedVenues.includes(venueId)) {
        set({ unlockedVenues: [...state.unlockedVenues, venueId] });
      }
      return true;
    }
    if (state.reputation < venue.requiredStars) {
      set({ statusMessage: `Requires ${venue.requiredStars.toFixed(1)}★ reputation to unlock ${venue.name}.` });
      return false;
    }
    if (state.cash < venue.unlockCost) {
      set({ statusMessage: `Requires $${venue.unlockCost.toLocaleString()} to unlock ${venue.name}.` });
      return false;
    }
    set({
      cash: state.cash - venue.unlockCost,
      unlockedVenues: [...state.unlockedVenues, venueId],
      statusMessage: `Unlocked ${venue.name}! Ready for festival travel.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  travelToVenue: (venueId) => {
    const state = get();
    if (state.gameMode !== 'sandbox' && !state.unlockedVenues.includes(venueId)) return;
    const venue = VENUES[venueId];
    const targetBarges = getVenueBarges({
      activeVenueId: venueId,
      customBargesByVenue: state.customBargesByVenue,
      gameMode: state.gameMode,
      rigTier: state.rigTier,
    });
    const remappedCues = state.cues.map((cue, idx) => ({
      ...cue,
      bargeId: targetBarges[idx % targetBarges.length].id,
    }));
    set({
      activeVenueId: venueId,
      cues: remappedCues,
      activeModal: 'none',
      statusMessage: `Arrived at ${venue.name}, ${venue.country}.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  startShowPlayback: (
    totalDuration,
    totalCues,
    presetName,
    acts,
    bypassInventoryCheck = false,
    isPyromusical = false,
  ) => {
    const state = get();
    if (state.cues.length === 0) {
      set({ statusMessage: 'Add cues, select a Preset Show, or upload a song before launching.' });
      return false;
    }

    const skipInventory = bypassInventoryCheck || state.gameMode === 'sandbox';
    const nextInventory = { ...state.inventory };

    if (!skipInventory) {
      const required: Record<string, number> = {};
      for (const cue of state.cues) {
        required[cue.itemId] = (required[cue.itemId] ?? 0) + 1;
      }
      for (const [itemId, needed] of Object.entries(required)) {
        const owned = state.inventory[itemId] ?? 0;
        if (owned < needed) {
          const item = FIREWORK_BY_ID[itemId];
          set({
            statusMessage: `Not enough ${item?.name ?? itemId} in stock (need ${needed}, have ${owned}). Switch to Sandbox Mode to fire any preset freely.`,
          });
          return false;
        }
      }
      for (const [itemId, needed] of Object.entries(required)) {
        nextInventory[itemId] = Math.max(0, (nextInventory[itemId] ?? 0) - needed);
      }
    }

    const firstAct = acts[0]?.name ?? 'Live Choreography';
    const activeBarges = getVenueBarges(state);
    const bargeFee =
      state.gameMode === 'tycoon' && !bypassInventoryCheck
        ? Math.min(state.cash, activeBarges.length * 40)
        : 0;
    const nextLedger =
      bargeFee > 0
        ? appendLedger(state.dailyLedger, {
            dayNumber: state.calendarDay.dayNumber,
            kind: 'show',
            label: `Barge Rigging Fee (${activeBarges.length} barges)`,
            amount: -bargeFee,
          })
        : state.dailyLedger;

    set({
      cash: Math.max(0, state.cash - bargeFee),
      dailyLedger: nextLedger,
      inventory: nextInventory,
      activeModal: 'none',
      lastShowReport: null,
      showPlayback: {
        isPlaying: true,
        isPaused: false,
        isPyromusical,
        elapsed: 0,
        totalDuration,
        cuesFired: 0,
        totalCues,
        liveSpectacle: 0,
        speedMultiplier: 1,
        currentActName: firstAct,
        presetName,
        acts,
      },
      statusMessage: `${presetName ?? 'Festival Show'} live over ${VENUES[state.activeVenueId].name}!`,
    });
    return true;
  },

  updateShowPlayback: (partial) => {
    set((state) => {
      const nextElapsed = partial.elapsed ?? state.showPlayback.elapsed;
      const actName =
        state.showPlayback.acts.length > 0
          ? findActForTime(state.showPlayback.acts, nextElapsed)
          : state.showPlayback.currentActName;
      return {
        showPlayback: {
          ...state.showPlayback,
          ...partial,
          currentActName: actName,
        },
      };
    });
  },

  setShowPaused: (paused) =>
    set((s) => ({ showPlayback: { ...s.showPlayback, isPaused: paused } })),

  setShowSpeed: (speed) =>
    set((s) => ({ showPlayback: { ...s.showPlayback, speedMultiplier: speed } })),

  stopShowPlayback: () =>
    set({
      showPlayback: { ...DEFAULT_PLAYBACK },
      statusMessage: 'Festival show stopped.',
    }),

  completeShowPlayback: (cuesFiredList, judgeScores) => {
    const state = get();
    const venue = VENUES[state.activeVenueId];
    const isSandbox = state.gameMode === 'sandbox';
    const pyroTechLevel = state.staff.pyro_tech.hired ? state.staff.pyro_tech.level : 0;
    const choreoLevel = state.staff.choreographer.hired ? state.staff.choreographer.level : 0;

    const effects = new Set(cuesFiredList.map((c) => FIREWORK_BY_ID[c.itemId]?.geometryType ?? FIREWORK_BY_ID[c.itemId]?.effectType));
    const origins = new Set(cuesFiredList.map((c) => FIREWORK_BY_ID[c.itemId]?.origin));
    const salts = new Set(cuesFiredList.map((c) => c.chemicalId));
    const bargesUsed = new Set(cuesFiredList.map((c) => c.bargeId));

    const techBoost = 1 + pyroTechLevel * 0.04;
    const varietyScore =
      judgeScores?.varietyScore ??
      Math.min(
        100,
        Math.round((effects.size * 12 + origins.size * 9 + salts.size * 8 + bargesUsed.size * 7) * techBoost),
      );
    const maxTime = Math.max(6, ...cuesFiredList.map((c) => c.timeSeconds));
    const lateCount = cuesFiredList.filter((c) => c.timeSeconds >= maxTime * 0.72).length;
    const density = cuesFiredList.length / Math.max(1, maxTime / 2.4);
    const pacingScore = Math.min(100, Math.round((density * 26 + lateCount * 5) * techBoost));
    const caliberPower = cuesFiredList.reduce((acc, c) => acc + c.caliberInches * c.caliberInches, 0);
    const spectacleScore = Math.min(100, Math.round(Math.sqrt(caliberPower) * 3.2 * techBoost));

    const totalScore = judgeScores
      ? judgeScores.overall
      : Math.round(varietyScore * 0.35 + pacingScore * 0.3 + spectacleScore * 0.35);
    const scoreFactor = Math.max(0.25, totalScore / 100);
    const eventMult = state.nightEvent.payoutMultiplier;
    const staffPayoutMult = 1 + pyroTechLevel * 0.06 + choreoLevel * 0.08;
    const basePayout = isSandbox
      ? 0
      : Math.round(
          (venue.baseContractPayout * (0.45 + 0.55 * scoreFactor) +
            venue.maxBonusPayout * scoreFactor * scoreFactor) *
            staffPayoutMult *
            eventMult,
        );

    let vipContractCompleted: string | null = null;
    let vipBonusPayout = 0;
    let vipRepBonus = 0;
    let nextVipContract = state.activeVipContract;

    if (state.activeVipContract) {
      const vc = state.activeVipContract;
      const hasRequiredSalt = cuesFiredList.some((c) => c.chemicalId === vc.requiredChemical);
      const metShells = cuesFiredList.length >= vc.requiredMinShells;
      const metDuration = maxTime >= vc.requiredMinDurationSec - 2;
      if (hasRequiredSalt && metShells && metDuration) {
        vipContractCompleted = vc.eventTitle;
        vipBonusPayout = isSandbox ? 0 : vc.bonusPayout;
        vipRepBonus = isSandbox ? 0 : vc.bonusReputation;
        nextVipContract = null;
      }
    }

    let tournamentCompleted: string | null = null;
    let tournamentBonusCash = 0;
    let tournamentRepBonus = 0;
    let tournamentUnlockBonus = 0;
    let nextCompletedTours = state.completedTournamentIds;
    const activeTour = WORLD_TOURNAMENTS.find((t) => t.id === state.activeTournamentId);
    if (activeTour && activeTour.venueId === venue.id && totalScore >= activeTour.minScoreForMedal) {
      const meetsSalt =
        !activeTour.requiredChemical || cuesFiredList.some((c) => c.chemicalId === activeTour.requiredChemical);
      const meetsOrigin =
        !activeTour.requiredOrigin || origins.has(activeTour.requiredOrigin);
      const meetsDur = maxTime >= activeTour.targetDurationSec - 5;
      const wholesaleCost = cuesFiredList.reduce(
        (sum, c) => sum + (FIREWORK_BY_ID[c.itemId]?.wholesaleCost ?? 0),
        0,
      );
      const meetsBudget = !activeTour.budgetCap || wholesaleCost <= activeTour.budgetCap;
      if (meetsSalt && meetsOrigin && meetsDur && meetsBudget) {
        tournamentCompleted = activeTour.title;
        tournamentBonusCash = isSandbox ? 0 : activeTour.rewardCash;
        tournamentRepBonus = isSandbox ? 0 : activeTour.rewardStars;
        tournamentUnlockBonus = activeTour.rewardUnlockPoints;
        if (!nextCompletedTours.includes(activeTour.id)) {
          nextCompletedTours = [...nextCompletedTours, activeTour.id];
        }
      }
    }

    const unlockPointsEarned = (judgeScores?.unlockPoints ?? Math.round(totalScore * 0.9)) + tournamentUnlockBonus;
    const xpEarned = (judgeScores?.xpEarned ?? Math.round(totalScore * 1.4)) + (tournamentCompleted ? 120 : 0);
    const payout = basePayout + vipBonusPayout + tournamentBonusCash;
    const reputationGain = isSandbox
      ? 0
      : Math.round((0.1 + 0.28 * scoreFactor + vipRepBonus + tournamentRepBonus) * 100) / 100;

    const grade = judgeScores?.grade ?? (totalScore >= 88 ? 'S' : totalScore >= 75 ? 'A' : totalScore >= 60 ? 'B' : 'C');
    const wonARank = grade === 'A' || grade === 'S';
    const newTrophy: TrophyRecord = {
      id: generateId('trophy'),
      title: tournamentCompleted ?? `${venue.name} Showcase`,
      venueName: venue.name,
      grade,
      score: totalScore,
      timestamp: Date.now(),
    };
    const nextTrophies = [newTrophy, ...state.trophies].slice(0, 24);

    const report: ShowReport = {
      venueId: venue.id,
      venueName: venue.name,
      shellsFired: cuesFiredList.length,
      varietyScore,
      pacingScore,
      spectacleScore,
      totalScore,
      payout,
      reputationGain,
      vipContractCompleted,
      vipBonusPayout,
      judge: judgeScores,
      tournamentCompleted,
      tournamentBonusCash,
      nightEventBonus: eventMult > 1 ? `${state.nightEvent.title} (${state.nightEvent.bonusLabel})` : null,
      unlockPointsEarned,
      xpEarned,
      bestWindowStartSec: judgeScores?.bestWindowStartSec ?? Math.max(0, Math.round(maxTime - 15)),
      replayTotalDuration: Math.max(15, Math.round(maxTime + 3)),
      timestamp: Date.now(),
    };

    const nextRep = Math.min(5.0, Math.round((state.reputation + reputationGain) * 100) / 100);
    const nextLedger =
      payout > 0
        ? appendLedger(state.dailyLedger, {
            dayNumber: state.calendarDay.dayNumber,
            kind: 'show',
            label: `${venue.name} Show (Grade ${grade})`,
            amount: payout,
          })
        : state.dailyLedger;

    set({
      cash: state.cash + payout,
      reputation: nextRep,
      careerXp: state.careerXp + xpEarned,
      aRankWins: state.aRankWins + (wonARank ? 1 : 0),
      showsCompleted: state.showsCompleted + 1,
      unlockPoints: state.unlockPoints + unlockPointsEarned,
      completedTournamentIds: nextCompletedTours,
      trophies: nextTrophies,
      dailyLedger: nextLedger,
      activeVipContract: nextVipContract,
      showPlayback: { ...DEFAULT_PLAYBACK },
      lastShowReport: report,
      hypeComboLabel: null,
      statusMessage: tournamentCompleted
        ? `Contract Won: ${tournamentCompleted}! Grade ${grade} · +${xpEarned} XP.`
        : vipContractCompleted
          ? `VIP Contract "${vipContractCompleted}" fulfilled! Earned $${payout.toLocaleString()}.`
          : isSandbox
            ? `Sandbox Show complete! Grade ${grade} (${totalScore}/100) · +${xpEarned} XP.`
            : `Show complete! Grade ${grade} · +$${payout.toLocaleString()}, +${reputationGain.toFixed(2)}★ & +${xpEarned} XP.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return report;
  },

  setLiveHype: (hype, comboLabel) =>
    set({ crowdHype: Math.max(0, Math.min(100, hype)), hypeComboLabel: comboLabel }),

  selectTournament: (tournamentId) => {
    const t = WORLD_TOURNAMENTS.find((w) => w.id === tournamentId);
    set({
      activeTournamentId: tournamentId,
      statusMessage: t ? `Active Championship: ${t.title} (${t.badge})` : 'Cleared active tournament.',
    });
  },

  rotateNightEvent: () => {
    const nextEvt = rollNightEvent(get().nightEvent.kind);
    set({
      nightEvent: nextEvt,
      weatherPreset: nextEvt.weatherPreset,
      nightDepth: nextEvt.nightDepth,
      windStrength: nextEvt.windStrength,
      statusMessage: `Night Event: ${nextEvt.title} — ${nextEvt.bonusLabel}`,
    });
  },

  fulfillRushOrder: () => {
    const state = get();
    const rush = state.activeRushOrder;
    if (!rush) return false;
    const isSandbox = state.gameMode === 'sandbox';
    const have = state.inventory[rush.itemId] ?? 0;
    if (!isSandbox && have < rush.quantity) {
      set({
        statusMessage: `Need ${rush.quantity}× ${FIREWORK_BY_ID[rush.itemId]?.name ?? rush.itemId} to fill rush order (have ${have}).`,
      });
      return false;
    }
    const nextInv = isSandbox
      ? state.inventory
      : { ...state.inventory, [rush.itemId]: Math.max(0, have - rush.quantity) };
    set({
      inventory: nextInv,
      cash: state.cash + rush.payout,
      reputation: Math.min(5.0, Math.round((state.reputation + 0.14) * 100) / 100),
      unlockPoints: state.unlockPoints + 45,
      activeRushOrder: null,
      statusMessage: `Rush Order Fulfilled! "${rush.title}" paid $${rush.payout.toLocaleString()} (2x) + 45 pts!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  dismissRushOrder: () => set({ activeRushOrder: null }),

  saveCustomShell: (recipe) => {
    const created: CustomShellRecipe = {
      ...recipe,
      id: `custom_${Date.now().toString(36)}`,
      createdAt: Date.now(),
    };
    const next = [created, ...get().customShells].slice(0, 24);
    syncCustomShellsToCatalog(next);
    set({
      customShells: next,
      inventory: {
        ...get().inventory,
        [created.id]: Math.max(6, get().inventory[created.id] ?? 0),
      },
      statusMessage: `Saved Custom Shell "${created.name}" into catalog!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return created;
  },

  deleteCustomShell: (recipeId) => {
    const next = get().customShells.filter((r) => r.id !== recipeId);
    syncCustomShellsToCatalog(next);
    set({ customShells: next, statusMessage: 'Removed custom shell recipe.' });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  addFavoriteSnapshot: (snap) => {
    const entry: SavedMomentSnapshot = {
      ...snap,
      id: generateId('snap'),
      timestamp: Date.now(),
    };
    set({
      favoriteSnapshots: [entry, ...get().favoriteSnapshots].slice(0, 8),
      statusMessage: `Saved Favorite Moment Snapshot: "${entry.label}"`,
    });
  },

  deleteFavoriteSnapshot: (snapId) =>
    set({ favoriteSnapshots: get().favoriteSnapshots.filter((s) => s.id !== snapId) }),

  setLiveDeckOpen: (open) => set({ liveDeckOpen: open }),
  setArmedLivePadIdx: (idx) => set({ armedLivePadIdx: Math.max(0, Math.min(7, idx)) }),

  importSharedShow: (payload) => {
    if (payload.customShells && payload.customShells.length > 0) {
      const merged = [...payload.customShells, ...get().customShells].slice(0, 24);
      syncCustomShellsToCatalog(merged);
      set({ customShells: merged });
    }
    set({
      activeVenueId: payload.venueId,
      unlockedVenues: get().unlockedVenues.includes(payload.venueId)
        ? get().unlockedVenues
        : [...get().unlockedVenues, payload.venueId],
      cues: payload.cues,
      activeActs: payload.acts,
      activePresetId: null,
      statusMessage: `Imported "${payload.name}" (${payload.cues.length} cues) at ${VENUES[payload.venueId].name}!`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  setGraphicsQuality: (quality) => {
    set({
      graphicsQuality: quality,
      statusMessage: `Graphics preset set to ${quality.toUpperCase()}.`,
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  setShopOpen: (open) => {
    set({
      shopOpen: open,
      statusMessage: open
        ? 'Storefront OPEN — promenade customers are walking in!'
        : 'Storefront CLOSED — current checkout will finish; restock & reprice calmly.',
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  setAutoRestockThreshold: (threshold) => {
    const clamped = Math.max(1, Math.min(20, Math.round(threshold)));
    set({ autoRestockThreshold: clamped });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  buyDroneLicense: () => {
    const state = get();
    if (state.droneLicenseUnlocked) return false;
    const isSandbox = state.gameMode === 'sandbox';
    if (!isSandbox && state.reputation < DRONE_LICENSE_REQUIRED_STARS) {
      set({
        statusMessage: `Requires ${DRONE_LICENSE_REQUIRED_STARS.toFixed(1)}★ reputation for the DroneSwarmEmitter License.`,
      });
      return false;
    }
    const cost = isSandbox ? 0 : DRONE_LICENSE_COST;
    if (!isSandbox && state.cash < cost) {
      set({
        statusMessage: `Need $${cost.toLocaleString()} to acquire the DroneSwarmEmitter License.`,
      });
      return false;
    }
    set({
      cash: state.cash - cost,
      droneLicenseUnlocked: true,
      careerXp: state.careerXp + 180,
      statusMessage: 'DroneSwarmEmitter License unlocked! Hybrid 600-drone formations ready for national shows.',
    });
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
    return true;
  },

  setDiagnosticsOpen: (open) => set({ diagnosticsOpen: open }),

  setCleanCaptureMode: (enabled) => set({ cleanCaptureMode: enabled }),

  saveTimelineDraft: (titleOverride) => {
    writeTimelineDraftSnapshot(get(), titleOverride);
  },

  restoreTimelineDraft: () => {
    const draft = get().recoverableDraft ?? readRecoverableTimelineDraft();
    if (!draft || draft.cues.length === 0) {
      set({ recoverableDraft: null });
      return false;
    }
    set({
      activeVenueId: draft.venueId,
      cues: draft.cues,
      activePresetId: draft.presetId,
      recoverableDraft: null,
      statusMessage: `Restored unsaved show draft "${draft.title}" (${draft.cues.length} cues).`,
    });
    return true;
  },

  dismissTimelineDraft: () => {
    safeStorageRemove(TIMELINE_DRAFT_KEY);
    set({ recoverableDraft: null });
  },

  importValidatedShow: (imported, hasPairedAudio) => {
    const state = get();
    const targetVenue = imported.venueId && VENUES[imported.venueId] ? imported.venueId : state.activeVenueId;
    const audioNote =
      imported.audioFileName && !hasPairedAudio
        ? ` Pair local audio "${imported.audioFileName}" in the sequencer for full music sync.`
        : '';
    const skippedNote =
      imported.skippedCueCount > 0 ? ` (${imported.skippedCueCount} unrecognized cues skipped.)` : '';
    set({
      activeVenueId: targetVenue,
      cues: imported.cues,
      activePresetId: null,
      activeActs: [],
      statusMessage: `Imported "${imported.title}" (${imported.cues.length} cues).${skippedNote}${audioNote}`,
    });
    writeTimelineDraftSnapshot(get(), imported.title);
    const savedAt = writeSnapshot(get());
    set({ lastSavedAt: savedAt });
  },

  saveGame: (silent = false) => {
    const savedAt = writeSnapshot(get());
    set(silent ? { lastSavedAt: savedAt } : { lastSavedAt: savedAt, statusMessage: 'Progress saved to browser storage.' });
  },

  loadGame: () => {
    const snap = readSavedSnapshot();
    if (!snap) {
      set({ statusMessage: 'No saved empire found yet.' });
      return false;
    }
    const loadedStaff = createInitialStaff();
    if (snap.hiredStaffRoles) {
      for (const r of snap.hiredStaffRoles) {
        if (loadedStaff[r]) loadedStaff[r].hired = true;
      }
    }
    if (snap.staffLevels) {
      for (const [role, lv] of Object.entries(snap.staffLevels)) {
        const r = role as StaffRole;
        if (loadedStaff[r] && typeof lv === 'number') {
          loadedStaff[r].level = Math.max(1, Math.min(loadedStaff[r].maxLevel, Math.round(lv)));
        }
      }
    }
    if (snap.staffAutoPilot) {
      for (const [role, enabled] of Object.entries(snap.staffAutoPilot)) {
        const r = role as StaffRole;
        if (loadedStaff[r] && typeof enabled === 'boolean') {
          loadedStaff[r].autoPilotEnabled = enabled;
        }
      }
    }
    const loadedUpgrades = snap.shopUpgrades ?? [];
    const loadedStoreTier = snap.storeTier ?? 1;
    const loadedCaliberTier = snap.caliberTier ?? 1;
    const loadedRigTier = snap.rigTier ?? 1;
    const loadedSlots = snap.displayTableSlots ?? createInitialDisplaySlots(snap.inventory);
    const loadedOverrides = snap.itemPriceOverrides ?? {};
    const loadedCombos = snap.partyCombos ?? [];
    const loadedRegulars = snap.regularCustomers ?? createInitialRegulars();
    const loadedCal = snap.calendarDay ?? createInitialBusinessDay();
    const loadedDeals = snap.flashDeals ?? generateDailyFlashDeals(loadedCaliberTier, loadedCal.dayNumber);
    const loadedLedger = snap.dailyLedger ?? createInitialLedger();
    set({
      gameMode: snap.gameMode,
      cash: snap.cash,
      reputation: snap.reputation,
      careerXp: snap.careerXp ?? 0,
      storeTier: loadedStoreTier,
      caliberTier: loadedCaliberTier,
      rigTier: loadedRigTier,
      aRankWins: snap.aRankWins ?? 0,
      totalSalesCount: snap.totalSalesCount,
      showsCompleted: snap.showsCompleted,
      inventory: snap.inventory,
      markupMultiplier: snap.markupMultiplier,
      activeVenueId: snap.activeVenueId,
      unlockedVenues: snap.unlockedVenues,
      customBargesByVenue: snap.customBargesByVenue,
      weatherPreset: snap.weatherPreset,
      nightDepth: snap.nightDepth,
      windStrength: snap.windStrength,
      staff: loadedStaff,
      shopUpgrades: loadedUpgrades,
      pyroSyncOffsetMs: snap.pyroSyncOffsetMs ?? 0,
      cues: snap.cues,
      displayTableSlots: loadedSlots,
      itemPriceOverrides: loadedOverrides,
      partyCombos: loadedCombos,
      regularCustomers: loadedRegulars,
      pendingShipments: snap.pendingShipments ?? [],
      flashDeals: loadedDeals,
      calendarDay: loadedCal,
      dailyLedger: loadedLedger,
      graphicsQuality: snap.graphicsQuality ?? 'high',
      shopOpen: snap.shopOpen ?? true,
      autoRestockThreshold: snap.autoRestockThreshold ?? 4,
      droneLicenseUnlocked: Boolean(snap.droneLicenseUnlocked),
      lastCounterActionFeedback: null,
      activeOrder: createCustomerOrder(
        snap.reputation,
        snap.inventory,
        loadedUpgrades,
        false,
        loadedStoreTier,
        loadedCaliberTier,
        loadedStaff.cashier.hired ? loadedStaff.cashier.level : 0,
        {
          calendarDay: loadedCal,
          regularCustomers: loadedRegulars,
          partyCombos: loadedCombos,
          displayTableSlots: loadedSlots,
          markupMultiplier: snap.markupMultiplier,
          itemPriceOverrides: loadedOverrides,
          isSandbox: snap.gameMode === 'sandbox',
        },
      ),
      shopSim: createInitialShopSim(true),
      lastSavedAt: snap.savedAt,
      statusMessage: 'Loaded saved Pyro Empire career.',
    });
    return true;
  },

  resetGame: () => {
    safeStorageRemove(STORAGE_KEY);
    safeStorageRemove(LEGACY_STORAGE_KEY);
    safeStorageRemove(TIMELINE_DRAFT_KEY);
    const freshInv = { ...INITIAL_INVENTORY };
    const freshCal = createInitialBusinessDay();
    const freshRegulars = createInitialRegulars();
    const freshDisplaySlots = createInitialDisplaySlots(freshInv);
    const starterBarges = getVenueBarges({
      activeVenueId: 'manila_bay',
      customBargesByVenue: {},
      gameMode: 'tycoon',
      rigTier: 1,
    });
    activeRestockPlan = null;
    set({
      gameMode: 'tycoon',
      cash: 300,
      reputation: 1.0,
      careerXp: 0,
      storeTier: 1,
      caliberTier: 1,
      rigTier: 1,
      aRankWins: 0,
      totalSalesCount: 0,
      showsCompleted: 0,
      inventory: freshInv,
      markupMultiplier: 1.15,
      activeVenueId: 'manila_bay',
      unlockedVenues: ['manila_bay'],
      customBargesByVenue: {},
      weatherPreset: 'clear',
      nightDepth: 0.72,
      windStrength: 0.25,
      staff: createInitialStaff(),
      shopUpgrades: [],
      activeVipContract: null,
      lastSaleFeedback: null,
      displayTableSlots: freshDisplaySlots,
      itemPriceOverrides: {},
      partyCombos: [],
      regularCustomers: freshRegulars,
      pendingShipments: [],
      flashDeals: generateDailyFlashDeals(1, freshCal.dayNumber),
      calendarDay: freshCal,
      dailyLedger: createInitialLedger(),
      lastCounterActionFeedback: null,
      shopSim: createInitialShopSim(true),
      shopOpen: true,
      autoRestockThreshold: 4,
      droneLicenseUnlocked: false,
      recoverableDraft: null,
      activeOrder: createCustomerOrder(1.0, freshInv, [], false, 1, 1, 0, {
        calendarDay: freshCal,
        regularCustomers: freshRegulars,
        partyCombos: [],
        displayTableSlots: freshDisplaySlots,
        markupMultiplier: 1.15,
        itemPriceOverrides: {},
        allowInspector: false,
        isSandbox: false,
      }),
      cues: createInitialCues(starterBarges),
      activePresetId: null,
      activeActs: [],
      pyroSyncOffsetMs: 0,
      lastChoreoSeed: null,
      lastChoreoCueCount: 0,
      cameraMode: 'walk',
      autoDirector: false,
      activeCameraPreset: null,
      photoMode: false,
      photoSettings: { ...DEFAULT_PHOTO_SETTINGS },
      activeModal: 'none',
      showPlayback: { ...DEFAULT_PLAYBACK },
      lastShowReport: null,
      lastSavedAt: null,
      crowdHype: 42,
      hypeComboLabel: null,
      unlockPoints: 0,
      activeTournamentId: WORLD_TOURNAMENTS[0]?.id ?? null,
      completedTournamentIds: [],
      nightEvent: NIGHT_EVENTS[0],
      activeRushOrder: null,
      customShells: [],
      trophies: [],
      favoriteSnapshots: [],
      liveDeckOpen: false,
      armedLivePadIdx: 0,
      statusMessage: 'Career reset to $300 Sidewalk Stall at Manila Bay.',
    });
  },
}));
