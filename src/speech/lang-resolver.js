import { SUPPORTED_LANGS } from '../core/intents.js';

function normalizeLangTag(tag) {
  const clean = String(tag || '').toLowerCase();
  if (clean === 'uk' || clean.startsWith('uk-') || clean.startsWith('uk_')) return 'uk';
  if (clean === 'ru' || clean.startsWith('ru-') || clean.startsWith('ru_')) return 'ru';
  if (clean === 'en' || clean.startsWith('en-') || clean.startsWith('en_')) return 'en';
  return null;
}

/**
 * Початкова мова (FR-11): збережена → navigator.languages → 'uk'.
 */
export function resolveInitialLang({ savedLang = null, navigatorLanguages = [] } = {}) {
  const saved = normalizeLangTag(savedLang);
  if (saved && SUPPORTED_LANGS.includes(saved)) return saved;

  if (Array.isArray(navigatorLanguages)) {
    for (const tag of navigatorLanguages) {
      const match = normalizeLangTag(tag);
      if (match && SUPPORTED_LANGS.includes(match)) return match;
    }
  }

  return 'uk';
}

/**
 * Керує активною мовою, мовою відповіді (FR-15) та ротацією uk→ru→en після 2 невдач (FR-13).
 */
export function createLangResolver({ initialLang = 'uk', order = SUPPORTED_LANGS } = {}) {
  const cycle = Array.isArray(order) && order.length > 0 ? [...order] : ['uk', 'ru', 'en'];
  let activeLang = cycle.includes(initialLang) ? initialLang : cycle[0];
  let lastRecognizedLang = activeLang;
  let consecutiveMisses = 0;

  function setLang(lang) {
    const normalized = normalizeLangTag(lang);
    if (!normalized || !cycle.includes(normalized)) return false;
    activeLang = normalized;
    lastRecognizedLang = normalized;
    consecutiveMisses = 0;
    return true;
  }

  function recordSuccess(lang = activeLang) {
    const normalized = normalizeLangTag(lang);
    if (normalized && cycle.includes(normalized)) {
      lastRecognizedLang = normalized;
    } else {
      lastRecognizedLang = activeLang;
    }
    consecutiveMisses = 0;
  }

  /**
   * Фіксує нерозпізнану фразу. Після 2 поспіль невдач перемикає мову uk→ru→en→uk
   * і повертає `{ rotated: true, nextLang, shouldAskTrilingual: true }`.
   */
  function recordMiss() {
    consecutiveMisses += 1;
    if (consecutiveMisses >= 2) {
      const idx = cycle.indexOf(activeLang);
      const nextLang = cycle[(idx + 1) % cycle.length];
      activeLang = nextLang;
      consecutiveMisses = 0;
      return { rotated: true, nextLang, shouldAskTrilingual: true };
    }
    return { rotated: false, nextLang: activeLang, shouldAskTrilingual: false };
  }

  return {
    getActiveLang: () => activeLang,
    getResponseLang: () => lastRecognizedLang,
    getConsecutiveMisses: () => consecutiveMisses,
    setLang,
    recordSuccess,
    recordMiss
  };
}
