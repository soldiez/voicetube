import { handleHealthRequest } from './core.js';

export default function handler(req, res) {
  const result = handleHealthRequest(req.headers?.origin || '', process.env);
  for (const [k, v] of Object.entries(result.headers)) {
    res.setHeader(k, v);
  }
  res.status(result.status).json(result.body);
}
