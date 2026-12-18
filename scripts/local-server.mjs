import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const port = (process.env.PORTFOLIO_DEMO === '1' || process.argv.includes('--demo')) && !process.env.VERCEL ? 42763 : 4173;
const address = '127.0.0.1:' + port;
const origin = 'http://' + address;
const demo = port === 42763
  ? await import('../server/portfolio-demo.mjs') : null;
const preview = await demo?.startDemo('.portfolio-demo');
if (!demo && !new URL(process.env.DATABASE_URL).hostname.endsWith('.neon.tech')) throw Error('Expected a Neon database');

import { api,queryDatabase } from '../server/database.mjs';
import {serveWallpaper} from '../server/studio.mjs';
import { handleContact } from '../server/contact.mjs';
import { publicPortfolio } from '../server/portfolio.mjs';

import { admin } from '../server/auth/admin.mjs';

const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.png':'image/png', '.jpeg':'image/jpeg', '.jpg':'image/jpeg' };
types['.mjs'] = 'text/javascript';
Object.assign(types,{'.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json'});
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  if (req.headers.host !== address) return res.writeHead(403).end();
  const path = new URL(req.url, origin).pathname;
  req.query=Object.fromEntries(new URL(req.url,origin).searchParams);
  const publicRoute = ['/api/cv','/api/portfolio','/api/portfolio-image','/api/letter'].includes(path);
  if (publicRoute || (demo && (path.startsWith('/api/') || path.startsWith('/projects/api/')))) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > (path==='/projects/api/portfolio' ? 2900000 : 65536)) return res.writeHead(413).end();
      chunks.push(chunk);
    }
    try { req.body = size ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; }
    catch { return res.writeHead(400).end(); }
    if (publicRoute) return publicPortfolio(req,res,path.slice(5),preview,true);
    return demo.demoApi(req,res,path,preview);
  }
  if(path==='/api/wallpaper' && req.method==='GET'){
    try{return await serveWallpaper(res,(q,p)=>queryDatabase(process.env.PROJECTS_READ_DATABASE_URL,q,p),req.query.id,false,req.query.size)}
    catch{return res.writeHead(503).end()}
  }
  if (path === '/project' || path === '/project/') return res.writeHead(302,{Location:'/projects/'}).end();
  if (path.startsWith('/projects/api/')) {
    let body = '';
    for await (const chunk of req) {
      body += chunk.toString('latin1');
      if (body.length > (path==='/projects/api/portfolio'?2900000:['/projects/api/studio','/projects/api/projects'].includes(path)?710000:path==='/projects/api/apps'?65536:16384)) return res.writeHead(413).end();
    }
    try { req.body = body ? JSON.parse(Buffer.from(body,'latin1').toString('utf8')) : {}; }
    catch { return res.writeHead(400).end(); }
    return admin(req,res,path.slice('/projects/api/'.length),true);
  }
  if (path.startsWith('/api/')) {
    if (req.method !== 'POST' || req.headers.origin !== origin) return res.writeHead(403).end();
    if (path !== '/api/contact' && req.headers['content-type'] !== 'application/json') return res.writeHead(415).end();
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk.toString('latin1');
        if (body.length > 65536) return res.writeHead(413).end();
      }
      const text = Buffer.from(body,'latin1').toString('utf8');
      if (path === '/api/contact') {
        req.body = text;
        return handleContact(req, res, true);
      }
      const result = await api(path, JSON.parse(text));
      res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify(result));
    } catch { res.writeHead(400).end('Request failed'); }
    return;
  }
  if (req.method !== 'GET' || !/^\/(?:index\.html|portfolio\/defaults\.json|(?:admin|desktop|projects|portfolio|learnings)(?:\/[\w-]+)*(?:\.(?:html|m?js|css|webp|png|jpg|jpeg|svg|woff2))?\/?)?$/.test(path)) return res.writeHead(404).end();
  if (!extname(path) && !path.endsWith('/')) return res.writeHead(302,{Location:path+'/'}).end();
  const file = path.endsWith('/') ? path+'index.html' : path;
  try {
    const root = file.startsWith('/desktop/') ? '../dist' : '..';
    const content = await readFile(new URL(root+file,import.meta.url));
    if(file.startsWith('/desktop/wallpapers/')||file.startsWith('/desktop/fonts/'))res.setHeader('Cache-Control','public, max-age=3600');
    res.writeHead(200,{'Content-Type':types[extname(file)]}).end(content);
  } catch { res.writeHead(404).end(); }
}).listen(port,'127.0.0.1',() => console.log('Local website at '+origin));
