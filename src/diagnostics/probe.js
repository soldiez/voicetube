export const TARGET_LANGS = ['uk-UA', 'ru-RU', 'en-US'];

/**
 * Повертає конструктор SpeechRecognition, якщо він є у window/globalThis.
 */
export function getSpeechRecognitionCtor(win = globalThis) {
  if (!win) return { ctor: null, name: null };
  if (typeof win.SpeechRecognition === 'function') {
    return { ctor: win.SpeechRecognition, name: 'SpeechRecognition' };
  }
  if (typeof win.webkitSpeechRecognition === 'function') {
    return { ctor: win.webkitSpeechRecognition, name: 'webkitSpeechRecognition' };
  }
  return { ctor: null, name: null };
}

/**
 * Безпечно перевіряє SpeechRecognition.available({ langs, processLocally }).
 * Ніколи не вигадує підтримку: якщо методу немає або він падає — фіксує реальний статус.
 */
async function probeAvailability(ctor, lang, processLocally) {
  if (!ctor || typeof ctor.available !== 'function') {
    return { supported: false, status: 'api-missing', error: null };
  }

  try {
    const options = processLocally ? { langs: [lang], processLocally: true } : { langs: [lang] };
    const result = await ctor.available(options);
    return {
      supported: true,
      status: typeof result === 'string' ? result : String(result),
      error: null
    };
  } catch (err) {
    return {
      supported: true,
      status: 'error',
      error: err?.message || String(err)
    };
  }
}

/**
 * Перевіряє підтримку audioTrack (SpeechRecognition.start(audioTrack)) лише за фактичними ознаками.
 * Специфікація не дає 100% пасивного способу без виклику start(MediaStreamTrack),
 * тому чесно позначаємо результат як 'heuristic' / 'unknown' / 'unavailable'.
 */
export function probeAudioTrack(ctor) {
  if (!ctor || !ctor.prototype || typeof ctor.prototype.start !== 'function') {
    return {
      status: 'unavailable',
      startArity: null,
      detail: 'Конструктор або метод SpeechRecognition.prototype.start відсутній.'
    };
  }

  const startArity = ctor.prototype.start.length;
  return {
    status: startArity >= 1 ? 'possible' : 'unknown',
    startArity,
    detail:
      startArity >= 1
        ? `start.length === ${startArity}: імовірно приймає аргумент, але реальну підтримку MediaStreamTrack слід перевіряти практичним викликом.`
        : 'start.length === 0: пасивно підтвердити підтримку audioTrack неможливо (потрібен практичний тест із MediaStreamTrack).'
  };
}

/**
 * Перевіряє підтримку контекстних підказок `phrases` у SpeechRecognition.
 */
export function probePhrases(ctor, win = globalThis) {
  if (!ctor) {
    return { supported: false, hasPhraseCtor: false, hasPrototypeProp: false };
  }
  const hasPhraseCtor = typeof win?.SpeechRecognitionPhrase === 'function';
  const hasPrototypeProp = Boolean(ctor.prototype && 'phrases' in ctor.prototype);
  return {
    supported: hasPhraseCtor || hasPrototypeProp,
    hasPhraseCtor,
    hasPrototypeProp
  };
}

/**
 * Збирає інформацію про Web Speech API для uk-UA, ru-RU, en-US.
 */
export async function probeWebSpeech(win = globalThis, langs = TARGET_LANGS) {
  const { ctor, name } = getSpeechRecognitionCtor(win);
  if (!ctor) {
    return {
      available: false,
      ctorName: null,
      hasAvailableMethod: false,
      languages: langs.map((lang) => ({
        lang,
        remoteOrDefault: { supported: false, status: 'api-missing', error: null },
        processLocally: { supported: false, status: 'api-missing', error: null }
      })),
      audioTrack: probeAudioTrack(null),
      phrases: probePhrases(null, win)
    };
  }

  const hasAvailableMethod = typeof ctor.available === 'function';
  const languages = await Promise.all(
    langs.map(async (lang) => {
      const [remoteOrDefault, processLocally] = await Promise.all([
        probeAvailability(ctor, lang, false),
        probeAvailability(ctor, lang, true)
      ]);
      return { lang, remoteOrDefault, processLocally };
    })
  );

  return {
    available: true,
    ctorName: name,
    hasAvailableMethod,
    languages,
    audioTrack: probeAudioTrack(ctor),
    phrases: probePhrases(ctor, win)
  };
}

/**
 * Очікує завантаження голосів speechSynthesis (із тайм-аутом, щоб не зависнути).
 */
export function waitForVoices(synth, timeoutMs = 1500) {
  return new Promise((resolve) => {
    if (!synth || typeof synth.getVoices !== 'function') {
      resolve([]);
      return;
    }

    const initial = synth.getVoices();
    if (Array.isArray(initial) && initial.length > 0) {
      resolve(initial);
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', onVoicesChanged);
      }
      const list = synth.getVoices();
      resolve(Array.isArray(list) ? list : []);
    };

    const onVoicesChanged = () => finish();
    const timer = setTimeout(finish, timeoutMs);

    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', onVoicesChanged, { once: true });
    } else if ('onvoiceschanged' in synth) {
      const prev = synth.onvoiceschanged;
      synth.onvoiceschanged = (ev) => {
        if (typeof prev === 'function') prev(ev);
        finish();
      };
    }
  });
}

function summarizeVoice(voice) {
  return {
    name: voice.name || 'Без назви',
    lang: voice.lang || '',
    localService: Boolean(voice.localService),
    default: Boolean(voice.default)
  };
}

/**
 * Збирає інформацію про голоси speechSynthesis для uk, ru, en.
 */
export async function probeSpeechSynthesis(win = globalThis, timeoutMs = 1500) {
  const synth = win?.speechSynthesis;
  if (!synth || typeof synth.getVoices !== 'function') {
    return {
      available: false,
      totalVoices: 0,
      byLang: { uk: [], ru: [], en: [] }
    };
  }

  const voices = await waitForVoices(synth, timeoutMs);
  const byLang = { uk: [], ru: [], en: [] };

  for (const voice of voices) {
    const langLower = String(voice?.lang || '').toLowerCase();
    for (const prefix of ['uk', 'ru', 'en']) {
      if (langLower === prefix || langLower.startsWith(`${prefix}-`) || langLower.startsWith(`${prefix}_`)) {
        byLang[prefix].push(summarizeVoice(voice));
      }
    }
  }

  return {
    available: true,
    totalVoices: voices.length,
    byLang
  };
}

/**
 * Перевіряє WebGPU через navigator.gpu та requestAdapter().
 * Не потребує COOP/COEP (NFR-06).
 */
export async function probeWebGPU(nav = globalThis.navigator) {
  if (!nav || !('gpu' in nav) || !nav.gpu) {
    return {
      available: false,
      adapterAvailable: false,
      adapterInfo: null,
      error: null
    };
  }

  if (typeof nav.gpu.requestAdapter !== 'function') {
    return {
      available: true,
      adapterAvailable: false,
      adapterInfo: null,
      error: 'navigator.gpu.requestAdapter недоступний'
    };
  }

  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) {
      return {
        available: true,
        adapterAvailable: false,
        adapterInfo: null,
        error: null
      };
    }

    let adapterInfo = null;
    if (adapter.info) {
      adapterInfo = {
        vendor: adapter.info.vendor || null,
        architecture: adapter.info.architecture || null,
        device: adapter.info.device || null
      };
    } else if (typeof adapter.requestAdapterInfo === 'function') {
      const info = await adapter.requestAdapterInfo();
      adapterInfo = {
        vendor: info?.vendor || null,
        architecture: info?.architecture || null,
        device: info?.device || null
      };
    }

    return {
      available: true,
      adapterAvailable: true,
      adapterInfo,
      error: null
    };
  } catch (err) {
    return {
      available: true,
      adapterAvailable: false,
      adapterInfo: null,
      error: err?.message || String(err)
    };
  }
}

/**
 * Загальна перевірка середовища (без запиту дозволу на мікрофон).
 */
export function probeEnvironment(win = globalThis) {
  const nav = win?.navigator;
  return {
    userAgent: nav?.userAgent || 'unknown',
    languages: Array.isArray(nav?.languages) ? [...nav.languages] : [],
    language: nav?.language || null,
    audioContext:
      typeof win?.AudioContext === 'function' || typeof win?.webkitAudioContext === 'function',
    mediaDevices: Boolean(nav?.mediaDevices && typeof nav.mediaDevices.getUserMedia === 'function'),
    serviceWorker: Boolean(nav && 'serviceWorker' in nav),
    localStorage: (() => {
      try {
        return Boolean(win?.localStorage);
      } catch {
        return false;
      }
    })(),
    crossOriginIsolated: Boolean(win?.crossOriginIsolated)
  };
}

/**
 * Запускає повну діагностику етапу 0.
 */
export async function runDiagnostics(win = globalThis, options = {}) {
  const { langs = TARGET_LANGS, voicesTimeoutMs = 1500 } = options;
  const [webSpeech, speechSynthesis, webGPU] = await Promise.all([
    probeWebSpeech(win, langs),
    probeSpeechSynthesis(win, voicesTimeoutMs),
    probeWebGPU(win?.navigator)
  ]);

  return {
    timestamp: new Date().toISOString(),
    stage: 0,
    environment: probeEnvironment(win),
    webSpeech,
    speechSynthesis,
    webGPU
  };
}
