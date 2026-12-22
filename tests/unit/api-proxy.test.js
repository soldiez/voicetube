import { describe, expect, it, vi } from 'vitest';
import {
  createMemoryProxyState,
  decodeHtmlEntities,
  getCorsHeaders,
  handleHealthRequest,
  handleSearchRequest,
  hashCacheKey,
  parseIsoDuration
} from '../../api/core.js';

function makeSearchResponse(ids = ['vid1']) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      items: ids.map((id) => ({
        id: { videoId: id },
        snippet: {
          title: `Title &amp; &quot;${id}&quot;`,
          channelTitle: 'Канал &amp; Новини',
          publishedAt: '2026-12-20T10:00:00Z',
          description: 'Short fallback'
        }
      }))
    })
  };
}

function makeVideosResponse(ids = ['vid1']) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      items: ids.map((id, idx) => ({
        id,
        contentDetails: { duration: idx === 0 ? 'PT1H2M3S' : 'PT4M10S' },
        status: { embeddable: idx === 0, madeForKids: idx === 1 },
        snippet: {
          title: `Title &amp; &#39;${id}&#39;`,
          channelTitle: 'Канал &amp; Новини',
          publishedAt: '2026-12-20T10:00:00Z',
          description: 'Опис '.repeat(60)
        }
      }))
    })
  };
}

describe('api proxy helpers', () => {
  it('decodes named and numeric HTML entities', () => {
    expect(decodeHtmlEntities('A &amp; B &quot;C&#39; &#x21; &lt;tag&gt;')).toBe('A & B "C\' ! <tag>');
  });

  it('parses ISO 8601 durations into seconds', () => {
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723);
    expect(parseIsoDuration('PT45S')).toBe(45);
    expect(parseIsoDuration('PT10M')).toBe(600);
    expect(parseIsoDuration('invalid')).toBe(0);
  });

  it('hashes cache keys with SHA-256 (does not contain raw query)', async () => {
    const hash = await hashCacheKey('новини києва|uk|5|UA');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain('новини');
  });

  it('restricts CORS to ALLOWED_ORIGINS', () => {
    const okHeaders = getCorsHeaders('https://app.example', 'https://app.example,https://other.example');
    expect(okHeaders['Access-Control-Allow-Origin']).toBe('https://app.example');

    const blockedHeaders = getCorsHeaders('https://evil.example', 'https://app.example');
    expect(blockedHeaders['Access-Control-Allow-Origin']).toBeUndefined();
  });

  it('returns { ok: true } for /api/health', () => {
    const res = handleHealthRequest('https://app.example', { ALLOWED_ORIGINS: 'https://app.example' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe('handleSearchRequest integration (mocked YouTube API)', () => {
  const baseEnv = {
    YOUTUBE_API_KEY: 'test-server-key',
    ALLOWED_ORIGINS: 'https://app.example',
    REGION_DEFAULT: 'UA',
    CACHE_TTL_SECONDS: '86400',
    DAILY_SEARCH_SOFT_LIMIT: '2'
  };

  it('rejects empty query and query > 200 chars', async () => {
    const state = createMemoryProxyState();
    const empty = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: '   ' }),
      env: baseEnv,
      state
    });
    expect(empty.status).toBe(400);
    expect(empty.body).toEqual({ error: 'EMPTY_QUERY' });

    const tooLong = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'a'.repeat(201) }),
      env: baseEnv,
      state
    });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body).toEqual({ error: 'QUERY_TOO_LONG' });
  });

  it('enriches search.list with videos.list, decodes entities, and caches for 24h', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeSearchResponse(['vid1', 'vid2']))
      .mockResolvedValueOnce(makeVideosResponse(['vid1', 'vid2']));

    const state = createMemoryProxyState();
    const first = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'новини Києва', lang: 'uk', max: '5' }),
      origin: 'https://app.example',
      clientIp: '1.2.3.4',
      env: baseEnv,
      fetchImpl: fetchMock,
      state
    });

    expect(first.status).toBe(200);
    expect(first.body.cached).toBe(false);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.items[0].title).toBe("Title & 'vid1'");
    expect(first.body.items[0].durationSec).toBe(3723);
    expect(first.body.items[0].embeddable).toBe(true);
    expect(first.body.items[0].description.length).toBeLessThanOrEqual(200);
    expect(first.body.items[1].embeddable).toBe(false);
    expect(first.body.items[1].madeForKids).toBe(true);
    expect(first.body.quota).toEqual({ searchesToday: 1, softLimit: 2, softLimitReached: false });
    expect(first.headers['Access-Control-Allow-Origin']).toBe('https://app.example');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Другий такий самий запит — з кешу, без виклику YouTube
    const second = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'новини Києва', lang: 'uk', max: '5' }),
      clientIp: '1.2.3.4',
      env: baseEnv,
      fetchImpl: fetchMock,
      state
    });
    expect(second.status).toBe(200);
    expect(second.body.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sets softLimitReached when daily searches hit threshold', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeSearchResponse(['a']))
      .mockResolvedValueOnce(makeVideosResponse(['a']))
      .mockResolvedValueOnce(makeSearchResponse(['b']))
      .mockResolvedValueOnce(makeVideosResponse(['b']));

    const state = createMemoryProxyState();
    await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'one' }),
      env: baseEnv,
      fetchImpl: fetchMock,
      state
    });
    const second = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'two' }),
      env: baseEnv,
      fetchImpl: fetchMock,
      state
    });

    expect(second.body.quota.searchesToday).toBe(2);
    expect(second.body.quota.softLimitReached).toBe(true);
  });

  it('enforces 20 req/min rate limit per IP', async () => {
    const fetchMock = vi.fn().mockResolvedValue(makeSearchResponse([]));
    const state = createMemoryProxyState();

    for (let i = 0; i < 20; i += 1) {
      const res = await handleSearchRequest({
        searchParams: new URLSearchParams({ q: `q${i}` }),
        clientIp: '9.9.9.9',
        env: baseEnv,
        fetchImpl: fetchMock,
        state
      });
      expect(res.status).toBe(200);
    }

    const blocked = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'q20' }),
      clientIp: '9.9.9.9',
      env: baseEnv,
      fetchImpl: fetchMock,
      state
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: 'RATE_LIMIT' });
  });

  it('maps upstream quota error to 503 QUOTA_EXCEEDED', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: { errors: [{ reason: 'quotaExceeded' }] } })
    });

    const res = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'test' }),
      env: baseEnv,
      fetchImpl: fetchMock,
      state: createMemoryProxyState()
    });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'QUOTA_EXCEEDED' });
  });

  it('maps missing API key and network errors to 502 UPSTREAM_ERROR', async () => {
    const noKey = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'test' }),
      env: { ...baseEnv, YOUTUBE_API_KEY: '' },
      state: createMemoryProxyState()
    });
    expect(noKey.status).toBe(502);
    expect(noKey.body.error).toBe('UPSTREAM_ERROR');

    const netFail = await handleSearchRequest({
      searchParams: new URLSearchParams({ q: 'test' }),
      env: baseEnv,
      fetchImpl: vi.fn().mockRejectedValueOnce(new Error('boom')),
      state: createMemoryProxyState()
    });
    expect(netFail.status).toBe(502);
    expect(netFail.body.error).toBe('UPSTREAM_ERROR');
  });
});
