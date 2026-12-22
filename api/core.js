const ALLOWED_LANGS = new Set(['uk', 'ru', 'en']);
const DEFAULT_REGION = 'UA';
const DEFAULT_CACHE_TTL_SECONDS = 86400; // 24h (NFR-04)
const DEFAULT_DAILY_SOFT_LIMIT = 90; // NFR-04
const DEFAULT_RATE_LIMIT_PER_MIN = 20; // NFR-03
const MAX_QUERY_LEN = 200; // NFR-03

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
};

/**
 * Декодує HTML-сутності в назвах/описах YouTube (FR-42).
 */
export function decodeHtmlEntities(input) {
  return String(input || '').replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, entity) ? NAMED_ENTITIES[entity] : match;
  });
}

/**
 * Парсить тривалість ISO 8601 (напр. PT1H2M30S) у секунди.
 */
export function parseIsoDuration(iso) {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(iso || ''));
  if (!match) return 0;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const minutes = Number(match[3] || 0);
  const seconds = Number(match[4] || 0);
  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}

/**
 * Обчислює SHA-256 хеш ключа кешу (текст запиту ніколи не логується, NFR-02).
 */
export async function hashCacheKey(raw) {
  const bytes = new TextEncoder().encode(String(raw || ''));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Перевіряє Origin за ALLOWED_ORIGINS (кома-розділений список).
 */
export function getCorsHeaders(requestOrigin, allowedOriginsRaw = '') {
  const allowedList = String(allowedOriginsRaw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const headers = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store'
  };

  if (requestOrigin && allowedList.includes(requestOrigin)) {
    headers['Access-Control-Allow-Origin'] = requestOrigin;
  } else if (allowedList.length === 1 && allowedList[0] === '*') {
    headers['Access-Control-Allow-Origin'] = '*';
  }

  return headers;
}

/**
 * Парсить та валідує параметри запиту /api/search (ТЗ-11).
 */
export function validateSearchParams(urlParams, defaultRegion = DEFAULT_REGION) {
  const q = String(urlParams.get('q') || '').trim();
  if (!q) {
    return { ok: false, status: 400, code: 'EMPTY_QUERY' };
  }
  if (q.length > MAX_QUERY_LEN) {
    return { ok: false, status: 400, code: 'QUERY_TOO_LONG' };
  }

  const rawLang = String(urlParams.get('lang') || 'uk').toLowerCase();
  const lang = ALLOWED_LANGS.has(rawLang) ? rawLang : 'uk';

  const parsedMax = Number.parseInt(String(urlParams.get('max') || '5'), 10);
  const max = Number.isFinite(parsedMax) ? Math.min(10, Math.max(3, parsedMax)) : 5;

  const rawRegion = String(urlParams.get('region') || defaultRegion).toUpperCase().replace(/[^A-Z]/g, '');
  const region = rawRegion.length === 2 ? rawRegion : DEFAULT_REGION;

  return { ok: true, query: q, lang, max, region };
}

/**
 * Створює просту пам’ять стану для rate-limit, кешу та денного лічильника.
 * У продакшені на Cloudflare/Vercel може бути замінено на KV/Cache API з тим самим інтерфейсом.
 */
export function createMemoryProxyState({ now = () => Date.now() } = {}) {
  const cache = new Map();
  const rateBuckets = new Map();
  let dayKey = '';
  let searchesToday = 0;

  function ensureDay() {
    const today = new Date(now()).toISOString().slice(0, 10);
    if (dayKey !== today) {
      dayKey = today;
      searchesToday = 0;
    }
  }

  function checkRateLimit(ip, limitPerMin = DEFAULT_RATE_LIMIT_PER_MIN) {
    const key = String(ip || 'unknown');
    const current = now();
    const windowMs = 60_000;
    const prev = rateBuckets.get(key) || [];
    const active = prev.filter((ts) => current - ts < windowMs);
    if (active.length >= limitPerMin) {
      rateBuckets.set(key, active);
      return false;
    }
    active.push(current);
    rateBuckets.set(key, active);
    return true;
  }

  function getCached(cacheKey) {
    const entry = cache.get(cacheKey);
    if (!entry) return null;
    if (entry.expiresAt <= now()) {
      cache.delete(cacheKey);
      return null;
    }
    return entry.value;
  }

  function setCached(cacheKey, value, ttlSeconds = DEFAULT_CACHE_TTL_SECONDS) {
    cache.set(cacheKey, {
      value,
      expiresAt: now() + ttlSeconds * 1000
    });
  }

  function incrementSearches() {
    ensureDay();
    searchesToday += 1;
    return searchesToday;
  }

  function getSearchesToday() {
    ensureDay();
    return searchesToday;
  }

  return {
    checkRateLimit,
    getCached,
    setCached,
    incrementSearches,
    getSearchesToday
  };
}

const defaultState = createMemoryProxyState();

function isQuotaError(status, body) {
  if (status === 403 || status === 429) {
    const errors = body?.error?.errors;
    if (Array.isArray(errors)) {
      return errors.some((e) => e?.reason === 'quotaExceeded' || e?.reason === 'dailyLimitExceeded');
    }
    const msg = String(body?.error?.message || '').toLowerCase();
    return msg.includes('quota');
  }
  return false;
}

/**
 * Основний обробник GET /api/search (спільний для Vercel і Cloudflare Workers).
 */
export async function handleSearchRequest({
  searchParams,
  origin = '',
  clientIp = 'unknown',
  env = {},
  fetchImpl = globalThis.fetch,
  state = defaultState
}) {
  const corsHeaders = getCorsHeaders(origin, env.ALLOWED_ORIGINS || '');
  const apiKey = env.YOUTUBE_API_KEY || '';
  const defaultRegion = env.REGION_DEFAULT || DEFAULT_REGION;
  const cacheTtlSeconds = Number(env.CACHE_TTL_SECONDS || DEFAULT_CACHE_TTL_SECONDS) || DEFAULT_CACHE_TTL_SECONDS;
  const softLimit = Number(env.DAILY_SEARCH_SOFT_LIMIT || DEFAULT_DAILY_SOFT_LIMIT) || DEFAULT_DAILY_SOFT_LIMIT;

  if (!state.checkRateLimit(clientIp, DEFAULT_RATE_LIMIT_PER_MIN)) {
    return {
      status: 429,
      headers: corsHeaders,
      body: { error: 'RATE_LIMIT' }
    };
  }

  const parsed = validateSearchParams(searchParams, defaultRegion);
  if (!parsed.ok) {
    return {
      status: parsed.status,
      headers: corsHeaders,
      body: { error: parsed.code }
    };
  }

  const { query, lang, max, region } = parsed;
  const cacheKey = await hashCacheKey(`${query.toLowerCase()}|${lang}|${max}|${region}`);
  const cachedItems = state.getCached(cacheKey);

  if (cachedItems) {
    const searchesToday = state.getSearchesToday();
    return {
      status: 200,
      headers: corsHeaders,
      body: {
        query,
        lang,
        cached: true,
        items: cachedItems,
        quota: {
          searchesToday,
          softLimit,
          softLimitReached: searchesToday >= softLimit
        }
      }
    };
  }

  if (!apiKey) {
    return {
      status: 502,
      headers: corsHeaders,
      body: { error: 'UPSTREAM_ERROR', detail: 'Server API key is not configured' }
    };
  }

  try {
    // 1. search.list (FR-40)
    const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    searchUrl.searchParams.set('part', 'snippet');
    searchUrl.searchParams.set('type', 'video');
    searchUrl.searchParams.set('videoEmbeddable', 'true');
    searchUrl.searchParams.set('relevanceLanguage', lang);
    searchUrl.searchParams.set('regionCode', region);
    searchUrl.searchParams.set('maxResults', String(max));
    searchUrl.searchParams.set('q', query);
    searchUrl.searchParams.set('key', apiKey);

    const searchRes = await fetchImpl(searchUrl.toString());
    const searchJson = await searchRes.json().catch(() => ({}));

    if (!searchRes.ok) {
      if (isQuotaError(searchRes.status, searchJson)) {
        return {
          status: 503,
          headers: corsHeaders,
          body: { error: 'QUOTA_EXCEEDED' }
        };
      }
      return {
        status: 502,
        headers: corsHeaders,
        body: { error: 'UPSTREAM_ERROR' }
      };
    }

    const searchItems = Array.isArray(searchJson?.items) ? searchJson.items : [];
    const videoIds = searchItems
      .map((item) => item?.id?.videoId)
      .filter((id) => typeof id === 'string' && id.length > 0)
      .slice(0, 50);

    // 2. videos.list (FR-41: до 50 ID за запит)
    const detailsById = new Map();
    if (videoIds.length > 0) {
      const videosUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      videosUrl.searchParams.set('part', 'contentDetails,status,snippet');
      videosUrl.searchParams.set('id', videoIds.join(','));
      videosUrl.searchParams.set('key', apiKey);

      const videosRes = await fetchImpl(videosUrl.toString());
      const videosJson = await videosRes.json().catch(() => ({}));

      if (videosRes.ok && Array.isArray(videosJson?.items)) {
        for (const v of videosJson.items) {
          if (v?.id) detailsById.set(v.id, v);
        }
      }
    }

    const items = searchItems
      .map((item) => {
        const videoId = item?.id?.videoId;
        if (!videoId) return null;
        const details = detailsById.get(videoId);
        const snippet = details?.snippet || item?.snippet || {};
        return {
          videoId,
          title: decodeHtmlEntities(snippet.title || ''),
          channel: decodeHtmlEntities(snippet.channelTitle || ''),
          durationSec: parseIsoDuration(details?.contentDetails?.duration),
          embeddable: details?.status?.embeddable !== false,
          madeForKids: Boolean(details?.status?.madeForKids),
          publishedAt: snippet.publishedAt || null,
          description: decodeHtmlEntities(snippet.description || '').slice(0, 200)
        };
      })
      .filter(Boolean);

    state.setCached(cacheKey, items, cacheTtlSeconds);
    const searchesToday = state.incrementSearches();

    return {
      status: 200,
      headers: corsHeaders,
      body: {
        query,
        lang,
        cached: false,
        items,
        quota: {
          searchesToday,
          softLimit,
          softLimitReached: searchesToday >= softLimit
        }
      }
    };
  } catch {
    return {
      status: 502,
      headers: corsHeaders,
      body: { error: 'UPSTREAM_ERROR' }
    };
  }
}

/**
 * GET /api/health (ТЗ-11)
 */
export function handleHealthRequest(origin = '', env = {}) {
  return {
    status: 200,
    headers: getCorsHeaders(origin, env.ALLOWED_ORIGINS || ''),
    body: { ok: true }
  };
}
