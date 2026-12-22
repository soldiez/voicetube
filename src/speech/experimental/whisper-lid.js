export const MAX_LID_LATENCY_MS = 1500; // FR-14
export const WHISPER_LID_APPROX_SIZE_MB = 40; // NFR-07: попереджати голосом перед завантаженням

/**
 * Експериментальне локальне визначення мови Whisper LID (FR-14, NFR-06, NFR-07, AC-09).
 * Вимкнене за замовчуванням; працює в одному потоці (numThreads: 1), щоб не вимагати COOP/COEP.
 */
export function createWhisperLID({
  enabled = false,
  consentGiven = false,
  hasWebGPU = false,
  onAutoDisable = () => {}
} = {}) {
  let disabledByLatency = false;

  function canRun() {
    if (!enabled || disabledByLatency) return { ok: false, reason: 'disabled' };
    if (!hasWebGPU) return { ok: false, reason: 'webgpu-required' };
    if (!consentGiven) {
      return {
        ok: false,
        reason: 'consent-required',
        approxSizeMB: WHISPER_LID_APPROX_SIZE_MB
      };
    }
    return { ok: true, onnxConfig: { numThreads: 1 } };
  }

  async function detectLanguage(audioTrack, detectFn) {
    const check = canRun();
    if (!check.ok) return { ok: false, reason: check.reason };
    if (typeof detectFn !== 'function') {
      return { ok: false, reason: 'model-not-loaded' };
    }

    const started = Date.now();
    const lang = await detectFn(audioTrack, check.onnxConfig);
    const elapsedMs = Date.now() - started;

    if (elapsedMs > MAX_LID_LATENCY_MS) {
      disabledByLatency = true;
      onAutoDisable('latency-exceeded', elapsedMs);
      return { ok: false, reason: 'latency-exceeded', elapsedMs };
    }

    return { ok: true, lang, elapsedMs };
  }

  return {
    canRun,
    detectLanguage,
    getOnnxConfig: () => ({ numThreads: 1 }),
    isDisabledByLatency: () => disabledByLatency
  };
}
