# CHANGELOG

## [1.2.0] — Відновлення останнього відео (−30 с) і повні слова часу (2026-12-22)

### Додано
- `src/ui/resume-store.js`: локальне збереження останнього відео та позиції відтворення в `localStorage` кожні 5 с під час `PLAYING`, а також миттєво на `pause`, `visibilitychange` (hidden) і `pagehide`; очищення після нормального завершення (`ended`).
- `src/player/youtube-player.js`: додано `cueVideoAt(video, startSeconds)` (офіційний YouTube `cueVideoById` у стані паузи без автозапуску, `FR-54`) та `getCurrentTime()`.
- `src/core/format-time.js`: повні локалізовані слова часу з правильними відмінками (`1 секунда`, `2 секунди`, `10 секунд`, `3 хвилини`, без скорочень «с» / «сек» / «хв») для озвучення результатів, повідомлення про відновлення та фідбеку стрілок (`вперед на 10 секунд`).
- `tests/unit/resume-and-format.test.js` та новий E2E-тест у `tests/e2e/app.spec.js`.

## [1.1.1] — Автофокус кнопки «Говорити» та глобальний Space за замовчуванням (2026-12-22)

### Виправлено
- `src/app.js`: додано `focusSpeakButton()` під час ініціалізації сторінки (`initApp`), щоб фокус одразу був на кнопці «Говорити».
- `src/ui/settings-store.js`: змінено типовий `activationMode` на `'global-space'`, щоб натискання `Space` не прокручувало сторінку, а запускало голосовий ввід (у полях вводу, `select`, посиланнях та кнопках меню `Space` і далі не перехоплюється; можна вимкнути в `/settings.html`).

## [1.1.0] — Сторінка налаштувань `/settings.html` (2026-12-22)

### Додано
- `settings.html`, `src/settings-main.js`, `src/settings-ui.js`, `src/settings.css` — зручна сторінка налаштувань для помічника (мова за замовчуванням, голос, швидкість, гучність, детальність, режим скринрідера, пауза тиші 1.5–8 с, макс. час слухання 10–60 с, поведінка відео під час слухання, глобальний `Space`, увімкнення/кроки стрілок, голосовий фідбек, кількість і режим результатів).
- Кнопки «Перевірити голос», «Зупинити», «Скасувати останню зміну», «Скинути до типових» і згортана шпаргалка `<details>` усіх голосових команд.
- Розширено `src/ui/settings-store.js`, `src/ui/keyboard.js`, `src/app.js`, `vite.config.js`, `public/sw.js` (`/settings.html`), додано посилання «Налаштування» в `index.html`.
- Додано E2E-тест `tests/e2e/settings.spec.js` і розширено `tests/unit/settings-store.test.js`.

## [1.0.1] — Терпляче слухання (3.5 с) та тактильні стрілки плеєра (2026-12-22)

### Змінено
- `src/speech/stt-webspeech.js`, `src/core/state-machine.js`: переведено Web Speech API на `continuous = true` із накопиченням фрагментів фрази, паузою тиші `SILENCE_DEBOUNCE_MS = 3500` мс (3,5 с) і максимальним лімітом `LISTENING_MAX_MS = 25000` мс (25 с) — зручно для літніх користувачів і повільної мови.
- `src/ui/keyboard.js`, `src/app.js`, `index.html`: додано тактильне керування плеєром стрілками (лише у станах `PLAYING`/`PAUSED`, без літерних клавіш): `←`/`→` перемотування ±10 с (`Shift+←`/`Shift+→` ±60 с), `↑`/`↓` гучність ±10% із коротким голосовим фідбеком та `role="status"`.
- Оновлено тести: `tests/unit/state-machine.test.js`, `tests/unit/stage3.test.js`, `tests/e2e/app.spec.js`.

## [1.0.0] — Етап 5: офлайн Service Worker, експериментальні прапорці, фінал MVP (2026-12-22)

### Додано
- `public/sw.js` та реєстрація в `src/app-main.js` (`FR-72`): офлайн-кешування оболонки застосунку без кешування `/api/*`.
- `src/speech/experimental/wake-vad.js` (`FR-06`): режим без рук за прапорцем (вимкнений, лише ПК, згода, авто-вимкнення через 10 хв тиші).
- `src/speech/experimental/whisper-lid.js` (`FR-14`): Whisper LID за прапорцем (`numThreads: 1`, WebGPU, згода, авто-вимкнення при >1.5 с).
- `src/speech/experimental/tts-piper.js` (`FR-83`): Piper WASM fallback за прапорцем (`numThreads: 1`, згода, лише за відсутності голосу).
- `tests/unit/stage5.test.js` — 4 unit-тести захисних умов експериментальних прапорців.
- Заповнено підсумкову таблицю критеріїв приймання `AC-01`..`AC-09` у `TESTING.md`.

## [0.5.0] — Етап 4: повний доступний MVP-інтерфейс (2026-12-22)

### Додано
- `index.html`, `src/app.js`, `src/app-main.js`, `src/app.css` — доступний головний інтерфейс VoiceTube UA (кнопка «Говорити» ≥⅓ екрана на мобільному `FR-03`, live-регіони `role="status"` / `role="alert"`, текстовий fallback-пошук, видимий плеєр `480×270` без накладок, UC-01..UC-06, CSP з дозволом YouTube IFrame API без `COOP`/`COEP`).
- `diagnostics.html` — винесено сторінку діагностики етапу 0; `vite.config.js` налаштовано на MPA-збірку.
- `tests/e2e/app.spec.js` — 4 нові E2E-тести (UC-01, UC-03, UC-06, fallback-пошук і розмір плеєра).

## [0.4.0] — Етап 3: мовлення, доступність та YouTube Player (2026-12-22)

### Додано
- `src/ui/announcer.js` — керування live-регіонами `role="status"` / `role="alert"` (`FR-80`, `FR-81`).
- `src/ui/keyboard.js` — `Escape` (стоп / пауза), опційний глобальний `Space`, ігнорування полів вводу, без гарячих клавіш на літери (`FR-01`, `FR-02`, `ТЗ-8`).
- `src/ui/audio-cues.js` — короткі сигнали Web Audio (<1 с) (`FR-04`, `FR-05`).
- `src/speech/tts.js` — синтез мовлення фрагментами ≤200 символів, `cycleVoice()`, `unlock()`, режим скринрідера (`FR-81`, `FR-83`).
- `src/speech/stt-webspeech.js` — Web Speech API (`continuous=false`, `interimResults=false`, `maxAlternatives=3`), `checkLocalAvailability()`, опційні `phrases`, тайм-аут 8 с (`FR-20`–`FR-22`).
- `src/player/youtube-player.js` — офіційний YouTube IFrame Player API, видимий ≥480×270, `playsinline=1`, пауза при `visibilitychange -> hidden`, ducking 10% (`FR-50`–`FR-54`, `AC-08`).
- `tests/unit/stage3.test.js` — 9 unit-тестів для модулів етапу 3.

## [0.3.0] — Етап 2: серверний проксі YouTube (2026-12-22)

### Додано
- `api/core.js` — спільна логіка проксі: `validateSearchParams`, `handleSearchRequest`, `handleHealthRequest`, `decodeHtmlEntities`, `parseIsoDuration`, `hashCacheKey` (SHA-256), `getCorsHeaders`, `createMemoryProxyState`.
- `api/search.js` та `api/health.js` — serverless-функції для Vercel Hobby.
- `api/worker.js` та `wrangler.toml.example` — Worker та шаблон конфігурації для Cloudflare Workers Free.
- `tests/unit/api-proxy.test.js` — 11 інтеграційних тестів із моками YouTube `search.list` і `videos.list`.
- Розширено `scripts/check-secrets.mjs` для перевірки теки `api/`.

## [0.2.0] — Етап 1: базове ядро (2026-12-22)

### Додано
- `src/core/intents.js` — константи інтентів та підтримувані мови (`uk`, `ru`, `en`).
- `src/core/i18n/uk.json`, `ru.json`, `en.json` — повні JSON-лексикони (синоніми, числівники 1–10, одиниці часу, напрямки, крос-мовні тригери `FR-12`, тексти інтерфейсу, контекстна допомога `FR-70`, повідомлення про помилки `FR-71`).
- `src/core/parser.js` — data-driven парсер команд (`FR-30`, `FR-31`, `FR-20`) із нормалізацією (`ё→е`, апострофи), двоетапним точним/нечітким збігом (Левенштейн) і перебором `maxAlternatives`.
- `src/core/state-machine.js` — машина станів (`ТЗ-9`), прапорець `speaking`, тайм-аут `LISTENING_TIMEOUT_MS = 8000`, `restoreAfterSettings()`, `endVideo()` із `suggestNext: true`.
- `src/speech/lang-resolver.js` — початкова мова (`FR-11`), мова відповіді (`FR-15`), ротація `uk→ru→en` після 2 поспіль нерозпізнаних фраз (`FR-13`).
- `src/ui/settings-store.js` — версіоноване сховище в `localStorage` (`FR-60`, `FR-61`), `cancel()` undo, експериментальні прапорці вимкнені за замовчуванням (`AC-09`).
- Unit-тести: `parser.test.js` (210 тестів), `state-machine.test.js` (7), `lang-resolver.test.js` (6), `settings-store.test.js` (4). Усього: **244/244 PASS**.

### Виправлено
- Встановлено відсутні системні бібліотеки Chromium (`npx playwright install-deps chromium`), після чого E2E-тести етапу 0 успішно пройдено (**4/4 PASS**).
- Виправлено 2 колізії в парсері, виявлені тестами: `SELECT` («результат 2») тепер не перехоплюється `RESULTS_COUNT` («5 результатів»), а точний збіг має пріоритет над нечітким (`pause` vs `unpause`, `включи` vs `выключи`).

## [0.1.0] — Етап 0: діагностика браузера (2026-12-22)

### Додано
- Ініціалізація проєкту Vite + Vitest + Playwright (vanilla JS, ES-модулі).
- Модуль діагностики `src/diagnostics/probe.js`:
  - feature detection Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) для `uk-UA`, `ru-RU`, `en-US`;
  - перевірка `available({ langs })` і `available({ langs, processLocally: true })`;
  - чесна евристична перевірка `audioTrack` (`start.length`) без вигаданої підтримки;
  - перевірка `phrases` (`SpeechRecognitionPhrase` / прототип);
  - перелік голосів `speechSynthesis` для `uk`, `ru`, `en`;
  - перевірка `WebGPU` (`navigator.gpu` / `requestAdapter()`) без COOP/COEP;
  - перевірка середовища (`AudioContext`, `getUserMedia` без запиту дозволу, `Service Worker`, `localStorage`, `crossOriginIsolated`).
- Модуль форматування звіту `src/diagnostics/report.js` із розбиттям тексту для озвучення на фрагменти ≤200 символів (`FR-83`).
- Доступний інтерфейс сторінки-діагностики (`index.html`, `src/diagnostics/ui.js`, `src/diagnostics/styles.css`):
  - live-регіони `role="status"` та `role="alert"` у DOM із моменту завантаження (`FR-80`);
  - озвучення звіту через `speechSynthesis`, зупинка кнопкою та клавішею `Escape` (`FR-02`);
  - режим «через скринрідер» (`FR-81`);
  - копіювання JSON-звіту для заповнення матриці тестування;
  - опційна ручна перевірка мікрофона для `uk-UA`, `ru-RU`, `en-US` (без збереження аудіо та тексту).
- Unit-тести (`tests/unit/diagnostics.test.js`) і Playwright E2E-тести (`tests/e2e/diagnostics.spec.js`).
- Скрипт перевірки відсутності секретів `scripts/check-secrets.mjs`.
- Документація: `README.md`, `TESTING.md`, `DEPLOY.md`, `PRIVACY.md` (UA/RU/EN), `tests/manual/AT-protocol.md`.
- `.env.example`, `.gitignore`, `public/manifest.webmanifest`.
