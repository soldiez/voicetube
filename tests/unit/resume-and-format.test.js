import { describe, expect, it } from 'vitest';
import { formatDuration, formatMinutesWord, formatSecondsWord, formatSeekDelta } from '../../src/core/format-time.js';
import { computeResumeSeconds, createResumeStore, RESUME_STORAGE_KEY } from '../../src/ui/resume-store.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

describe('format-time (full spoken words without abbreviations)', () => {
  it('declines seconds properly in uk, ru, en', () => {
    expect(formatSecondsWord(1, 'uk')).toBe('1 секунда');
    expect(formatSecondsWord(2, 'uk')).toBe('2 секунди');
    expect(formatSecondsWord(5, 'uk')).toBe('5 секунд');
    expect(formatSecondsWord(10, 'uk')).toBe('10 секунд');
    expect(formatSecondsWord(11, 'uk')).toBe('11 секунд');
    expect(formatSecondsWord(21, 'uk')).toBe('21 секунда');

    expect(formatSecondsWord(1, 'ru')).toBe('1 секунда');
    expect(formatSecondsWord(2, 'ru')).toBe('2 секунды');
    expect(formatSecondsWord(10, 'ru')).toBe('10 секунд');

    expect(formatSecondsWord(1, 'en')).toBe('1 second');
    expect(formatSecondsWord(10, 'en')).toBe('10 seconds');
  });

  it('declines minutes and full durations cleanly', () => {
    expect(formatMinutesWord(1, 'uk')).toBe('1 хвилина');
    expect(formatMinutesWord(3, 'uk')).toBe('3 хвилини');
    expect(formatMinutesWord(5, 'uk')).toBe('5 хвилин');
    expect(formatDuration(185, 'uk')).toBe('3 хвилини 5 секунд');
    expect(formatDuration(120, 'ru')).toBe('2 минуты');
    expect(formatDuration(65, 'en')).toBe('1 minute 5 seconds');
  });

  it('formats seek deltas with full words', () => {
    expect(formatSeekDelta(10, 'uk')).toBe('вперед на 10 секунд');
    expect(formatSeekDelta(-60, 'uk')).toBe('назад на 60 секунд');
    expect(formatSeekDelta(10, 'ru')).toBe('вперёд на 10 секунд');
    expect(formatSeekDelta(-15, 'en')).toBe('back 15 seconds');
  });
});

describe('resume-store (last video and -30s rollback)', () => {
  it('computes resume position as positionSec - 30 clamped at 0', () => {
    expect(computeResumeSeconds(125)).toBe(95);
    expect(computeResumeSeconds(20)).toBe(0);
    expect(computeResumeSeconds(0)).toBe(0);
    expect(computeResumeSeconds(-5)).toBe(0);
  });

  it('saves, loads with resumeSec, and clears last video', () => {
    const storage = createMemoryStorage();
    const store = createResumeStore(storage);

    expect(store.load()).toBeNull();

    store.save(
      { videoId: 'xyz', title: 'Тестове відео', channel: 'Канал', durationSec: 300 },
      100
    );
    const loaded = store.load();
    expect(loaded.video.videoId).toBe('xyz');
    expect(loaded.positionSec).toBe(100);
    expect(loaded.resumeSec).toBe(70);

    store.clear();
    expect(store.load()).toBeNull();
  });

  it('ignores incompatible schema versions safely', () => {
    const storage = createMemoryStorage();
    storage.setItem(RESUME_STORAGE_KEY, JSON.stringify({ schemaVersion: 999, video: { videoId: 'a' } }));
    expect(createResumeStore(storage).load()).toBeNull();
  });
});
