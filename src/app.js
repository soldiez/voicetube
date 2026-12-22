import { formatDuration, formatSeekDelta } from './core/format-time.js';
import { INTENTS } from './core/intents.js';
import { DEFAULT_LEXICONS, parseAlternatives } from './core/parser.js';
import { createStateMachine, STATES } from './core/state-machine.js';
import { createLangResolver, resolveInitialLang } from './speech/lang-resolver.js';
import { createWebSpeechSTT } from './speech/stt-webspeech.js';
import { createTTS } from './speech/tts.js';
import { createYouTubePlayer } from './player/youtube-player.js';
import { createAnnouncer } from './ui/announcer.js';
import { createAudioCues } from './ui/audio-cues.js';
import { createKeyboardController } from './ui/keyboard.js';
import { createResumeStore, RESUME_SAVE_INTERVAL_MS } from './ui/resume-store.js';
import { createSettingsStore } from './ui/settings-store.js';

function getLex(lang) {
  return DEFAULT_LEXICONS[lang] || DEFAULT_LEXICONS.uk;
}

export function initApp(doc = document, win = window) {
  const btnSpeak = doc.getElementById('btn-speak');
  const btnStop = doc.getElementById('btn-stop');
  const btnHelp = doc.getElementById('btn-help');
  const btnPrev = doc.getElementById('btn-prev');
  const btnPlayPause = doc.getElementById('btn-play-pause');
  const btnNext = doc.getElementById('btn-next');
  const searchForm = doc.getElementById('text-search-form');
  const searchInput = doc.getElementById('text-search-input');
  const resultsList = doc.getElementById('results-list');
  const statusVisible = doc.getElementById('status-visible');
  const privacyBanner = doc.getElementById('privacy-banner');
  const optLang = doc.getElementById('opt-lang');
  const optScreenReader = doc.getElementById('opt-screen-reader');
  const optGlobalSpace = doc.getElementById('opt-global-space');
  const optConfirmSearch = doc.getElementById('opt-confirm-search');

  const store = createSettingsStore(win.localStorage);
  const resumeStore = createResumeStore(win.localStorage);
  const initialSettings = store.get();
  const initialLang = resolveInitialLang({
    savedLang: initialSettings.lang,
    navigatorLanguages: win.navigator?.languages || []
  });

  const langResolver = createLangResolver({ initialLang });
  const sm = createStateMachine(STATES.IDLE);
  const cues = createAudioCues(win);
  const announcer = createAnnouncer({
    statusNode: doc.getElementById('live-status'),
    alertNode: doc.getElementById('live-alert'),
    doc
  });

  const tts = createTTS({
    win,
    announcer,
    getSettings: () => store.get(),
    onSpeakingChange: (val) => sm.setSpeaking(val)
  });

  const stt = createWebSpeechSTT(win);

  let unlocked = false;
  let results = [];
  let selectedIndex = 0;
  let resumeSaveTimer = null;

  function saveCurrentPlayback() {
    const video = player.getCurrentVideo();
    if (!video) return;
    resumeStore.save(video, player.getCurrentTime());
  }

  function startResumeTimer() {
    if (resumeSaveTimer !== null) return;
    resumeSaveTimer = win.setInterval(() => {
      if (sm.getState() === STATES.PLAYING) {
        saveCurrentPlayback();
      }
    }, RESUME_SAVE_INTERVAL_MS);
  }

  function stopResumeTimer() {
    if (resumeSaveTimer !== null) {
      win.clearInterval(resumeSaveTimer);
      resumeSaveTimer = null;
    }
  }

  function say(text, { isError = false, lang = langResolver.getResponseLang() } = {}) {
    if (statusVisible) statusVisible.textContent = text;
    if (isError) cues.playError();
    return tts.speak(text, { lang, isError });
  }

  function focusSpeakButton() {
    if (btnSpeak && typeof btnSpeak.focus === 'function') {
      btnSpeak.focus();
    }
  }

  function syncSettingsUI() {
    const s = store.get();
    const active = langResolver.getActiveLang();
    doc.documentElement.lang = active;
    if (optLang) optLang.value = active;
    if (optScreenReader) optScreenReader.checked = s.outputMode === 'screen-reader';
    if (optGlobalSpace) optGlobalSpace.checked = s.activationMode === 'global-space';
    if (optConfirmSearch) optConfirmSearch.checked = s.confirmSearch;
    if (btnSpeak) btnSpeak.textContent = getLex(active).ui.speakButton;
    if (btnStop) btnStop.textContent = getLex(active).ui.stopButton;
  }

  async function updatePrivacyBanner() {
    if (!privacyBanner) return;
    if (!stt.isSupported()) {
      privacyBanner.textContent =
        'Web Speech API недоступний у цьому браузері. Використовуйте текстове поле пошуку.';
      return;
    }
    const local = await stt.checkLocalAvailability(langResolver.getActiveLang());
    const lex = getLex(langResolver.getActiveLang());
    privacyBanner.textContent = local.localAvailable ? lex.ui.privacyLocal : lex.ui.privacyCloud;
  }

  const player = createYouTubePlayer({
    containerId: 'yt-player',
    win,
    onEvent: (ev) => {
      const lang = langResolver.getResponseLang();
      if (ev.type === 'playing') {
        sm.transition(STATES.PLAYING);
        startResumeTimer();
        saveCurrentPlayback();
      } else if (ev.type === 'paused') {
        saveCurrentPlayback();
        stopResumeTimer();
        sm.transition(STATES.PAUSED);
      } else if (ev.type === 'ended') {
        stopResumeTimer();
        resumeStore.clear();
        sm.endVideo();
        const msg =
          lang === 'en'
            ? 'Video ended. Say "next" for the next video or "repeat" to replay.'
            : lang === 'ru'
              ? 'Видео закончилось. Скажите «дальше» или «повтори».'
              : 'Відео закінчилося. Скажіть «далі» або «повтори».';
        say(msg, { lang });
      } else if (ev.type === 'error') {
        if (ev.unembeddable) {
          const msg =
            lang === 'en'
              ? 'This video cannot be embedded. Say "next" to try the next result.'
              : lang === 'ru'
                ? 'Это видео нельзя встроить. Скажите «дальше», чтобы перейти к следующему.'
                : 'Це відео не можна вбудувати. Скажіть «далі», щоб перейти до наступного.';
          say(msg, { isError: true, lang });
        } else {
          say(getLex(lang).ui.errors.network, { isError: true, lang });
        }
      }
    }
  });

  function renderResults() {
    if (!resultsList) return;
    resultsList.textContent = '';

    if (results.length === 0) {
      const li = doc.createElement('li');
      li.className = 'muted';
      li.textContent = 'Поки що немає результатів.';
      resultsList.appendChild(li);
      return;
    }

    const lang = langResolver.getResponseLang();
    results.forEach((item, idx) => {
      const li = doc.createElement('li');
      li.className = `result-item${idx === selectedIndex ? ' is-selected' : ''}`;

      const playBtn = doc.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'btn';
      playBtn.textContent = `${idx + 1}. ${item.title} — ${item.channel} (${formatDuration(item.durationSec, lang)})`;
      playBtn.addEventListener('click', () => {
        selectedIndex = idx;
        renderResults();
        playSelected();
      });

      li.appendChild(playBtn);
      resultsList.appendChild(li);
    });
  }

  function formatResultLine(item, idx, lang) {
    return `${idx + 1}: ${item.title}, ${item.channel}, ${formatDuration(item.durationSec, lang)}`;
  }

  function announceCurrentResult({ includeCount = false } = {}) {
    const lang = langResolver.getResponseLang();
    if (results.length === 0) {
      say(lang === 'en' ? 'No results.' : lang === 'ru' ? 'Результатов нет.' : 'Результатів немає.', { lang });
      return;
    }

    const mode = store.get().resultsReadMode;
    if (includeCount && mode === 'list') {
      const prefix =
        lang === 'en'
          ? `Found ${results.length}. `
          : lang === 'ru'
            ? `Найдено ${results.length}. `
            : `Знайдено ${results.length}. `;
      const lines = results.map((item, i) => formatResultLine(item, i, lang)).join('. ');
      say(`${prefix}${lines}`, { lang });
      return;
    }

    const line = formatResultLine(results[selectedIndex], selectedIndex, lang);
    if (includeCount) {
      const prefix =
        lang === 'en'
          ? `Found ${results.length}. `
          : lang === 'ru'
            ? `Найдено ${results.length}. `
            : `Знайдено ${results.length}. `;
      say(`${prefix}${line}`, { lang });
    } else {
      say(line, { lang });
    }
  }

  async function performSearch(query) {
    const clean = String(query || '').trim().slice(0, 200);
    if (!clean) return;
    const lang = langResolver.getActiveLang();

    if (win.navigator?.onLine === false) {
      sm.transition(STATES.ERROR, { error: 'offline' });
      say(getLex(lang).ui.errors.offline, { isError: true, lang });
      sm.transition(STATES.IDLE);
      return;
    }

    sm.transition(STATES.SEARCHING);
    const max = store.get().resultsCount;
    try {
      const url = `/api/search?q=${encodeURIComponent(clean)}&lang=${encodeURIComponent(lang)}&max=${max}&region=UA`;
      const res = await win.fetch(url);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        sm.transition(STATES.ERROR, { error: data.error || 'upstream' });
        const errKey = data.error === 'QUOTA_EXCEEDED' ? 'quota' : 'network';
        say(getLex(lang).ui.errors[errKey], { isError: true, lang });
        sm.transition(STATES.IDLE);
        return;
      }

      results = Array.isArray(data.items) ? data.items : [];
      selectedIndex = 0;
      renderResults();
      sm.transition(STATES.RESULTS);
      announceCurrentResult({ includeCount: true });
    } catch {
      sm.transition(STATES.ERROR, { error: 'network' });
      say(getLex(lang).ui.errors.network, { isError: true, lang });
      sm.transition(STATES.IDLE);
    } finally {
      focusSpeakButton();
    }
  }

  async function playSelected() {
    const item = results[selectedIndex];
    const lang = langResolver.getResponseLang();
    if (!item) {
      say(lang === 'en' ? 'Select a video first.' : lang === 'ru' ? 'Сначала выберите видео.' : 'Спочатку виберіть відео.', { lang });
      return;
    }
    if (item.embeddable === false) {
      say(
        lang === 'en'
          ? 'This video cannot be embedded. Say "next".'
          : lang === 'ru'
            ? 'Это видео нельзя встроить. Скажите «дальше».'
            : 'Це відео не можна вбудувати. Скажіть «далі».',
        { isError: true, lang }
      );
      return;
    }
    sm.transition(STATES.PLAYING);
    await player.loadAndPlay(item);
    say(
      lang === 'en'
        ? `Playing: ${item.title}`
        : lang === 'ru'
          ? `Играет: ${item.title}`
          : `Грає: ${item.title}`,
      { lang }
    );
    focusSpeakButton();
  }

  function speakHelp() {
    const lang = langResolver.getResponseLang();
    const state = sm.getState();
    const map = getLex(lang).ui.helpByState;
    say(map[state] || map.IDLE, { lang });
  }

  function handleIntent(parsed) {
    const lang = langResolver.getResponseLang();

    if (sm.getState() === STATES.CONFIRMING) {
      const pending = sm.getSnapshot().pendingQuery;
      if (parsed.intent === INTENTS.CONFIRM_YES && pending) {
        performSearch(pending);
        return;
      }
      if (parsed.intent === INTENTS.CONFIRM_NO || parsed.intent === INTENTS.CANCEL) {
        sm.transition(STATES.IDLE);
        say(getLex(lang).ui.cancelled, { lang });
        return;
      }
    }

    switch (parsed.intent) {
      case INTENTS.LANG: {
        langResolver.setLang(parsed.targetLang);
        store.update({ lang: parsed.targetLang });
        syncSettingsUI();
        updatePrivacyBanner();
        say(getLex(parsed.targetLang).ui.langChanged, { lang: parsed.targetLang });
        break;
      }
      case INTENTS.SEARCH:
        performSearch(parsed.query);
        break;
      case INTENTS.NEXT:
        if (results.length === 0) break;
        selectedIndex = (selectedIndex + 1) % results.length;
        renderResults();
        announceCurrentResult();
        break;
      case INTENTS.PREV:
        if (results.length === 0) break;
        selectedIndex = (selectedIndex - 1 + results.length) % results.length;
        renderResults();
        announceCurrentResult();
        break;
      case INTENTS.SELECT:
        if (parsed.index >= 1 && parsed.index <= results.length) {
          selectedIndex = parsed.index - 1;
          renderResults();
          playSelected();
        }
        break;
      case INTENTS.PLAY:
        if (sm.getState() === STATES.PAUSED) {
          player.play();
          sm.transition(STATES.PLAYING);
        } else {
          playSelected();
        }
        break;
      case INTENTS.RESUME:
        player.play();
        sm.transition(STATES.PLAYING);
        break;
      case INTENTS.PAUSE:
        player.pause();
        sm.transition(STATES.PAUSED);
        break;
      case INTENTS.STOP:
        tts.stop();
        stt.stop();
        player.stop();
        sm.transition(results.length > 0 ? STATES.RESULTS : STATES.IDLE);
        break;
      case INTENTS.SEEK:
        player.seekBy(parsed.seconds);
        break;
      case INTENTS.VOLUME_UP:
        player.setVolume(player.getVolume() + 10);
        break;
      case INTENTS.VOLUME_DOWN:
        player.setVolume(player.getVolume() - 10);
        break;
      case INTENTS.VOLUME_SET:
        player.setVolume(parsed.volume);
        break;
      case INTENTS.MUTE:
        player.mute();
        break;
      case INTENTS.UNMUTE:
        player.unmute();
        break;
      case INTENTS.REPEAT:
        if (sm.getState() === STATES.PLAYING || sm.getState() === STATES.PAUSED) {
          player.replay();
        } else {
          announceCurrentResult();
        }
        break;
      case INTENTS.NOW_PLAYING: {
        const cur = player.getCurrentVideo() || results[selectedIndex];
        say(cur ? `${cur.title}, ${cur.channel}` : getLex(lang).ui.helpByState.IDLE, { lang });
        break;
      }
      case INTENTS.DETAILS: {
        const cur = results[selectedIndex];
        if (cur?.description) say(cur.description, { lang });
        break;
      }
      case INTENTS.HELP:
        speakHelp();
        break;
      case INTENTS.RATE_UP: {
        const next = store.update({ rate: store.get().rate + 0.15 }).rate;
        say(`${next}`, { lang });
        break;
      }
      case INTENTS.RATE_DOWN: {
        const next = store.update({ rate: store.get().rate - 0.15 }).rate;
        say(`${next}`, { lang });
        break;
      }
      case INTENTS.VOICE: {
        const nextVoice = tts.cycleVoice(lang, store.get().voiceURI);
        if (nextVoice) {
          store.update({ voiceURI: nextVoice.voiceURI });
          say(nextVoice.name, { lang });
        }
        break;
      }
      case INTENTS.RESULTS_COUNT: {
        const count = store.update({ resultsCount: parsed.count }).resultsCount;
        say(`${count}`, { lang });
        break;
      }
      case INTENTS.RESULTS_MODE_LIST:
        store.update({ resultsReadMode: 'list' });
        say('list', { lang });
        break;
      case INTENTS.RESULTS_MODE_SINGLE:
        store.update({ resultsReadMode: 'single' });
        say('single', { lang });
        break;
      case INTENTS.SCREEN_READER_ON:
        store.update({ outputMode: 'screen-reader' });
        syncSettingsUI();
        say('Screen reader mode enabled.', { lang });
        break;
      case INTENTS.SCREEN_READER_OFF:
        store.update({ outputMode: 'tts' });
        syncSettingsUI();
        say('TTS enabled.', { lang });
        break;
      case INTENTS.ACTIVATION_SPACE:
        store.update({ activationMode: 'global-space' });
        syncSettingsUI();
        break;
      case INTENTS.ACTIVATION_BUTTON:
        store.update({ activationMode: 'button' });
        syncSettingsUI();
        break;
      case INTENTS.CANCEL: {
        const undone = store.cancel();
        syncSettingsUI();
        say(undone.ok ? getLex(lang).ui.cancelled : '', { lang });
        break;
      }
      case INTENTS.RESET:
        store.reset();
        syncSettingsUI();
        say(getLex(lang).ui.resetDone, { lang });
        break;
      case INTENTS.UNKNOWN: {
        const miss = langResolver.recordMiss();
        if (miss.shouldAskTrilingual) {
          syncSettingsUI();
          say(getLex(lang).ui.trilingualRetry, { lang });
          return;
        }
        if (parsed.rawText && store.get().confirmSearch && sm.getState() === STATES.IDLE) {
          sm.transition(STATES.CONFIRMING, { pendingQuery: parsed.rawText });
          const tpl = getLex(lang).ui.confirmSearch.replace('{query}', parsed.rawText);
          say(tpl, { lang });
        } else if (parsed.rawText) {
          performSearch(parsed.rawText);
        }
        break;
      }
      default:
        break;
    }

    if (parsed.intent !== INTENTS.UNKNOWN) {
      langResolver.recordSuccess(parsed.targetLang || langResolver.getActiveLang());
    }
    focusSpeakButton();
  }

  function stopSpeechAndListening() {
    tts.stop();
    stt.stop();
    if (store.get().duckOnListen === 'duck') player.setDuck(false);
    btnSpeak?.setAttribute('aria-pressed', 'false');
    if (sm.getState() === STATES.LISTENING) {
      sm.transition(results.length > 0 ? STATES.RESULTS : STATES.IDLE);
    }
  }

  async function toggleListen() {
    if (!unlocked) {
      unlocked = true;
      await cues.unlock();
      tts.unlock();
    }

    if (stt.isListening()) {
      stopSpeechAndListening();
      cues.playEnd();
      return;
    }

    tts.stop();
    if (!stt.isSupported()) {
      say(getLex(langResolver.getActiveLang()).ui.errors['not-allowed'], { isError: true });
      searchInput?.focus();
      return;
    }

    sm.transition(STATES.LISTENING);
    btnSpeak?.setAttribute('aria-pressed', 'true');
    if (store.get().duckOnListen === 'duck') player.setDuck(true);
    else player.pause();
    cues.playStart();

    const currentSettings = store.get();
    stt.start({
      lang: langResolver.getActiveLang(),
      silenceDebounceMs: Math.round(currentSettings.silenceDebounceSec * 1000),
      timeoutMs: Math.round(currentSettings.listeningMaxSec * 1000),
      onResult: (alternatives) => {
        cues.playEnd();
        btnSpeak?.setAttribute('aria-pressed', 'false');
        if (store.get().duckOnListen === 'duck') player.setDuck(false);
        sm.transition(STATES.PROCESSING);
        const parsed = parseAlternatives(alternatives, langResolver.getActiveLang());
        handleIntent(parsed);
      },
      onError: (code) => {
        btnSpeak?.setAttribute('aria-pressed', 'false');
        if (store.get().duckOnListen === 'duck') player.setDuck(false);
        sm.transition(STATES.ERROR, { error: code });
        const errors = getLex(langResolver.getActiveLang()).ui.errors;
        say(errors[code] || errors['no-speech'], { isError: true });
        sm.transition(results.length > 0 ? STATES.RESULTS : STATES.IDLE);
      },
      onEnd: () => {
        btnSpeak?.setAttribute('aria-pressed', 'false');
        if (store.get().duckOnListen === 'duck') player.setDuck(false);
      }
    });
  }

  const keyboard = createKeyboardController({
    win,
    isGlobalSpaceEnabled: () => store.get().activationMode === 'global-space',
    isSpeakingOrListening: () => tts.isSpeaking() || stt.isListening(),
    isPlayerActive: () => sm.getState() === STATES.PLAYING || sm.getState() === STATES.PAUSED,
    isArrowKeysEnabled: () => store.get().arrowKeysEnabled,
    getSeekStep: () => store.get().seekStepSec,
    getSeekShiftStep: () => store.get().seekShiftStepSec,
    getVolumeStep: () => store.get().volumeStep,
    onStopSpeechAndListening: stopSpeechAndListening,
    onPauseVideo: () => player.pause(),
    onToggleListen: toggleListen,
    onSeek: (deltaSeconds) => {
      player.seekBy(deltaSeconds);
      saveCurrentPlayback();
      if (!store.get().arrowVoiceFeedback) return;
      const lang = langResolver.getResponseLang();
      say(formatSeekDelta(deltaSeconds, lang), { lang });
    },
    onVolumeDelta: (delta) => {
      const nextVol = player.setVolume(player.getVolume() + delta);
      if (!store.get().arrowVoiceFeedback) return;
      const lang = langResolver.getResponseLang();
      const label =
        lang === 'en'
          ? `volume ${nextVol}%`
          : lang === 'ru'
            ? `громкость ${nextVol}%`
            : `гучність ${nextVol}%`;
      say(label, { lang });
    }
  });
  keyboard.attach();

  btnSpeak?.addEventListener('click', toggleListen);
  btnStop?.addEventListener('click', () => {
    stopSpeechAndListening();
    player.pause();
    focusSpeakButton();
  });
  btnHelp?.addEventListener('click', speakHelp);
  btnPrev?.addEventListener('click', () => handleIntent({ intent: INTENTS.PREV }));
  btnNext?.addEventListener('click', () => handleIntent({ intent: INTENTS.NEXT }));
  btnPlayPause?.addEventListener('click', () => {
    if (sm.getState() === STATES.PLAYING) {
      handleIntent({ intent: INTENTS.PAUSE });
    } else {
      handleIntent({ intent: INTENTS.PLAY });
    }
  });

  searchForm?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const q = searchInput?.value || '';
    if (q.trim()) {
      performSearch(q);
    }
  });

  optLang?.addEventListener('change', () => {
    handleIntent({ intent: INTENTS.LANG, targetLang: optLang.value });
  });
  optScreenReader?.addEventListener('change', () => {
    store.update({ outputMode: optScreenReader.checked ? 'screen-reader' : 'tts' });
  });
  optGlobalSpace?.addEventListener('change', () => {
    store.update({ activationMode: optGlobalSpace.checked ? 'global-space' : 'button' });
  });
  optConfirmSearch?.addEventListener('change', () => {
    store.update({ confirmSearch: optConfirmSearch.checked });
  });

  const handleVisibilitySave = () => {
    if (doc.hidden) saveCurrentPlayback();
  };
  const handlePageHide = () => saveCurrentPlayback();
  doc.addEventListener?.('visibilitychange', handleVisibilitySave);
  win.addEventListener?.('pagehide', handlePageHide);

  syncSettingsUI();
  updatePrivacyBanner();
  focusSpeakButton();

  const savedPlayback = resumeStore.load();
  if (savedPlayback?.video) {
    results = [savedPlayback.video];
    selectedIndex = 0;
    renderResults();
    sm.transition(STATES.RESULTS);
    sm.transition(STATES.PAUSED);
    player.cueVideoAt(savedPlayback.video, savedPlayback.resumeSec).catch(() => {});

    const lang = langResolver.getResponseLang();
    const posText = formatDuration(savedPlayback.resumeSec, lang);
    const msg =
      lang === 'en'
        ? `Last video ready: ${savedPlayback.video.title}. Position: ${posText}. Say "resume" or press Play.`
        : lang === 'ru'
          ? `Последнее видео готово: ${savedPlayback.video.title}. Позиция: ${posText}. Скажите «продолжай» или нажмите «Играй».`
          : `Останнє відео готове: ${savedPlayback.video.title}. Позиція: ${posText}. Скажіть «продовжуй» або натисніть «Грай».`;
    if (statusVisible) statusVisible.textContent = msg;
    announcer.status(msg);
  } else {
    announcer.status('VoiceTube UA готовий. Натисніть «Говорити» і скажіть команду.');
  }

  return {
    getState: () => sm.getState(),
    performSearch,
    handleIntent,
    destroy: () => {
      stopResumeTimer();
      doc.removeEventListener?.('visibilitychange', handleVisibilitySave);
      win.removeEventListener?.('pagehide', handlePageHide);
      keyboard.detach();
      stopSpeechAndListening();
      player.destroy();
    }
  };
}
