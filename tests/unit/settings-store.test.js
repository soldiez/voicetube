import { describe, expect, it } from 'vitest';
import {
  createSettingsStore,
  DEFAULT_SETTINGS,
  SETTINGS_SCHEMA_VERSION,
  SETTINGS_STORAGE_KEY
} from '../../src/ui/settings-store.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

describe('createSettingsStore (FR-60, FR-61, AC-09)', () => {
  it('initializes with safe defaults and all experimental flags OFF', () => {
    const store = createSettingsStore(createMemoryStorage());
    const s = store.get();
    expect(s.schemaVersion).toBe(SETTINGS_SCHEMA_VERSION);
    expect(s.resultsCount).toBe(5);
    expect(s.rate).toBe(1.0);
    expect(s.experimental).toEqual({
      handsFree: false,
      whisperLid: false,
      piperTts: false
    });
  });

  it('clamps rate (0.5–2.0) and resultsCount (3–10) and persists to storage', () => {
    const storage = createMemoryStorage();
    const store = createSettingsStore(storage);
    const updated = store.update({ rate: 5, resultsCount: 99, outputMode: 'screen-reader' });
    expect(updated.rate).toBe(2.0);
    expect(updated.resultsCount).toBe(10);
    expect(updated.outputMode).toBe('screen-reader');

    const raw = JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY));
    expect(raw.rate).toBe(2.0);
    expect(raw.resultsCount).toBe(10);
  });

  it('supports cancel() undo and reset()', () => {
    const store = createSettingsStore(createMemoryStorage());
    store.update({ rate: 1.5 });
    const cancelled = store.cancel();
    expect(cancelled.ok).toBe(true);
    expect(cancelled.settings.rate).toBe(1.0);

    store.update({ lang: 'en', resultsCount: 8 });
    const afterReset = store.reset();
    expect(afterReset.lang).toBe(DEFAULT_SETTINGS.lang);
    expect(afterReset.resultsCount).toBe(5);
  });

  it('clamps pause and arrow key settings within safe ranges', () => {
    const store = createSettingsStore(createMemoryStorage());
    expect(store.get().silenceDebounceSec).toBe(3.5);
    expect(store.get().listeningMaxSec).toBe(25);
    expect(store.get().arrowKeysEnabled).toBe(true);
    expect(store.get().seekStepSec).toBe(10);
    expect(store.get().seekShiftStepSec).toBe(60);
    expect(store.get().volumeStep).toBe(10);

    const updated = store.update({
      silenceDebounceSec: 99,
      listeningMaxSec: 2,
      seekStepSec: 1,
      seekShiftStepSec: 999,
      volumeStep: 50,
      arrowKeysEnabled: false
    });
    expect(updated.silenceDebounceSec).toBe(8.0);
    expect(updated.listeningMaxSec).toBe(10);
    expect(updated.seekStepSec).toBe(5);
    expect(updated.seekShiftStepSec).toBe(120);
    expect(updated.volumeStep).toBe(15);
    expect(updated.arrowKeysEnabled).toBe(false);
  });

  it('resets incompatible schema versions safely', () => {
    const storage = createMemoryStorage();
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ schemaVersion: 999, rate: 1.8 }));
    const store = createSettingsStore(storage);
    expect(store.get().schemaVersion).toBe(SETTINGS_SCHEMA_VERSION);
    expect(store.get().rate).toBe(1.0);
  });
});
