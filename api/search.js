import { getCorsHeaders, handleSearchRequest } from './core.js';

function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export default async function handler(req, res) {
  const origin = req.headers?.origin || '';
  if (req.method === 'OPTIONS') {
    const headers = getCorsHeaders(origin, process.env.ALLOWED_ORIGINS || '');
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const url = new URL(req.url || '/api/search', 'http://localhost');
  const result = await handleSearchRequest({
    searchParams: url.searchParams,
    origin,
    clientIp: getClientIp(req),
    env: process.env
  });

  for (const [k, v] of Object.entries(result.headers)) {
    res.setHeader(k, v);
  }
  res.status(result.status).json(result.body);
}
