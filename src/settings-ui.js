import { resolveInitialLang } from './speech/lang-resolver.js';
import { createTTS } from './speech/tts.js';
import { createAnnouncer } from './ui/announcer.js';
import { createSettingsStore } from './ui/settings-store.js';

const SAMPLE_TEXT = {
  uk: 'Привіт! Це перевірка голосу VoiceTube. Голос, швидкість і гучність збережено.',
  ru: 'Привет! Это проверка голоса VoiceTube. Голос, скорость и громкость сохранены.',
  en: 'Hello! This is a VoiceTube voice check. Your voice, speed, and volume are saved.'
};

export function initSettingsUI(doc = document, win = window) {
  const store = createSettingsStore(win.localStorage);
  const announcer = createAnnouncer({
    statusNode: doc.getElementById('live-status'),
    alertNode: doc.getElementById('live-alert'),
    doc
  });

  const tts = createTTS({
    win,
    announcer,
    getSettings: () => store.get()
  });

  const feedbackNode = doc.getElementById('save-feedback');
  const btnTestVoice = doc.getElementById('btn-test-voice');
  const btnStopVoice = doc.getElementById('btn-stop-voice');
  const btnUndo = doc.getElementById('btn-undo');
  const btnReset = doc.getElementById('btn-reset');

  const optLang = doc.getElementById('opt-lang');
  const optVoice = doc.getElementById('opt-voice');
  const optRate = doc.getElementById('opt-rate');
  const outRate = doc.getElementById('out-rate');
  const optSpeechVolume = doc.getElementById('opt-speech-volume');
  const outSpeechVolume = doc.getElementById('out-speech-volume');
  const optVerbosity = doc.getElementById('opt-verbosity');
  const optScreenReader = doc.getElementById('opt-screen-reader');

  const optSilence = doc.getElementById('opt-silence-debounce');
  const outSilence = doc.getElementById('out-silence-debounce');
  const optMaxListen = doc.getElementById('opt-listening-max');
  const outMaxListen = doc.getElementById('out-listening-max');
  const optDuck = doc.getElementById('opt-duck');
  const optConfirmSearch = doc.getElementById('opt-confirm-search');

  const optGlobalSpace = doc.getElementById('opt-global-space');
  const optArrowKeys = doc.getElementById('opt-arrow-keys');
  const optSeekStep = doc.getElementById('opt-seek-step');
  const optSeekShiftStep = doc.getElementById('opt-seek-shift-step');
  const optVolumeStep = doc.getElementById('opt-volume-step');
  const optArrowFeedback = doc.getElementById('opt-arrow-feedback');

  const optResultsCount = doc.getElementById('opt-results-count');
  const outResultsCount = doc.getElementById('out-results-count');
  const optResultsMode = doc.getElementById('opt-results-mode');

  function getActiveLang() {
    return resolveInitialLang({
      savedLang: store.get().lang,
      navigatorLanguages: win.navigator?.languages || []
    });
  }

  function showStatus(msg) {
    if (feedbackNode) feedbackNode.textContent = msg;
    announcer.status(msg);
  }

  function populateVoices() {
    if (!optVoice) return;
    const lang = getActiveLang();
    const voices = tts.getVoicesForLang(lang);
    const savedURI = store.get().voiceURI || '';

    optVoice.textContent = '';
    const autoOpt = doc.createElement('option');
    autoOpt.value = '';
    autoOpt.textContent = 'Автоматичний (рекомендовано)';
    optVoice.appendChild(autoOpt);

    for (const v of voices) {
      const opt = doc.createElement('option');
      opt.value = v.voiceURI || '';
      const kind = v.localService ? 'локальний' : 'системний/мережевий';
      opt.textContent = `${v.name} (${v.lang}) — ${kind}`;
      optVoice.appendChild(opt);
    }

    optVoice.value = voices.some((v) => v.voiceURI === savedURI) ? savedURI : '';
  }

  function syncOutputs(s) {
    if (outRate) outRate.textContent = `${Number(s.rate).toFixed(1)}×`;
    if (outSpeechVolume) outSpeechVolume.textContent = `${Math.round(Number(s.speechVolume) * 100)}%`;
    if (outSilence) outSilence.textContent = `${Number(s.silenceDebounceSec).toFixed(1)} с`;
    if (outMaxListen) outMaxListen.textContent = `${s.listeningMaxSec} с`;
    if (outResultsCount) outResultsCount.textContent = String(s.resultsCount);
  }

  function syncForm() {
    const s = store.get();
    const lang = getActiveLang();
    doc.documentElement.lang = lang;

    if (optLang) optLang.value = lang;
    if (optRate) optRate.value = String(s.rate);
    if (optSpeechVolume) optSpeechVolume.value = String(Math.round(s.speechVolume * 100));
    if (optVerbosity) optVerbosity.value = s.verbosity;
    if (optScreenReader) optScreenReader.checked = s.outputMode === 'screen-reader';

    if (optSilence) optSilence.value = String(s.silenceDebounceSec);
    if (optMaxListen) optMaxListen.value = String(s.listeningMaxSec);
    if (optDuck) optDuck.value = s.duckOnListen;
    if (optConfirmSearch) optConfirmSearch.checked = s.confirmSearch;

    if (optGlobalSpace) optGlobalSpace.checked = s.activationMode === 'global-space';
    if (optArrowKeys) optArrowKeys.checked = s.arrowKeysEnabled;
    if (optSeekStep) optSeekStep.value = String(s.seekStepSec);
    if (optSeekShiftStep) optSeekShiftStep.value = String(s.seekShiftStepSec);
    if (optVolumeStep) optVolumeStep.value = String(s.volumeStep);
    if (optArrowFeedback) optArrowFeedback.checked = s.arrowVoiceFeedback;

    if (optResultsCount) optResultsCount.value = String(s.resultsCount);
    if (optResultsMode) optResultsMode.value = s.resultsReadMode;

    syncOutputs(s);
    populateVoices();
  }

  function save(patch, label = 'Збережено.') {
    const updated = store.update(patch);
    syncOutputs(updated);
    showStatus(label);
    return updated;
  }

  optLang?.addEventListener('change', () => {
    save({ lang: optLang.value, voiceURI: null }, 'Мову збережено.');
    doc.documentElement.lang = optLang.value;
    populateVoices();
  });
  optVoice?.addEventListener('change', () => save({ voiceURI: optVoice.value || null }, 'Голос збережено.'));
  optRate?.addEventListener('input', () => save({ rate: Number(optRate.value) }, 'Швидкість збережено.'));
  optSpeechVolume?.addEventListener('input', () =>
    save({ speechVolume: Number(optSpeechVolume.value) / 100 }, 'Гучність мовлення збережено.')
  );
  optVerbosity?.addEventListener('change', () => save({ verbosity: optVerbosity.value }, 'Детальність збережено.'));
  optScreenReader?.addEventListener('change', () =>
    save({ outputMode: optScreenReader.checked ? 'screen-reader' : 'tts' }, 'Режим виводу збережено.')
  );

  optSilence?.addEventListener('input', () =>
    save({ silenceDebounceSec: Number(optSilence.value) }, 'Паузу тиші збережено.')
  );
  optMaxListen?.addEventListener('input', () =>
    save({ listeningMaxSec: Number(optMaxListen.value) }, 'Максимальний час слухання збережено.')
  );
  optDuck?.addEventListener('change', () =>
    save({ duckOnListen: optDuck.value }, 'Поведінку відео під час слухання збережено.')
  );
  optConfirmSearch?.addEventListener('change', () =>
    save({ confirmSearch: optConfirmSearch.checked }, 'Підтвердження пошуку збережено.')
  );

  optGlobalSpace?.addEventListener('change', () =>
    save(
      { activationMode: optGlobalSpace.checked ? 'global-space' : 'button' },
      'Налаштування пробілу збережено.'
    )
  );
  optArrowKeys?.addEventListener('change', () =>
    save({ arrowKeysEnabled: optArrowKeys.checked }, 'Налаштування стрілок збережено.')
  );
  optSeekStep?.addEventListener('change', () =>
    save({ seekStepSec: Number(optSeekStep.value) }, 'Крок перемотування збережено.')
  );
  optSeekShiftStep?.addEventListener('change', () =>
    save({ seekShiftStepSec: Number(optSeekShiftStep.value) }, 'Великий крок перемотування збережено.')
  );
  optVolumeStep?.addEventListener('change', () =>
    save({ volumeStep: Number(optVolumeStep.value) }, 'Крок гучності збережено.')
  );
  optArrowFeedback?.addEventListener('change', () =>
    save({ arrowVoiceFeedback: optArrowFeedback.checked }, 'Голосовий фідбек стрілок збережено.')
  );

  optResultsCount?.addEventListener('input', () =>
    save({ resultsCount: Number(optResultsCount.value) }, 'Кількість результатів збережено.')
  );
  optResultsMode?.addEventListener('change', () =>
    save({ resultsReadMode: optResultsMode.value }, 'Режим озвучення результатів збережено.')
  );

  btnTestVoice?.addEventListener('click', () => {
    const lang = getActiveLang();
    tts.speak(SAMPLE_TEXT[lang] || SAMPLE_TEXT.uk, { lang });
  });

  btnStopVoice?.addEventListener('click', () => {
    tts.stop();
    showStatus('Озвучення зупинено.');
  });

  btnUndo?.addEventListener('click', () => {
    const res = store.cancel();
    syncForm();
    showStatus(res.ok ? 'Останню зміну скасовано.' : 'Немає попередньої зміни для скасування.');
  });

  btnReset?.addEventListener('click', () => {
    store.reset();
    syncForm();
    showStatus('Налаштування скинуто до типових.');
  });

  win.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      tts.stop();
      showStatus('Озвучення зупинено.');
    }
  });

  if (win.speechSynthesis && typeof win.speechSynthesis.addEventListener === 'function') {
    win.speechSynthesis.addEventListener('voiceschanged', populateVoices);
  }

  syncForm();
  return { store, syncForm };
}
