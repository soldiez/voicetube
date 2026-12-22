const CUE_SPECS = Object.freeze({
  start: { freqStart: 520, freqEnd: 740, durationSec: 0.12, gain: 0.12 },
  end: { freqStart: 660, freqEnd: 440, durationSec: 0.12, gain: 0.12 },
  error: { freqStart: 280, freqEnd: 180, durationSec: 0.25, gain: 0.15 }
});

/**
 * Короткі звукові сигнали (<1 с) через Web Audio API (FR-04, FR-05).
 */
export function createAudioCues(win = globalThis.window) {
  let ctx = null;

  function ensureContext() {
    if (ctx) return ctx;
    const Ctor = win?.AudioContext || win?.webkitAudioContext;
    if (typeof Ctor !== 'function') return null;
    try {
      ctx = new Ctor();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  async function unlock() {
    const context = ensureContext();
    if (!context) return false;
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      try {
        await context.resume();
      } catch {
        return false;
      }
    }
    return true;
  }

  function play(type) {
    const spec = CUE_SPECS[type];
    if (!spec) return false;
    const context = ensureContext();
    if (!context || typeof context.createOscillator !== 'function' || typeof context.createGain !== 'function') {
      return false;
    }

    try {
      if (context.state === 'suspended' && typeof context.resume === 'function') {
        context.resume().catch(() => {});
      }
      const now = context.currentTime || 0;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(spec.freqStart, now);
      if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
        osc.frequency.exponentialRampToValueAtTime(spec.freqEnd, now + spec.durationSec);
      }

      gain.gain.setValueAtTime(spec.gain, now);
      if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
        gain.gain.exponentialRampToValueAtTime(0.001, now + spec.durationSec);
      }

      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(now);
      osc.stop(now + spec.durationSec);
      return true;
    } catch {
      return false;
    }
  }

  return {
    unlock,
    playStart: () => play('start'),
    playEnd: () => play('end'),
    playError: () => play('error'),
    specs: CUE_SPECS
  };
}
