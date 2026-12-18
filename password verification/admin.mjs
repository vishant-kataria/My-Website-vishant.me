import { ownerSession } from './owner-session.mjs';
import { queryDatabase } from '../server/database.mjs';
import { projectLink } from '../projects/links.mjs';
import { manageApps } from '../server/apps.mjs';
import { manageStudio, serveWallpaper } from '../server/studio.mjs';

// Compare only editable columns, atomically with the write. No extra grants needed.
const revision = 'md5(jsonb_build_array(type,name,local_url,deployed_url,project_path,start_cmd,drive_link)::text)';

const sql = (query, params) => queryDatabase(process.env.PROJECTS_DATABASE_URL, query, params);
const fail = (status, message) => Object.assign(new Error(message), {status});

export async function admin(req, res, action, local = false) {
  res.setHeader('Cache-Control', 'private, no-store');
  const reply = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };
  try {
    const session = await ownerSession(req, res, action, local, sql);
    if (action === 'auth') return reply(200,session);
    const {authenticated} = session;
    if(authenticated && action==='wallpaper' && req.method==='GET') return await serveWallpaper(res,sql,req.query.id,true);
    const {reauth, ...data} = req.body || {};
    if (authenticated && action === 'studio') return reply(200,await manageStudio(sql,req.method,data));
    if (authenticated && action === 'changes' && req.method==='GET') {
      return reply(200,await sql('SELECT change_id::text AS id,changed_at,operation,previous,published FROM public.app_changes ORDER BY change_id DESC LIMIT 50'));
    }
    if (action === 'history' && req.method === 'GET' && authenticated) {
      return reply(200, await sql('SELECT occurred_at,event FROM public.owner_history ORDER BY occurred_at DESC LIMIT 20'));
    }
    if (action === 'apps') {
      if (!authenticated) throw fail(401,'Sign in to manage applications');
      if (req.method === 'DELETE' && req.headers['content-type']?.split(';')[0] !== 'application/json') throw fail(415,'Expected JSON');
      return reply(req.method === 'POST' ? 201 : 200, await manageApps(sql,req.method,data));
    }
    if (action === 'project' && req.method === 'POST') {
      if (!authenticated) throw fail(401,'Sign in to view private project details');
      if (!Number.isSafeInteger(data.id) || data.id <= 0) throw fail(400,'Invalid project ID');
      const [project] = await sql(
        `SELECT id,name,type,deployed_url,local_url,project_path,start_cmd,drive_link,${revision} AS revision FROM public.projects WHERE id=$1`,
        [data.id]);
      if (!project) throw fail(404,'Project not found');
      return reply(200,project);
    }
    if (action !== 'projects' || !['POST','PATCH','DELETE'].includes(req.method)) throw fail(405,'Unsupported request');
    if (!authenticated) throw fail(401,'Sign in to manage projects');
    if (req.method !== 'POST') {
      if (!Number.isSafeInteger(data.id) || data.id <= 0) throw fail(400,'Invalid project ID');
      if (typeof data.revision !== 'string' || !/^[0-9a-f]{32}$/.test(data.revision))
        throw fail(409,'Refresh the project list and open the project again.');
    }
    let rows;
    if (req.method === 'DELETE') {
      rows = await sql(`DELETE FROM public.projects WHERE id=$1 AND ${revision}=$2 RETURNING id`,[data.id,data.revision]);
    } else {
      const fields = ['type','name','localUrl','deployedUrl','projectPath','startCmd','driveLink'].map(key => data[key] ?? '');
      if (fields.some(v => typeof v !== 'string' || v.length > 2048) || !data.name?.trim() || !['local','deployed'].includes(data.type)) throw fail(400,'Invalid project fields');
      fields[1] = fields[1].trim();
      if (data.type === 'deployed' && !projectLink(data.deployedUrl))
        throw fail(400,'Enter a public HTTPS project link without a username or password.');
      if (data.localUrl && !projectLink(data.localUrl,true))
        throw fail(400,'Local links must use localhost, 127.0.0.1 or [::1].');
      if (data.driveLink && !projectLink(data.driveLink))
        throw fail(400,'Enter an HTTPS download link without a username or password.');
      if (data.type === 'local' ? data.deployedUrl : data.localUrl || data.driveLink || data.projectPath || data.startCmd)
        throw fail(400,'Remove fields that do not match the project type.');
      rows = req.method === 'POST'
        ? await sql('INSERT INTO public.projects(type,name,local_url,deployed_url,project_path,start_cmd,drive_link) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',fields)
        : await sql(`UPDATE public.projects SET type=$1,name=$2,local_url=$3,deployed_url=$4,project_path=$5,start_cmd=$6,drive_link=$7 WHERE id=$8 AND ${revision}=$9 RETURNING id`,[...fields,data.id,data.revision]);
    }
    if (!rows.length) throw fail(409,'This project changed or was removed. Reopen it before making changes.');
    reply(200,rows[0]);
  } catch (error) {
    reply(error.status || 500,{error:error.status ? error.message : 'Database request failed'});
  }
}
