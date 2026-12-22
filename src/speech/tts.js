import { chunkText } from '../diagnostics/report.js';

const LANG_TO_BCP47 = Object.freeze({
  uk: 'uk-UA',
  ru: 'ru-RU',
  en: 'en-US'
});

/**
 * Маршрутизатор синтезу мовлення (FR-81, FR-83, FR-05, FR-60).
 * Озвучує фрагментами <= 200 символів або спрямовує в live-регіон у режимі скринрідера.
 */
export function createTTS({
  win = globalThis.window,
  announcer = null,
  getSettings = () => ({ rate: 1.0, speechVolume: 1.0, voiceURI: null, outputMode: 'tts' }),
  onSpeakingChange = () => {}
} = {}) {
  let token = 0;
  let speaking = false;

  function setSpeaking(next) {
    if (speaking !== next) {
      speaking = next;
      onSpeakingChange(next);
    }
  }

  function getVoicesForLang(langCode) {
    const synth = win?.speechSynthesis;
    if (!synth || typeof synth.getVoices !== 'function') return [];
    const prefix = String(langCode || 'uk').toLowerCase().slice(0, 2);
    return synth
      .getVoices()
      .filter((v) => {
        const vl = String(v?.lang || '').toLowerCase();
        return vl === prefix || vl.startsWith(`${prefix}-`) || vl.startsWith(`${prefix}_`);
      });
  }

  function pickVoice(langCode, preferredURI) {
    const list = getVoicesForLang(langCode);
    if (list.length === 0) return null;
    if (preferredURI) {
      const exact = list.find((v) => v.voiceURI === preferredURI);
      if (exact) return exact;
    }
    return list.find((v) => v.localService) || list[0];
  }

  function cycleVoice(langCode, currentURI) {
    const list = getVoicesForLang(langCode);
    if (list.length === 0) return null;
    const idx = list.findIndex((v) => v.voiceURI === currentURI);
    const next = list[(idx + 1) % list.length];
    return next || null;
  }

  function stop() {
    token += 1;
    setSpeaking(false);
    const synth = win?.speechSynthesis;
    if (synth && typeof synth.cancel === 'function') {
      try {
        synth.cancel();
      } catch {
        // ignore
      }
    }
  }

  function unlock() {
    const synth = win?.speechSynthesis;
    const UtteranceCtor = win?.SpeechSynthesisUtterance;
    if (!synth || typeof synth.speak !== 'function' || typeof UtteranceCtor !== 'function') return false;
    try {
      const u = new UtteranceCtor('');
      u.volume = 0;
      synth.speak(u);
      return true;
    } catch {
      return false;
    }
  }

  function speak(text, { lang = 'uk', isError = false } = {}) {
    const clean = String(text || '').trim();
    if (!clean) return { spoken: false, mode: 'empty', chunks: [] };

    if (announcer) {
      if (isError) announcer.alert(clean);
      else announcer.status(clean);
    }

    const settings = getSettings();
    if (settings.outputMode === 'screen-reader') {
      stop();
      return { spoken: false, mode: 'screen-reader', chunks: [] };
    }

    const synth = win?.speechSynthesis;
    const UtteranceCtor = win?.SpeechSynthesisUtterance;
    if (!synth || typeof synth.speak !== 'function' || typeof UtteranceCtor !== 'function') {
      return { spoken: false, mode: 'unavailable', chunks: [] };
    }

    stop();
    const myToken = token;
    const chunks = chunkText(clean, 200);
    if (chunks.length === 0) return { spoken: false, mode: 'empty', chunks: [] };

    const voice = pickVoice(lang, settings.voiceURI);
    const bcp47 = LANG_TO_BCP47[lang] || 'uk-UA';
    setSpeaking(true);

    const speakAt = (idx) => {
      if (myToken !== token) return;
      if (idx >= chunks.length) {
        setSpeaking(false);
        return;
      }

      const utterance = new UtteranceCtor(chunks[idx]);
      utterance.lang = bcp47;
      utterance.rate = Math.min(2.0, Math.max(0.5, Number(settings.rate) || 1.0));
      utterance.volume = Math.min(1.0, Math.max(0, Number(settings.speechVolume ?? 1.0)));
      if (voice) utterance.voice = voice;

      utterance.onend = () => speakAt(idx + 1);
      utterance.onerror = () => {
        if (myToken === token) setSpeaking(false);
      };

      synth.speak(utterance);
    };

    speakAt(0);
    return { spoken: true, mode: 'speech-synthesis', chunks };
  }

  return {
    speak,
    stop,
    unlock,
    getVoicesForLang,
    cycleVoice,
    isSpeaking: () => speaking
  };
}
