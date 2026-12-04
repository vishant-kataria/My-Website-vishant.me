import { queryDatabase } from '../server/database.mjs';

export default async function cleanup(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'GET' || !process.env.CRON_SECRET ||
      req.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET) {
    return res.status(403).end();
  }
  await queryDatabase(process.env.PROJECTS_DATABASE_URL,
    'WITH expired AS (DELETE FROM public.project_admin_attempts WHERE window_end <= now()) DELETE FROM public.project_admin_sessions WHERE expires_at <= now()');
  return res.status(204).end();
}
