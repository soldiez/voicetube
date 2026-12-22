# VoiceTube UA (MVP v1.0 — усі етапи 0→5 завершено)

Доступний вебзастосунок для незрячих користувачів: голосовий пошук YouTube, озвучення результатів, вибір і керування відтворенням. Українська й російська — у MVP, англійська — через ту саму архітектуру.

**Поточний стан:** реалізовано **Етапи 0–5** (діагностика `/diagnostics.html`, ядро, серверний проксі `/api/search` + `/api/health`, TTS/STT, клавіатура, звукові сигнали, видимий YouTube IFrame Player, повний доступний інтерфейс `/`, Service Worker `FR-72`, експериментальні модулі за прапорцями вимкнені за замовчуванням).

## Що перевіряє етап 0

- **Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`)** для `uk-UA`, `ru-RU`, `en-US`
- **`available({ langs })`** та **`available({ langs, processLocally: true })`** (якщо метод існує)
- **`audioTrack`** (чесна евристична перевірка `start.length`; пасивно 100% не підтверджується — це явно вказано)
- **`phrases`** (підтримка контекстних підказок розпізнавачу)
- **`speechSynthesis`**: кількість і список голосів для `uk`, `ru`, `en` (із позначкою `localService`)
- **`WebGPU`** (`navigator.gpu` та `requestAdapter()`) — без вимоги COOP/COEP
- **Середовище**: `AudioContext`, `getUserMedia` (без запиту дозволу), `Service Worker`, `localStorage`, `crossOriginIsolated`
- **Озвучення звіту** фрагментами до 200 символів (`FR-83`), зупинка по `Escape` (`FR-02`), режим «через скринрідер» (`FR-81`), live-регіони `role="status"` / `role="alert"` у DOM із завантаження (`FR-80`).

## Стек

- Vanilla JS (ES-модулі) + Vite
- Vitest (`jsdom`) — модульні тести
- Playwright — E2E тести з моками Web Speech API
- Деплой: Vercel Hobby або Cloudflare Workers Free (див. [DEPLOY.md](DEPLOY.md))

## Швидкий старт

```bash
npm install
npm run dev
```

Команди:

- `npm run dev` — локальний dev-сервер (Vite)
- `npm run build` — збірка в `dist/`
- `npm run preview` — перегляд зібраного пакету
- `npm test` — unit-тести (Vitest)
- `npm run test:e2e` — E2E-тести (Playwright; потребує встановленого Chromium: `npx playwright install chromium`)
- `npm run check:secrets` — перевірка відсутності потенційних API-ключів у `src/`, `public/`, `dist/`

## Безкоштовні тарифи: квоти та ризики (Правило №1)

> Платні API та сервіси без письмового погодження не використовуються.

| Сервіс | Безкоштовний тариф | Ключові квоти | Основні ризики |
| --- | --- | --- | --- |
| **YouTube Data API v3** | Free (Google Cloud) | **10 000 одиниць/день** за замовчуванням; `search.list` = 100 одиниць (~100 пошуків/день без кешу), `videos.list` = 1 одиниця за запит до 50 ID | Вичерпання денної квоти, обмеження частоти, вимоги політики YouTube (кеш ≤30 днів, у нас 24 год). Пом’якшення: кешування 24 год + м’який ліміт 90 пошуків/день + серверний проксі. |
| **Vercel Hobby** | $0 (некомерційне використання) | Обмеження функцій/трафіку за умовами Hobby (детальні актуальні ліміти — на сторінці тарифів Vercel) | Заборонено комерційне використання на Hobby; холодні старти serverless-функцій. |
| **Cloudflare Workers Free** | $0 | 100 000 запитів/день, обмежений CPU-час на запит | Ліміт CPU-часу на запит, обмеження безкоштовного KV/кешу. |
| **Web Speech API** | Вбудовано в браузер | Без квот нашого застосунку | Залежить від браузера та ОС; без `processLocally: true` аудіо може надсилатися на сервери виробника браузера; у Firefox Android зазвичай відсутній. |

## Експериментальні функції

Режим без рук (`FR-06`), Whisper LID (`FR-14`) і Piper TTS (`FR-83`) **вимкнені за замовчуванням** і вмикаються лише окремими прапорцями після явної згоди користувача (на етапі 0 не реалізовані).

## Що реалізовано на етапі 1

- `src/core/intents.js` — перелік інтентів (`SEARCH`, `NEXT`, `PREV`, `SELECT`, `PLAY`, `RESUME`, `PAUSE`, `STOP`, `SEEK`, `VOLUME_*`, `MUTE`/`UNMUTE`, `REPEAT`, `NOW_PLAYING`, `DETAILS`, `HELP`, `LANG`, `RATE_*`, `VOICE`, `RESULTS_*`, `SETTINGS`, `CANCEL`, `RESET`, `CONFIRM_*`, `UNKNOWN`).
- `src/core/i18n/{uk,ru,en}.json` — повністю керовані JSON-лексикони (нова мова = новий JSON без змін коду, `FR-10`), включно з транслітераціями перемикання мови (`FR-12`).
- `src/core/parser.js` — нормалізація (регістр, `ё→е`, апострофи), двоетапний точний + нечіткий збіг (Левенштейн), числівники 1–10 словами й цифрами, перебір усіх `maxAlternatives` (`FR-20`).
- `src/core/state-machine.js` — машина станів (`ТЗ-9`), прапорець `speaking`, тайм-аут `LISTENING_TIMEOUT_MS = 8000`, відновлення стану після `SETTINGS`, `endVideo()` із `suggestNext: true`.
- `src/speech/lang-resolver.js` — початкова мова (`FR-11`), мова відповіді (`FR-15`), ротація `uk→ru→en` після 2 поспіль нерозпізнаних фраз (`FR-13`).
- `src/ui/settings-store.js` — версіоноване збереження в `localStorage` (`FR-60`, `FR-61`), скасування останньої зміни (`cancel()`), експериментальні прапорці за замовчуванням `false`.

## Що реалізовано на етапі 2

- `api/core.js` — спільне ядро проксі: валідація (`EMPTY_QUERY`, `QUERY_TOO_LONG`), `search.list` (`type=video`, `videoEmbeddable=true`, `regionCode=UA`, `relevanceLanguage`) + `videos.list` (до 50 ID: `durationSec`, `embeddable`, `madeForKids`, перші 200 символів опису), декодування HTML-сутностей, SHA-256 кеш на 24 год (без логування тексту запиту), ліміт 20 запитів/хв на IP, денний лічильник із `softLimitReached` після 90 пошуків, CORS за `ALLOWED_ORIGINS`.
- `api/search.js`, `api/health.js` — точки входу для Vercel Hobby.
- `api/worker.js`, `wrangler.toml.example` — точка входу та шаблон конфігурації для Cloudflare Workers Free.

## Що реалізовано на етапі 3

- `src/ui/announcer.js` — live-регіони `role="status"` і `role="alert"` (`FR-80`, `FR-81`).
- `src/ui/keyboard.js` — `Escape` (1-е натискання: стоп мовлення/слухання, 2-е: пауза відео), опційний глобальний `Space`, без літерних гарячих клавіш, ігнорування полів вводу (`FR-01`, `FR-02`, `ТЗ-8`).
- `src/ui/audio-cues.js` — Web Audio сигнали (<1 с) для початку, кінця та помилки слухання (`FR-04`, `FR-05`).
- `src/speech/tts.js` — синтез мовлення фрагментами ≤200 символів, перебір голосів, `unlock()`, режим «через скринрідер» (`FR-81`, `FR-83`).
- `src/speech/stt-webspeech.js` — `continuous=false`, `interimResults=false`, `maxAlternatives=3`, перевірка `available({ processLocally: true })`, підтримка `phrases` через feature detection, тайм-аут 8 с (`FR-20`–`FR-22`).
- `src/player/youtube-player.js` — офіційний YouTube IFrame Player API, видимий ≥480×270, `playsinline=1`, без фонового відтворення (`visibilitychange`), приглушення до 10% (`FR-50`–`FR-54`, `AC-08`).

## Що реалізовано на етапі 4

- `index.html`, `src/app.js`, `src/app-main.js`, `src/app.css` — повний доступний MVP-інтерфейс із кнопкою «Говорити» (`min-height: 34svh` на мобільному, `FR-03`), live-регіонами `role="status"` / `role="alert"` (`FR-80`), резервним текстовим полем пошуку (`ТЗ-4`), видимим YouTube IFrame Player `480×270` без накладок (`FR-50`), поверненням фокусу на кнопку (`FR-01`), підтримкою UC-01..UC-06.
- `diagnostics.html` — сторінка діагностики етапу 0 винесена в окрему точку входу Vite MPA.
- `tests/e2e/app.spec.js` — E2E-тести для UC-01, UC-03, UC-06, `Escape`, резервного пошуку та перевірки розміру плеєра.

## Що реалізовано на етапі 5

- `public/sw.js` — Service Worker для офлайн-роботи оболонки застосунку (допомога, налаштування, стоп, пауза; `FR-72`); запити `/api/*` ніколи не кешуються.
- `src/speech/experimental/wake-vad.js` — режим без рук (`FR-06`): вимкнений за замовчуванням, лише ПК, явна згода з попередженням, авто-вимкнення після 10 хв тиші.
- `src/speech/experimental/whisper-lid.js` — Whisper LID (`FR-14`): вимкнений за замовчуванням, `numThreads: 1` (без COOP/COEP), вимагає WebGPU + згоду, авто-вимкнення якщо >1.5 с.
- `src/speech/experimental/tts-piper.js` — Piper WASM fallback (`FR-83`): вимкнений за замовчуванням, `numThreads: 1` (без COOP/COEP), лише якщо голосу для мови немає і дано згоду.
- `tests/unit/stage5.test.js` — тести захисних умов усіх експериментальних прапорців.

## Відкриті ризики (фінальний MVP)

1. **Ручні AT-тести (`AC-07`)** з NVDA, VoiceOver і TalkBack ще не виконано на реальних пристроях — матриця у [TESTING.md](TESTING.md) чесно позначена як «Не тестовано».
2. **Живі тести з 3 користувачами (`AC-01`, `AC-02`, `AC-04`)** на реальному мікрофоні та реальному YouTube API ще попереду.
3. **In-memory кеш/лічильник у serverless:** скидається при холодному старті й не спільний між вузлами (рекомендовано підключити безкоштовний Cloudflare KV або Cache API).
4. **Експериментальні моделі Whisper/Piper:** модулі містять захищені обгортки/контракти без завантаження важких моделей; реальні файли моделей слід підключати окремо після явної згоди.

## Документація

- [TESTING.md](TESTING.md) — результати тестів і матриця підтримки браузерів
- [DEPLOY.md](DEPLOY.md) — інструкції деплою (Vercel Hobby та Cloudflare Workers Free)
- [PRIVACY.md](PRIVACY.md) — політика приватності (UA / RU / EN)
- [CHANGELOG.md](CHANGELOG.md) — історія змін
- [tests/manual/AT-protocol.md](tests/manual/AT-protocol.md) — протокол ручного тестування зі скринрідерами
