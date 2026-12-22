import { LISTENING_MAX_MS, SILENCE_DEBOUNCE_MS } from '../core/state-machine.js';
import { getSpeechRecognitionCtor } from '../diagnostics/probe.js';

const LANG_TO_BCP47 = Object.freeze({
  uk: 'uk-UA',
  ru: 'ru-RU',
  en: 'en-US'
});

/**
 * Об'єднує накопичені фінальні фрагменти (по кожному індексу альтернативи 0..2).
 */
function combineSegments(segments) {
  if (!segments.length) return [];
  const maxAlts = Math.min(3, Math.max(...segments.map((s) => s.length)));
  const combined = [];

  for (let altIdx = 0; altIdx < maxAlts; altIdx += 1) {
    const parts = [];
    let confidenceSum = 0;
    let count = 0;
    for (const seg of segments) {
      const choice = seg[altIdx] || seg[0];
      if (choice?.transcript) {
        parts.push(choice.transcript.trim());
        confidenceSum += Number(choice.confidence || 0);
        count += 1;
      }
    }
    const transcript = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (transcript) {
      combined.push({
        transcript,
        confidence: count > 0 ? confidenceSum / count : 0
      });
    }
  }

  return combined;
}

/**
 * Обгортка над Web Speech API (FR-20, FR-21, FR-22, ТЗ-9).
 * Терплячий режим для повільної мови:
 * - continuous = true, interimResults = false, maxAlternatives = 3;
 * - накопичує фрагменти й завершує слухання лише після паузи тиші (3.5 с) або макс. ліміту (25 с).
 * Не записує та не зберігає аудіо; не логує тексти розпізнавання.
 */
export function createWebSpeechSTT(win = globalThis.window) {
  let active = null;
  let maxTimeoutId = null;
  let silenceTimeoutId = null;

  function clearTimers() {
    if (maxTimeoutId !== null) {
      win?.clearTimeout?.(maxTimeoutId);
      maxTimeoutId = null;
    }
    if (silenceTimeoutId !== null) {
      win?.clearTimeout?.(silenceTimeoutId);
      silenceTimeoutId = null;
    }
  }

  function isSupported() {
    return Boolean(getSpeechRecognitionCtor(win).ctor);
  }

  async function checkLocalAvailability(lang = 'uk') {
    const { ctor } = getSpeechRecognitionCtor(win);
    if (!ctor || typeof ctor.available !== 'function') {
      return { localAvailable: false, status: 'api-missing' };
    }
    const bcp47 = LANG_TO_BCP47[lang] || 'uk-UA';
    try {
      const status = await ctor.available({ langs: [bcp47], processLocally: true });
      return { localAvailable: status === 'available', status: String(status) };
    } catch {
      return { localAvailable: false, status: 'error' };
    }
  }

  function stop() {
    clearTimers();
    if (active) {
      const rec = active;
      active = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
  }

  function start({
    lang = 'uk',
    phrases = [],
    silenceDebounceMs = SILENCE_DEBOUNCE_MS,
    timeoutMs = LISTENING_MAX_MS,
    onResult = () => {},
    onError = () => {},
    onEnd = () => {}
  } = {}) {
    const { ctor } = getSpeechRecognitionCtor(win);
    if (!ctor) {
      onError('not-supported');
      return false;
    }

    stop();

    const recognition = new ctor();
    recognition.lang = LANG_TO_BCP47[lang] || 'uk-UA';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;

    // Опційна підтримка phrases (FR-22) через feature detection
    if (
      Array.isArray(phrases) &&
      phrases.length > 0 &&
      'phrases' in recognition &&
      typeof win?.SpeechRecognitionPhrase === 'function'
    ) {
      try {
        recognition.phrases = phrases.map((p) => new win.SpeechRecognitionPhrase(p, 2.0));
      } catch {
        // ignore unsupported phrase init
      }
    }

    active = recognition;
    let settled = false;
    const segments = [];

    function finalizeWithSegments() {
      if (settled) return;
      settled = true;
      clearTimers();
      if (active === recognition) {
        active = null;
        try {
          recognition.abort();
        } catch {
          // ignore
        }
      }
      const combined = combineSegments(segments);
      if (combined.length > 0) {
        onResult(combined);
      } else {
        onError('no-speech');
      }
      onEnd();
    }

    function armSilenceTimer() {
      if (silenceTimeoutId !== null) {
        win?.clearTimeout?.(silenceTimeoutId);
      }
      silenceTimeoutId = win.setTimeout(() => {
        finalizeWithSegments();
      }, silenceDebounceMs);
    }

    maxTimeoutId = win.setTimeout(() => {
      if (active === recognition) {
        finalizeWithSegments();
      }
    }, timeoutMs);

    recognition.onresult = (event) => {
      if (settled) return;
      const results = event?.results;
      if (!results) return;

      const startIdx = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
      let added = false;

      for (let i = startIdx; i < results.length; i += 1) {
        const res = results[i];
        if (!res) continue;
        // Для continuous=true беремо лише фінальні результати (або всі, якщо isFinal не заданий у моках)
        if (res.isFinal === false) continue;

        const alts = [];
        for (let j = 0; j < res.length; j += 1) {
          const item = res[j];
          if (item?.transcript) {
            alts.push({
              transcript: String(item.transcript),
              confidence: Number(item.confidence || 0)
            });
          }
        }
        if (alts.length > 0) {
          segments.push(alts);
          added = true;
        }
      }

      if (added) {
        armSilenceTimer();
      }
    };

    recognition.onerror = (event) => {
      if (settled) return;
      // Якщо вже є накопичені фрагменти й браузер кинув no-speech наприкінці паузи — виконуємо їх
      if (event?.error === 'no-speech' && segments.length > 0) {
        finalizeWithSegments();
        return;
      }
      const code = event?.error || 'unknown';
      settled = true;
      clearTimers();
      if (active === recognition) active = null;
      onError(code);
      onEnd();
    };

    recognition.onend = () => {
      if (settled) return;
      if (segments.length > 0) {
        finalizeWithSegments();
        return;
      }
      settled = true;
      clearTimers();
      if (active === recognition) active = null;
      onEnd();
    };

    try {
      recognition.start();
      return true;
    } catch {
      stop();
      onError('audio-capture');
      onEnd();
      return false;
    }
  }

  return {
    isSupported,
    checkLocalAvailability,
    start,
    stop,
    isListening: () => Boolean(active)
  };
}
