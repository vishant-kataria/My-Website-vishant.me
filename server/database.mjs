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

export async function api(path, data, ownerVerified = false) {
  const databaseUrl = ['/api/contact','/api/day','/api/days'].includes(path)
    ? process.env.DATABASE_URL : process.env.PROJECTS_DATABASE_URL;
  const sql = (query, params) => queryDatabase(databaseUrl, query, params);
  switch (path) {
    case '/api/projects': return sql('SELECT * FROM projects ORDER BY id');
    case '/api/project': return sql('SELECT * FROM projects WHERE id=$1', [data.id]);
    case '/api/add':
    case '/api/edit':
    case '/api/delete': {
      const match = ownerVerified ? [true] : await sql("SELECT 1 FROM settings WHERE key='delete_password' AND value=$1", [data.password]);
      if (!match.length) throw Error('Authorization failed');
      if (path === '/api/delete') return sql('DELETE FROM projects WHERE id=$1', [data.id]);
      const fields = ['type','name','localUrl','deployedUrl','projectPath','startCmd','driveLink'].map(key => data[key]);
      if (path === '/api/add') return sql('INSERT INTO projects(type,name,local_url,deployed_url,project_path,start_cmd,drive_link) VALUES($1,$2,$3,$4,$5,$6,$7)', fields);
      return sql('UPDATE projects SET type=$1,name=$2,local_url=$3,deployed_url=$4,project_path=$5,start_cmd=$6,drive_link=$7 WHERE id=$8', [...fields, data.id]);
    }
    case '/api/verify': return ownerVerified ? [true] : sql("SELECT 1 FROM settings WHERE key='delete_password' AND value=$1", [data.password]);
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

