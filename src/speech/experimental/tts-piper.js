export const PIPER_APPROX_SIZE_MB = 30; // NFR-07

/**
 * Експериментальний fallback синтезу мовлення Piper WASM (FR-83, NFR-06, NFR-07, AC-09).
 * Вимкнений за замовчуванням; вмикається лише за згодою, якщо голосу для мови немає.
 */
export function createPiperTTS({
  enabled = false,
  consentGiven = false
} = {}) {
  function canActivate({ hasNativeVoice = true } = {}) {
    if (!enabled) return { ok: false, reason: 'flag-disabled' };
    if (hasNativeVoice) return { ok: false, reason: 'native-voice-available' };
    if (!consentGiven) {
      return {
        ok: false,
        reason: 'consent-required',
        approxSizeMB: PIPER_APPROX_SIZE_MB
      };
    }
    // NFR-06: один потік, без вимоги COOP/COEP
    return { ok: true, onnxConfig: { numThreads: 1 } };
  }

  return {
    canActivate,
    getOnnxConfig: () => ({ numThreads: 1 })
  };
}
