# TESTING.md — Тестування VoiceTube UA

## Правило заповнення матриці

> Підтримку браузера **не можна заявляти**, поки на ньому не пройдено фактичні тести (зокрема AT-тести для допоміжних технологій).

## Фактичні автотести (Етап 5 — фінал MVP)

| Набір | Інструмент | Команда | Статус |
| --- | --- | --- | --- |
| Unit-тести діагностики (`tests/unit/diagnostics.test.js`) | Vitest + jsdom | `npm test` | **PASS** (17/17) |
| Unit-тести парсера (`tests/unit/parser.test.js`, 190+ фраз `uk`/`ru`/`en`) | Vitest | `npm test` | **PASS** (210/210) |
| Unit-тести машини станів (`tests/unit/state-machine.test.js`) | Vitest | `npm test` | **PASS** (7/7) |
| Unit-тести `lang-resolver` (`tests/unit/lang-resolver.test.js`) | Vitest | `npm test` | **PASS** (6/6) |
| Unit-тести `settings-store` (`tests/unit/settings-store.test.js`) | Vitest | `npm test` | **PASS** (5/5) |
| Інтеграційні тести проксі (`tests/unit/api-proxy.test.js`, моки YouTube) | Vitest | `npm test` | **PASS** (11/11) |
| Unit-тести етапу 3 (`tests/unit/stage3.test.js`) | Vitest + jsdom | `npm test` | **PASS** (10/10) |
| Unit-тести етапу 5 (`tests/unit/stage5.test.js`: експериментальні прапорці) | Vitest | `npm test` | **PASS** (4/4) |
| Unit-тести `resume-store` і `format-time` (`tests/unit/resume-and-format.test.js`) | Vitest | `npm test` | **PASS** (6/6) |
| E2E-тести (`diagnostics.spec.js` + `app.spec.js` + `settings.spec.js`) | Playwright (Chromium) | `npm run test:e2e` | **PASS** (11/11) |
| Збірка пакету (MPA: `index.html` + `settings.html` + `diagnostics.html` + `sw.js`) | Vite | `npm run build` | **PASS** |
| Перевірка секретів (`src/`, `public/`, `dist/`, `api/`) | Node script | `npm run check:secrets` | **PASS** |

Усього unit/інтеграційних тестів: **276/276 PASS**; E2E-тестів: **11/11 PASS**.

## Критерії приймання (AC-01..AC-09)

| AC | Критерій | Статус |
| --- | --- | --- |
| AC-01 | 3 тестувальники × 20 команд × 2 мови (Chrome ПК): правильний інтент ≥90% | Потребує ручного прогону (парсер покритий 210 автотестами) |
| AC-02 | Від пошуку до першого озвучення: медіана ≤4 с | Потребує вимірювання на живому API |
| AC-03 | `Escape` зупиняє мовлення ≤300 мс | Автоперевірено в Playwright (синхронне `speechSynthesis.cancel()`) |
| AC-04 | Перемикання мови з будь-якої активної мови ≥27/30 | Автоперевірено (14 крос-мовних пар + E2E); потребує живого тесту з мікрофоном |
| AC-05 | Ключа API немає в клієнтському пакеті та git | **PASS** (`npm run check:secrets` + `api/` лише з env) |
| AC-06 | Квота та відсутність мережі озвучуються зрозуміло, без «зависання» | Автоперевірено в `api-proxy.test.js` (`503 QUOTA_EXCEEDED`, `502`) та обробнику `offline` |
| AC-07 | Ручні AT-тести без блокерів на кожній заявленій платформі | **Не тестовано** (див. матрицю нижче) |
| AC-08 | Видимий плеєр ≥480×270; без фонового відтворення | **PASS** (Playwright boundingBox + unit-тест `visibilitychange -> pause`) |
| AC-09 | Експериментальні функції вимкнені за замовчуванням і потребують згоди | **PASS** (`tests/unit/stage5.test.js`) |

## Матриця підтримки браузерів (фактичні результати)

Усі комірки наразі мають статус **«Не тестовано»**, доки не буде зібрано фактичні JSON-звіти зі сторінки діагностики етапу 0 та не пройдено [протокол AT-тестування](tests/manual/AT-protocol.md).

| Платформа / Браузер | Web Speech (`uk-UA` / `ru-RU` / `en-US`) | `available()` / `processLocally` | `audioTrack` | `speechSynthesis` (`uk`/`ru`/`en`) | `WebGPU` | AT-тест |
| --- | --- | --- | --- | --- | --- | --- |
| Windows + Chrome + NVDA | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано |
| Windows + Firefox + NVDA | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано |
| macOS + Safari + VoiceOver | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано |
| iOS + Safari + VoiceOver | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано |
| Android + Chrome + TalkBack | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано |
| Android + Firefox + TalkBack | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано | Не тестовано |

## Як заповнити рядок матриці

1. Відкрийте сторінку діагностики етапу 0 на потрібному пристрої.
2. Натисніть «Озвучити звіт» і перевірте коректність озвучення та `Escape`.
3. За потреби натисніть «Перевірити мікрофон (uk-UA / ru-RU / en-US)».
4. Натисніть «Копіювати JSON-звіт» і внесіть фактичні значення в таблицю вище (без персональних даних).
