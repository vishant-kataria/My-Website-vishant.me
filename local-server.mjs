import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const address = '127.0.0.1:4173';
const origin = 'http://' + address;
const connection = process.env.DATABASE_URL;
const endpoint = new URL(connection);
if (!endpoint.hostname.endsWith('.neon.tech')) throw Error('Expected a Neon database');

import { api } from './server/database.mjs';

import { admin } from './password verification/admin.mjs';

const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpeg':'image/jpeg', '.jpg':'image/jpeg' };
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  if (req.headers.host !== address) return res.writeHead(403).end();
  const path = new URL(req.url, origin).pathname;
  if (path === '/project' || path === '/project/') return res.writeHead(302,{Location:'/projects/'}).end();
  if (path.startsWith('/projects/api/')) {
    let body = '';
    for await (const chunk of req) {
      body += chunk.toString('latin1');
      if (body.length > 16384) return res.writeHead(413).end();
    }
    try { req.body = body ? JSON.parse(Buffer.from(body,'latin1').toString('utf8')) : {}; }
    catch { return res.writeHead(400).end(); }
    return admin(req,res,path.slice('/projects/api/'.length),true);
  }
  if (path.startsWith('/api/')) {
    if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return res.writeHead(403).end();
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk.toString('latin1');
        if (body.length > 65536) return res.writeHead(413).end();
      }
      const result = await api(path, JSON.parse(Buffer.from(body,'latin1').toString('utf8')));
      res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify(result));
    } catch { res.writeHead(400).end('Request failed'); }
    return;
  }
  if (req.method !== 'GET' || !/^\/(?:index\.html|(?:projects|portfolio|learnings)(?:\/[\w-]+)*(?:\.(?:html|js|css|png|jpg|jpeg))?\/?)?$/.test(path)) return res.writeHead(404).end();
  if (!extname(path) && !path.endsWith('/')) return res.writeHead(302,{Location:path+'/'}).end();
  const file = path.endsWith('/') ? path+'index.html' : path;
  try {
    const content = await readFile(new URL('.'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[extname(file)]}).end(content);
  } catch { res.writeHead(404).end(); }
}).listen(4173,'127.0.0.1',() => console.log('Local website at '+origin));
