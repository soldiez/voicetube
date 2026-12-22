import ukLexicon from './i18n/uk.json' with { type: 'json' };
import ruLexicon from './i18n/ru.json' with { type: 'json' };
import enLexicon from './i18n/en.json' with { type: 'json' };
import { INTENTS } from './intents.js';

export const DEFAULT_LEXICONS = Object.freeze({
  uk: ukLexicon,
  ru: ruLexicon,
  en: enLexicon
});

/**
 * Нормалізує текст для зіставлення команд (FR-30):
 * нижній регістр, ё→е, видалення різних апострофів, прибирання пунктуації.
 */
export function normalizeText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/['’ʼ`′]/g, '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Відстань Левенштейна для нечіткого збігу слів.
 */
export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

/**
 * Порівнює слово точно або нечітко (відстань ≤ 2 для слів від 5 літер, FR-30).
 */
export function wordsMatch(inputWord, targetWord) {
  if (inputWord === targetWord) return true;
  if (inputWord.length >= 5 && targetWord.length >= 5) {
    const maxDist = targetWord.length >= 7 ? 2 : 1;
    return levenshtein(inputWord, targetWord) <= maxDist;
  }
  return false;
}

function phrasesMatch(inputNorm, phraseNorm) {
  if (inputNorm === phraseNorm) return true;
  const inWords = inputNorm.split(' ');
  const phWords = phraseNorm.split(' ');
  if (inWords.length !== phWords.length) return false;
  return phWords.every((pw, idx) => wordsMatch(inWords[idx], pw));
}

function parseNumberToken(token, lexicon) {
  if (/^\d+$/.test(token)) {
    return Number.parseInt(token, 10);
  }
  const map = lexicon.numbers || {};
  if (Object.prototype.hasOwnProperty.call(map, token)) {
    return map[token];
  }
  if (token.length >= 5) {
    for (const [word, value] of Object.entries(map)) {
      if (word.length >= 5 && levenshtein(token, word) <= 1) {
        return value;
      }
    }
  }
  return null;
}

function stripLeadingPrefix(rawTrimmed, prefixNorm) {
  const prefixWords = prefixNorm.split(' ');
  const rawWords = rawTrimmed.split(/\s+/);
  if (rawWords.length < prefixWords.length) return null;

  for (let i = 0; i < prefixWords.length; i += 1) {
    const rwNorm = normalizeText(rawWords[i]);
    if (!wordsMatch(rwNorm, prefixWords[i])) {
      return null;
    }
  }

  return rawWords.slice(prefixWords.length).join(' ').replace(/^[,:;.!?-]+/, '').trim();
}

function detectLanguageSwitch(norm, lexicons) {
  for (const lex of Object.values(lexicons)) {
    const switches = lex.langSwitches || {};
    for (const [targetLang, triggers] of Object.entries(switches)) {
      for (const trigger of triggers) {
        if (phrasesMatch(norm, normalizeText(trigger))) {
          return targetLang;
        }
      }
    }
  }
  return null;
}

function matchTimeUnit(token, lexicon) {
  const units = lexicon.timeUnits || {};
  for (const sec of units.second || []) {
    if (token === normalizeText(sec)) return 'second';
  }
  for (const min of units.minute || []) {
    if (token === normalizeText(min)) return 'minute';
  }
  return null;
}

function matchDirection(tokens, lexicon) {
  const dirs = lexicon.directionWords || {};
  for (const t of tokens) {
    for (const f of dirs.forward || []) {
      if (wordsMatch(t, normalizeText(f))) return 1;
    }
    for (const b of dirs.back || []) {
      if (wordsMatch(t, normalizeText(b))) return -1;
    }
  }
  return 0;
}

function tryParseSeek(norm, lexicon) {
  const tokens = norm.split(' ');
  let hasUnit = false;
  let multiplier = 1;
  let amount = null;

  for (const token of tokens) {
    const unit = matchTimeUnit(token, lexicon);
    if (unit) {
      hasUnit = true;
      multiplier = unit === 'minute' ? 60 : 1;
      continue;
    }
    if (amount === null) {
      const n = parseNumberToken(token, lexicon);
      if (n !== null && n > 0 && n <= 3600) {
        amount = n;
      }
    }
  }

  const hasSeekPrefix = (lexicon.commands?.seekPrefixes || []).some((p) =>
    wordsMatch(tokens[0], normalizeText(p).split(' ')[0])
  );
  const direction = matchDirection(tokens, lexicon);

  if (direction !== 0 && amount !== null && (hasUnit || hasSeekPrefix)) {
    return {
      intent: INTENTS.SEEK,
      seconds: direction * amount * (hasUnit ? multiplier : 1)
    };
  }
  return null;
}

function tryParseResultsCount(norm, lexicon) {
  const countWords = (lexicon.commands?.resultsCountWords || []).map(normalizeText);
  const tokens = norm.split(' ');
  if (tokens.length !== 2) return null;

  const firstNum = parseNumberToken(tokens[0], lexicon);
  const secondIsCountWord = countWords.some((cw) => wordsMatch(tokens[1], cw));
  if (firstNum !== null && secondIsCountWord && firstNum >= 1 && firstNum <= 20) {
    return {
      intent: INTENTS.RESULTS_COUNT,
      count: Math.min(10, Math.max(3, firstNum))
    };
  }
  return null;
}

function tryParseVolumeSet(rawTrimmed, norm, lexicon) {
  const prefixes = lexicon.commands?.volumeSetPrefixes || [];
  for (const prefix of prefixes) {
    const rest = stripLeadingPrefix(rawTrimmed, normalizeText(prefix));
    if (rest !== null && rest.length > 0) {
      const restNorm = normalizeText(rest);
      const firstToken = restNorm.split(' ')[0];
      const val = parseNumberToken(firstToken, lexicon);
      if (val !== null) {
        return {
          intent: INTENTS.VOLUME_SET,
          volume: Math.min(100, Math.max(0, val))
        };
      }
    }
  }
  return null;
}

function tryParseSelect(rawTrimmed, norm, lexicon) {
  const tokens = norm.split(' ');
  // Окрема фраза типу «третє» / «third» / «3»
  if (tokens.length === 1) {
    const n = parseNumberToken(tokens[0], lexicon);
    if (n !== null && n >= 1 && n <= 10) {
      return { intent: INTENTS.SELECT, index: n };
    }
  }

  for (const prefix of lexicon.commands?.selectPrefixes || []) {
    const rest = stripLeadingPrefix(rawTrimmed, normalizeText(prefix));
    if (rest !== null && rest.length > 0) {
      const firstToken = normalizeText(rest).split(' ')[0];
      const n = parseNumberToken(firstToken, lexicon);
      if (n !== null && n >= 1 && n <= 10) {
        return { intent: INTENTS.SELECT, index: n };
      }
    }
  }
  return null;
}

function tryParseSearch(rawTrimmed, lexicon) {
  const prefixes = [...(lexicon.commands?.searchPrefixes || [])].sort((a, b) => b.length - a.length);
  for (const prefix of prefixes) {
    const rest = stripLeadingPrefix(rawTrimmed, normalizeText(prefix));
    if (rest !== null && rest.length > 0) {
      return {
        intent: INTENTS.SEARCH,
        query: rest.slice(0, 200)
      };
    }
  }
  return null;
}

function tryParseExact(norm, lexicon) {
  const exact = lexicon.commands?.exact || {};
  // Прохід 1: точний збіг (щоб «pause» не матчилося з «unpause», а «включи» з «выключи»)
  for (const [intent, phrases] of Object.entries(exact)) {
    for (const phrase of phrases) {
      if (norm === normalizeText(phrase)) {
        return { intent };
      }
    }
  }
  // Прохід 2: нечіткий збіг (лише якщо точного немає)
  for (const [intent, phrases] of Object.entries(exact)) {
    for (const phrase of phrases) {
      if (phrasesMatch(norm, normalizeText(phrase))) {
        return { intent };
      }
    }
  }
  return null;
}

/**
 * Розбирає одну фразу активною мовою (з крос-мовним перемиканням мови FR-12).
 */
export function parseCommand(rawText, activeLang = 'uk', lexicons = DEFAULT_LEXICONS) {
  const rawTrimmed = String(rawText || '').trim();
  const norm = normalizeText(rawTrimmed);

  if (!norm) {
    return { intent: INTENTS.UNKNOWN, rawText: rawTrimmed, lang: activeLang, confidence: 0 };
  }

  // 1. Перемикання мови з будь-якої активної мови (FR-12)
  const switchedLang = detectLanguageSwitch(norm, lexicons);
  if (switchedLang) {
    return {
      intent: INTENTS.LANG,
      targetLang: switchedLang,
      rawText: rawTrimmed,
      lang: activeLang,
      confidence: 1
    };
  }

  const lexicon = lexicons[activeLang] || lexicons.uk || Object.values(lexicons)[0];

  // 2. Пошук (має пріоритет над exact, бо «знайди …» має аргумент)
  const search = tryParseSearch(rawTrimmed, lexicon);
  if (search) {
    return { ...search, rawText: rawTrimmed, lang: lexicon.code, confidence: 1 };
  }

  // 3. Перемотування (напр. «вперед на 30 секунд»)
  const seek = tryParseSeek(norm, lexicon);
  if (seek) {
    return { ...seek, rawText: rawTrimmed, lang: lexicon.code, confidence: 1 };
  }

  // 4. Встановлення гучності («гучність 50»)
  const volumeSet = tryParseVolumeSet(rawTrimmed, norm, lexicon);
  if (volumeSet) {
    return { ...volumeSet, rawText: rawTrimmed, lang: lexicon.code, confidence: 1 };
  }

  // 5. Кількість результатів («п'ять результатів»)
  const resultsCount = tryParseResultsCount(norm, lexicon);
  if (resultsCount) {
    return { ...resultsCount, rawText: rawTrimmed, lang: lexicon.code, confidence: 1 };
  }

  // 6. Точний / нечіткий збіг команд
  const exact = tryParseExact(norm, lexicon);
  if (exact) {
    return { ...exact, rawText: rawTrimmed, lang: lexicon.code, confidence: 1 };
  }

  // 7. Вибір результату («третє», «вибери 3», «number 3»)
  const select = tryParseSelect(rawTrimmed, norm, lexicon);
  if (select) {
    return { ...select, rawText: rawTrimmed, lang: lexicon.code, confidence: 1 };
  }

  return {
    intent: INTENTS.UNKNOWN,
    rawText: rawTrimmed,
    lang: lexicon.code,
    confidence: 0
  };
}

/**
 * Перебирає всі альтернативи з Web Speech API (maxAlternatives = 3, FR-20).
 */
export function parseAlternatives(alternatives, activeLang = 'uk', lexicons = DEFAULT_LEXICONS) {
  const list = Array.isArray(alternatives)
    ? alternatives.map((item) => (typeof item === 'string' ? item : item?.transcript || ''))
    : [String(alternatives || '')];

  let fallback = null;
  for (const text of list) {
    if (!text.trim()) continue;
    const parsed = parseCommand(text, activeLang, lexicons);
    if (!fallback) fallback = parsed;
    if (parsed.intent !== INTENTS.UNKNOWN) {
      return parsed;
    }
  }

  return fallback || { intent: INTENTS.UNKNOWN, rawText: '', lang: activeLang, confidence: 0 };
}
