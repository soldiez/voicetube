import { getCorsHeaders, handleHealthRequest, handleSearchRequest } from './core.js';

function jsonResponse(result) {
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...result.headers
    }
  });
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';

    if (url.pathname === '/api/health') {
      return jsonResponse(handleHealthRequest(origin, env));
    }

    if (url.pathname === '/api/search') {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: getCorsHeaders(origin, env.ALLOWED_ORIGINS || '')
        });
      }
      if (request.method !== 'GET') {
        return jsonResponse({
          status: 405,
          headers: getCorsHeaders(origin, env.ALLOWED_ORIGINS || ''),
          body: { error: 'METHOD_NOT_ALLOWED' }
        });
      }

      const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      const result = await handleSearchRequest({
        searchParams: url.searchParams,
        origin,
        clientIp,
        env
      });
      return jsonResponse(result);
    }

    // Статичні файли з dist/ (якщо налаштовано [assets] у wrangler.toml)
    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  }
};
