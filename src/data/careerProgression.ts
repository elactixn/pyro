import {
  CaliberTier,
  GameState,
  NextGoalMilestone,
  RigTier,
  StaffMemberState,
  StoreTier,
} from '../types/pyro';

export interface StoreTierSpec {
  tier: StoreTier;
  name: string;
  shortName: string;
  cost: number;
  requiredStars: number;
  retailMarginBonus: number;
  patienceBonusSec: number;
  vipChanceBonus: number;
  description: string;
  features: string[];
}

export const STORE_TIERS: StoreTierSpec[] = [
  {
    tier: 1,
    name: 'Sidewalk Pop-Up Stall',
    shortName: 'Tier 1 · Stall',
    cost: 0,
    requiredStars: 1.0,
    retailMarginBonus: 0,
    patienceBonusSec: 0,
    vipChanceBonus: 0,
    description:
      'Humble folding table under a canvas tarp canopy with a bare hanging bulb and wooden crate display.',
    features: ['Folding Table & Tarp Canopy', 'Crate Rack Display', '1 Cashier Spot'],
  },
  {
    tier: 2,
    name: 'Neighborhood Pyro Shop',
    shortName: 'Tier 2 · Shop',
    cost: 950,
    requiredStars: 1.35,
    retailMarginBonus: 0.1,
    patienceBonusSec: 12,
    vipChanceBonus: 0.05,
    description:
      'Enclosed neighborhood storefront with safety signage, illuminated glass counter, and rear storage bay.',
    features: ['Enclosed Kiosk & Safety Signage', 'Lit Glass Counter (+10% Margin)', 'Rear Crate Storage'],
  },
  {
    tier: 3,
    name: 'Corner Showroom',
    shortName: 'Tier 3 · Showroom',
    cost: 3800,
    requiredStars: 2.15,
    retailMarginBonus: 0.22,
    patienceBonusSec: 22,
    vipChanceBonus: 0.1,
    description:
      'Expanded double-glass showroom with illuminated sign fascia, organized caliber bays, and 2 checkout desks.',
    features: ['Double Glass Storefront', 'Organized Caliber Bays (+22% Margin)', '2 Checkout Counters'],
  },
  {
    tier: 4,
    name: 'Flagship Pyrotechnic Boutique',
    shortName: 'Tier 4 · Boutique',
    cost: 12500,
    requiredStars: 3.15,
    retailMarginBonus: 0.36,
    patienceBonusSec: 32,
    vipChanceBonus: 0.18,
    description:
      'Luxury travertine & brushed-bronze promenade boutique featuring Hanabi vitrines, client desk, and trophy wall.',
    features: ['Travertine & Bronze Facade', 'Hanabi Vitrines (+36% Margin)', 'Client Consultation & Trophy Wall'],
  },
  {
    tier: 5,
    name: 'Grand Pyro Empire HQ',
    shortName: 'Tier 5 · Empire HQ',
    cost: 36000,
    requiredStars: 4.2,
    retailMarginBonus: 0.52,
    patienceBonusSec: 45,
    vipChanceBonus: 0.26,
    description:
      'Iconic waterfront headquarters with glowing gold/cyan architectural crown, VIP festival director terrace, and 12-trophy gallery.',
    features: ['Waterfront Architectural Crown', 'VIP Upper Lounge (+52% Margin)', '12-Championship Trophy Gallery'],
  },
  {
    tier: 6,
    name: 'International Pyro Pavilion & VIP Lounge',
    shortName: 'Tier 6 · Pavilion',
    cost: 78000,
    requiredStars: 4.65,
    retailMarginBonus: 0.68,
    patienceBonusSec: 60,
    vipChanceBonus: 0.34,
    description:
      'World-class waterfront pavilion with illuminated glass display galleries, bulk pallet bay, motorized workbench, LED marquee, and VIP Contract Lounge.',
    features: [
      'VIP Contract Lounge & Mezzanine (+68% Margin)',
      'Motorized Workbench & Bulk Pallet Bay',
      'Illuminated Glass Galleries & Neon Crown',
    ],
  },
];

export const DRONE_LICENSE_COST = 9500;
export const DRONE_LICENSE_REQUIRED_STARS = 3.0;

export interface ContractLadderStage {
  id: string;
  stageNumber: number;
  title: string;
  tierLabel: string;
  subtitle: string;
  requiredStars: number;
  requiredStoreTier: StoreTier;
  unlocksSummary: string;
  featuredShowLabel: string;
  targetPresetId?: string;
}

export const CONTRACT_LADDER: ContractLadderStage[] = [
  {
    id: 'barangay_fiesta',
    stageNumber: 1,
    title: 'Barangay Fiesta Shows',
    tierLabel: 'Tier I · Local',
    subtitle: 'Starter fountains, 2"–4" peonies & single bay barge celebrations.',
    requiredStars: 1.0,
    requiredStoreTier: 1,
    unlocksSummary: '2"–4" Fountains & Peonies · 1–2 Barges',
    featuredShowLabel: 'Neighborhood Fiesta Showcase',
  },
  {
    id: 'city_waterfronts',
    stageNumber: 2,
    title: 'City Waterfronts',
    tierLabel: 'Tier II · Municipal',
    subtitle: 'Synchronized multi-barge harbor shows with 6"–8" festival shells & W/V/Z comet fans.',
    requiredStars: 2.2,
    requiredStoreTier: 3,
    unlocksSummary: '6"–8" Festival Shells · 4–6 Barges',
    featuredShowLabel: 'Manila Bay & Montreal Waterfronts',
  },
  {
    id: 'national_celebrations',
    stageNumber: 3,
    title: 'National Celebrations',
    tierLabel: 'Tier III · National',
    subtitle: 'Full 4:25 bayfront pyromusical productions pairing 12" hero shells with Hybrid Drone Light Formations.',
    requiredStars: 3.2,
    requiredStoreTier: 4,
    unlocksSummary: '10"–12" Hanabi · DroneSwarmEmitter License · 7+ Barges',
    featuredShowLabel: 'Piliin Mo Ang Pilipinas — Kasaysayan at Liwanag',
    targetPresetId: 'piliin_mo_ang_pilipinas',
  },
  {
    id: 'international_invitational',
    stageNumber: 4,
    title: 'International Invitational',
    tierLabel: 'Tier IV · World Cup',
    subtitle: 'Championship 16" Yonshakudama titans across 14-barge fleets in Manila, Sydney, Tokyo, Dubai & Montreal.',
    requiredStars: 4.3,
    requiredStoreTier: 6,
    unlocksSummary: '16" Yonshakudama · 14-Barge SMPTE Fleet · VIP Pavilion',
    featuredShowLabel: '2026 PIPC · Sydney · Tokyo · Dubai · Montreal',
    targetPresetId: 'pipc_2026_philippines',
  },
];

export interface CaliberTierSpec {
  tier: CaliberTier;
  name: string;
  rangeLabel: string;
  maxCaliberInches: number;
  cost: number;
  requiredStars: number;
  description: string;
}

export const CALIBER_TIERS: CaliberTierSpec[] = [
  {
    tier: 1,
    name: 'Consumer & Fiesta Permit',
    rangeLabel: 'Sparklers · Fountains · 2"–3"',
    maxCaliberInches: 3.5,
    cost: 0,
    requiredStars: 1.0,
    description: 'Starter permit covering fountains, roman candles, 25-shot cakes, and 2"–3" display shells.',
  },
  {
    tier: 2,
    name: 'Mid-Caliber Display License',
    rangeLabel: '4"–5" Aerial Shells',
    maxCaliberInches: 5.5,
    cost: 650,
    requiredStars: 1.4,
    description: 'Authorizes 4"–5" peonies, crossettes, dahlias, water shells, and regional fiesta mortars.',
  },
  {
    tier: 3,
    name: 'Heavy Festival Shell Permit',
    rangeLabel: '6"–8" Festival Shells',
    maxCaliberInches: 8.5,
    cost: 2400,
    requiredStars: 2.2,
    description: 'Unlocks 6"–8" weeping willows, kamuros, brocade crowns, waterfalls, and multi-break cylinders.',
  },
  {
    tier: 4,
    name: 'Master Hanabi Certification',
    rangeLabel: '10"–12" Hanabi Shells',
    maxCaliberInches: 12.5,
    cost: 7500,
    requiredStars: 3.2,
    description: 'High-altitude 10"–12" Japanese Hanabi, ghost shells, giant katamono hearts, and rings.',
  },
  {
    tier: 5,
    name: 'Grand Yonshakudama Charter',
    rangeLabel: '16" Yonshakudama & Multi-Breaks',
    maxCaliberInches: 24,
    cost: 19000,
    requiredStars: 4.2,
    description: 'Full international pyrotechnic authority for 16" Yonshakudama titans and championship cylinders.',
  },
];

export interface RigTierSpec {
  tier: RigTier;
  name: string;
  controllerName: string;
  maxBarges: number;
  cost: number;
  requiredStars: number;
  description: string;
}

export const RIG_TIERS: RigTierSpec[] = [
  {
    tier: 1,
    name: '1 Pier Tube Rack',
    controllerName: 'Manual Fuse Board',
    maxBarges: 1,
    cost: 0,
    requiredStars: 1.0,
    description: 'Single local pier tube rack with manual ignition board for starter neighborhood shows.',
  },
  {
    tier: 2,
    name: '2 Small Harbor Barges',
    controllerName: 'Wireless Relay Module',
    maxBarges: 2,
    cost: 800,
    requiredStars: 1.3,
    description: 'Dual moored harbor barges with wireless relay ignition for mirrored left/right pairs.',
  },
  {
    tier: 3,
    name: '4-Barge Symmetrical Array',
    controllerName: 'DMX-512 Cue Controller',
    maxBarges: 4,
    cost: 2900,
    requiredStars: 2.1,
    description: 'Four synchronized offshore steel barges driven by a precision DMX-512 firing desk.',
  },
  {
    tier: 4,
    name: '6-Barge Timecode Fleet',
    controllerName: 'Digital Timecode Module',
    maxBarges: 6,
    cost: 8500,
    requiredStars: 3.1,
    description: 'Six-barge wide bay array with digital timecode sync for sweeping fans and V-waves.',
  },
  {
    tier: 5,
    name: 'Championship Bay Fleet (8–14)',
    controllerName: 'Satellite SMPTE Network',
    maxBarges: 14,
    cost: 22000,
    requiredStars: 4.1,
    description: 'Full 8–14 barge international festival network with sub-millisecond SMPTE firing precision.',
  },
];

export interface ReputationTitleSpec {
  rank: number;
  title: string;
  minStars: number;
  accentHex: string;
}

export const REPUTATION_TITLES: ReputationTitleSpec[] = [
  { rank: 1, title: 'Street Seller', minStars: 1.0, accentHex: '#94A3B8' },
  { rank: 2, title: 'Backyard Pyro', minStars: 1.6, accentHex: '#34D399' },
  { rank: 3, title: 'Licensed Technician', minStars: 2.3, accentHex: '#38BDF8' },
  { rank: 4, title: 'City Showrunner', minStars: 3.1, accentHex: '#A78BFA' },
  { rank: 5, title: 'National Champion', minStars: 4.0, accentHex: '#F5A623' },
  { rank: 6, title: 'Grand Pyromusical Maestro', minStars: 4.7, accentHex: '#FCD34D' },
];

export function getStoreTierSpec(tier: StoreTier): StoreTierSpec {
  return STORE_TIERS[Math.max(0, Math.min(STORE_TIERS.length - 1, tier - 1))];
}

export function getCaliberTierSpec(tier: CaliberTier): CaliberTierSpec {
  return CALIBER_TIERS[Math.max(0, Math.min(CALIBER_TIERS.length - 1, tier - 1))];
}

export function getRigTierSpec(tier: RigTier): RigTierSpec {
  return RIG_TIERS[Math.max(0, Math.min(RIG_TIERS.length - 1, tier - 1))];
}

export function getReputationTitle(reputation: number): ReputationTitleSpec {
  let current = REPUTATION_TITLES[0];
  for (const spec of REPUTATION_TITLES) {
    if (reputation >= spec.minStars) {
      current = spec;
    }
  }
  return current;
}

export function getRequiredCaliberTier(caliberInches: number): CaliberTier {
  if (caliberInches <= 3.5) return 1;
  if (caliberInches <= 5.5) return 2;
  if (caliberInches <= 8.5) return 3;
  if (caliberInches <= 12.5) return 4;
  return 5;
}

export function isItemUnlockedForCaliberTier(
  caliberInches: number,
  caliberTier: CaliberTier,
  isSandbox: boolean,
): boolean {
  if (isSandbox) return true;
  return caliberInches <= getCaliberTierSpec(caliberTier).maxCaliberInches;
}

export function getMaxBargesForRig(rigTier: RigTier, isSandbox: boolean): number {
  if (isSandbox) return 14;
  return getRigTierSpec(rigTier).maxBarges;
}

export function getStaffUpgradeCost(member: StaffMemberState): number {
  return Math.round(member.upgradeBaseCost * Math.pow(1.65, Math.max(0, member.level - 1)));
}

export function getStaffEffectiveWage(member: StaffMemberState): number {
  return Math.round(member.wagePerMin * (1 + (member.level - 1) * 0.25));
}

export function computeNextMilestone(
  state: Pick<
    GameState,
    | 'gameMode'
    | 'cash'
    | 'reputation'
    | 'storeTier'
    | 'caliberTier'
    | 'rigTier'
    | 'staff'
    | 'unlockedVenues'
    | 'aRankWins'
    | 'showsCompleted'
    | 'droneLicenseUnlocked'
  >,
): NextGoalMilestone {
  if (state.gameMode === 'sandbox') {
    return {
      id: 'sandbox_free',
      title: 'Sandbox Creative Studio',
      subtitle: 'All 5 cities, 14 barges & 1,000+ shells unlocked',
      progressLabel: 'Free Play',
      targetModal: 'sequencer',
      targetCameraPreset: 'promenade',
      ready: true,
    };
  }

  // 1. Hire first Cashier for steady retail flow
  if (!state.staff.cashier.hired) {
    const cost = state.staff.cashier.hireCost;
    const ready = state.cash >= cost;
    return {
      id: 'hire_cashier',
      title: 'Hire First Cashier',
      subtitle: 'Automate stall checkout & boost turnover',
      progressLabel: ready ? 'Ready to Hire!' : `$${Math.min(state.cash, cost).toLocaleString()} / $${cost.toLocaleString()}`,
      targetModal: 'shop',
      targetShopTab: 'staff',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 2. Unlock 4"-5" Shell License
  if (state.caliberTier < 2) {
    const spec = getCaliberTierSpec(2);
    const ready = state.cash >= spec.cost && state.reputation >= spec.requiredStars;
    return {
      id: 'caliber_2',
      title: 'Unlock 4"–5" Shell License',
      subtitle: `${spec.requiredStars.toFixed(1)}★ & $${spec.cost.toLocaleString()} for mid-caliber aerials`,
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, spec.cost).toLocaleString()}/$${spec.cost} · ${state.reputation.toFixed(1)}/${spec.requiredStars.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 3. Upgrade to 2 Small Harbor Barges
  if (state.rigTier < 2) {
    const spec = getRigTierSpec(2);
    const ready = state.cash >= spec.cost && state.reputation >= spec.requiredStars;
    return {
      id: 'rig_2',
      title: 'Upgrade to 2-Barge Rig',
      subtitle: 'Unlock Wireless Relay & mirrored bursts',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, spec.cost).toLocaleString()}/$${spec.cost} · ${state.reputation.toFixed(1)}/${spec.requiredStars.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'promenade',
      ready,
    };
  }

  // 4. Upgrade to Tier 2 Neighborhood Pyro Shop
  if (state.storeTier < 2) {
    const spec = getStoreTierSpec(2);
    const ready = state.cash >= spec.cost && state.reputation >= spec.requiredStars;
    return {
      id: 'store_2',
      title: `Save $${spec.cost.toLocaleString()} for Tier 2 Shop`,
      subtitle: 'Upgrade from Stall to Neighborhood Pyro Shop',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, spec.cost).toLocaleString()}/$${spec.cost} · ${state.reputation.toFixed(1)}/${spec.requiredStars.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 5. Win 1 A-Rank Contract
  if (state.aRankWins < 1) {
    return {
      id: 'first_a_rank',
      title: 'Win 1 A-Rank Contract',
      subtitle: 'Score 75+ on a live show or pyromusical',
      progressLabel: `${state.showsCompleted} shows run`,
      targetModal: 'sequencer',
      targetCameraPreset: 'promenade',
      ready: true,
    };
  }

  // 6. Unlock Montreal Old Port (Stage 2)
  if (!state.unlockedVenues.includes('montreal_old_port')) {
    const ready = state.cash >= 3200 && state.reputation >= 2.0;
    return {
      id: 'venue_montreal',
      title: 'Unlock Montreal Old Port',
      subtitle: 'Stage 2 Regional Cup · 2.0★ & $3,200',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, 3200).toLocaleString()}/$3,200 · ${state.reputation.toFixed(1)}/2.0★`,
      targetModal: 'venues',
      targetVenueId: 'montreal_old_port',
      targetCameraPreset: 'promenade',
      ready,
    };
  }

  // 7. Unlock 6"-8" Shell Permit
  if (state.caliberTier < 3) {
    const spec = getCaliberTierSpec(3);
    const ready = state.cash >= spec.cost && state.reputation >= spec.requiredStars;
    return {
      id: 'caliber_3',
      title: 'Unlock 6"–8" Shell License',
      subtitle: 'Kamuros, Brocade Crowns & Waterfalls',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, spec.cost).toLocaleString()}/$${spec.cost.toLocaleString()} · ${state.reputation.toFixed(1)}/${spec.requiredStars.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 8. Upgrade to Tier 3 Corner Showroom
  if (state.storeTier < 3) {
    const spec = getStoreTierSpec(3);
    const ready = state.cash >= spec.cost && state.reputation >= spec.requiredStars;
    return {
      id: 'store_3',
      title: 'Expand to Corner Showroom',
      subtitle: 'Tier 3 · Double glass storefront & +22% margin',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, spec.cost).toLocaleString()}/$${spec.cost.toLocaleString()} · ${state.reputation.toFixed(1)}/${spec.requiredStars.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 9. Hire Show Choreographer
  if (!state.staff.choreographer.hired) {
    const cost = state.staff.choreographer.hireCost;
    const ready = state.cash >= cost;
    return {
      id: 'hire_choreographer',
      title: 'Hire Show Choreographer',
      subtitle: 'Boost Beat Sync precision, Hype & payouts',
      progressLabel: ready ? 'Ready to Hire!' : `$${Math.min(state.cash, cost).toLocaleString()}/$${cost.toLocaleString()}`,
      targetModal: 'shop',
      targetShopTab: 'staff',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 10. Unlock Dubai Waterfront (Stage 3)
  if (!state.unlockedVenues.includes('dubai_waterfront')) {
    const ready = state.cash >= 9500 && state.reputation >= 3.0;
    return {
      id: 'venue_dubai',
      title: 'Unlock Dubai Waterfront',
      subtitle: 'Stage 3 Corporate & Electronic Gala · 3.0★',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, 9500).toLocaleString()}/$9,500 · ${state.reputation.toFixed(1)}/3.0★`,
      targetModal: 'venues',
      targetVenueId: 'dubai_waterfront',
      targetCameraPreset: 'promenade',
      ready,
    };
  }

  // 11. Upgrade to Tier 4 Flagship Boutique
  if (state.storeTier < 4) {
    const spec = getStoreTierSpec(4);
    const ready = state.cash >= spec.cost && state.reputation >= spec.requiredStars;
    return {
      id: 'store_4',
      title: 'Build Flagship Boutique',
      subtitle: 'Tier 4 Luxury Showroom & Trophy Wall',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, spec.cost).toLocaleString()}/$${spec.cost.toLocaleString()} · ${state.reputation.toFixed(1)}/${spec.requiredStars.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 11b. Hire Store Manager for hands-free wholesale restocking
  if (state.storeTier >= 4 && state.staff.store_manager && !state.staff.store_manager.hired) {
    const cost = state.staff.store_manager.hireCost;
    const ready = state.cash >= cost && state.reputation >= 3.2;
    return {
      id: 'hire_store_manager',
      title: 'Hire Store Manager',
      subtitle: 'Auto-order wholesale restocks while you direct shows',
      progressLabel: ready
        ? 'Ready to Hire!'
        : `$${Math.min(state.cash, cost).toLocaleString()}/$${cost.toLocaleString()} · ${state.reputation.toFixed(1)}/3.2★`,
      targetModal: 'shop',
      targetShopTab: 'staff',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 11c. Unlock DroneSwarmEmitter License for hybrid national shows
  if (!state.droneLicenseUnlocked && state.storeTier >= 4) {
    const ready = state.cash >= DRONE_LICENSE_COST && state.reputation >= DRONE_LICENSE_REQUIRED_STARS;
    return {
      id: 'drone_license',
      title: 'Unlock DroneSwarmEmitter License',
      subtitle: 'Add 600-drone Philippine sky formations to shows',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, DRONE_LICENSE_COST).toLocaleString()}/$${DRONE_LICENSE_COST.toLocaleString()} · ${state.reputation.toFixed(1)}/${DRONE_LICENSE_REQUIRED_STARS.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'promenade',
      ready,
    };
  }

  // 12. Unlock Tokyo Sumidagawa (Stage 4)
  if (!state.unlockedVenues.includes('tokyo_sumidagawa')) {
    const ready = state.cash >= 21000 && state.reputation >= 3.8;
    return {
      id: 'venue_tokyo',
      title: 'Unlock Tokyo Sumidagawa',
      subtitle: 'Stage 4 Hanabi Mastery Audit · 3.8★',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, 21000).toLocaleString()}/$21,000 · ${state.reputation.toFixed(1)}/3.8★`,
      targetModal: 'venues',
      targetVenueId: 'tokyo_sumidagawa',
      targetCameraPreset: 'promenade',
      ready,
    };
  }

  // 13. Unlock Tier 5 Grand Pyro Empire HQ
  if (state.storeTier < 5) {
    const spec = getStoreTierSpec(5);
    const ready = state.cash >= spec.cost && state.reputation >= spec.requiredStars;
    return {
      id: 'store_5',
      title: 'Construct Grand Pyro Empire HQ',
      subtitle: 'Tier 5 Iconic Waterfront Headquarters',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, spec.cost).toLocaleString()}/$${spec.cost.toLocaleString()} · ${state.reputation.toFixed(1)}/${spec.requiredStars.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  // 14. Unlock Sydney Harbour (Stage 5)
  if (!state.unlockedVenues.includes('sydney_harbour')) {
    const ready = state.cash >= 45000 && state.reputation >= 4.5;
    return {
      id: 'venue_sydney',
      title: 'Unlock Sydney Harbour',
      subtitle: 'Stage 5 Grand International Championship · 4.5★',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, 45000).toLocaleString()}/$45,000 · ${state.reputation.toFixed(1)}/4.5★`,
      targetModal: 'venues',
      targetVenueId: 'sydney_harbour',
      targetCameraPreset: 'promenade',
      ready,
    };
  }

  // 15. Unlock Tier 6 International Pyro Pavilion & VIP Lounge
  if (state.storeTier < 6) {
    const spec = getStoreTierSpec(6);
    const ready = state.cash >= spec.cost && state.reputation >= spec.requiredStars;
    return {
      id: 'store_6',
      title: 'Build International Pyro Pavilion',
      subtitle: 'Tier 6 VIP Contract Lounge & Bulk Pallet Gallery',
      progressLabel: ready
        ? 'Ready!'
        : `$${Math.min(state.cash, spec.cost).toLocaleString()}/$${spec.cost.toLocaleString()} · ${state.reputation.toFixed(1)}/${spec.requiredStars.toFixed(1)}★`,
      targetModal: 'shop',
      targetShopTab: 'upgrades',
      targetCameraPreset: 'inside_shop',
      ready,
    };
  }

  return {
    id: 'grand_maestro',
    title: 'Grand Pyromusical Maestro',
    subtitle: 'Defend your world championship title across all 5 cities',
    progressLabel: `${state.reputation.toFixed(2)}★ · ${state.aRankWins} A/S Wins`,
    targetModal: 'tournaments',
    targetCameraPreset: 'promenade',
    ready: true,
  };
}
