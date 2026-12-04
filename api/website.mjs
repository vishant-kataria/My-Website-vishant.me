import { api } from '../server/database.mjs';

const publicRoutes = new Map([
  ['projects', '/api/projects'],
  ['project', '/api/project'],
  ['contact', '/api/contact']
]);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (req.headers.origin !== 'https://' + req.headers.host ||
      req.headers['content-type'] !== 'application/json') return res.status(403).end();
  const action = req.query.action;
  const route = publicRoutes.get(action);
  if (!route) return res.status(404).end();
  const data = req.body;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).end();
  if (Buffer.byteLength(JSON.stringify(data)) > 65536) return res.status(413).end();
  try {
    return res.status(200).json(await api(route, data));
  } catch {
    return res.status(400).end('Database request failed');
  }
}
