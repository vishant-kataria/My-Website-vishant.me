import { createHash, randomUUID } from 'node:crypto';
import { verifyPassword } from './verifier.mjs';
import { isIP } from 'node:net';
import { queryDatabase } from '../server/database.mjs';
import { projectLink } from '../projects/links.mjs';

// Compare only editable columns, atomically with the write. No extra grants needed.
const revision = 'md5(jsonb_build_array(type,name,local_url,deployed_url,project_path,start_cmd,drive_link)::text)';

const sql = (query, params) => queryDatabase(process.env.PROJECTS_DATABASE_URL, query, params);
const hash = value => createHash('sha256').update(value).digest();
const cookieName = 'projects_session_v2';
const fail = (status, message) => Object.assign(new Error(message), {status});

export async function admin(req, res, action, local = false) {
  res.setHeader('Cache-Control', 'private, no-store');
  const reply = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };
  try {
    const origin = local ? 'http://127.0.0.1:4173' : 'https://vishant.me';
    if (req.method !== 'GET' && req.headers.origin !== origin) throw fail(403,'Invalid origin');
    const token = (req.headers.cookie || '').match(/(?:^|;\s*)projects_session_v2=([a-f0-9-]{72})(?:;|$)/)?.[1];
    const digest = token && hash('session-v2:' + token).toString('hex');
    const cookie = (value, age) => res.setHeader('Set-Cookie', cookieName + '=' + value +
      '; Path=/projects; HttpOnly; SameSite=Strict; Max-Age=' + age + (local ? '' : '; Secure'));
    const data = req.body || {};
    if (['POST','PATCH'].includes(req.method) && req.headers['content-type']?.split(';')[0] !== 'application/json') throw fail(415,'Expected JSON');
    if (Buffer.byteLength(JSON.stringify(data)) > 16384) throw fail(413,'Request too large');
    if (action === 'auth' && req.method === 'POST') {
      if (typeof data.password !== 'string' || !data.password.length || data.password.length > 200) throw fail(400,'Invalid password length');
      const ip = local ? '127.0.0.1' : req.headers['x-vercel-forwarded-for'];
      if (!isIP(typeof ip === 'string' ? ip : '')) throw fail(503,'Client address unavailable');
      const matched = await verifyPassword(data.password, process.env.PROJECTS_ADMIN_SCRYPT);
      if (matched === null) throw fail(503,'Projects sign-in needs configuration');
      const fresh = randomUUID() + randomUUID();
      const [row] = await sql('SELECT public.project_admin_login($1::inet,$2,$3) AS status',
        [ip, matched, hash('session-v2:' + fresh).toString('hex')]);
      const status = Number(row.status);
      if (status !== 200) throw fail(status,status === 429 ? 'Too many attempts. Try again in 15 minutes.' : 'Incorrect password');
      cookie(fresh,300);
      return reply(200,{authenticated:true});
    }
    if (action === 'auth' && req.method === 'DELETE') {
      if (digest) await sql('DELETE FROM public.project_admin_sessions WHERE token_hash=$1',[digest]);
      cookie('',0);
      return reply(200,{authenticated:false});
    }
    const authenticated = !!digest && (await sql('SELECT 1 FROM public.project_admin_sessions WHERE token_hash=$1 AND expires_at>now()',[digest])).length > 0;
    if (action === 'auth' && req.method === 'GET') return reply(200,{authenticated});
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
