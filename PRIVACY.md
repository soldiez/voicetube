# PRIVACY.md — Політика приватності / Политика конфиденциальности / Privacy Policy

## Українська (UA)

**VoiceTube UA — етапи 0–1 (діагностика та локальне ядро)**

1. **Аудіо:** застосунок **не записує, не зберігає і не надсилає** аудіо на власні сервери.
2. **Розпізнавання мовлення (Web Speech API):** якщо браузер не підтверджує локальне розпізнавання через `available({ langs, processLocally: true })`, аудіо під час ручної перевірки мікрофона може оброблятися сервісом виробника браузера відповідно до його політики приватності.
3. **Тексти запитів:** серверний проксі `/api/search` **не логує** текст запиту; для кешування результатів (24 год) використовується лише SHA-256 хеш. Пошуковий запит передається в YouTube Data API v3 для виконання пошуку.
4. **Локальні налаштування:** `settings-store` зберігає лише параметри інтерфейсу (`lang`, `rate`, `resultsCount`, паузи, режим виводу тощо), а `resume-store` — останнє відкрите відео та секунду відтворення **виключно локально** у `localStorage` вашого браузера (очищується після завершення відео; без облікових записів).
5. **Експериментальні функції:** режим без рук, Whisper і Piper вимкнені за замовчуванням і не завантажують жодних моделей без вашої явної згоди.
6. **Облікові записи:** відсутні. Cookie та аналітика відсутні.

---

## Русский (RU)

**VoiceTube UA — этапы 0–1 (диагностика и локальное ядро)**

1. **Аудио:** приложение **не записывает, не сохраняет и не отправляет** аудио на собственные серверы.
2. **Распознавание речи (Web Speech API):** если браузер не подтверждает локальное распознавание через `available({ langs, processLocally: true })`, аудио при ручной проверке микрофона может обрабатываться сервисом производителя браузера согласно его политике конфиденциальности.
3. **Тексты запросов:** не логируются и не сохраняются.
4. **Локальные настройки:** `settings-store` хранит параметры интерфейса (`lang`, `rate`, `resultsCount`, паузы, режим вывода и т.п.), а `resume-store` — последнее видео и секунду воспроизведения **исключительно локально** в `localStorage` вашего браузера (очищается после окончания видео; без учётных записей).
5. **Экспериментальные функции:** режим без рук, Whisper и Piper отключены по умолчанию и не загружают никаких моделей без вашего явного согласия.
6. **Учётные записи:** отсутствуют. Cookie и аналитика отсутствуют.

---

## English (EN)

**VoiceTube UA — Stages 0–1 (diagnostics and local core)**

1. **Audio:** the application **does not record, store, or upload** audio to its own servers.
2. **Speech recognition (Web Speech API):** if the browser does not confirm on-device recognition via `available({ langs, processLocally: true })`, audio during an optional manual microphone probe may be processed by the browser vendor's speech service under that vendor's privacy policy.
3. **Query text:** neither logged nor stored.
4. **Local settings:** `settings-store` stores UI preferences (`lang`, `rate`, `resultsCount`, pauses, output mode, etc.) and `resume-store` stores the last video and playback second **locally only** in your browser's `localStorage` (cleared when the video ends; no accounts).
5. **Experimental features:** hands-free mode, Whisper, and Piper are disabled by default and never download models without your explicit consent.
6. **Accounts:** none. No cookies, no analytics.
