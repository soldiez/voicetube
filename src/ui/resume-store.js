export const RESUME_STORAGE_KEY = 'voicetube_ua_last_video';
export const RESUME_SCHEMA_VERSION = 1;
export const RESUME_ROLLBACK_SECONDS = 30;
export const RESUME_SAVE_INTERVAL_MS = 5000;

/**
 * Обчислює позицію відновлення (-30 секунд, але не менше 0).
 */
export function computeResumeSeconds(positionSec, rollbackSec = RESUME_ROLLBACK_SECONDS) {
  const pos = Number(positionSec);
  if (!Number.isFinite(pos) || pos <= 0) return 0;
  return Math.max(0, Math.floor(pos - rollbackSec));
}

/**
 * Локальне сховище останнього відео та позиції відтворення (у localStorage браузера).
 * Переживає вихід із застосунку та раптове вимкнення живлення.
 */
export function createResumeStore(storage = globalThis.localStorage) {
  function save(video, positionSec) {
    if (!video?.videoId || !storage || typeof storage.setItem !== 'function') return null;

    const payload = {
      schemaVersion: RESUME_SCHEMA_VERSION,
      video: {
        videoId: String(video.videoId),
        title: String(video.title || ''),
        channel: String(video.channel || ''),
        durationSec: Math.max(0, Math.round(Number(video.durationSec) || 0)),
        embeddable: video.embeddable !== false,
        madeForKids: Boolean(video.madeForKids),
        description: String(video.description || '').slice(0, 200)
      },
      positionSec: Math.max(0, Math.floor(Number(positionSec) || 0)),
      updatedAt: new Date().toISOString()
    };

    try {
      storage.setItem(RESUME_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota / privacy mode errors
    }
    return payload;
  }

  function load() {
    if (!storage || typeof storage.getItem !== 'function') return null;
    try {
      const raw = storage.getItem(RESUME_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.schemaVersion !== RESUME_SCHEMA_VERSION || !parsed.video?.videoId) {
        return null;
      }
      return {
        ...parsed,
        resumeSec: computeResumeSeconds(parsed.positionSec)
      };
    } catch {
      return null;
    }
  }

  function clear() {
    if (!storage || typeof storage.removeItem !== 'function') return;
    try {
      storage.removeItem(RESUME_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  return { save, load, clear };
}
