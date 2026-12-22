# DEPLOY.md — Розгортання VoiceTube UA

Обидва варіанти працюють на безкоштовних тарифах (деталі квот і ризиків — у [README.md](README.md)).

> **Готово з етапу 2:** серверний проксі реалізовано в `api/core.js`, точки входу — `api/search.js` та `api/health.js` (Vercel Hobby), `api/worker.js` та `wrangler.toml.example` (Cloudflare Workers Free).

## Змінні середовища (секрети)

Секрети **ніколи не додаються в git** і не потрапляють у клієнтський бандл (`dist/`). Шаблон: [.env.example](.env.example).

| Змінна | Приклад | Призначення |
| --- | --- | --- |
| `YOUTUBE_API_KEY` | *(секрет)* | Ключ YouTube Data API v3 (обмежити в Google Cloud лише цим API) |
| `ALLOWED_ORIGINS` | `https://your-domain.example` | Дозволені Origin для CORS |
| `REGION_DEFAULT` | `UA` | Регіон пошуку за замовчуванням |
| `CACHE_TTL_SECONDS` | `86400` | TTL кешу результатів (24 год) |
| `DAILY_SEARCH_SOFT_LIMIT` | `90` | Поріг попередження про денний ліміт пошуків |

**Важливо (NFR-06):** НЕ вмикайте заголовки `COOP`/`COEP` (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`), оскільки вони можуть зламати вбудовування YouTube IFrame Player.

---

## Варіант A: Vercel Hobby

1. Підключіть репозиторій у панелі Vercel (тариф Hobby).
2. Налаштування збірки:
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
3. (З етапу 2) Додайте змінні середовища в Project Settings → Environment Variables (`YOUTUBE_API_KEY`, `ALLOWED_ORIGINS`, `REGION_DEFAULT`, `CACHE_TTL_SECONDS`, `DAILY_SEARCH_SOFT_LIMIT`).
4. (З етапу 2) Серверна функція буде розташована в `api/search.js`.
5. Деплой: автоматично при push у головну гілку або через `npx vercel --prod`.

## Варіант B: Cloudflare Workers Free

1. Встановіть Wrangler (за потреби): `npm i -D wrangler` або використовуйте `npx wrangler`.
2. Зберіть статичні файли:
   ```bash
   npm run build
   ```
3. (З етапу 2) Додайте `wrangler.toml` із прив’язкою `assets = { directory = "./dist" }` та маршрутом `api/worker.js` для `/api/*`.
4. (З етапу 2) Задайте секрет через CLI (не в `wrangler.toml`!):
   ```bash
   npx wrangler secret put YOUTUBE_API_KEY
   ```
5. Деплой:
   ```bash
   npx wrangler deploy
   ```

## Перевірка після деплою

- Сторінка відкривається по HTTPS (обов’язково для Web Speech API / мікрофона / Service Worker).
- Заголовків `COOP`/`COEP` немає.
- `npm run check:secrets` проходить без помилок.
