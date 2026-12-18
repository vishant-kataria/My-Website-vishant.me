import { api, queryDatabase } from '../server/database.mjs';
import {serveWallpaper} from '../server/studio.mjs';
import { handleContact } from '../server/contact.mjs';
import { publicPortfolio } from '../server/portfolio.mjs';

const publicRoutes = new Map([
  ['preview','/api/preview'],
  ['studio','/api/studio'],
  ['apps', '/api/apps'],
  ['projects', '/api/projects'],
  ['project', '/api/project'],
  ['days', '/api/days'],
  ['day', '/api/day']
]);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (['cv','portfolio','portfolio-image','letter'].includes(req.query.action))
    return publicPortfolio(req,res,req.query.action);
  if(req.method==='GET' && req.query.action==='wallpaper'){
    try {return await serveWallpaper(res,(q,p)=>queryDatabase(process.env.PROJECTS_READ_DATABASE_URL,q,p),req.query.id,false,req.query.size)}
    catch {return res.status(503).end()}
  }
  if (req.method !== 'POST') return res.status(405).end();
  if (req.query.action === 'contact') return handleContact(req, res);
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
  try {
    return res.status(200).json(await api(route, data));
  } catch {
    return res.status(400).end('Database request failed');
  }
}
