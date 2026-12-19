import { projectLink } from '../projects/links.mjs';
import { publishedApps } from './apps.mjs';

export function githubLink(value) {
  const link = projectLink(value);
  if (!link || link.length > 2048) return null;
  const url = new URL(link);
  return url.origin === 'https://github.com' &&
    /^\/[a-z\d-]+\/[a-z\d._-]+(?:\/tree\/.+)?\/?$/i.test(url.pathname) &&
    !url.search && !url.hash ? link : null;
}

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
    case '/api/preview': {
      if(!Number.isSafeInteger(data.id)||data.id<1)throw Error('Invalid project')
      const [row]=await sql("SELECT screenshot FROM public.projects WHERE id=$1 AND status <> 'hidden'",[data.id])
      return {screenshot:row?.screenshot?.startsWith('azure-private:')?null:row?.screenshot??null}
    }
    case '/api/projects':
    case '/api/project': {
      const single = path === '/api/project';
      const rows = await sql(
        `SELECT id, name, type, deployed_url, status, featured, github_url, description, tags,
          CASE WHEN screenshot IS NULL THEN NULL WHEN screenshot='' THEN 'removed'
            WHEN screenshot ~ '^azure:[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' THEN screenshot
            ELSE 'custom' END AS preview FROM public.projects WHERE status <> 'hidden' ` +
        (single ? 'AND id=$1' : 'ORDER BY id'), single ? [data.id] : []);
      return rows.filter(row => row.status !== 'hidden').map(({ id, name, type, deployed_url, preview, status, featured, github_url, description, tags }) => {
        const link = type === 'deployed' && status !== 'archived' ? projectLink(deployed_url) : null;
        return { id, name, type, deployed_url: link, status, featured, github_url: githubLink(github_url) ?? '',
          description, tags, ...(preview?{preview}:{}) };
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

