import { describe, expect, it } from 'vitest';
import { createLangResolver, resolveInitialLang } from '../../src/speech/lang-resolver.js';

describe('resolveInitialLang (FR-11)', () => {
  it('prefers savedLang over navigator.languages', () => {
    expect(resolveInitialLang({ savedLang: 'en', navigatorLanguages: ['ru-RU', 'uk-UA'] })).toBe('en');
  });

  it('uses first supported navigator.languages entry when savedLang is empty', () => {
    expect(resolveInitialLang({ navigatorLanguages: ['de-DE', 'ru-RU', 'uk-UA'] })).toBe('ru');
  });

  it('defaults to uk when nothing matches', () => {
    expect(resolveInitialLang({ navigatorLanguages: ['fr-FR', 'de-DE'] })).toBe('uk');
  });
});

describe('createLangResolver (FR-13, FR-15)', () => {
  it('rotates uk -> ru -> en -> uk after 2 consecutive misses', () => {
    const resolver = createLangResolver({ initialLang: 'uk' });

    expect(resolver.recordMiss()).toEqual({ rotated: false, nextLang: 'uk', shouldAskTrilingual: false });
    expect(resolver.recordMiss()).toEqual({ rotated: true, nextLang: 'ru', shouldAskTrilingual: true });
    expect(resolver.getActiveLang()).toBe('ru');

    resolver.recordMiss();
    expect(resolver.recordMiss()).toEqual({ rotated: true, nextLang: 'en', shouldAskTrilingual: true });

    resolver.recordMiss();
    expect(resolver.recordMiss()).toEqual({ rotated: true, nextLang: 'uk', shouldAskTrilingual: true });
  });

  it('resets miss counter on success and tracks sticky response language', () => {
    const resolver = createLangResolver({ initialLang: 'uk' });
    resolver.recordMiss();
    resolver.recordSuccess('en');
    expect(resolver.getConsecutiveMisses()).toBe(0);
    expect(resolver.getResponseLang()).toBe('en');
  });

  it('setLang updates both active and response language', () => {
    const resolver = createLangResolver({ initialLang: 'uk' });
    expect(resolver.setLang('ru-RU')).toBe(true);
    expect(resolver.getActiveLang()).toBe('ru');
    expect(resolver.getResponseLang()).toBe('ru');
    expect(resolver.setLang('de-DE')).toBe(false);
  });
});
