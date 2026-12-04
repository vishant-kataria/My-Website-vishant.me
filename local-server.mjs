import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const address = '127.0.0.1:4173';
const origin = 'http://' + address;
const connection = process.env.DATABASE_URL;
const endpoint = new URL(connection);
if (!endpoint.hostname.endsWith('.neon.tech')) throw Error('Expected a Neon database');

async function queryDatabase(databaseUrl, query, params = []) {
  if (!databaseUrl) throw Error('Missing database configuration');
  const host = new URL(databaseUrl).hostname;
  if (!host.endsWith('.neon.tech')) throw Error('Expected a Neon database');
  const response = await fetch('https://' + host + '/sql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': databaseUrl },
    body: JSON.stringify({ query, params })
  });
  if (!response.ok) throw Error('Database request failed');
  return (await response.json()).rows;
}

async function api(path, data) {
  const databaseUrl = ['/api/contact','/api/day','/api/days'].includes(path)
    ? connection : process.env.PROJECTS_DATABASE_URL;
  const sql = (query, params) => queryDatabase(databaseUrl, query, params);
  switch (path) {
    case '/api/projects': return sql('SELECT * FROM projects ORDER BY id');
    case '/api/project': return sql('SELECT * FROM projects WHERE id=$1', [data.id]);
    case '/api/add':
    case '/api/edit':
    case '/api/delete': {
      const match = await sql("SELECT 1 FROM settings WHERE key='delete_password' AND value=$1", [data.password]);
      if (!match.length) throw Error('Authorization failed');
      if (path === '/api/delete') return sql('DELETE FROM projects WHERE id=$1', [data.id]);
      const fields = ['type','name','localUrl','deployedUrl','projectPath','startCmd','driveLink'].map(key => data[key]);
      if (path === '/api/add') return sql('INSERT INTO projects(type,name,local_url,deployed_url,project_path,start_cmd,drive_link) VALUES($1,$2,$3,$4,$5,$6,$7)', fields);
      return sql('UPDATE projects SET type=$1,name=$2,local_url=$3,deployed_url=$4,project_path=$5,start_cmd=$6,drive_link=$7 WHERE id=$8', [...fields, data.id]);
    }
    case '/api/verify': return sql("SELECT 1 FROM settings WHERE key='delete_password' AND value=$1", [data.password]);
    case '/api/contact': return sql('INSERT INTO contact_messages(first_name,last_name,phone_number,favorite_decade,country,food,pets,message) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [data.FirstName,data.lastName,data['Phone Number'],Number(data['Favorite Decade']) || 0,data.country,data.food,JSON.stringify(data.pets),data.message]);
    case '/api/days': return sql('SELECT date::text, drinks, weights FROM daycount_entries ORDER BY date');
    case '/api/day': {
      const column = { drinks: 'drinks', weights: 'weights' }[data.field];
      if (!['drinks','weights'].includes(column)) throw Error('Invalid field');
      if (data.clear) return sql(`UPDATE daycount_entries SET ${column}='[]'::jsonb WHERE date=$1`, [data.date]);
      return sql(`INSERT INTO daycount_entries(date,${column}) VALUES($1,$2::jsonb) ON CONFLICT(date) DO UPDATE SET ${column}=daycount_entries.${column} || excluded.${column}`, [data.date,JSON.stringify([data.value])]);
    }
    default: throw Error('Unknown operation');
  }
}

const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpeg':'image/jpeg', '.jpg':'image/jpeg' };
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  if (req.headers.host !== address) return res.writeHead(403).end();
  const path = new URL(req.url, origin).pathname;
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
