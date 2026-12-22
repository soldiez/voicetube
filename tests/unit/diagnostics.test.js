import { describe, expect, it, vi } from 'vitest';
import {
  getSpeechRecognitionCtor,
  probeAudioTrack,
  probePhrases,
  probeSpeechSynthesis,
  probeWebGPU,
  probeWebSpeech,
  runDiagnostics
} from '../../src/diagnostics/probe.js';
import { buildReportText, chunkText, formatStatusUk } from '../../src/diagnostics/report.js';

describe('getSpeechRecognitionCtor', () => {
  it('returns null when no SpeechRecognition constructor exists', () => {
    expect(getSpeechRecognitionCtor({})).toEqual({ ctor: null, name: null });
  });

  it('prefers standard SpeechRecognition over webkit prefix', () => {
    class Standard {}
    class Prefixed {}
    const result = getSpeechRecognitionCtor({
      SpeechRecognition: Standard,
      webkitSpeechRecognition: Prefixed
    });
    expect(result).toEqual({ ctor: Standard, name: 'SpeechRecognition' });
  });

  it('falls back to webkitSpeechRecognition when standard is absent', () => {
    class Prefixed {}
    const result = getSpeechRecognitionCtor({ webkitSpeechRecognition: Prefixed });
    expect(result).toEqual({ ctor: Prefixed, name: 'webkitSpeechRecognition' });
  });
});

describe('probeWebSpeech', () => {
  it('reports unavailable cleanly when API is missing', async () => {
    const res = await probeWebSpeech({});
    expect(res.available).toBe(false);
    expect(res.ctorName).toBeNull();
    expect(res.hasAvailableMethod).toBe(false);
    expect(res.languages).toHaveLength(3);
    expect(res.languages.map((l) => l.lang)).toEqual(['uk-UA', 'ru-RU', 'en-US']);
    expect(res.audioTrack.status).toBe('unavailable');
    expect(res.phrases.supported).toBe(false);
  });

  it('calls available() with and without processLocally for all target languages', async () => {
    const availableMock = vi.fn(async ({ langs, processLocally }) => {
      if (processLocally && langs[0] === 'en-US') return 'available';
      if (processLocally && langs[0] === 'uk-UA') return 'downloadable';
      if (processLocally && langs[0] === 'ru-RU') return 'unavailable';
      return 'available';
    });

    class MockSR {
      start() {}
    }
    MockSR.available = availableMock;

    const res = await probeWebSpeech({ SpeechRecognition: MockSR });
    expect(res.available).toBe(true);
    expect(res.hasAvailableMethod).toBe(true);
    expect(availableMock).toHaveBeenCalledTimes(6);

    const uk = res.languages.find((l) => l.lang === 'uk-UA');
    const ru = res.languages.find((l) => l.lang === 'ru-RU');
    const en = res.languages.find((l) => l.lang === 'en-US');

    expect(uk.processLocally.status).toBe('downloadable');
    expect(ru.processLocally.status).toBe('unavailable');
    expect(en.processLocally.status).toBe('available');
  });

  it('handles available() throwing an error without crashing', async () => {
    class MockSR {
      start() {}
    }
    MockSR.available = vi.fn(async () => {
      throw new Error('Permission denied');
    });

    const res = await probeWebSpeech({ SpeechRecognition: MockSR });
    expect(res.available).toBe(true);
    expect(res.languages[0].processLocally.status).toBe('error');
    expect(res.languages[0].processLocally.error).toBe('Permission denied');
  });

  it('reports api-missing when SpeechRecognition exists without available()', async () => {
    class LegacySR {
      start() {}
    }
    const res = await probeWebSpeech({ webkitSpeechRecognition: LegacySR });
    expect(res.available).toBe(true);
    expect(res.ctorName).toBe('webkitSpeechRecognition');
    expect(res.hasAvailableMethod).toBe(false);
    expect(res.languages[0].processLocally.status).toBe('api-missing');
  });
});

describe('probeAudioTrack and probePhrases', () => {
  it('never fabricates definitive audioTrack support', () => {
    class ZeroArity {
      start() {}
    }
    class OneArity {
      start(_track) {}
    }
    expect(probeAudioTrack(ZeroArity).status).toBe('unknown');
    expect(probeAudioTrack(OneArity).status).toBe('possible');
    expect(probeAudioTrack(null).status).toBe('unavailable');
  });

  it('detects phrases via constructor or prototype', () => {
    class WithPhrases {}
    WithPhrases.prototype.phrases = [];
    expect(probePhrases(WithPhrases, {}).supported).toBe(true);

    class Plain {}
    expect(probePhrases(Plain, {}).supported).toBe(false);
    expect(probePhrases(Plain, { SpeechRecognitionPhrase: function Phrase() {} }).supported).toBe(true);
  });
});

describe('probeSpeechSynthesis', () => {
  it('reports unavailable when speechSynthesis is missing', async () => {
    const res = await probeSpeechSynthesis({});
    expect(res.available).toBe(false);
    expect(res.totalVoices).toBe(0);
  });

  it('filters voices by uk, ru, en prefixes', async () => {
    const synth = {
      getVoices: () => [
        { name: 'Lesya', lang: 'uk-UA', localService: true, default: false },
        { name: 'Milena', lang: 'ru_RU', localService: true, default: false },
        { name: 'Samantha', lang: 'en-US', localService: true, default: true },
        { name: 'Anna', lang: 'de-DE', localService: true, default: false }
      ]
    };

    const res = await probeSpeechSynthesis({ speechSynthesis: synth }, 50);
    expect(res.available).toBe(true);
    expect(res.totalVoices).toBe(4);
    expect(res.byLang.uk).toHaveLength(1);
    expect(res.byLang.ru).toHaveLength(1);
    expect(res.byLang.en).toHaveLength(1);
    expect(res.byLang.uk[0].name).toBe('Lesya');
  });
});

describe('probeWebGPU', () => {
  it('reports unavailable when navigator.gpu is absent', async () => {
    const res = await probeWebGPU({});
    expect(res).toEqual({
      available: false,
      adapterAvailable: false,
      adapterInfo: null,
      error: null
    });
  });

  it('reports adapter details when requestAdapter succeeds', async () => {
    const nav = {
      gpu: {
        requestAdapter: vi.fn(async () => ({
          info: { vendor: 'intel', architecture: 'gen12', device: 'uhd' }
        }))
      }
    };
    const res = await probeWebGPU(nav);
    expect(res.available).toBe(true);
    expect(res.adapterAvailable).toBe(true);
    expect(res.adapterInfo).toEqual({ vendor: 'intel', architecture: 'gen12', device: 'uhd' });
  });

  it('handles null adapter and thrown errors gracefully', async () => {
    expect(await probeWebGPU({ gpu: { requestAdapter: async () => null } })).toMatchObject({
      available: true,
      adapterAvailable: false,
      error: null
    });

    expect(
      await probeWebGPU({
        gpu: {
          requestAdapter: async () => {
            throw new Error('Blocked');
          }
        }
      })
    ).toMatchObject({
      available: true,
      adapterAvailable: false,
      error: 'Blocked'
    });
  });
});

describe('chunkText and buildReportText', () => {
  it('splits long text into chunks <= 200 characters', () => {
    const longText = Array.from({ length: 40 }, (_, i) => `Речення номер ${i + 1} для перевірки озвучення.`).join(' ');
    const chunks = chunkText(longText, 200);
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(200);
      expect(chunk.length).toBeGreaterThan(0);
    }
  });

  it('returns empty array for blank input', () => {
    expect(chunkText('   ')).toEqual([]);
  });

  it('formats full report in Ukrainian with all required sections', async () => {
    const report = await runDiagnostics(
      {
        navigator: { userAgent: 'test', languages: ['uk-UA', 'ru-RU'] },
        speechSynthesis: { getVoices: () => [] }
      },
      { voicesTimeoutMs: 20 }
    );
    const text = buildReportText(report);
    expect(text).toContain('Web Speech API недоступний');
    expect(text).toContain('speechSynthesis');
    expect(text).toContain('WebGPU недоступний');
    expect(formatStatusUk('available')).toBe('доступно');
  });
});
