import { LISTENING_TIMEOUT_MS } from '../core/state-machine.js';
import { getSpeechRecognitionCtor } from '../diagnostics/probe.js';

const LANG_TO_BCP47 = Object.freeze({
  uk: 'uk-UA',
  ru: 'ru-RU',
  en: 'en-US'
});

/**
 * Обгортка над Web Speech API (FR-20, FR-21, FR-22, ТЗ-9).
 * Не записує та не зберігає аудіо; не логує тексти розпізнавання.
 */
export function createWebSpeechSTT(win = globalThis.window) {
  let active = null;
  let timeoutId = null;

  function clearTimer() {
    if (timeoutId !== null) {
      win?.clearTimeout?.(timeoutId);
      timeoutId = null;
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
    clearTimer();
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
    timeoutMs = LISTENING_TIMEOUT_MS,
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
    // Жорсткі вимоги FR-20
    recognition.continuous = false;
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

    const done = () => {
      if (settled) return;
      settled = true;
      clearTimer();
      if (active === recognition) active = null;
      onEnd();
    };

    timeoutId = win.setTimeout(() => {
      if (active === recognition) {
        stop();
        if (!settled) {
          settled = true;
          onError('no-speech');
          onEnd();
        }
      }
    }, timeoutMs);

    recognition.onresult = (event) => {
      if (settled) return;
      const firstResult = event?.results?.[0];
      const alternatives = [];
      if (firstResult) {
        for (let i = 0; i < firstResult.length; i += 1) {
          const item = firstResult[i];
          if (item?.transcript) {
            alternatives.push({
              transcript: String(item.transcript),
              confidence: Number(item.confidence || 0)
            });
          }
        }
      }
      settled = true;
      clearTimer();
      if (active === recognition) active = null;
      onResult(alternatives);
      onEnd();
    };

    recognition.onerror = (event) => {
      if (settled) return;
      const code = event?.error || 'unknown';
      settled = true;
      clearTimer();
      if (active === recognition) active = null;
      onError(code);
      onEnd();
    };

    recognition.onend = done;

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
