import { queryDatabase } from '../server/database.mjs';

export default async function cleanup(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'GET' || !process.env.CRON_SECRET ||
      req.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET) {
    return res.status(403).end();
  }
  await queryDatabase(process.env.PROJECTS_DATABASE_URL,
    `WITH expired AS (DELETE FROM public.project_admin_attempts WHERE window_end <= now()),
      attempts AS (DELETE FROM public.owner_attempts WHERE attempted <= now()-interval '15 minutes'),
      history AS (DELETE FROM public.owner_history WHERE occurred_at <= now()-interval '30 days'),
      sessions AS (DELETE FROM public.owner_sessions WHERE idle_until <= now() OR issued <= now()-interval '2 hours')
      DELETE FROM public.project_admin_sessions WHERE expires_at <= now()`);
  return res.status(204).end();
}
