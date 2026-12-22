import { describe, expect, it, vi } from 'vitest';
import { createAnnouncer } from '../../src/ui/announcer.js';
import { createKeyboardController } from '../../src/ui/keyboard.js';
import { createAudioCues } from '../../src/ui/audio-cues.js';
import { createTTS } from '../../src/speech/tts.js';
import { createWebSpeechSTT } from '../../src/speech/stt-webspeech.js';
import { createYouTubePlayer } from '../../src/player/youtube-player.js';

describe('createAnnouncer (FR-80)', () => {
  it('writes to status and alert live regions', async () => {
    const statusNode = document.createElement('div');
    const alertNode = document.createElement('div');
    const announcer = createAnnouncer({ statusNode, alertNode, doc: document });

    announcer.status('Готово');
    announcer.alert('Помилка');
    await Promise.resolve();

    expect(statusNode.textContent).toBe('Готово');
    expect(alertNode.textContent).toBe('Помилка');
  });
});

describe('createKeyboardController (FR-01, FR-02, ТЗ-8)', () => {
  it('first Escape stops speech/listening; second Escape pauses video', () => {
    let active = true;
    const onStop = vi.fn(() => {
      active = false;
    });
    const onPause = vi.fn();

    const kb = createKeyboardController({
      isSpeakingOrListening: () => active,
      onStopSpeechAndListening: onStop,
      onPauseVideo: onPause
    });

    kb.handleKeyDown({ key: 'Escape', target: document.body });
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onPause).not.toHaveBeenCalled();

    kb.handleKeyDown({ key: 'Escape', target: document.body });
    expect(onPause).toHaveBeenCalledTimes(1);
  });

  it('ignores Escape and Space inside editable inputs', () => {
    const input = document.createElement('input');
    const onStop = vi.fn();
    const onToggle = vi.fn();
    const kb = createKeyboardController({
      isGlobalSpaceEnabled: () => true,
      onStopSpeechAndListening: onStop,
      onToggleListen: onToggle
    });

    kb.handleKeyDown({ key: 'Escape', target: input });
    kb.handleKeyDown({ key: ' ', code: 'Space', target: input, preventDefault: vi.fn() });
    expect(onStop).not.toHaveBeenCalled();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('triggers global Space only when explicitly enabled and has no letter hotkeys', () => {
    const onToggle = vi.fn();
    const preventDefault = vi.fn();

    const kbOff = createKeyboardController({ isGlobalSpaceEnabled: () => false, onToggleListen: onToggle });
    kbOff.handleKeyDown({ key: ' ', code: 'Space', target: document.body, preventDefault });
    expect(onToggle).not.toHaveBeenCalled();

    const kbOn = createKeyboardController({ isGlobalSpaceEnabled: () => true, onToggleListen: onToggle });
    kbOn.handleKeyDown({ key: 'a', code: 'KeyA', target: document.body, preventDefault });
    expect(onToggle).not.toHaveBeenCalled();

    kbOn.handleKeyDown({ key: ' ', code: 'Space', target: document.body, preventDefault });
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('controls seek and volume with Arrow keys when player is active, ignores otherwise', () => {
    const onSeek = vi.fn();
    const onVolumeDelta = vi.fn();
    const preventDefault = vi.fn();
    let active = false;

    const kb = createKeyboardController({
      isPlayerActive: () => active,
      onSeek,
      onVolumeDelta
    });

    // Не працює, поки плеєр не активний
    kb.handleKeyDown({ key: 'ArrowRight', target: document.body, preventDefault });
    expect(onSeek).not.toHaveBeenCalled();

    // Активний плеєр: працює на body і на #btn-speak
    active = true;
    const speakBtn = document.createElement('button');
    speakBtn.id = 'btn-speak';
    const otherBtn = document.createElement('button');
    otherBtn.id = 'btn-help';

    kb.handleKeyDown({ key: 'ArrowRight', target: speakBtn, preventDefault });
    kb.handleKeyDown({ key: 'ArrowLeft', shiftKey: true, target: document.body, preventDefault });
    kb.handleKeyDown({ key: 'ArrowUp', target: document.body, preventDefault });
    kb.handleKeyDown({ key: 'ArrowDown', target: speakBtn, preventDefault });
    // Ігнорується на сторонніх кнопках
    kb.handleKeyDown({ key: 'ArrowRight', target: otherBtn, preventDefault });

    expect(onSeek).toHaveBeenNthCalledWith(1, 10);
    expect(onSeek).toHaveBeenNthCalledWith(2, -60);
    expect(onSeek).toHaveBeenCalledTimes(2);
    expect(onVolumeDelta).toHaveBeenNthCalledWith(1, 10);
    expect(onVolumeDelta).toHaveBeenNthCalledWith(2, -10);
    expect(preventDefault).toHaveBeenCalledTimes(4);
  });
});

describe('createAudioCues (FR-04)', () => {
  it('defines all cues strictly shorter than 1 second', () => {
    const cues = createAudioCues({});
    for (const spec of Object.values(cues.specs)) {
      expect(spec.durationSec).toBeGreaterThan(0);
      expect(spec.durationSec).toBeLessThan(1);
    }
  });
});

describe('createTTS (FR-81, FR-83)', () => {
  function makeMockWin() {
    const spoken = [];
    const cancelled = vi.fn();
    class FakeUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.volume = 1;
        this.voice = null;
        this.onend = null;
        this.onerror = null;
      }
    }
    return {
      spoken,
      cancelled,
      win: {
        SpeechSynthesisUtterance: FakeUtterance,
        speechSynthesis: {
          getVoices: () => [
            { name: 'UK1', voiceURI: 'uk-1', lang: 'uk-UA', localService: true },
            { name: 'UK2', voiceURI: 'uk-2', lang: 'uk-UA', localService: false }
          ],
          speak: (u) => {
            spoken.push(u);
            u.onend?.();
          },
          cancel: cancelled
        }
      }
    };
  }

  it('chunks speech to <=200 chars and cycles voices', () => {
    const { win, spoken } = makeMockWin();
    const tts = createTTS({ win });
    const longText = 'Тестове речення для перевірки синтезу. '.repeat(15);
    const res = tts.speak(longText, { lang: 'uk' });

    expect(res.spoken).toBe(true);
    expect(res.chunks.length).toBeGreaterThan(1);
    for (const u of spoken) {
      expect(u.text.length).toBeLessThanOrEqual(200);
    }

    expect(tts.cycleVoice('uk', 'uk-1')?.voiceURI).toBe('uk-2');
    expect(tts.cycleVoice('uk', 'uk-2')?.voiceURI).toBe('uk-1');
  });

  it('suppresses speechSynthesis in screen-reader mode and routes to announcer', () => {
    const { win, spoken } = makeMockWin();
    const status = vi.fn();
    const tts = createTTS({
      win,
      announcer: { status, alert: vi.fn() },
      getSettings: () => ({ outputMode: 'screen-reader', rate: 1, speechVolume: 1, voiceURI: null })
    });

    const res = tts.speak('Привіт', { lang: 'uk' });
    expect(res.mode).toBe('screen-reader');
    expect(spoken).toHaveLength(0);
    expect(status).toHaveBeenCalledWith('Привіт');
  });
});

describe('createWebSpeechSTT (FR-20, FR-21)', () => {
  it('accumulates continuous speech across pauses and flushes after silence debounce', async () => {
    vi.useFakeTimers();
    let captured = null;
    class FakeSR {
      constructor() {
        captured = this;
      }
      start() {}
      abort() {}
    }
    FakeSR.available = async () => 'available';

    const stt = createWebSpeechSTT({
      SpeechRecognition: FakeSR,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout
    });

    expect(stt.isSupported()).toBe(true);
    expect(await stt.checkLocalAvailability('uk')).toEqual({ localAvailable: true, status: 'available' });

    const onResult = vi.fn();
    const onEnd = vi.fn();
    const started = stt.start({ lang: 'uk', silenceDebounceMs: 3500, timeoutMs: 25000, onResult, onEnd });
    expect(started).toBe(true);
    expect(captured.continuous).toBe(true);
    expect(captured.interimResults).toBe(false);
    expect(captured.maxAlternatives).toBe(3);

    // Перший фрагмент + пауза 2.5 с (ще НЕ завершується!)
    captured.onresult?.({
      resultIndex: 0,
      results: [[{ transcript: 'знайди', confidence: 0.9 }]]
    });
    vi.advanceTimersByTime(2500);
    expect(onResult).not.toHaveBeenCalled();

    // Другий фрагмент після паузи + тиша 3.5 с -> об’єднує в одну фразу
    captured.onresult?.({
      resultIndex: 1,
      results: [
        [{ transcript: 'знайди', confidence: 0.9 }],
        [{ transcript: 'новини Києва', confidence: 0.8 }]
      ]
    });
    vi.advanceTimersByTime(3400);
    expect(onResult).not.toHaveBeenCalled();

    vi.advanceTimersByTime(150);
    expect(onResult).toHaveBeenCalledWith([
      { transcript: 'знайди новини Києва', confidence: expect.closeTo(0.85, 5) }
    ]);
    expect(onEnd).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe('createYouTubePlayer (FR-50..FR-54, AC-08)', () => {
  it('creates a single visible >=480x270 player, supports ducking, and pauses when tab hidden', async () => {
    const events = [];
    const instance = {
      loadVideoById: vi.fn(),
      playVideo: vi.fn(),
      pauseVideo: vi.fn(),
      stopVideo: vi.fn(),
      seekTo: vi.fn(),
      getCurrentTime: vi.fn(() => 20),
      getVolume: vi.fn(() => 80),
      setVolume: vi.fn(),
      mute: vi.fn(),
      unMute: vi.fn(),
      destroy: vi.fn()
    };

    let createdOpts = null;
    const mockDoc = {
      hidden: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    };
    const mockWin = {
      document: mockDoc,
      YT: {
        PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 },
        Player: function MockPlayer(_id, opts) {
          createdOpts = opts;
          setTimeout(() => opts.events.onReady(), 0);
          return instance;
        }
      }
    };

    const player = createYouTubePlayer({
      containerId: 'yt-player',
      win: mockWin,
      onEvent: (ev) => events.push(ev)
    });

    await player.loadAndPlay({ videoId: 'abc123', title: 'Test' });
    expect(createdOpts.width).toBeGreaterThanOrEqual(480);
    expect(createdOpts.height).toBeGreaterThanOrEqual(270);
    expect(createdOpts.playerVars.playsinline).toBe(1);

    player.setDuck(true);
    expect(instance.setVolume).toHaveBeenCalledWith(10);
    player.setDuck(false);
    expect(instance.setVolume).toHaveBeenCalledWith(80);

    player.seekBy(30);
    expect(instance.seekTo).toHaveBeenCalledWith(50, true);

    // No background playback: visibilitychange -> hidden pauses video
    const visHandler = mockDoc.addEventListener.mock.calls.find(([name]) => name === 'visibilitychange')?.[1];
    mockDoc.hidden = true;
    visHandler();
    expect(instance.pauseVideo).toHaveBeenCalledTimes(1);

    // Unembeddable error reports flag
    createdOpts.events.onError({ data: 150 });
    expect(events.some((e) => e.type === 'error' && e.unembeddable === true)).toBe(true);

    // End emits ended event without autoplaying next
    createdOpts.events.onStateChange({ data: 0 });
    expect(events.some((e) => e.type === 'ended')).toBe(true);
  });
});
