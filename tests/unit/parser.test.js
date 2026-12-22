import { describe, expect, it } from 'vitest';
import { INTENTS } from '../../src/core/intents.js';
import { levenshtein, normalizeText, parseAlternatives, parseCommand } from '../../src/core/parser.js';

const UK_CASES = [
  ['знайди новини Києва', INTENTS.SEARCH, { query: 'новини Києва' }],
  ['пошукай погоду у Львові', INTENTS.SEARCH, { query: 'погоду у Львові' }],
  ['шукай українська музика', INTENTS.SEARCH, { query: 'українська музика' }],
  ['знайди мені казку для дітей', INTENTS.SEARCH, { query: 'казку для дітей' }],
  ['шукати рецепти борщу', INTENTS.SEARCH, { query: 'рецепти борщу' }],
  ['пошукай мені подкаст', INTENTS.SEARCH, { query: 'подкаст' }],
  ['ЗНАЙДИ ДЖАЗ', INTENTS.SEARCH, { query: 'ДЖАЗ' }],
  ['знайди новини з’їзду', INTENTS.SEARCH, { query: 'новини з’їзду' }],
  ['знайди пʼять порад', INTENTS.SEARCH, { query: 'пʼять порад' }],
  ['далі', INTENTS.NEXT],
  ['наступне', INTENTS.NEXT],
  ['наступне відео', INTENTS.NEXT],
  ['наступний', INTENTS.NEXT],
  ['назад', INTENTS.PREV],
  ['попереднє', INTENTS.PREV],
  ['попереднє відео', INTENTS.PREV],
  ['попередній', INTENTS.PREV],
  ['грай', INTENTS.PLAY],
  ['грати', INTENTS.PLAY],
  ['відтвори', INTENTS.PLAY],
  ['увімкни', INTENTS.PLAY],
  ['запусти', INTENTS.PLAY],
  ['старт', INTENTS.PLAY],
  ['продовжуй', INTENTS.RESUME],
  ['продовжити', INTENTS.RESUME],
  ['понови', INTENTS.RESUME],
  ['зніми з паузи', INTENTS.RESUME],
  ['пауза', INTENTS.PAUSE],
  ['призупини', INTENTS.PAUSE],
  ['постав на паузу', INTENTS.PAUSE],
  ['стоп', INTENTS.STOP],
  ['зупини', INTENTS.STOP],
  ['зупинити', INTENTS.STOP],
  ['закінчи', INTENTS.STOP],
  ['третє', INTENTS.SELECT, { index: 3 }],
  ['перше', INTENTS.SELECT, { index: 1 }],
  ['друге', INTENTS.SELECT, { index: 2 }],
  ['четверте', INTENTS.SELECT, { index: 4 }],
  ["п'яте", INTENTS.SELECT, { index: 5 }],
  ['п’яте', INTENTS.SELECT, { index: 5 }],
  ['вибери 3', INTENTS.SELECT, { index: 3 }],
  ['обери 7', INTENTS.SELECT, { index: 7 }],
  ['номер 10', INTENTS.SELECT, { index: 10 }],
  ['результат 2', INTENTS.SELECT, { index: 2 }],
  ['відео 4', INTENTS.SELECT, { index: 4 }],
  ['5', INTENTS.SELECT, { index: 5 }],
  ['вперед на 30 секунд', INTENTS.SEEK, { seconds: 30 }],
  ['назад на 15 секунд', INTENTS.SEEK, { seconds: -15 }],
  ['вперед на 2 хвилини', INTENTS.SEEK, { seconds: 120 }],
  ['назад на 1 хвилину', INTENTS.SEEK, { seconds: -60 }],
  ['перемотай вперед на 10 сек', INTENTS.SEEK, { seconds: 10 }],
  ['перемотай назад на 5 хвилин', INTENTS.SEEK, { seconds: -300 }],
  ['гучніше', INTENTS.VOLUME_UP],
  ['зроби гучніше', INTENTS.VOLUME_UP],
  ['голосніше', INTENTS.VOLUME_UP],
  ['тихіше', INTENTS.VOLUME_DOWN],
  ['зроби тихіше', INTENTS.VOLUME_DOWN],
  ['зменш звук', INTENTS.VOLUME_DOWN],
  ['гучність 50', INTENTS.VOLUME_SET, { volume: 50 }],
  ['гучність на 80', INTENTS.VOLUME_SET, { volume: 80 }],
  ['встанови гучність 10', INTENTS.VOLUME_SET, { volume: 10 }],
  ['без звуку', INTENTS.MUTE],
  ['вимкни звук', INTENTS.MUTE],
  ['увімкни звук', INTENTS.UNMUTE],
  ['поверни звук', INTENTS.UNMUTE],
  ['повтори', INTENTS.REPEAT],
  ['ще раз', INTENTS.REPEAT],
  ['що грає', INTENTS.NOW_PLAYING],
  ['що зараз грає', INTENTS.NOW_PLAYING],
  ['детальніше', INTENTS.DETAILS],
  ['опис', INTENTS.DETAILS],
  ['допомога', INTENTS.HELP],
  ['підказка', INTENTS.HELP],
  ['швидше', INTENTS.RATE_UP],
  ['говори швидше', INTENTS.RATE_UP],
  ['повільніше', INTENTS.RATE_DOWN],
  ['говори повільніше', INTENTS.RATE_DOWN],
  ['інший голос', INTENTS.VOICE],
  ['зміни голос', INTENTS.VOICE],
  ["п'ять результатів", INTENTS.RESULTS_COUNT, { count: 5 }],
  ['7 результатів', INTENTS.RESULTS_COUNT, { count: 7 }],
  ['списком', INTENTS.RESULTS_MODE_LIST],
  ['по одному', INTENTS.RESULTS_MODE_SINGLE],
  ['через скринрідер', INTENTS.SCREEN_READER_ON],
  ['власний голос', INTENTS.SCREEN_READER_OFF],
  ['коротко', INTENTS.VERBOSITY_BRIEF],
  ['детально', INTENTS.VERBOSITY_DETAILED],
  ['глобальний пробіл', INTENTS.ACTIVATION_SPACE],
  ['тільки кнопка', INTENTS.ACTIVATION_BUTTON],
  ['налаштування', INTENTS.SETTINGS],
  ['скасуй', INTENTS.CANCEL],
  ['відміни', INTENTS.CANCEL],
  ['скинути', INTENTS.RESET],
  ['так', INTENTS.CONFIRM_YES],
  ['ні', INTENTS.CONFIRM_NO],
  // нечіткий збіг (опечатки у словах >=5 літер)
  ['пошукй новини', INTENTS.SEARCH, { query: 'новини' }],
  ['допомогa'.replace('a', 'а'), INTENTS.HELP],
  ['пауза!', INTENTS.PAUSE],
  ['наступнe', INTENTS.NEXT],
  ['повільніш', INTENTS.RATE_DOWN],
  ['налаштуванння', INTENTS.SETTINGS]
];

const RU_CASES = [
  ['найди новости Киева', INTENTS.SEARCH, { query: 'новости Киева' }],
  ['поищи классическую музыку', INTENTS.SEARCH, { query: 'классическую музыку' }],
  ['ищи аудиокниги', INTENTS.SEARCH, { query: 'аудиокниги' }],
  ['найди мне лекцию', INTENTS.SEARCH, { query: 'лекцию' }],
  ['дальше', INTENTS.NEXT],
  ['следующее видео', INTENTS.NEXT],
  ['назад', INTENTS.PREV],
  ['предыдущее', INTENTS.PREV],
  ['играй', INTENTS.PLAY],
  ['воспроизведи', INTENTS.PLAY],
  ['продолжай', INTENTS.RESUME],
  ['сними с паузы', INTENTS.RESUME],
  ['пауза', INTENTS.PAUSE],
  ['поставь на паузу', INTENTS.PAUSE],
  ['стоп', INTENTS.STOP],
  ['останови', INTENTS.STOP],
  ['третье', INTENTS.SELECT, { index: 3 }],
  ['выбери 3', INTENTS.SELECT, { index: 3 }],
  ['номер 6', INTENTS.SELECT, { index: 6 }],
  ['вперёд на 30 секунд', INTENTS.SEEK, { seconds: 30 }],
  ['вперед на 2 минуты', INTENTS.SEEK, { seconds: 120 }],
  ['назад на 20 секунд', INTENTS.SEEK, { seconds: -20 }],
  ['перемотай назад на 1 минуту', INTENTS.SEEK, { seconds: -60 }],
  ['громче', INTENTS.VOLUME_UP],
  ['тише', INTENTS.VOLUME_DOWN],
  ['громкость 40', INTENTS.VOLUME_SET, { volume: 40 }],
  ['громкость на 75', INTENTS.VOLUME_SET, { volume: 75 }],
  ['без звука', INTENTS.MUTE],
  ['включи звук', INTENTS.UNMUTE],
  ['повтори', INTENTS.REPEAT],
  ['что играет', INTENTS.NOW_PLAYING],
  ['подробнее', INTENTS.DETAILS],
  ['помощь', INTENTS.HELP],
  ['быстрее', INTENTS.RATE_UP],
  ['медленнее', INTENTS.RATE_DOWN],
  ['другой голос', INTENTS.VOICE],
  ['пять результатов', INTENTS.RESULTS_COUNT, { count: 5 }],
  ['10 результатов', INTENTS.RESULTS_COUNT, { count: 10 }],
  ['списком', INTENTS.RESULTS_MODE_LIST],
  ['по одному', INTENTS.RESULTS_MODE_SINGLE],
  ['через скринридер', INTENTS.SCREEN_READER_ON],
  ['свой голос', INTENTS.SCREEN_READER_OFF],
  ['настройки', INTENTS.SETTINGS],
  ['отмена', INTENTS.CANCEL],
  ['сбросить', INTENTS.RESET],
  ['да', INTENTS.CONFIRM_YES],
  ['нет', INTENTS.CONFIRM_NO],
  // fuzzy + ё→е
  ['еще раз', INTENTS.REPEAT],
  ['ещё раз', INTENTS.REPEAT],
  ['настройкй', INTENTS.SETTINGS]
];

const EN_CASES = [
  ['search Kyiv news', INTENTS.SEARCH, { query: 'Kyiv news' }],
  ['find jazz music', INTENTS.SEARCH, { query: 'jazz music' }],
  ['search for cooking recipes', INTENTS.SEARCH, { query: 'cooking recipes' }],
  ['next', INTENTS.NEXT],
  ['back', INTENTS.PREV],
  ['previous video', INTENTS.PREV],
  ['play', INTENTS.PLAY],
  ['resume', INTENTS.RESUME],
  ['pause', INTENTS.PAUSE],
  ['stop', INTENTS.STOP],
  ['number 3', INTENTS.SELECT, { index: 3 }],
  ['choose 3', INTENTS.SELECT, { index: 3 }],
  ['third', INTENTS.SELECT, { index: 3 }],
  ['forward 30 seconds', INTENTS.SEEK, { seconds: 30 }],
  ['back 15 seconds', INTENTS.SEEK, { seconds: -15 }],
  ['forward 2 minutes', INTENTS.SEEK, { seconds: 120 }],
  ['rewind 1 minute', INTENTS.SEEK, { seconds: -60 }],
  ['louder', INTENTS.VOLUME_UP],
  ['quieter', INTENTS.VOLUME_DOWN],
  ['volume 60', INTENTS.VOLUME_SET, { volume: 60 }],
  ['set volume to 25', INTENTS.VOLUME_SET, { volume: 25 }],
  ['mute', INTENTS.MUTE],
  ['unmute', INTENTS.UNMUTE],
  ['repeat', INTENTS.REPEAT],
  ["what's playing", INTENTS.NOW_PLAYING],
  ['details', INTENTS.DETAILS],
  ['help', INTENTS.HELP],
  ['faster', INTENTS.RATE_UP],
  ['slower', INTENTS.RATE_DOWN],
  ['next voice', INTENTS.VOICE],
  ['five results', INTENTS.RESULTS_COUNT, { count: 5 }],
  ['8 results', INTENTS.RESULTS_COUNT, { count: 8 }],
  ['list mode', INTENTS.RESULTS_MODE_LIST],
  ['one by one', INTENTS.RESULTS_MODE_SINGLE],
  ['settings', INTENTS.SETTINGS],
  ['cancel', INTENTS.CANCEL],
  ['reset', INTENTS.RESET],
  ['yes', INTENTS.CONFIRM_YES],
  ['no', INTENTS.CONFIRM_NO],
  ['setings', INTENTS.SETTINGS]
];

describe('normalizeText and levenshtein', () => {
  it('normalizes case, ё→е, apostrophes, and punctuation', () => {
    expect(normalizeText("П'ять, вперёд! — «з’їзд»")).toBe('пять вперед зїзд');
  });

  it('computes edit distance accurately', () => {
    expect(levenshtein('пауза', 'пауза')).toBe(0);
    expect(levenshtein('пауза', 'паузи')).toBe(1);
    expect(levenshtein('настройки', 'настройк')).toBe(1);
  });
});

describe('parser — 150+ multilingual phrases (FR-30, ТЗ-13)', () => {
  const totalCases = UK_CASES.length + RU_CASES.length + EN_CASES.length;
  it(`contains at least 150 test phrases (actual: ${totalCases})`, () => {
    expect(totalCases).toBeGreaterThanOrEqual(150);
  });

  it.each(UK_CASES)('uk: "%s" -> %s', (phrase, expectedIntent, extra = {}) => {
    const result = parseCommand(phrase, 'uk');
    expect(result.intent).toBe(expectedIntent);
    for (const [k, v] of Object.entries(extra)) {
      expect(result[k]).toBe(v);
    }
  });

  it.each(RU_CASES)('ru: "%s" -> %s', (phrase, expectedIntent, extra = {}) => {
    const result = parseCommand(phrase, 'ru');
    expect(result.intent).toBe(expectedIntent);
    for (const [k, v] of Object.entries(extra)) {
      expect(result[k]).toBe(v);
    }
  });

  it.each(EN_CASES)('en: "%s" -> %s', (phrase, expectedIntent, extra = {}) => {
    const result = parseCommand(phrase, 'en');
    expect(result.intent).toBe(expectedIntent);
    for (const [k, v] of Object.entries(extra)) {
      expect(result[k]).toBe(v);
    }
  });
});

describe('cross-language switching (FR-12)', () => {
  const triggers = [
    ['uk', 'english', 'en'],
    ['uk', 'інгліш', 'en'],
    ['uk', 'инглиш', 'en'],
    ['uk', 'русский', 'ru'],
    ['uk', 'російська', 'ru'],
    ['ru', 'українська', 'uk'],
    ['ru', 'украинский', 'uk'],
    ['ru', 'english', 'en'],
    ['ru', 'английский', 'en'],
    ['en', 'українська', 'uk'],
    ['en', 'ukrainian', 'uk'],
    ['en', 'russian', 'ru'],
    ['en', 'русский', 'ru'],
    ['en', 'англійська', 'en']
  ];

  it.each(triggers)('from %s, "%s" switches to %s', (active, phrase, target) => {
    const result = parseCommand(phrase, active);
    expect(result.intent).toBe(INTENTS.LANG);
    expect(result.targetLang).toBe(target);
  });
});

describe('parseAlternatives and unknown fallback (FR-20, FR-31)', () => {
  it('picks the first alternative that matches a known intent', () => {
    const result = parseAlternatives(
      [{ transcript: 'абракадабра якась' }, { transcript: 'пауза' }, { transcript: 'бауза' }],
      'uk'
    );
    expect(result.intent).toBe(INTENTS.PAUSE);
  });

  it('returns UNKNOWN with top transcript when no alternative matches', () => {
    const result = parseAlternatives(['погода завтра', 'погоди завтра'], 'uk');
    expect(result.intent).toBe(INTENTS.UNKNOWN);
    expect(result.rawText).toBe('погода завтра');
  });
});
