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
  const databaseUrl = path === '/api/contact' ? process.env.CONTACT_DATABASE_URL
    : path === '/api/day' || path === '/api/days' ? process.env.DATABASE_URL
    : process.env.PROJECTS_READ_DATABASE_URL;
  const sql = (query, params) => queryDatabase(databaseUrl, query, params);
  switch (path) {
    case '/api/projects':
    case '/api/project': {
      const single = path === '/api/project';
      const rows = await sql(
        'SELECT id, name, type, deployed_url FROM public.projects ' +
        (single ? 'WHERE id=$1' : 'ORDER BY id'), single ? [data.id] : []);
      return rows.map(({ id, name, type, deployed_url }) => {
        let link = null;
        if (type === 'deployed' && deployed_url) {
          try {
            const url = new URL(deployed_url);
            if (url.protocol === 'https:' && !url.username && !url.password) link = url.href;
          } catch { /* Ignore malformed legacy links. */ }
        }
        return { id, name, type, deployed_url: link };
      });
    }
    case '/api/contact': return sql('INSERT INTO contact_messages(first_name,last_name,phone_number,favorite_decade,country,food,pets,message) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [data.FirstName,data.lastName,data['Phone Number'],Number(data['Favorite Decade']) || 0,data.country,data.food,JSON.stringify(data.pets),data.message]);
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

