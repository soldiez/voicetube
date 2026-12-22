export const SETTINGS_STORAGE_KEY = 'voicetube_ua_settings';
export const SETTINGS_SCHEMA_VERSION = 1;

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: SETTINGS_SCHEMA_VERSION,
  lang: null,
  voiceURI: null,
  rate: 1.0,
  speechVolume: 1.0,
  resultsCount: 5,
  resultsReadMode: 'single', // 'single' | 'list'
  activationMode: 'global-space', // 'button' | 'global-space'
  verbosity: 'detailed', // 'brief' | 'detailed'
  outputMode: 'tts', // 'tts' | 'screen-reader'
  confirmSearch: true,
  duckOnListen: 'duck', // 'duck' | 'pause'
  // Слухання та паузи (для літніх користувачів / повільної мови)
  silenceDebounceSec: 3.5, // 1.5–8.0 с
  listeningMaxSec: 25, // 10–60 с
  // Тактильні клавіші плеєра (стрілки, без літерних гарячих клавіш)
  arrowKeysEnabled: true,
  seekStepSec: 10, // 5–30 с
  seekShiftStepSec: 60, // 30–120 с
  volumeStep: 10, // 5–15%
  arrowVoiceFeedback: true,
  // Експериментальні функції (правило №6, AC-09): завжди вимкнені за замовчуванням
  experimental: Object.freeze({
    handsFree: false,
    whisperLid: false,
    piperTts: false
  })
});

function clamp(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitize(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const exp = src.experimental && typeof src.experimental === 'object' ? src.experimental : {};
  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    lang: src.lang === 'uk' || src.lang === 'ru' || src.lang === 'en' ? src.lang : null,
    voiceURI: typeof src.voiceURI === 'string' && src.voiceURI.trim() ? src.voiceURI : null,
    rate: Number(clamp(src.rate, 0.5, 2.0, DEFAULT_SETTINGS.rate).toFixed(2)),
    speechVolume: Number(clamp(src.speechVolume, 0, 1, DEFAULT_SETTINGS.speechVolume).toFixed(2)),
    resultsCount: Math.round(clamp(src.resultsCount, 3, 10, DEFAULT_SETTINGS.resultsCount)),
    resultsReadMode: src.resultsReadMode === 'list' ? 'list' : 'single',
    activationMode: src.activationMode === 'global-space' ? 'global-space' : 'button',
    verbosity: src.verbosity === 'brief' ? 'brief' : 'detailed',
    outputMode: src.outputMode === 'screen-reader' ? 'screen-reader' : 'tts',
    confirmSearch: typeof src.confirmSearch === 'boolean' ? src.confirmSearch : true,
    duckOnListen: src.duckOnListen === 'pause' ? 'pause' : 'duck',
    silenceDebounceSec: Number(
      clamp(src.silenceDebounceSec, 1.5, 8.0, DEFAULT_SETTINGS.silenceDebounceSec).toFixed(1)
    ),
    listeningMaxSec: Math.round(clamp(src.listeningMaxSec, 10, 60, DEFAULT_SETTINGS.listeningMaxSec)),
    arrowKeysEnabled:
      typeof src.arrowKeysEnabled === 'boolean' ? src.arrowKeysEnabled : DEFAULT_SETTINGS.arrowKeysEnabled,
    seekStepSec: Math.round(clamp(src.seekStepSec, 5, 30, DEFAULT_SETTINGS.seekStepSec)),
    seekShiftStepSec: Math.round(clamp(src.seekShiftStepSec, 30, 120, DEFAULT_SETTINGS.seekShiftStepSec)),
    volumeStep: Math.round(clamp(src.volumeStep, 5, 15, DEFAULT_SETTINGS.volumeStep)),
    arrowVoiceFeedback:
      typeof src.arrowVoiceFeedback === 'boolean'
        ? src.arrowVoiceFeedback
        : DEFAULT_SETTINGS.arrowVoiceFeedback,
    experimental: {
      handsFree: exp.handsFree === true,
      whisperLid: exp.whisperLid === true,
      piperTts: exp.piperTts === true
    }
  };
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Сховище налаштувань у localStorage зі схемою з номером версії (FR-60, FR-61).
 * Підтримує «скасуй» (відновлення попереднього значення).
 */
export function createSettingsStore(storage = globalThis.localStorage) {
  let current = sanitize(DEFAULT_SETTINGS);
  let lastSnapshot = null;

  function load() {
    if (!storage || typeof storage.getItem !== 'function') {
      current = sanitize(DEFAULT_SETTINGS);
      return clone(current);
    }

    try {
      const raw = storage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) {
        current = sanitize(DEFAULT_SETTINGS);
        return clone(current);
      }
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.schemaVersion !== SETTINGS_SCHEMA_VERSION) {
        current = sanitize(DEFAULT_SETTINGS);
        persist();
        return clone(current);
      }
      current = sanitize(parsed);
    } catch {
      current = sanitize(DEFAULT_SETTINGS);
    }
    return clone(current);
  }

  function persist() {
    if (!storage || typeof storage.setItem !== 'function') return;
    try {
      storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(current));
    } catch {
      // ignore quota or privacy mode errors
    }
  }

  function update(patch) {
    lastSnapshot = clone(current);
    const merged = {
      ...current,
      ...patch,
      experimental: {
        ...current.experimental,
        ...(patch?.experimental || {})
      }
    };
    current = sanitize(merged);
    persist();
    return clone(current);
  }

  function cancel() {
    if (!lastSnapshot) return { ok: false, settings: clone(current) };
    current = sanitize(lastSnapshot);
    lastSnapshot = null;
    persist();
    return { ok: true, settings: clone(current) };
  }

  function reset() {
    lastSnapshot = clone(current);
    current = sanitize(DEFAULT_SETTINGS);
    persist();
    return clone(current);
  }

  load();

  return {
    get: () => clone(current),
    update,
    cancel,
    reset,
    load
  };
}
