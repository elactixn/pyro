import { FIREWORK_BY_ID } from '../data/catalog';
import { CHEMICAL_SALTS } from '../data/chemicals';
import {
  BargeRack,
  ChemicalSaltId,
  CometEmitterPattern,
  DroneFormationId,
  ShowCue,
  VenueId,
} from '../types/pyro';

export const MAX_AUDIO_FILE_BYTES = 50 * 1024 * 1024; // 50 MB strict upload cap
export const MAX_PYRO_JSON_BYTES = 2 * 1024 * 1024; // 2 MB strict show JSON cap
export const MAX_IMPORTED_CUES = 1200;

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/vnd.wave',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/webm',
]);

const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'];

const ALLOWED_EMITTER_PATTERNS = new Set<CometEmitterPattern>(['W_SHAPE', 'V_SHAPE', 'Z_ZIPPER']);

const ALLOWED_DRONE_FORMATIONS = new Set<DroneFormationId>([
  'off',
  'dove',
  'sampaguita',
  'haribon',
  'barong_salakot',
  'rizal',
  'bonifacio',
  'moonlight_crescent',
  'philippine_sun',
  'three_stars',
  'pilipinas_text',
]);

const ALLOWED_VENUE_IDS = new Set<VenueId>([
  'manila_bay',
  'sydney_harbour',
  'tokyo_sumidagawa',
  'dubai_waterfront',
  'montreal_old_port',
]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** Strip HTML/script markup and control characters from user-supplied text fields. */
export function sanitizePlainText(input: unknown, maxLength = 120): string {
  if (typeof input !== 'string') return '';
  const withoutScripts = input.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  const withoutTags = withoutScripts.replace(/<[^>]*>/g, '');
  const withoutControls = withoutTags.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return withoutControls.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

/** Validate uploaded audio file MIME type, extension, and size before decoding with Web Audio. */
export function validateAudioUploadFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
): { ok: true; sanitizedName: string } | { ok: false; error: string } {
  const sanitizedName = sanitizePlainText(file.name, 140) || 'audio-track';
  const lower = sanitizedName.toLowerCase();
  const hasAllowedExt = ALLOWED_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const mime = (file.type || '').toLowerCase().trim();
  const hasAllowedMime = mime === '' ? hasAllowedExt : ALLOWED_AUDIO_MIMES.has(mime);

  if (!hasAllowedExt || !hasAllowedMime) {
    return {
      ok: false,
      error: 'Unsupported audio file. Please upload a valid .mp3, .wav, .ogg, or .m4a track.',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: 'Audio file appears empty and cannot be decoded.',
    };
  }

  if (file.size > MAX_AUDIO_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `Audio file is too large (${mb} MB). Maximum allowed size is 50 MB.`,
    };
  }

  return { ok: true, sanitizedName };
}

export interface PyroShowExportFile {
  schema: 'pyro-empire-show';
  version: 1;
  exportedAt: string;
  title: string;
  notes?: string;
  venueId: VenueId;
  audioFileName?: string | null;
  cues: ShowCue[];
}

export interface ValidatedPyroImport {
  title: string;
  notes: string;
  venueId: VenueId | null;
  audioFileName: string | null;
  cues: ShowCue[];
  skippedCueCount: number;
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isChemicalSaltId(val: unknown): val is ChemicalSaltId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(CHEMICAL_SALTS, val);
}

/** Build a clean, portable .pyro.json payload for download/sharing. */
export function buildPyroShowExportJson(payload: {
  title: string;
  notes?: string;
  venueId: VenueId;
  audioFileName?: string | null;
  cues: ShowCue[];
}): string {
  const clean: PyroShowExportFile = {
    schema: 'pyro-empire-show',
    version: 1,
    exportedAt: new Date().toISOString(),
    title: sanitizePlainText(payload.title, 100) || 'Custom Pyromusical',
    notes: payload.notes ? sanitizePlainText(payload.notes, 280) : undefined,
    venueId: ALLOWED_VENUE_IDS.has(payload.venueId) ? payload.venueId : 'manila_bay',
    audioFileName: payload.audioFileName ? sanitizePlainText(payload.audioFileName, 120) : null,
    cues: payload.cues.slice(0, MAX_IMPORTED_CUES).map((c) => ({
      id: sanitizePlainText(c.id, 48) || `cue_${Math.random().toString(36).slice(2, 9)}`,
      bargeId: sanitizePlainText(c.bargeId, 48),
      timeSeconds: Number(clampNumber(c.timeSeconds, 0, 1800, 0).toFixed(3)),
      launchTime: c.launchTime !== undefined ? Number(clampNumber(c.launchTime, 0, 1800, c.timeSeconds).toFixed(3)) : undefined,
      beatTime: c.beatTime !== undefined ? Number(clampNumber(c.beatTime, 0, 1800, c.timeSeconds).toFixed(3)) : undefined,
      riseTime: c.riseTime !== undefined ? Number(clampNumber(c.riseTime, 0, 8, 1.8).toFixed(3)) : undefined,
      itemId: FIREWORK_BY_ID[c.itemId] ? c.itemId : 'jp_peony_3',
      chemicalId: isChemicalSaltId(c.chemicalId) ? c.chemicalId : 'sodium',
      caliberInches: clampNumber(c.caliberInches, 1, 24, 4),
      angleOffset: c.angleOffset !== undefined ? clampNumber(c.angleOffset, -0.8, 0.8, 0) : undefined,
      customHex: c.customHex && HEX_COLOR_RE.test(c.customHex) ? c.customHex : undefined,
      emitterPattern: c.emitterPattern && ALLOWED_EMITTER_PATTERNS.has(c.emitterPattern) ? c.emitterPattern : undefined,
      patternColors: c.patternColors,
      zipperStepMs: c.zipperStepMs !== undefined ? clampNumber(c.zipperStepMs, 40, 300, 85) : undefined,
      droneFormation: c.droneFormation && ALLOWED_DRONE_FORMATIONS.has(c.droneFormation) ? c.droneFormation : undefined,
      droneDurationSec: c.droneDurationSec !== undefined ? clampNumber(c.droneDurationSec, 1, 35, 8) : undefined,
    })),
  };
  return JSON.stringify(clean, null, 2);
}

/** Strictly validate, sanitize, and clamp an imported .pyro.json show file. */
export function validateAndParsePyroJson(
  rawText: string,
  availableBarges: BargeRack[],
): { ok: true; data: ValidatedPyroImport } | { ok: false; error: string } {
  if (typeof rawText !== 'string' || rawText.length === 0) {
    return { ok: false, error: 'Show file is empty.' };
  }
  if (rawText.length > MAX_PYRO_JSON_BYTES) {
    return { ok: false, error: 'Show file exceeds the 2 MB safety limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON format. Please choose a valid .pyro.json show file.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Show file root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.cues)) {
    return { ok: false, error: 'Show file is missing a valid cues array.' };
  }

  const title = sanitizePlainText(obj.title, 100) || 'Imported Pyro Show';
  const notes = sanitizePlainText(obj.notes, 280);
  const rawVenue = typeof obj.venueId === 'string' ? (obj.venueId as VenueId) : null;
  const venueId = rawVenue && ALLOWED_VENUE_IDS.has(rawVenue) ? rawVenue : null;
  const audioFileName = obj.audioFileName ? sanitizePlainText(obj.audioFileName, 120) : null;

  const validBargeIds = new Set(availableBarges.map((b) => b.id));
  const fallbackBargeId = availableBarges[Math.floor(availableBarges.length / 2)]?.id ?? availableBarges[0]?.id ?? 'barge-1';

  const validatedCues: ShowCue[] = [];
  let skippedCueCount = 0;

  const rawCues = obj.cues.slice(0, MAX_IMPORTED_CUES);
  for (let i = 0; i < rawCues.length; i++) {
    const raw = rawCues[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      skippedCueCount++;
      continue;
    }
    const c = raw as Record<string, unknown>;
    const itemId = typeof c.itemId === 'string' && FIREWORK_BY_ID[c.itemId] ? c.itemId : null;
    if (!itemId) {
      skippedCueCount++;
      continue;
    }

    const item = FIREWORK_BY_ID[itemId];
    const timeSeconds = Number(clampNumber(c.timeSeconds, 0, 1800, 0).toFixed(3));
    const rawBarge = typeof c.bargeId === 'string' ? sanitizePlainText(c.bargeId, 48) : '';
    const bargeId = validBargeIds.has(rawBarge)
      ? rawBarge
      : availableBarges[i % Math.max(1, availableBarges.length)]?.id ?? fallbackBargeId;

    const chemicalId: ChemicalSaltId = isChemicalSaltId(c.chemicalId)
      ? c.chemicalId
      : item.defaultChemical;
    const caliberInches = clampNumber(c.caliberInches, 1, 24, item.caliberInches);

    const cue: ShowCue = {
      id: sanitizePlainText(c.id, 48) || `imp_${i}_${Math.random().toString(36).slice(2, 7)}`,
      bargeId,
      timeSeconds,
      itemId,
      chemicalId,
      caliberInches,
    };

    if (c.launchTime !== undefined) {
      cue.launchTime = Number(clampNumber(c.launchTime, 0, 1800, timeSeconds).toFixed(3));
    }
    if (c.beatTime !== undefined) {
      cue.beatTime = Number(clampNumber(c.beatTime, 0, 1800, timeSeconds).toFixed(3));
    }
    if (c.riseTime !== undefined) {
      cue.riseTime = Number(clampNumber(c.riseTime, 0, 8, item.riseTime ?? 1.8).toFixed(3));
    }
    if (c.angleOffset !== undefined) {
      cue.angleOffset = Number(clampNumber(c.angleOffset, -0.8, 0.8, 0).toFixed(3));
    }
    if (typeof c.customHex === 'string' && HEX_COLOR_RE.test(c.customHex)) {
      cue.customHex = c.customHex;
    }
    if (typeof c.emitterPattern === 'string' && ALLOWED_EMITTER_PATTERNS.has(c.emitterPattern as CometEmitterPattern)) {
      cue.emitterPattern = c.emitterPattern as CometEmitterPattern;
    }
    if (
      Array.isArray(c.patternColors) &&
      c.patternColors.length === 3 &&
      c.patternColors.every((col) => isChemicalSaltId(col))
    ) {
      cue.patternColors = [c.patternColors[0], c.patternColors[1], c.patternColors[2]];
    }
    if (c.zipperStepMs !== undefined) {
      cue.zipperStepMs = Math.round(clampNumber(c.zipperStepMs, 40, 300, 85));
    }
    if (typeof c.droneFormation === 'string' && ALLOWED_DRONE_FORMATIONS.has(c.droneFormation as DroneFormationId)) {
      cue.droneFormation = c.droneFormation as DroneFormationId;
    }
    if (c.droneDurationSec !== undefined) {
      cue.droneDurationSec = Number(clampNumber(c.droneDurationSec, 1, 35, 8).toFixed(2));
    }

    validatedCues.push(cue);
  }

  if (validatedCues.length === 0) {
    return {
      ok: false,
      error: 'No valid firework cues were found in this .pyro.json file.',
    };
  }

  validatedCues.sort((a, b) => a.timeSeconds - b.timeSeconds);

  return {
    ok: true,
    data: {
      title,
      notes,
      venueId,
      audioFileName,
      cues: validatedCues,
      skippedCueCount,
    },
  };
}

/** Quota-safe, corruption-tolerant localStorage wrappers. */
export function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Attempt graceful quota recovery by clearing legacy save keys and retrying once
    try {
      window.localStorage.removeItem('pyro_empire_save_v2');
      window.localStorage.removeItem('pyro_empire_save_v1');
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}

export function safeStorageRemove(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}
