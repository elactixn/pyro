export type ChemicalSaltId =
  | 'strontium'
  | 'sodium'
  | 'barium'
  | 'copper'
  | 'potassium'
  | 'titanium'
  | 'magnesium';

export interface ChemicalSalt {
  id: ChemicalSaltId;
  name: string;
  formula: string;
  colorName: string;
  hdrHex: string;
  ignitionHex: string;
  emberHex: string;
  coreHold: number;
  coolRate: number;
  flickerStrength: number;
  hdrGain: number;
}

export type FireworkOrigin =
  | 'Japan'
  | 'China'
  | 'Italy & Malta'
  | 'Spain'
  | 'USA'
  | 'France'
  | 'Germany'
  | 'UK'
  | 'Canada'
  | 'Specialized';

export type AltitudeLayer = 'low' | 'mid' | 'high';

export type BurstGeometryType =
  | 'weeping_willow'
  | 'crossette'
  | 'horsetail'
  | 'falling_leaves'
  | 'strobe_glitter'
  | 'palm_tree'
  | 'ghost_shell'
  | 'multi_break_cylinder'
  | 'farfalle_tourbillion'
  | 'dragon_eggs'
  | 'katamono_heart'
  | 'katamono_star'
  | 'katamono_double_ring'
  | 'katamono_smiley'
  | 'katamono_diamond'
  | 'katamono_butterfly'
  | 'katamono_spiral'
  | 'katamono_bowtie'
  | 'katamono_saturn'
  | 'katamono_crown'
  | 'chrysanthemum'
  | 'dahlia_peony'
  | 'salute_report'
  | 'z_fan_zipper'
  | 'bees_hummers'
  | 'crackling_mine'
  | 'fountain_curtain'
  | 'water_skimmer'
  | 'philippine_sunburst'
  | 'three_stars_katamono'
  | 'archipelago_wave'
  | 'sampaguita_waterfall'
  | 'parol_kaleidoscope'
  | 'moonlight_crescent'
  | 'bahaghari_arch'
  | 'pearl_of_the_orient'
  | 'fiesta_bandera_streamers'
  | 'perlas_strobe_curtain'
  | 'pilipinas_tricolor_text'
  | 'philippine_hero_silhouettes'
  | 'drone_swarm';

export type DroneFormationId =
  | 'off'
  | 'dove'
  | 'sampaguita'
  | 'haribon'
  | 'barong_salakot'
  | 'rizal'
  | 'bonifacio'
  | 'moonlight_crescent'
  | 'philippine_sun'
  | 'three_stars'
  | 'pilipinas_text';

export type FireworkEffectType =
  | 'peony'
  | 'chrysanthemum'
  | 'kamuro'
  | 'willow'
  | 'yonshakudama'
  | 'heart'
  | 'saturn'
  | 'star'
  | 'smiley'
  | 'spiral'
  | 'butterfly'
  | 'double_ring'
  | 'diamond'
  | 'bowtie'
  | 'crown'
  | 'cake_25'
  | 'cake_49'
  | 'cake_100'
  | 'cake_200'
  | 'brocade_crown'
  | 'crossette'
  | 'dahlia'
  | 'crackling_rain'
  | 'swimming_fish'
  | 'falling_leaves'
  | 'spider'
  | 'time_rain'
  | 'salute'
  | 'multi_break'
  | 'multi_break_5'
  | 'farfalle'
  | 'strobe'
  | 'tourbillion'
  | 'beraq'
  | 'color_report'
  | 'whistle'
  | 'whistle_rocket'
  | 'gold_falls'
  | 'horsetail'
  | 'ghost_shell'
  | 'roman_candle'
  | 'palm'
  | 'ground_mine'
  | 'comet_slice'
  | 'z_fan'
  | 'w_shape'
  | 'bees_hummers'
  | 'fountain'
  | 'water_shell'
  | 'girandola'
  | 'philippine_sunburst'
  | 'three_stars_katamono'
  | 'archipelago_wave'
  | 'sampaguita_waterfall'
  | 'parol_kaleidoscope'
  | 'moonlight_crescent'
  | 'bahaghari_arch'
  | 'pearl_of_the_orient'
  | 'fiesta_bandera_streamers'
  | 'perlas_strobe_curtain'
  | 'pilipinas_tricolor_text'
  | 'philippine_hero_silhouettes'
  | 'drone_formation';

export type FireworkCategory = 'consumer' | 'professional';

export interface FireworkItem {
  id: string;
  name: string;
  origin: FireworkOrigin;
  effectType: FireworkEffectType;
  /** Explicit 3D burst geometry renderer key (prevents falling back to generic sphere/ring) */
  geometryType: BurstGeometryType;
  /** Sky altitude tier for vertical 3-layer show composition */
  altitudeLayer: AltitudeLayer;
  category: FireworkCategory;
  /** Caliber in inches (1.5" to 16" / 400mm+) */
  caliberInches: number;
  burstAltitude: number;
  spreadRadius: number;
  duration: number;
  /** Explicit ember burn duration in seconds */
  burnDuration: number;
  wholesaleCost: number;
  retailPrice: number;
  defaultChemical: ChemicalSaltId;
  primaryColor: ChemicalSaltId;
  secondaryColor: ChemicalSaltId;
  hasCrackle: boolean;
  hasStrobe: boolean;
  starCount: number;
  tags: string[];
  description: string;
  manufacturer?: string;
  modifier?: string;
  riseTime?: number;
  /** Optional Drone Swarm formation triggered by this catalog item */
  droneFormation?: DroneFormationId;
}

export type InventoryMap = Record<string, number>;

export type CustomerArchetype =
  | 'walk_in'
  | 'bargain_hunter'
  | 'fiesta_buyer'
  | 'regular'
  | 'vip_planner'
  | 'safety_inspector';

export type CustomerMood = 'happy' | 'neutral' | 'impatient';

export interface RegularCustomerProfile {
  id: string;
  name: string;
  title: string;
  favoriteEffect: FireworkEffectType;
  favoriteChemical: ChemicalSaltId;
  visits: number;
  loyaltyLevel: number; // 1..5
  lastBoughtName: string | null;
}

export interface PartyComboBox {
  id: string;
  name: string;
  itemIds: string[];
  retailPrice: number;
  craftCost: number;
  stock: number;
  accentHex: string;
  createdAt: number;
}

export interface WholesaleShipment {
  id: string;
  itemId: string;
  itemName: string;
  quantity: number;
  supplierName: string;
  speed: 'local' | 'bulk_import';
  totalCost: number;
  remainingSec: number;
  totalSec: number;
  createdAt: number;
}

export interface FlashDeal {
  id: string;
  itemId: string;
  discountPct: number; // 20..35
  dealUnitCost: number;
  stockRemaining: number;
  tag: string;
}

export type CalendarEventKind =
  | 'quiet_weekday'
  | 'payday_friday'
  | 'fiesta_rush'
  | 'nye_surge'
  | 'rainy_evening';

export interface CalendarEventSpec {
  kind: CalendarEventKind;
  dayLabel: string;
  title: string;
  subtitle: string;
  trafficMultiplier: number;
  budgetMultiplier: number;
  demandLabel: string;
  weatherHint: WeatherPreset;
  accentHex: string;
}

export interface BusinessDayState {
  dayNumber: number;
  eventKind: CalendarEventKind;
  shiftElapsedSec: number;
  shiftDurationSec: number;
}

export interface DailyLedgerEntry {
  id: string;
  dayNumber: number;
  kind: 'sale' | 'wholesale' | 'craft' | 'wage' | 'upgrade' | 'show' | 'inspection';
  label: string;
  amount: number; // positive = income, negative = expense
  itemId?: string;
  quantity?: number;
  timestamp: number;
}

export interface DailyLedgerSummary {
  todayRevenue: number;
  todayCogs: number;
  todayWages: number;
  todayBargeFees: number;
  todayShowIncome: number;
  totalRevenue: number;
  totalCogs: number;
  totalWages: number;
  itemSalesCount: Record<string, { name: string; units: number; revenue: number }>;
  entries: DailyLedgerEntry[];
}

export interface CustomerOrder {
  id: string;
  archetype: CustomerArchetype;
  customerName: string;
  customerTitle: string;
  requestedItemId: string;
  requestedChemical: ChemicalSaltId;
  requestedPalette?: [ChemicalSaltId, ChemicalSaltId];
  quantity: number;
  maxUnitBudget: number;
  /** Bargain hunter or negotiated target total offer price */
  haggleOfferTotal?: number;
  haggleRoundsLeft?: number;
  haggleAcceptedTotal?: number;
  upsellAttempted?: boolean;
  mood: CustomerMood;
  regularId?: string;
  loyaltyLevel?: number;
  note: string;
  patienceSeconds: number;
  patienceRemaining: number;
  isVip?: boolean;
  vipContractOffer?: VIPContract;
  inspectorNote?: string;
  createdAt: number;
}

export type StoreTier = 1 | 2 | 3 | 4 | 5 | 6;
export type CaliberTier = 1 | 2 | 3 | 4 | 5;
export type RigTier = 1 | 2 | 3 | 4 | 5;

export type StaffRole = 'cashier' | 'stock_clerk' | 'pyro_tech' | 'choreographer' | 'store_manager';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface RecoverableTimelineDraft {
  savedAt: number;
  title: string;
  presetId: string | null;
  venueId: VenueId;
  cueCount: number;
  cues: ShowCue[];
}

export interface StaffMemberState {
  role: StaffRole;
  name: string;
  roleTitle: string;
  hired: boolean;
  /** Toggleable per-role Auto-Pilot automation switch (defaults true when hired) */
  autoPilotEnabled?: boolean;
  level: number;
  maxLevel: number;
  hireCost: number;
  upgradeBaseCost: number;
  wagePerMin: number;
  description: string;
}

export type ShopPanelTabId = 'wholesale' | 'staff' | 'upgrades' | 'ledger';

export interface NextGoalMilestone {
  id: string;
  title: string;
  subtitle: string;
  progressLabel: string;
  targetModal: ActiveModal;
  targetShopTab?: ShopPanelTabId;
  targetCameraPreset?: CameraPresetId;
  targetVenueId?: VenueId;
  targetCatalogFilter?: string;
  targetPresetId?: string;
  ready: boolean;
}

export interface UiRouteHint {
  shopTab?: ShopPanelTabId;
  highlightVenueId?: VenueId;
  catalogFilter?: string;
  presetId?: string;
  nonce: number;
}

export interface AudioPlaybackSnapshot {
  isPlaying: boolean;
  currentTime: number;
  trackName: string | null;
  duration: number;
}

export type ShopUpgradeId =
  | 'neon_sign'
  | 'fire_extinguisher'
  | 'wider_awning'
  | 'trophy_shelf'
  | 'vip_velvet_rope'
  | 'shelf_lighting'
  | 'second_terminal'
  | 'feature_wall'
  | 'vip_vitrines';

export interface ShopUpgradeSpec {
  id: ShopUpgradeId;
  name: string;
  cost: number;
  description: string;
  bonusText: string;
  category?: 'storefront_prop' | 'showroom_fixture';
}

export interface VIPContract {
  id: string;
  patronName: string;
  eventTitle: string;
  description: string;
  requiredChemical: ChemicalSaltId;
  requiredMinShells: number;
  requiredMinDurationSec: number;
  bonusPayout: number;
  bonusReputation: number;
}

export type CameraPresetId =
  | 'promenade'
  | 'water_level'
  | 'aerial'
  | 'barge_closeup'
  | 'inside_shop';

export type VenueId =
  | 'manila_bay'
  | 'sydney_harbour'
  | 'tokyo_sumidagawa'
  | 'dubai_waterfront'
  | 'montreal_old_port';

export type BargeFanMode = 'straight' | 'fan_out' | 'cross_in';

export type BargeFormationPreset =
  | 'straight'
  | 'v_shape'
  | 'w_shape'
  | 'cross_fire'
  | 'wide_panoramic'
  | 'layered_depth';

export interface BargeRack {
  id: string;
  label: string;
  position: [number, number, number];
  angleOffset: number;
  fanMode: BargeFanMode;
  mountType: 'barge' | 'bridge' | 'tower' | 'pier';
}

export interface VenuePalette {
  skyZenith: string;
  skyHorizon: string;
  horizonGlow: string;
  fogColor: string;
  fogDensity: number;
  waterDeep: string;
  waterShallow: string;
  ambientHex: string;
}

export interface VenueDefinition {
  id: VenueId;
  name: string;
  country: string;
  subtitle: string;
  careerStageLabel?: string;
  description: string;
  waterLevel: number;
  unlockCost: number;
  requiredStars: number;
  baseContractPayout: number;
  maxBonusPayout: number;
  palette: VenuePalette;
  barges: BargeRack[];
  landmarks: string[];
}

export type CometEmitterPattern = 'W_SHAPE' | 'V_SHAPE' | 'Z_ZIPPER';

export interface ShowCue {
  id: string;
  bargeId: string;
  /** Exact mortar launch time in seconds (= beatTime - riseTime for synced pyromusicals) */
  timeSeconds: number;
  /** Explicit mortar launch timestamp in seconds matching timeSeconds */
  launchTime?: number;
  /** Optional target beat apex timestamp in seconds for frame-accurate pyromusical detonation */
  beatTime?: number;
  /** Optional exact deterministic rise time to apex in seconds */
  riseTime?: number;
  itemId: string;
  chemicalId: ChemicalSaltId;
  caliberInches: number;
  /** Optional per-cue launch tilt in radians (negative = left tilt, positive = right tilt) */
  angleOffset?: number;
  /** Optional exact hex tint override for flag/heritage palettes (e.g. Royal Blue #0038A8) */
  customHex?: string;
  /** Optional first-class physical barge comet emitter pattern (positioned forward of skyline roofs) */
  emitterPattern?: CometEmitterPattern;
  /** Optional left/center/right chemical palette for W_SHAPE, V_SHAPE, and Z_ZIPPER emitters */
  patternColors?: [ChemicalSaltId, ChemicalSaltId, ChemicalSaltId];
  /** Optional rapid-step interval (60-120ms) for Z_ZIPPER sweepers */
  zipperStepMs?: number;
  /** Optional Hybrid Drone Light Formation to morph into at this timestamp */
  droneFormation?: DroneFormationId;
  /** Optional hold duration (seconds) before drones disperse or morph onward */
  droneDurationSec?: number;
}

export interface ShowAct {
  name: string;
  startSec: number;
  endSec: number;
}

export type PresetMusicGenre = 'pop' | 'classical' | 'electronic' | 'ambient';

export interface PresetMusicTrack {
  genre: PresetMusicGenre;
  bpm: number;
  suggestedTrackTitle: string;
  duration: number;
  mood: string;
  searchQuery?: string;
}

export type ShowOpeningStyle =
  | 'aggressive_mine_duel'
  | 'bridge_horizon_sweep'
  | 'lone_yonshakudama'
  | 'laser_eighth_zipper'
  | 'operatic_overture_chord'
  | 'liquid_gold_curtain'
  | 'dual_color_clash'
  | 'dragon_barrage_roll'
  | 'maltese_beraq_triple'
  | 'neon_odd_even_pulse'
  | 'whisper_heart_bloom'
  | 'twelve_barge_countdown'
  | 'twinkling_star_field'
  | 'disco_funk_bounce'
  | 'solo_falling_leaves'
  | 'bass_drop_fakeout'
  | 'amber_sunset_drift'
  | 'cannon_salute_triplet'
  | 'imperial_fan_salute'
  | 'lightning_crack_strike'
  | 'waltz_swaying_arcs'
  | 'moonlit_water_shimmer'
  | 'feast_bell_call'
  | 'mascleta_ground_quake'
  | 'floating_lantern_ascent'
  | 'big_ben_chime_waves'
  | 'tricolor_flag_sweep'
  | 'ocean_wave_skimmers'
  | 'stadium_cross_laser';

export type ShowMotifKind =
  | 'sweep_ltr'
  | 'mirrored_wings'
  | 'center_focal'
  | 'center_out_v'
  | 'call_response'
  | 'staggered_cross';

export type ShowFinaleKind =
  | 'double_wave_brocade'
  | 'horizon_sweep_waterfall'
  | 'senrin_zaki_blossom'
  | 'laser_grid_cascade'
  | 'grand_opera_crescendo'
  | 'drooping_waterfall_silence'
  | 'crimson_emerald_crossfire'
  | 'dragon_crackle_storm'
  | 'italian_beraq_battery'
  | 'sky_freeze_strobe'
  | 'twin_heart_gold_halo'
  | 'titan_12_barge_pyramid'
  | 'constellation_star_bloom'
  | 'confetti_farfalle_encore'
  | 'lone_delayed_report'
  | 'edm_triple_drop_shatter'
  | 'sunset_amber_horizon'
  | 'three_chord_salute'
  | 'symphonic_diamond_crown'
  | 'storm_lightning_burst'
  | 'river_waltz_spiral'
  | 'pearl_ghost_vanish'
  | 'maltese_wheel_crescendo'
  | 'mascleta_earthquake'
  | 'lantern_sky_fade'
  | 'rainbow_fan_curtain'
  | 'tricolor_anthem_wall'
  | 'emerald_palm_wave'
  | 'cross_laser_checkmate';

export interface ShowFinaleSignature {
  kind: ShowFinaleKind;
  label: string;
  rhythmDescription: string;
  colors: ChemicalSaltId[];
  silenceGapSec: number;
  finalHit: string;
}

export interface ShowBlueprint {
  themeTitle: string;
  storyArc: string;
  openingStyle: ShowOpeningStyle;
  paletteSequence: Array<[ChemicalSaltId, ChemicalSaltId, ChemicalSaltId]>;
  signatureMotifOrder: ShowMotifKind[];
  primaryGeometries: BurstGeometryType[];
  forbiddenGeometries: BurstGeometryType[];
  /** Signature physical barge comet slice emitters favored by this show (empty for pure Hanabi stillness) */
  cometPatterns?: CometEmitterPattern[];
  /** Optional custom Z_ZIPPER cadence in ms (60-120ms) */
  zipperStepMs?: number;
  cueDensity: number;
  actNames: [string, string, string, string, string, string, string];
  finaleSignature: ShowFinaleSignature;
}

export interface CameraKeyframe {
  /** Show elapsed timestamp in seconds */
  timeSec: number;
  /** Lateral offset in meters relative to barge center X (negative = left, positive = right) */
  offsetX: number;
  /** Camera height above bay waterline in meters */
  heightY: number;
  /** Distance multiplier relative to wide safe-framing baseDist (e.g. 0.72 for low waterline dolly, 1.30 for poster pullback) */
  distScale: number;
  /** Camera look target vertical height above waterline in meters */
  targetY: number;
  /** Look target horizontal offset relative to barge center X */
  targetOffsetX?: number;
  /** Field of view in degrees */
  fov?: number;
  /** Optional smooth damping lambda override (lower = silkier glide, higher = snappier lock) */
  dampRate?: number;
}

export interface ShowPreset {
  id: string;
  name: string;
  durationSeconds: number;
  recommendedVenue?: VenueId;
  recommendedBarges: number;
  formation: BargeFormationPreset;
  tags: string[];
  description: string;
  musicTrack: PresetMusicTrack;
  blueprint: ShowBlueprint;
  acts: ShowAct[];
  isFlagship?: boolean;
  pairAudioHint?: string;
  wideCameraLock?: boolean;
  cameraKeyframes?: CameraKeyframe[];
  generateCues: (barges: BargeRack[]) => ShowCue[];
}

export type JudgeGrade = 'S' | 'A' | 'B' | 'C';

export interface ShowJudgeScores {
  beatSync: number;
  colorHarmony: number;
  varietyScore: number;
  pacingDynamics: number;
  crowdHype: number;
  overall: number;
  grade: JudgeGrade;
  unlockPoints: number;
  xpEarned: number;
  liveBonusCount: number;
  peakHype: number;
  bestWindowStartSec: number;
}

export interface TournamentContract {
  id: string;
  title: string;
  venueId: VenueId;
  badge: string;
  description: string;
  requiredChemical?: ChemicalSaltId;
  requiredOrigin?: FireworkOrigin;
  budgetCap?: number;
  targetDurationSec: number;
  minScoreForMedal: number;
  rewardCash: number;
  rewardStars: number;
  rewardUnlockPoints: number;
}

export interface CityLicense {
  id: string;
  level: number;
  title: string;
  maxBarges: number;
  requiredUnlockPoints: number;
  description: string;
}

export type NightEventKind = 'clear_night' | 'calm_mirror' | 'crosswind_drift' | 'golden_hour';

export interface NightEvent {
  kind: NightEventKind;
  title: string;
  subtitle: string;
  bonusLabel: string;
  weatherPreset: WeatherPreset;
  nightDepth: number;
  windStrength: number;
  payoutMultiplier: number;
}

export interface RushOrderEvent {
  id: string;
  title: string;
  patron: string;
  itemId: string;
  chemicalId: ChemicalSaltId;
  quantity: number;
  payout: number;
  remainingSec: number;
  totalSec: number;
}

export interface CustomShellRecipe {
  id: string;
  name: string;
  effectType: FireworkEffectType;
  chemicalId: ChemicalSaltId;
  secondaryChemicalId: ChemicalSaltId;
  caliberInches: number;
  crackle: boolean;
  duration: number;
  createdAt: number;
}

export interface TrophyRecord {
  id: string;
  title: string;
  venueName: string;
  grade: JudgeGrade;
  score: number;
  timestamp: number;
}

export interface SavedMomentSnapshot {
  id: string;
  label: string;
  venueName: string;
  dataUrl: string;
  timestamp: number;
}

export interface ShowReport {
  venueId: VenueId;
  venueName: string;
  shellsFired: number;
  varietyScore: number;
  pacingScore: number;
  spectacleScore: number;
  totalScore: number;
  payout: number;
  reputationGain: number;
  vipContractCompleted?: string | null;
  vipBonusPayout?: number;
  judge?: ShowJudgeScores;
  tournamentCompleted?: string | null;
  tournamentBonusCash?: number;
  nightEventBonus?: string | null;
  unlockPointsEarned?: number;
  xpEarned?: number;
  bestWindowStartSec?: number;
  replayTotalDuration?: number;
  timestamp: number;
}

export type GameMode = 'tycoon' | 'sandbox';
export type WeatherPreset = 'clear' | 'humid_haze' | 'light_wind';
export type CameraMode = 'walk' | 'director' | 'watch' | 'freefly';
export type ActiveModal =
  | 'none'
  | 'shop'
  | 'workbench'
  | 'catalog'
  | 'inventory'
  | 'sequencer'
  | 'venues'
  | 'tournaments';
export type InteractionKind = 'counter' | 'workbench' | 'catalog' | 'sequencer' | 'venues' | 'console';

export interface InteractionTarget {
  kind: InteractionKind;
  label: string;
  sublabel: string;
}

export type PyromusicalStyle =
  | 'balanced'
  | 'cinematic_gold'
  | 'high_energy_edm'
  | 'romantic_slow'
  | 'maximum_finale';

export type ChoreoDensity = 'light' | 'standard' | 'championship';

export interface DetectedBeat {
  time: number;
  strength: number;
  band: 'low' | 'mid' | 'high';
}

export type TrackFinaleKind =
  | 'kamuro_salute_cascade'
  | 'cyan_strobe_freeze'
  | 'willow_silence_fade'
  | 'zipper_matrix_sweep'
  | 'crossette_opera_chords'
  | 'double_wave_crescendo';

export interface TrackProfile {
  bpm: number;
  tempoClass: 'slow' | 'mid' | 'high';
  grooveStrength: number;
  brightness: number;
  dynamicRange: number;
  bassDominance: number;
  midDominance: number;
  highDominance: number;
  rmsFingerprint: number;
  choreoSeed: number;
  styleLabel: string;
  finaleKind: TrackFinaleKind;
}

export interface AnalyzedTrack {
  id: string;
  title: string;
  durationSeconds: number;
  bpm: number;
  firstBeatOffset: number;
  beats: DetectedBeat[];
  waveformPeaks: number[];
  energyEnvelope: number[];
  lowEnvelope: number[];
  midEnvelope: number[];
  highEnvelope: number[];
  profile?: TrackProfile;
  isDemo: boolean;
}

export interface LiveMusicEnergy {
  low: number;
  mid: number;
  high: number;
  overall: number;
  isPlaying: boolean;
}

export interface ShowPlaybackState {
  isPlaying: boolean;
  isPaused: boolean;
  isPyromusical: boolean;
  elapsed: number;
  totalDuration: number;
  cuesFired: number;
  totalCues: number;
  liveSpectacle: number;
  speedMultiplier: 1 | 2 | 4;
  currentActName: string;
  presetName: string | null;
  acts: ShowAct[];
}

export interface PhotoModeSettings {
  exposure: number;
  bloomIntensity: number;
  shutterTrail: number;
}

export interface GameState {
  gameMode: GameMode;
  showStartOverlay: boolean;
  cash: number;
  reputation: number;
  totalSalesCount: number;
  showsCompleted: number;
  inventory: InventoryMap;
  markupMultiplier: number;
  activeVenueId: VenueId;
  unlockedVenues: VenueId[];
  customBargesByVenue: Partial<Record<VenueId, BargeRack[]>>;
  weatherPreset: WeatherPreset;
  nightDepth: number; // 0 = twilight, 1 = deep midnight
  windStrength: number; // 0..1
  activeOrder: CustomerOrder | null;
  lastSaleFeedback: { customerName: string; stars: number; revenue: number; timestamp: number } | null;
  staff: Record<StaffRole, StaffMemberState>;
  shopUpgrades: ShopUpgradeId[];
  activeVipContract: VIPContract | null;
  cues: ShowCue[];
  activePresetId: string | null;
  activeActs: ShowAct[];
  analyzedTrack: AnalyzedTrack | null;
  pyromusicalStyle: PyromusicalStyle;
  pyroChoreoDensity: ChoreoDensity;
  pyroSyncOffsetMs: number;
  lastChoreoSeed: number | null;
  lastChoreoCueCount: number;
  musicVolume: number;
  sfxVolume: number;
  realisticSfxDelay: boolean;
  cameraMode: CameraMode;
  autoDirector: boolean;
  activeCameraPreset: CameraPresetId | null;
  photoMode: boolean;
  photoSettings: PhotoModeSettings;
  activeModal: ActiveModal;
  muted: boolean;
  showPlayback: ShowPlaybackState;
  lastShowReport: ShowReport | null;
  statusMessage: string | null;
  lastSavedAt: number | null;
  // Progression, Competition, Live Events, Custom Shells & Replay
  crowdHype: number;
  hypeComboLabel: string | null;
  unlockPoints: number;
  activeTournamentId: string | null;
  completedTournamentIds: string[];
  nightEvent: NightEvent;
  activeRushOrder: RushOrderEvent | null;
  customShells: CustomShellRecipe[];
  trophies: TrophyRecord[];
  favoriteSnapshots: SavedMomentSnapshot[];
  favoriteItemIds: string[];
  liveDeckOpen: boolean;
  armedLivePadIdx: number;
  // Progressive Tycoon Career State
  careerXp: number;
  storeTier: StoreTier;
  caliberTier: CaliberTier;
  rigTier: RigTier;
  aRankWins: number;
  // Physical Storefront, Counter, Workbench, Wholesale & Calendar Life
  displayTableSlots: (string | null)[];
  itemPriceOverrides: Record<string, number>;
  partyCombos: PartyComboBox[];
  regularCustomers: Record<string, RegularCustomerProfile>;
  pendingShipments: WholesaleShipment[];
  flashDeals: FlashDeal[];
  calendarDay: BusinessDayState;
  dailyLedger: DailyLedgerSummary;
  lastCounterActionFeedback: { text: string; tone: 'success' | 'warn' | 'info'; timestamp: number } | null;
  shopSim: import('../engine/ShopSimulation').ShopSimSnapshot;
  uiRouteHint: UiRouteHint | null;
  audioPlayback: AudioPlaybackSnapshot;
  // Production Quality, Supermarket Controls, Diagnostics & Crash Recovery
  graphicsQuality: GraphicsQuality;
  shopOpen: boolean;
  autoRestockThreshold: number;
  droneLicenseUnlocked: boolean;
  diagnosticsOpen: boolean;
  cleanCaptureMode: boolean;
  recoverableDraft: RecoverableTimelineDraft | null;
}
