import { ownerSession } from './owner-session.mjs';
import { githubLink, queryDatabase } from '../database.mjs';
import { projectLink } from '../../projects/links.mjs';
import { manageApps } from '../apps.mjs';
import { manageStudio, serveWallpaper } from '../studio.mjs';
import { ownerPreview, preparePreview, removePreview } from '../project-assets.mjs';
import { managePortfolio, portfolioImage, portfolioStore } from '../portfolio.mjs';

// Compare only editable columns, atomically with the write. No extra grants needed.
const revision = 'md5(jsonb_build_array(type,name,local_url,deployed_url,project_path,start_cmd,drive_link,screenshot,status,featured,github_url,description,tags)::text)';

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
    if (authenticated && action === 'portfolio-image' && req.method==='GET')
      return await portfolioImage(res,portfolioStore(sql),req.query.id,true);
    if (authenticated && action === 'portfolio' && req.method==='POST')
      return reply(200,await managePortfolio(portfolioStore(sql),data));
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
        `SELECT id,name,type,deployed_url,local_url,project_path,start_cmd,drive_link,screenshot,status,featured,github_url,description,tags,${revision} AS revision FROM public.projects WHERE id=$1`,
        [data.id]);
      if (!project) throw fail(404,'Project not found');
      if(project.screenshot)project.screenshot=await ownerPreview(project.screenshot);
      return reply(200,project);
    }
    if (action !== 'projects' || !['GET','POST','PATCH','DELETE'].includes(req.method)) throw fail(405,'Unsupported request');
    if (!authenticated) throw fail(401,'Sign in to manage projects');
    if (req.method === 'GET') {
      return reply(200,await sql('SELECT id,name,type,status,featured,github_url,description,tags FROM public.projects ORDER BY id'));
    }
    if (req.method !== 'POST') {
      if (!Number.isSafeInteger(data.id) || data.id <= 0) throw fail(400,'Invalid project ID');
      if (typeof data.revision !== 'string' || !/^[0-9a-f]{32}$/.test(data.revision))
        throw fail(409,'Refresh the project list and open the project again.');
    }
    let rows, previous, next;
    if (req.method === 'DELETE') {
      rows = await sql(`DELETE FROM public.projects WHERE id=$1 AND ${revision}=$2 RETURNING id,screenshot`,[data.id,data.revision]);
      previous=rows[0]?.screenshot;
    } else {
      const fields = ['type','name','localUrl','deployedUrl','projectPath','startCmd','driveLink'].map(key => data[key] ?? '');
      if (fields.some(v => typeof v !== 'string' || v.length > 2048) || !data.name?.trim() || !['local','deployed'].includes(data.type)) throw fail(400,'Invalid project fields');
      fields[1] = fields[1].trim();
      const {status='active',featured=false,github_url='',description='',tags=[]}=data;
      if(!['active','development','archived','hidden'].includes(status) ||
         typeof featured!=='boolean' || (featured && status!=='active'))
        throw fail(400,'Only active projects can be featured.');
      if(typeof github_url!=='string' || (github_url && !githubLink(github_url)))
        throw fail(400,'Enter an HTTPS GitHub repository URL.');
      if(typeof description!=='string'||description.length>1000||!Array.isArray(tags)||tags.length>12||
        tags.some(tag=>typeof tag!=='string'||!tag.trim()||tag.length>32))
        throw fail(400,'Use at most 1,000 characters and 12 tags of up to 32 characters.');
      if (data.type === 'deployed' && (status==='active'||data.deployedUrl) && !projectLink(data.deployedUrl))
        throw fail(400,'Enter a public HTTPS project link without a username or password.');
      if (data.localUrl && !projectLink(data.localUrl,true))
        throw fail(400,'Local links must use localhost, 127.0.0.1 or [::1].');
      if (data.driveLink && !projectLink(data.driveLink))
        throw fail(400,'Enter an HTTPS download link without a username or password.');
      if (data.type === 'local' ? data.deployedUrl : data.localUrl || data.driveLink || data.projectPath || data.startCmd)
        throw fail(400,'Remove fields that do not match the project type.');
      const shot=data.screenshot
      if(shot!==undefined && shot!==null && typeof shot!=='string')throw fail(400,'Invalid screenshot')
      if(req.method==='PATCH'){
        const [current]=await sql(`SELECT screenshot FROM public.projects WHERE id=$1 AND ${revision}=$2`,[data.id,data.revision]);
        if(!current)throw fail(409,'This project changed or was removed. Reopen it before making changes.');
        previous=current.screenshot;
      }
      next=await preparePreview(previous,shot,status==='hidden');
      fields.push(next)
      fields.push(status,featured,github_url,description.trim(),JSON.stringify([...new Set(tags.map(tag=>tag.trim()))]));
      rows = req.method === 'POST'
        ? await sql(`INSERT INTO public.projects(type,name,local_url,deployed_url,project_path,start_cmd,drive_link,screenshot,status,featured,github_url,description,tags)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb) RETURNING id`,fields)
        : await sql(`UPDATE public.projects SET type=$1,name=$2,local_url=$3,deployed_url=$4,project_path=$5,start_cmd=$6,drive_link=$7,screenshot=COALESCE($8,screenshot),
            status=$9,featured=$10,github_url=$11,description=$12,tags=$13::jsonb WHERE id=$14 AND ${revision}=$15 RETURNING id`,[...fields,data.id,data.revision]);
    }
    if (!rows.length) {
      await removePreview(next).catch(()=>{});
      throw fail(409,'This project changed or was removed. Reopen it before making changes.');
    }
    const result={id:rows[0].id};
    if(previous && (next!=null || req.method==='DELETE')){
      try {await removePreview(previous)}
      catch {result.assetWarning='Saved. Removal from Azure failed. Check image storage.'}
    }
    reply(200,result);
  } catch (error) {
    reply(error.status || 500,{error:error.status ? error.message : 'Database request failed'});
  }
}
