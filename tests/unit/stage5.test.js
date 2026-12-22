import { describe, expect, it, vi } from 'vitest';
import { createWakeVAD, SILENCE_AUTO_DISABLE_MS } from '../../src/speech/experimental/wake-vad.js';
import { createWhisperLID, MAX_LID_LATENCY_MS } from '../../src/speech/experimental/whisper-lid.js';
import { createPiperTTS } from '../../src/speech/experimental/tts-piper.js';
import { DEFAULT_SETTINGS } from '../../src/ui/settings-store.js';

describe('experimental flags default OFF (rule #6, AC-09)', () => {
  it('all experimental flags are false by default', () => {
    expect(DEFAULT_SETTINGS.experimental).toEqual({
      handsFree: false,
      whisperLid: false,
      piperTts: false
    });
  });

  it('wake-vad requires flag, desktop, consent, and auto-disables after 10 min silence', () => {
    vi.useFakeTimers();
    const onAutoDisable = vi.fn();

    expect(createWakeVAD().start()).toEqual({ ok: false, reason: 'flag-disabled' });
    expect(createWakeVAD({ enabled: true, isDesktop: false, consentGiven: true }).start()).toEqual({
      ok: false,
      reason: 'desktop-only'
    });
    expect(createWakeVAD({ enabled: true, isDesktop: true, consentGiven: false }).start().reason).toBe(
      'consent-required'
    );

    const vad = createWakeVAD({ enabled: true, isDesktop: true, consentGiven: true, onAutoDisable });
    expect(vad.start().ok).toBe(true);
    expect(vad.isActive()).toBe(true);

    vi.advanceTimersByTime(SILENCE_AUTO_DISABLE_MS + 10);
    expect(vad.isActive()).toBe(false);
    expect(onAutoDisable).toHaveBeenCalledWith('silence-timeout');
    vi.useRealTimers();
  });

  it('whisper-lid enforces WebGPU, consent, single-threaded ONNX, and 1.5s latency auto-disable', async () => {
    const lidDefault = createWhisperLID();
    expect(lidDefault.canRun()).toEqual({ ok: false, reason: 'disabled' });
    expect(lidDefault.getOnnxConfig()).toEqual({ numThreads: 1 });

    expect(createWhisperLID({ enabled: true, hasWebGPU: false, consentGiven: true }).canRun().reason).toBe(
      'webgpu-required'
    );
    expect(createWhisperLID({ enabled: true, hasWebGPU: true, consentGiven: false }).canRun().reason).toBe(
      'consent-required'
    );

    const onAutoDisable = vi.fn();
    const lid = createWhisperLID({ enabled: true, hasWebGPU: true, consentGiven: true, onAutoDisable });
    const nowSpy = vi.spyOn(Date, 'now');
    nowSpy.mockReturnValueOnce(1000).mockReturnValueOnce(1000 + MAX_LID_LATENCY_MS + 100);

    const res = await lid.detectLanguage({}, async () => 'uk');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('latency-exceeded');
    expect(lid.isDisabledByLatency()).toBe(true);
    expect(onAutoDisable).toHaveBeenCalled();
    nowSpy.mockRestore();
  });

  it('piper-tts stays off unless flag+consent and no native voice, with numThreads: 1', () => {
    const piper = createPiperTTS({ enabled: true, consentGiven: true });
    expect(piper.canActivate({ hasNativeVoice: true })).toEqual({ ok: false, reason: 'native-voice-available' });
    expect(piper.canActivate({ hasNativeVoice: false })).toEqual({ ok: true, onnxConfig: { numThreads: 1 } });
    expect(createPiperTTS({ enabled: false }).canActivate({ hasNativeVoice: false }).reason).toBe('flag-disabled');
    expect(createPiperTTS({ enabled: true, consentGiven: false }).canActivate({ hasNativeVoice: false }).reason).toBe(
      'consent-required'
    );
  });
});
