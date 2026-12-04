import { api } from '../server/database.mjs';
import { createHash } from 'node:crypto';

const publicRoutes = new Map([
  ['projects', '/api/projects'],
  ['project', '/api/project'],
  ['days', '/api/days'],
  ['day', '/api/day'],
  ['verify', '/api/verify'],
  ['add', '/api/add'],
  ['edit', '/api/edit'],
  ['delete', '/api/delete'],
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
  if (action === 'day') {
    if (data.clear) return res.status(403).end();
    if (!['drinks', 'weights'].includes(data.field) ||
        typeof data.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
        typeof data.value !== 'string' || !data.value.trim() || data.value.length > 64) {
      return res.status(400).end();
    }
  }
  if (['verify', 'add', 'edit', 'delete'].includes(action)) {
    // The original default was published in the browser bundle.
    const retired = 'beaba57e36447cd5f5d3c23583597f8ab40cd7d526d31d840d7bd526e096f9f7';
    if (typeof data.password !== 'string' || !data.password ||
        createHash('sha256').update(data.password).digest('hex') === retired) {
      return action === 'verify' ? res.status(200).json([]) : res.status(403).end();
    }
  }
  try {
    return res.status(200).json(await api(route, data));
  } catch {
    return res.status(400).end('Database request failed');
  }
}
