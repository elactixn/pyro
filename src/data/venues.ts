import { BargeFormationPreset, BargeRack, VenueDefinition, VenueId } from '../types/pyro';

export const VENUES: Record<VenueId, VenueDefinition> = {
  manila_bay: {
    id: 'manila_bay',
    name: 'Manila Bay · SM MOA Seaside Blvd',
    country: 'Philippines',
    subtitle: 'SM Mall of Asia Seaside Boulevard, SM MOA Eye & PIPC Barge Arc',
    careerStageLabel: 'Stage 1 · SM by the BAY & PIPC Waterfront',
    description:
      'Authentic SM Mall of Asia (MOA) Seaside Boulevard in Pasay — home of the Philippine International Pyromusical Competition, featuring the curved bayfront seawall, VIP seated zone, SM MOA Eye Ferris wheel, MOA Globe, and offshore PIPC breakwater barge arc.',
    waterLevel: 0,
    unlockCost: 0,
    requiredStars: 1.0,
    baseContractPayout: 420,
    maxBonusPayout: 480,
    palette: {
      skyZenith: '#040712',
      skyHorizon: '#161B2E',
      horizonGlow: '#523026',
      fogColor: '#111524',
      fogDensity: 0.0018,
      waterDeep: '#040710',
      waterShallow: '#0E1929',
      ambientHex: '#2C334A',
    },
    barges: [
      { id: 'mb_1', label: 'PIPC North-West Barge', position: [-62, 0.8, -56], angleOffset: -0.1, fanMode: 'fan_out', mountType: 'barge' },
      { id: 'mb_2', label: 'PIPC Inner-West Barge', position: [-31, 0.8, -62], angleOffset: -0.04, fanMode: 'straight', mountType: 'barge' },
      { id: 'mb_3', label: 'PIPC Center Hero Barge', position: [0, 0.8, -66], angleOffset: 0, fanMode: 'straight', mountType: 'barge' },
      { id: 'mb_4', label: 'PIPC Inner-East Barge', position: [31, 0.8, -62], angleOffset: 0.04, fanMode: 'straight', mountType: 'barge' },
      { id: 'mb_5', label: 'PIPC South-East Barge', position: [62, 0.8, -56], angleOffset: 0.1, fanMode: 'fan_out', mountType: 'barge' },
    ],
    landmarks: [
      'SM MOA Seaside Blvd & VIP Zone',
      'SM MOA Eye (Ferris Wheel)',
      'SM Mall of Asia & MOA Globe',
      'SMX Convention & PIPC Barge Arc',
    ],
  },

  montreal_old_port: {
    id: 'montreal_old_port',
    name: 'Montreal Old Port',
    country: 'Canada',
    subtitle: 'Historic Clock Tower, Grain Silos & Competition Quay',
    careerStageLabel: 'Stage 2 · Regional Cup',
    description:
      'Regional pyromusical cup along the St. Lawrence with the historic masonry Clock Tower, industrial riverfront silos, cantilever bridge, and wide panoramic competition line.',
    waterLevel: 0,
    unlockCost: 3200,
    requiredStars: 2.0,
    baseContractPayout: 1450,
    maxBonusPayout: 1650,
    palette: {
      skyZenith: '#03050F',
      skyHorizon: '#0E192B',
      horizonGlow: '#2A3854',
      fogColor: '#0C1422',
      fogDensity: 0.0016,
      waterDeep: '#030711',
      waterShallow: '#0E1929',
      ambientHex: '#29384D',
    },
    barges: [
      { id: 'mtl_1', label: 'Competition Barge 1', position: [-68, 0.8, -66], angleOffset: -0.1, fanMode: 'fan_out', mountType: 'barge' },
      { id: 'mtl_2', label: 'Competition Barge 2', position: [-34, 0.8, -70], angleOffset: -0.05, fanMode: 'straight', mountType: 'barge' },
      { id: 'mtl_3', label: 'Center Competition Barge', position: [0, 0.8, -74], angleOffset: 0, fanMode: 'straight', mountType: 'barge' },
      { id: 'mtl_4', label: 'Competition Barge 4', position: [34, 0.8, -70], angleOffset: 0.05, fanMode: 'straight', mountType: 'barge' },
      { id: 'mtl_5', label: 'Competition Barge 5', position: [68, 0.8, -66], angleOffset: 0.1, fanMode: 'fan_out', mountType: 'barge' },
    ],
    landmarks: ['Historic Masonry Clock Tower', 'Old Port Silos', 'Cantilever River Bridge', 'Geodesic Island Dome'],
  },

  dubai_waterfront: {
    id: 'dubai_waterfront',
    name: 'Dubai Waterfront',
    country: 'UAE',
    subtitle: 'Y-Footprint Setback Spire & Curved Marina Skyline',
    careerStageLabel: 'Stage 3 · Corporate & Electronic Gala',
    description:
      'High-budget Arabian Gulf corporate and electronic pyromusical showcase dominated by a spiralling Y-footprint supertall spire with glowing LED facade bands and mid-tower firing decks.',
    waterLevel: 0,
    unlockCost: 9500,
    requiredStars: 3.0,
    baseContractPayout: 3400,
    maxBonusPayout: 3600,
    palette: {
      skyZenith: '#04050E',
      skyHorizon: '#1B1626',
      horizonGlow: '#593E24',
      fogColor: '#15121F',
      fogDensity: 0.0018,
      waterDeep: '#04060E',
      waterShallow: '#141726',
      ambientHex: '#3D3446',
    },
    barges: [
      { id: 'dxb_barge_w', label: 'Marina West Barge', position: [-46, 0.8, -62], angleOffset: -0.09, fanMode: 'fan_out', mountType: 'barge' },
      { id: 'dxb_barge_c', label: 'Lagoon Center Barge', position: [0, 0.8, -60], angleOffset: 0, fanMode: 'straight', mountType: 'barge' },
      { id: 'dxb_barge_e', label: 'Marina East Barge', position: [46, 0.8, -62], angleOffset: 0.09, fanMode: 'fan_out', mountType: 'barge' },
      { id: 'dxb_tower_mid', label: 'Spire Mid Balcony', position: [0, 62, -142], angleOffset: 0, fanMode: 'fan_out', mountType: 'tower' },
      { id: 'dxb_tower_high', label: 'Spire Crown Deck', position: [0, 114, -142], angleOffset: 0, fanMode: 'fan_out', mountType: 'tower' },
    ],
    landmarks: ['Y-Footprint Setback Spire', 'LED Facade Bands', 'Curved Marina Towers', 'Tower Launch Decks'],
  },

  tokyo_sumidagawa: {
    id: 'tokyo_sumidagawa',
    name: 'Tokyo Sumidagawa',
    country: 'Japan',
    subtitle: 'Tapered Broadcast Spire, Truss Bridges & Yakatabune Boats',
    careerStageLabel: 'Stage 4 · Hanabi Mastery Audit',
    description:
      'Historic Sumida riverfront lined with concrete embankments, illuminated steel Warren-truss bridges, a towering tapered diagrid spire, and strict traditional Hanabi judges.',
    waterLevel: 0,
    unlockCost: 21000,
    requiredStars: 3.8,
    baseContractPayout: 6800,
    maxBonusPayout: 6800,
    palette: {
      skyZenith: '#050612',
      skyHorizon: '#141930',
      horizonGlow: '#362A52',
      fogColor: '#0F1326',
      fogDensity: 0.0019,
      waterDeep: '#040712',
      waterShallow: '#111A2E',
      ambientHex: '#2E3150',
    },
    barges: [
      { id: 'tyo_1', label: 'Sumida West Barge', position: [-36, 0.8, -56], angleOffset: -0.06, fanMode: 'fan_out', mountType: 'barge' },
      { id: 'tyo_2', label: 'Hanabi Main Barge', position: [0, 0.8, -62], angleOffset: 0, fanMode: 'straight', mountType: 'barge' },
      { id: 'tyo_3', label: 'Sumida East Barge', position: [36, 0.8, -56], angleOffset: 0.06, fanMode: 'fan_out', mountType: 'barge' },
      { id: 'tyo_4', label: 'Downstream Barge', position: [0, 0.8, -94], angleOffset: 0, fanMode: 'straight', mountType: 'barge' },
    ],
    landmarks: ['Tapered Diagrid Spire', 'Steel Truss Bridges', 'Neon Skyline Strips', 'Lantern Yakatabune Boats'],
  },

  sydney_harbour: {
    id: 'sydney_harbour',
    name: 'Sydney Harbour',
    country: 'Australia',
    subtitle: 'Through-Arch Harbour Bridge & Ribbed Sail Opera House',
    careerStageLabel: 'Stage 5 · Grand International Championship',
    description:
      'The pinnacle world championship harbour anchored by the steel through-arch Harbour Bridge with bridge firing cradles and the ribbed white-ceramic Opera House sails.',
    waterLevel: 0,
    unlockCost: 45000,
    requiredStars: 4.5,
    baseContractPayout: 13500,
    maxBonusPayout: 14500,
    palette: {
      skyZenith: '#030610',
      skyHorizon: '#0D192E',
      horizonGlow: '#223B61',
      fogColor: '#0A1322',
      fogDensity: 0.0017,
      waterDeep: '#030712',
      waterShallow: '#0A1A30',
      ambientHex: '#263852',
    },
    barges: [
      { id: 'syd_barge_w', label: 'Harbour West Barge', position: [-46, 0.8, -60], angleOffset: -0.08, fanMode: 'fan_out', mountType: 'barge' },
      { id: 'syd_bridge_w', label: 'Bridge Arch West', position: [-24, 26.5, -118], angleOffset: -0.05, fanMode: 'fan_out', mountType: 'bridge' },
      { id: 'syd_barge_c', label: 'Circular Quay Barge', position: [0, 0.8, -64], angleOffset: 0, fanMode: 'straight', mountType: 'barge' },
      { id: 'syd_bridge_e', label: 'Bridge Arch East', position: [24, 26.5, -118], angleOffset: 0.05, fanMode: 'fan_out', mountType: 'bridge' },
      { id: 'syd_barge_e', label: 'Headland East Barge', position: [46, 0.8, -60], angleOffset: 0.08, fanMode: 'fan_out', mountType: 'barge' },
    ],
    landmarks: ['Steel Through-Arch Bridge', 'Ribbed Sail Opera House', 'Circular Quay Skyline', 'Bridge Launch Cradles'],
  },
};

export const VENUE_LIST: VenueDefinition[] = [
  VENUES.manila_bay,
  VENUES.montreal_old_port,
  VENUES.dubai_waterfront,
  VENUES.tokyo_sumidagawa,
  VENUES.sydney_harbour,
];

/**
 * Generates 1 to 14 floating barges in a selected geometric formation while
 * preserving venue-specific elevated mounts (Sydney Bridge / Dubai Spire).
 */
export function buildBargeFormation(
  venueId: VenueId,
  bargeCount: number,
  formation: BargeFormationPreset,
): BargeRack[] {
  const clamped = Math.max(1, Math.min(14, Math.round(bargeCount)));
  const venue = VENUES[venueId];
  const specialMounts = venue.barges.filter((b) => b.mountType !== 'barge');
  const floating: BargeRack[] = [];

  const span =
    formation === 'wide_panoramic'
      ? Math.min(176, 36 + clamped * 14)
      : Math.min(136, 28 + clamped * 11);

  for (let i = 0; i < clamped; i++) {
    const u = clamped === 1 ? 0 : (i / (clamped - 1)) * 2 - 1; // -1 .. +1
    const x = Math.round(u * (span * 0.5) * 10) / 10;
    let z = -64;
    let angleOffset = u * 0.08;
    let fanMode: BargeRack['fanMode'] = 'straight';

    switch (formation) {
      case 'straight':
        z = -62;
        angleOffset = u * 0.05;
        fanMode = 'straight';
        break;
      case 'v_shape':
        z = -54 - (1 - Math.abs(u)) * 30;
        angleOffset = u * 0.12;
        fanMode = 'fan_out';
        break;
      case 'w_shape':
        z = -54 - Math.abs(Math.sin(u * Math.PI)) * 28;
        angleOffset = Math.sin(u * Math.PI) * 0.11;
        fanMode = i % 2 === 0 ? 'fan_out' : 'cross_in';
        break;
      case 'cross_fire':
        z = -58 - (1 - u * u) * 18;
        angleOffset = -u * 0.18; // Angled inward for dramatic X-crosses!
        fanMode = 'cross_in';
        break;
      case 'wide_panoramic':
        z = -66 - (1 - u * u) * 14;
        angleOffset = u * 0.11;
        fanMode = 'fan_out';
        break;
      case 'layered_depth':
        z = i % 2 === 0 ? -52 : -88;
        angleOffset = u * 0.07;
        fanMode = i % 2 === 0 ? 'fan_out' : 'straight';
        break;
    }

    floating.push({
      id: `${venueId}_barge_${i + 1}`,
      label: `Barge ${i + 1}`,
      position: [x, 0.8, Math.round(z * 10) / 10],
      angleOffset: Math.round(angleOffset * 1000) / 1000,
      fanMode,
      mountType: 'barge',
    });
  }

  return [...floating, ...specialMounts];
}
