import { FIREWORK_BY_ID } from '../data/catalog';
import {
  ChemicalSaltId,
  CityLicense,
  CustomShellRecipe,
  FireworkItem,
  JudgeGrade,
  NightEvent,
  RushOrderEvent,
  ShowAct,
  ShowCue,
  ShowJudgeScores,
  TournamentContract,
  VenueId,
} from '../types/pyro';

export const WORLD_TOURNAMENTS: TournamentContract[] = [
  {
    id: 'tour_manila_fiesta',
    title: 'Manila Barangay Fiesta Night',
    venueId: 'manila_bay',
    badge: 'Stage 1 · Crimson + Gold',
    description: 'Deliver a vibrant strontium-red & gold local pier fiesta display lasting at least 45 seconds.',
    requiredChemical: 'strontium',
    targetDurationSec: 45,
    minScoreForMedal: 70,
    rewardCash: 750,
    rewardStars: 0.28,
    rewardUnlockPoints: 120,
  },
  {
    id: 'tour_montreal_symphony',
    title: 'Montreal Regional Cup',
    venueId: 'montreal_old_port',
    badge: 'Stage 2 · Multi-Layer',
    description: 'Regional competition along the St. Lawrence pairing crisp low, mid, and high aerial curtains for 65+ seconds.',
    targetDurationSec: 65,
    minScoreForMedal: 75,
    rewardCash: 2400,
    rewardStars: 0.36,
    rewardUnlockPoints: 200,
  },
  {
    id: 'tour_dubai_sprint',
    title: 'Dubai Corporate & Electronic Gala',
    venueId: 'dubai_waterfront',
    badge: 'Stage 3 · Cyan & Strobe',
    description: 'High-impact copper-cyan & strobe waterfront gala engineered cleanly for corporate VIPs.',
    requiredChemical: 'copper',
    budgetCap: 8500,
    targetDurationSec: 55,
    minScoreForMedal: 78,
    rewardCash: 5500,
    rewardStars: 0.42,
    rewardUnlockPoints: 260,
  },
  {
    id: 'tour_tokyo_hanabi',
    title: 'Tokyo Hanabi Mastery Audit',
    venueId: 'tokyo_sumidagawa',
    badge: 'Stage 4 · Japan Origin',
    description: 'Strict traditional judges reward authentic Japanese chrysanthemum, kamuro, and katamono shells with poised spacing.',
    requiredOrigin: 'Japan',
    targetDurationSec: 70,
    minScoreForMedal: 80,
    rewardCash: 11000,
    rewardStars: 0.48,
    rewardUnlockPoints: 320,
  },
  {
    id: 'tour_sydney_cup',
    title: 'Sydney Grand International Championship',
    venueId: 'sydney_harbour',
    badge: 'Stage 5 · World Title',
    description: 'The ultimate world championship — illuminate Sydney Harbour Bridge & Opera House with gold/silver mastery across 85 seconds.',
    requiredChemical: 'sodium',
    targetDurationSec: 85,
    minScoreForMedal: 84,
    rewardCash: 24000,
    rewardStars: 0.6,
    rewardUnlockPoints: 420,
  },
];

export const CITY_LICENSES: CityLicense[] = [
  {
    id: 'lic_pier',
    level: 1,
    title: 'Local Pier Operator',
    maxBarges: 4,
    requiredUnlockPoints: 0,
    description: 'Up to 4 waterfront mortar rigs for community & sunset celebrations.',
  },
  {
    id: 'lic_harbour',
    level: 2,
    title: 'Regional Harbour Director',
    maxBarges: 6,
    requiredUnlockPoints: 150,
    description: 'Unlocks 6-barge symmetrical bay formations & coastal festival contracts.',
  },
  {
    id: 'lic_national',
    level: 3,
    title: 'National Bay Choreographer',
    maxBarges: 9,
    requiredUnlockPoints: 420,
    description: 'Authorizes 9-barge V-wave sweeps, heavy 12" shells & national broadcasts.',
  },
  {
    id: 'lic_international',
    level: 4,
    title: 'World Championship Maestro',
    maxBarges: 14,
    requiredUnlockPoints: 800,
    description: 'Full 12–14 barge international festival authority with maximum prestige payouts.',
  },
];

export const NIGHT_EVENTS: NightEvent[] = [
  {
    kind: 'clear_night',
    title: 'Crystal Midnight',
    subtitle: 'Clean visibility & crisp acoustic slapback across the skyline.',
    bonusLabel: 'Standard Conditions',
    weatherPreset: 'clear',
    nightDepth: 0.78,
    windStrength: 0.18,
    payoutMultiplier: 1.0,
  },
  {
    kind: 'calm_mirror',
    title: 'Calm Mirror Bay',
    subtitle: 'Near-zero wind produces razor-sharp firework reflections on the water.',
    bonusLabel: '+15% Reflection Bonus',
    weatherPreset: 'clear',
    nightDepth: 0.86,
    windStrength: 0.05,
    payoutMultiplier: 1.15,
  },
  {
    kind: 'crosswind_drift',
    title: 'Crosswind Drift',
    subtitle: 'Brisk harbour breeze sweeps luminous smoke plumes sideways across barges.',
    bonusLabel: '+25% Challenge Bonus',
    weatherPreset: 'light_wind',
    nightDepth: 0.74,
    windStrength: 0.72,
    payoutMultiplier: 1.25,
  },
  {
    kind: 'golden_hour',
    title: 'Golden Hour Dusk',
    subtitle: 'Early amber twilight sky with warm atmospheric haze & extra crowd turnout.',
    bonusLabel: '+20% Dusk Crowd Bonus',
    weatherPreset: 'humid_haze',
    nightDepth: 0.24,
    windStrength: 0.24,
    payoutMultiplier: 1.2,
  },
];

export function rollNightEvent(excludeKind?: NightEvent['kind']): NightEvent {
  const pool = excludeKind ? NIGHT_EVENTS.filter((e) => e.kind !== excludeKind) : NIGHT_EVENTS;
  return pool[Math.floor(Math.random() * pool.length)] ?? NIGHT_EVENTS[0];
}

export function createRandomRushOrder(caliberTier = 1): RushOrderEvent {
  const templates: Array<{
    title: string;
    patron: string;
    itemId: string;
    chemicalId: ChemicalSaltId;
    qty: number;
    sec: number;
    minTier: number;
  }> = [
    {
      title: 'Barangay Street Fiesta',
      patron: 'Kapitan Tomas R.',
      itemId: 'us_fountain',
      chemicalId: 'titanium',
      qty: 4,
      sec: 70,
      minTier: 1,
    },
    {
      title: 'Backyard Birthday Finale',
      patron: 'Clarissa M.',
      itemId: 'jp_peony_3',
      chemicalId: 'strontium',
      qty: 3,
      sec: 70,
      minTier: 1,
    },
    {
      title: 'Harbor Pier Wedding',
      patron: 'Isabella & Mateo',
      itemId: 'cn_cake_25',
      chemicalId: 'sodium',
      qty: 3,
      sec: 75,
      minTier: 1,
    },
    {
      title: 'Yacht Sunset Encore',
      patron: 'Captain Marco V.',
      itemId: 'cn_crossette',
      chemicalId: 'copper',
      qty: 4,
      sec: 75,
      minTier: 2,
    },
    {
      title: 'Grand Hotel Rooftop Night',
      patron: 'Atelier Concierge',
      itemId: 'cn_brocade_crown',
      chemicalId: 'titanium',
      qty: 4,
      sec: 70,
      minTier: 3,
    },
    {
      title: 'Celebrity Gala Rush',
      patron: 'Festival Events Desk',
      itemId: 'jp_kamuro',
      chemicalId: 'sodium',
      qty: 5,
      sec: 80,
      minTier: 3,
    },
  ];
  const eligible = templates.filter((t) => t.minTier <= caliberTier);
  const pick = eligible[Math.floor(Math.random() * eligible.length)] ?? templates[0];
  const item = FIREWORK_BY_ID[pick.itemId];
  const unitRetail = item?.retailPrice ?? 65;
  // 1.75x rush payout for timely fulfillment (slow-burn balanced)
  const payout = Math.round(unitRetail * pick.qty * 1.75);
  return {
    id: `rush_${Date.now().toString(36)}`,
    title: pick.title,
    patron: pick.patron,
    itemId: pick.itemId,
    chemicalId: pick.chemicalId,
    quantity: pick.qty,
    payout,
    remainingSec: pick.sec,
    totalSec: pick.sec,
  };
}

export interface LiveFirePadDef {
  keyNum: number;
  id: string;
  label: string;
  shortLabel: string;
  itemId: string;
  chemicalId: ChemicalSaltId;
  pattern: 'single_center' | 'sweep_lr' | 'mirrored_pair' | 'full_curtain' | 'salute_pair';
  accentHex: string;
}

export const LIVE_FIRE_PADS: LiveFirePadDef[] = [
  {
    keyNum: 1,
    id: 'pad_comet_sweep',
    label: 'Comet Sweep',
    shortLabel: 'Comet',
    itemId: 'sp_comet_slice',
    chemicalId: 'copper',
    pattern: 'sweep_lr',
    accentHex: '#38BDF8',
  },
  {
    keyNum: 2,
    id: 'pad_gold_kamuro',
    label: 'Golden Kamuro',
    shortLabel: 'Kamuro',
    itemId: 'jp_kamuro',
    chemicalId: 'sodium',
    pattern: 'single_center',
    accentHex: '#F5A623',
  },
  {
    keyNum: 3,
    id: 'pad_salute_volley',
    label: 'Salute Volley',
    shortLabel: 'Salute',
    itemId: 'es_mascleta_salute',
    chemicalId: 'titanium',
    pattern: 'salute_pair',
    accentHex: '#E2E8F0',
  },
  {
    keyNum: 4,
    id: 'pad_crossette_pair',
    label: 'Crossette Pair',
    shortLabel: 'Crossette',
    itemId: 'cn_crossette',
    chemicalId: 'strontium',
    pattern: 'mirrored_pair',
    accentHex: '#FB7185',
  },
  {
    keyNum: 5,
    id: 'pad_waterfall_drop',
    label: 'Waterfall Drop',
    shortLabel: 'Waterfall',
    itemId: 'es_gold_falls',
    chemicalId: 'sodium',
    pattern: 'mirrored_pair',
    accentHex: '#FBBF24',
  },
  {
    keyNum: 6,
    id: 'pad_strobe_burst',
    label: 'Strobe Burst',
    shortLabel: 'Strobe',
    itemId: 'it_strobe',
    chemicalId: 'copper',
    pattern: 'mirrored_pair',
    accentHex: '#67E8F9',
  },
  {
    keyNum: 7,
    id: 'pad_heart_katamono',
    label: 'Heart Katamono',
    shortLabel: 'Heart',
    itemId: 'jp_katamono_heart',
    chemicalId: 'strontium',
    pattern: 'single_center',
    accentHex: '#F472B6',
  },
  {
    keyNum: 8,
    id: 'pad_finale_curtain',
    label: 'Finale Curtain',
    shortLabel: 'Curtain',
    itemId: 'cn_brocade_crown',
    chemicalId: 'sodium',
    pattern: 'full_curtain',
    accentHex: '#FCD34D',
  },
];

interface RecordedBurst {
  timeSec: number;
  alt: number;
  chem: ChemicalSaltId;
  geometry: string;
  tier: 'low' | 'mid' | 'high';
  x: number;
  caliber: number;
  isLiveBonus: boolean;
}

/**
 * Real-Time Pyromusical Show Judge:
 * Evaluates Beat Sync, Color Harmony (2-3 color cohesion), Geometry Variety,
 * Low/Mid/High layering, mirrored barge symmetry, pacing, and Live Fire bonuses.
 */
export class LiveShowJudge {
  private hype = 42;
  private peakHype = 42;
  private comboLabel: string | null = null;
  private comboLabelTimer = 0;

  private bursts: RecordedBurst[] = [];
  private geometryCounts = new Map<string, number>();
  private totalRecordedBursts = 0;
  private beatHitCount = 0;
  private beatSyncAccum = 0;
  private liveBonusCount = 0;
  private harmonyHits = 0;
  private harmonyChecks = 0;
  private symmetryHits = 0;
  private layerBonusHits = 0;
  private lastBurstAt = -10;
  private timeBuckets = new Map<number, number>(); // 5s buckets to find peak 15s replay window

  public reset(): void {
    this.hype = 42;
    this.peakHype = 42;
    this.comboLabel = null;
    this.comboLabelTimer = 0;
    this.bursts = [];
    this.geometryCounts.clear();
    this.totalRecordedBursts = 0;
    this.beatHitCount = 0;
    this.beatSyncAccum = 0;
    this.liveBonusCount = 0;
    this.harmonyHits = 0;
    this.harmonyChecks = 0;
    this.symmetryHits = 0;
    this.layerBonusHits = 0;
    this.lastBurstAt = -10;
    this.timeBuckets.clear();
  }

  public getHype(): number {
    return this.hype;
  }

  public getComboLabel(): string | null {
    return this.comboLabelTimer > 0 ? this.comboLabel : null;
  }

  private setLabel(text: string, duration = 1.8): void {
    this.comboLabel = text;
    this.comboLabelTimer = duration;
  }

  public recordBurst(
    item: FireworkItem,
    chem: ChemicalSaltId,
    showElapsedSec: number,
    worldX: number,
    musicLowEnergy: number,
    isLiveManual = false,
  ): void {
    const tier: 'low' | 'mid' | 'high' =
      item.burstAltitude <= 56 ? 'low' : item.burstAltitude <= 78 ? 'mid' : 'high';

    const geomKey = item.geometryType ?? item.effectType;
    const rec: RecordedBurst = {
      timeSec: showElapsedSec,
      alt: item.burstAltitude,
      chem,
      geometry: geomKey,
      tier,
      x: worldX,
      caliber: item.caliberInches,
      isLiveBonus: isLiveManual,
    };

    // Track distinct burst shapes across the full show for Variety scoring
    this.totalRecordedBursts++;
    this.geometryCounts.set(geomKey, (this.geometryCounts.get(geomKey) ?? 0) + 1);

    // Keep bounded rolling history for analysis
    this.bursts.push(rec);
    if (this.bursts.length > 60) this.bursts.shift();

    // Track 5s energy buckets for Best 15s Finale Replay camera!
    const bucket = Math.floor(Math.max(0, showElapsedSec) / 5);
    this.timeBuckets.set(
      bucket,
      (this.timeBuckets.get(bucket) ?? 0) + item.caliberInches * (isLiveManual ? 1.5 : 1.0),
    );

    let hypeGain = 1.15;

    // 1. Live Fire manual bonus
    if (isLiveManual) {
      this.liveBonusCount++;
      const onDrop = musicLowEnergy >= 0.45;
      hypeGain += onDrop ? 5.2 : 2.8;
      this.setLabel(onDrop ? 'Live Drop Bonus!' : 'Live Bonus +', 1.9);
    }

    // 2. Beat sync proxy reward (burst hits during energetic beat peak)
    if (musicLowEnergy >= 0.36) {
      this.beatHitCount++;
      this.beatSyncAccum += Math.min(1, 0.65 + musicLowEnergy * 0.45);
      hypeGain += 1.6;
    } else if (showElapsedSec - this.lastBurstAt >= 1.2) {
      this.beatHitCount++;
      this.beatSyncAccum += 0.72;
    }

    // 3. Color harmony over last 8 bursts (2–3 distinct salts = cohesive!)
    const recent = this.bursts.slice(-8);
    if (recent.length >= 4) {
      const saltSet = new Set(recent.map((b) => b.chem));
      this.harmonyChecks++;
      if (saltSet.size <= 3) {
        this.harmonyHits++;
        hypeGain += 1.2;
        if (saltSet.size <= 2 && !isLiveManual) {
          this.setLabel('Color Harmony', 1.4);
        }
      } else if (saltSet.size >= 5) {
        // Gentle dip for rainbow clutter
        hypeGain -= 1.8;
      }
    }

    // 4. Mirrored symmetry check (opposite X burst within 0.35s)
    const mirror = recent.find(
      (b) => b !== rec && Math.abs(b.timeSec - showElapsedSec) <= 0.35 && Math.abs(b.x + worldX) < 22 && Math.abs(worldX) > 10,
    );
    if (mirror) {
      this.symmetryHits++;
      hypeGain += 2.1;
      if (!isLiveManual) this.setLabel('Mirrored Symmetry!', 1.6);
    }

    // 5. Low/Mid/High vertical layering bonus
    const recentWindow = recent.filter((b) => showElapsedSec - b.timeSec <= 2.4);
    const tierSet = new Set(recentWindow.map((b) => b.tier));
    if (tierSet.size >= 3) {
      this.layerBonusHits++;
      hypeGain += 2.4;
      if (!isLiveManual) this.setLabel('3-Tier Sky Framing!', 1.8);
    }

    this.hype = Math.max(8, Math.min(100, this.hype + hypeGain));
    if (this.hype > this.peakHype) this.peakHype = this.hype;
    this.lastBurstAt = showElapsedSec;
  }

  public update(
    dt: number,
    showElapsedSec: number,
    musicEnergy: number,
    isPlaying: boolean,
    choreographerLevel = 0,
  ): void {
    if (this.comboLabelTimer > 0) {
      this.comboLabelTimer = Math.max(0, this.comboLabelTimer - dt);
    }
    if (!isPlaying) return;

    // Show Choreographer slows Crowd Hype decay during musical breathers
    const decayFactor = Math.max(0.55, 1 - choreographerLevel * 0.09);
    const gap = showElapsedSec - this.lastBurstAt;
    if (musicEnergy >= 0.42 && gap > 2.8) {
      this.hype = Math.max(10, this.hype - dt * 5.2 * decayFactor);
    } else if (gap > 5.0) {
      this.hype = Math.max(15, this.hype - dt * 2.2 * decayFactor);
    } else {
      this.hype = Math.max(18, this.hype - dt * 0.45 * decayFactor);
    }
  }

  public computeBestReplayWindow(totalDuration: number): number {
    if (totalDuration <= 16) return 0;
    let bestStart = Math.max(0, totalDuration - 15);
    let bestScore = -1;
    const maxBucket = Math.max(0, Math.floor(totalDuration / 5));
    for (let b = 0; b <= Math.max(0, maxBucket - 2); b++) {
      const score =
        (this.timeBuckets.get(b) ?? 0) +
        (this.timeBuckets.get(b + 1) ?? 0) +
        (this.timeBuckets.get(b + 2) ?? 0);
      if (score >= bestScore) {
        bestScore = score;
        bestStart = Math.min(Math.max(0, totalDuration - 15), b * 5);
      }
    }
    return Math.round(bestStart);
  }

  public finalizeReport(
    cuesFiredCount: number,
    totalDuration: number,
    varietyScoreInput: number,
    pacingScore: number,
    _spectacleScore: number,
    choreographerLevel = 0,
    pyroTechLevel = 0,
  ): ShowJudgeScores {
    const choreoSyncBonus = choreographerLevel * 2.8;
    const techPrecisionBonus = pyroTechLevel * 1.4;

    const beatSync =
      this.beatHitCount > 0
        ? Math.min(
            100,
            Math.round((this.beatSyncAccum / this.beatHitCount) * 94 + this.liveBonusCount * 2.5 + choreoSyncBonus),
          )
        : Math.min(96, Math.round(pacingScore * 0.88 + 8 + choreoSyncBonus));

    const colorHarmony =
      this.harmonyChecks > 0
        ? Math.min(100, Math.round(45 + (this.harmonyHits / this.harmonyChecks) * 55))
        : Math.min(92, Math.round(varietyScoreInput * 0.82 + 14));

    // Geometry Variety: reward distinct burst shapes, gently penalize repetitive peony/sphere spam
    let computedVariety = varietyScoreInput;
    if (this.totalRecordedBursts >= 3) {
      const uniqueGeoms = this.geometryCounts.size;
      let maxSingleShare = 0;
      for (const count of this.geometryCounts.values()) {
        maxSingleShare = Math.max(maxSingleShare, count / this.totalRecordedBursts);
      }
      const spamPenalty = maxSingleShare > 0.65 ? Math.round((maxSingleShare - 0.65) * 45) : 0;
      computedVariety = Math.max(
        28,
        Math.min(100, Math.round(34 + uniqueGeoms * 11.5 - spamPenalty + techPrecisionBonus)),
      );
    }

    const pacingDynamics = Math.min(
      100,
      Math.round(
        pacingScore * 0.72 +
          Math.min(28, this.layerBonusHits * 3.5 + this.symmetryHits * 2.2) +
          (cuesFiredCount >= 12 ? 6 : 0) +
          techPrecisionBonus,
      ),
    );

    const crowdHype = Math.round(
      Math.min(100, this.hype * 0.65 + this.peakHype * 0.35 + choreographerLevel * 1.5),
    );

    const overall = Math.round(
      beatSync * 0.24 +
        colorHarmony * 0.2 +
        computedVariety * 0.2 +
        pacingDynamics * 0.16 +
        crowdHype * 0.2,
    );

    const grade: JudgeGrade =
      overall >= 88 ? 'S' : overall >= 75 ? 'A' : overall >= 60 ? 'B' : 'C';

    const unlockPoints = Math.round(
      (grade === 'S' ? 120 : grade === 'A' ? 85 : grade === 'B' ? 55 : 30) +
        this.liveBonusCount * 8 +
        Math.min(60, Math.floor(cuesFiredCount * 0.6)),
    );

    const xpEarned = Math.round(
      (grade === 'S' ? 180 : grade === 'A' ? 125 : grade === 'B' ? 80 : 45) +
        Math.min(80, cuesFiredCount * 1.2) +
        this.liveBonusCount * 10,
    );

    return {
      beatSync,
      colorHarmony,
      varietyScore: computedVariety,
      pacingDynamics,
      crowdHype,
      overall,
      grade,
      unlockPoints,
      xpEarned,
      liveBonusCount: this.liveBonusCount,
      peakHype: Math.round(this.peakHype),
      bestWindowStartSec: this.computeBestReplayWindow(totalDuration),
    };
  }
}

export interface ShareableShowPayload {
  v: 1;
  name: string;
  venueId: VenueId;
  cues: ShowCue[];
  acts: ShowAct[];
  customShells?: CustomShellRecipe[];
}

const VALID_SALTS = new Set<ChemicalSaltId>([
  'strontium',
  'sodium',
  'barium',
  'copper',
  'potassium',
  'titanium',
  'magnesium',
]);

const VALID_VENUES = new Set<VenueId>([
  'manila_bay',
  'sydney_harbour',
  'tokyo_sumidagawa',
  'dubai_waterfront',
  'montreal_old_port',
]);

export function exportShowCode(payload: ShareableShowPayload): string {
  const safePayload: ShareableShowPayload = {
    v: 1,
    name: String(payload.name || 'Shared Pyro Show').slice(0, 64),
    venueId: VALID_VENUES.has(payload.venueId) ? payload.venueId : 'manila_bay',
    cues: payload.cues.slice(0, 450),
    acts: payload.acts.slice(0, 20),
    customShells: (payload.customShells ?? []).slice(0, 20),
  };
  return JSON.stringify(safePayload);
}

export function importShowCode(
  rawJson: string,
): { ok: true; data: ShareableShowPayload } | { ok: false; error: string } {
  const trimmed = rawJson.trim();
  if (!trimmed) return { ok: false, error: 'Paste a show JSON code first.' };
  if (trimmed.length > 260_000) return { ok: false, error: 'Show code is too large.' };
  try {
    const parsed = JSON.parse(trimmed) as Partial<ShareableShowPayload>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.cues)) {
      return { ok: false, error: 'Invalid show code format (missing cues array).' };
    }
    const safeVenue: VenueId =
      parsed.venueId && VALID_VENUES.has(parsed.venueId) ? parsed.venueId : 'manila_bay';
    const customShells = Array.isArray(parsed.customShells)
      ? parsed.customShells
          .filter(
            (r): r is CustomShellRecipe =>
              Boolean(r) && typeof r.id === 'string' && typeof r.name === 'string' && VALID_SALTS.has(r.chemicalId),
          )
          .slice(0, 20)
      : [];
    const customIds = new Set(customShells.map((c) => c.id));
    const cues: ShowCue[] = [];
    for (const c of parsed.cues.slice(0, 450)) {
      if (!c || typeof c.itemId !== 'string' || typeof c.timeSeconds !== 'number') continue;
      if (!FIREWORK_BY_ID[c.itemId] && !customIds.has(c.itemId)) continue;
      cues.push({
        id: typeof c.id === 'string' ? c.id.slice(0, 48) : `imp_${cues.length}`,
        bargeId: typeof c.bargeId === 'string' ? c.bargeId.slice(0, 40) : 'mb_1',
        timeSeconds: Math.max(0, Math.min(1800, c.timeSeconds)),
        launchTime: typeof c.launchTime === 'number' ? Math.max(0, Math.min(1800, c.launchTime)) : undefined,
        beatTime: typeof c.beatTime === 'number' ? Math.max(0, Math.min(1800, c.beatTime)) : undefined,
        riseTime: typeof c.riseTime === 'number' ? Math.max(0.08, Math.min(6, c.riseTime)) : undefined,
        itemId: c.itemId,
        chemicalId: VALID_SALTS.has(c.chemicalId) ? c.chemicalId : 'sodium',
        caliberInches: typeof c.caliberInches === 'number' ? Math.max(1.5, Math.min(16, c.caliberInches)) : 4,
      });
    }
    if (cues.length === 0) {
      return { ok: false, error: 'No valid firework cues found in show code.' };
    }
    const acts: ShowAct[] = Array.isArray(parsed.acts)
      ? parsed.acts
          .filter((a) => a && typeof a.name === 'string' && typeof a.startSec === 'number')
          .slice(0, 20)
          .map((a) => ({
            name: String(a.name).slice(0, 60),
            startSec: Math.max(0, Number(a.startSec)),
            endSec: Math.max(0, Number(a.endSec ?? a.startSec + 10)),
          }))
      : [];
    return {
      ok: true,
      data: {
        v: 1,
        name: String(parsed.name || 'Imported Show').slice(0, 64),
        venueId: safeVenue,
        cues,
        acts,
        customShells,
      },
    };
  } catch {
    return { ok: false, error: 'Could not parse JSON show code.' };
  }
}
