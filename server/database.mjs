import { projectLink } from '../projects/links.mjs';
import { publishedApps } from './apps.mjs';

export async function queryDatabase(databaseUrl, query, params = []) {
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

export async function api(path, data) {
  const databaseUrl = path === '/api/day' || path === '/api/days' ? process.env.DATABASE_URL
    : process.env.PROJECTS_READ_DATABASE_URL;
  const sql = (query, params) => queryDatabase(databaseUrl, query, params);
  switch (path) {
    case '/api/studio': {
      const row=(await sql('SELECT settings,wallpapers FROM public.published_studio',[]))[0];
      return {...row,wallpapers:row.wallpapers.map(w=>({...w,image:'/api/wallpaper?id='+w.id}))};
    }
    case '/api/apps':
      return publishedApps(sql);
    case '/api/projects':
    case '/api/project': {
      const single = path === '/api/project';
      const rows = await sql(
        'SELECT id, name, type, deployed_url FROM public.projects ' +
        (single ? 'WHERE id=$1' : 'ORDER BY id'), single ? [data.id] : []);
      return rows.map(({ id, name, type, deployed_url }) => {
        const link = type === 'deployed' ? projectLink(deployed_url) : null;
        return { id, name, type, deployed_url: link };
      });
    }
    case '/api/days': return sql('SELECT date::text, drinks, weights FROM daycount_entries ORDER BY date');
    case '/api/day': {
      const column = { drinks: 'drinks', weights: 'weights' }[data.field];
      if (!['drinks','weights'].includes(column)) throw Error('Invalid field');
      if (data.clear) return sql(`UPDATE daycount_entries SET ${column}='[]'::jsonb WHERE date=$1`, [data.date]);
      await sql('SELECT public.site_append_day($1::date,$2::text,$3::text)', [data.date,column,data.value]);
      return [];
    }
    default: throw Error('Unknown operation');
  }
}

