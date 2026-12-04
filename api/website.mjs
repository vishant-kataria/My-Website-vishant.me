import { createHash, timingSafeEqual } from 'node:crypto';
import { api } from '../server/database.mjs';

const publicActions = new Set(['projects', 'project', 'contact']);
const privateActions = new Set(['days', 'day', 'verify', 'add', 'edit', 'delete']);
const digest = value => createHash('sha256').update(value).digest();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (req.headers.origin !== 'https://' + req.headers.host ||
      req.headers['content-type'] !== 'application/json') return res.status(403).end();
  const action = req.query.action;
  if (!publicActions.has(action) && !privateActions.has(action)) return res.status(404).end();
  const data = req.body;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).end();
  if (Buffer.byteLength(JSON.stringify(data)) > 65536) return res.status(413).end();
  const privateAction = privateActions.has(action);
  if (privateAction) {
    const expected = process.env.WEBSITE_OWNER_PASSWORD;
    if (!expected || expected.length < 24 || typeof data.password !== 'string' ||
        !timingSafeEqual(digest(expected), digest(data.password))) {
      return res.status(401).end();
    }
  }
  try {
    return res.status(200).json(await api('/api/' + action, data, privateAction));
  } catch {
    return res.status(400).end('Database request failed');
  }
}
