export const DEFAULT_WAKE_PHRASES = Object.freeze({
  uk: 'Помічник',
  ru: 'Помощник',
  en: 'Assistant'
});

export const SILENCE_AUTO_DISABLE_MS = 10 * 60 * 1000; // 10 хв (FR-06)

export const HANDS_FREE_WARNING_UK =
  'Увага: режим без рук постійно слухає мікрофон у браузері. Він доступний лише на ПК та автоматично вимикається після 10 хвилин тиші.';

/**
 * Експериментальний контролер режиму без рук (FR-06, AC-09).
 * Вимкнений за замовчуванням; потребує явної згоди користувача.
 */
export function createWakeVAD({
  enabled = false,
  consentGiven = false,
  isDesktop = true,
  silenceTimeoutMs = SILENCE_AUTO_DISABLE_MS,
  onAutoDisable = () => {},
  now = () => Date.now()
} = {}) {
  let active = false;
  let lastActivityAt = now();
  let silenceTimer = null;

  function stop() {
    active = false;
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  }

  function armSilenceTimer() {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      if (active) {
        stop();
        onAutoDisable('silence-timeout');
      }
    }, silenceTimeoutMs);
  }

  function start() {
    if (!enabled) return { ok: false, reason: 'flag-disabled' };
    if (!isDesktop) return { ok: false, reason: 'desktop-only' };
    if (!consentGiven) {
      return { ok: false, reason: 'consent-required', warning: HANDS_FREE_WARNING_UK };
    }
    active = true;
    lastActivityAt = now();
    armSilenceTimer();
    return { ok: true, warning: HANDS_FREE_WARNING_UK };
  }

  function recordActivity() {
    if (!active) return;
    lastActivityAt = now();
    armSilenceTimer();
  }

  return {
    start,
    stop,
    recordActivity,
    isActive: () => active,
    getLastActivityAt: () => lastActivityAt
  };
}
