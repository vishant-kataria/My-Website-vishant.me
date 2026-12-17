import { createHmac, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { queryDatabase } from './database.mjs';

// Best effort per warm server instance. Keep only keyed hashes and timestamps.
const key = randomBytes(32);
const digest = value => createHmac('sha256', key).update(value).digest('hex');
const recent = new Map();
const windowMs = 15 * 60_000;
const allowed = new Set(['FirstName', 'lastName', 'Phone Number', 'message']);

function parse(body, native) {
  if (typeof body === 'string') {
    if (native) {
      const pairs = new URLSearchParams(body);
      body = Object.fromEntries(pairs);
      if (Object.keys(body).length !== pairs.size) return;
    } else body = JSON.parse(body);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return;
  for (const [field, value] of Object.entries(body)) {
    if (!allowed.has(field) || typeof value !== 'string' || value.includes('\0')) return;
  }
  const first = body.FirstName?.trim();
  const last = body.lastName?.trim();
  const phone = body['Phone Number']?.trim();
  const message = body.message?.replace(/\r\n?/g, '\n').trim();
  if (!first || !last || first.length > 80 || last.length > 80 || /[\r\n]/.test(first + last)
      || !message || message.length > 2000 || (phone && !/^\d{10}$/.test(phone))) return;
  return [first, last, phone || null, message];
}

export async function handleContact(req, res, local = false) {
  const type = req.headers['content-type']?.split(';')[0].trim();
  const native = type === 'application/x-www-form-urlencoded';
  function reply(code, error) {
    if (native && code === 200) {
      res.writeHead(303, { Location: '/learnings/html/sent.html' });
      return res.end();
    }
    res.writeHead(code, {'Content-Type': native ? 'text/plain; charset=utf-8' : 'application/json'});
    res.end(native ? error + ' Go back to the form to retry.' : JSON.stringify(error ? {error} : {ok:true}));
  }
  const origin = local ? 'http://127.0.0.1:4173' : 'https://' + req.headers.host;
  if (req.headers.origin !== origin) return reply(403, 'Please submit from the contact page.');
  if (!native && type !== 'application/json') return reply(415, 'Unsupported form format.');
  let values;
  try {
    if (Number(req.headers['content-length']) > 32768 || Buffer.byteLength(JSON.stringify(req.body)) > 32768)
      return reply(413, 'The submission is too large.');
    values = parse(req.body, native);
  } catch { return reply(400, 'Invalid form data.'); }
  if (!values) return reply(400, 'Check both names, the message and the optional 10-digit phone number.');

  const ip = local ? '127.0.0.1' : req.headers['x-vercel-forwarded-for'];
  if (typeof ip !== 'string' || !isIP(ip)) return reply(503, 'Please try again later.');
  const client = digest(ip);
  const id = digest(JSON.stringify([client, ...values]));
  const now = Date.now();
  let count = 0;
  for (const [hash, entry] of recent) {
    if (entry.time <= now - windowMs) recent.delete(hash);
    else if (entry.client === client) count++;
  }
  const existing = recent.get(id);
  if (!existing && (count >= 5 || recent.size >= 2000)) {
    res.setHeader('Retry-After', '900');
    return reply(429, 'Too many messages. Please wait 15 minutes before trying again.');
  }
  // Concurrent retries share the first insert, including its failure.
  const entry = existing || {client, time: now, request: queryDatabase(process.env.CONTACT_DATABASE_URL,
    'INSERT INTO public.contact_messages(first_name,last_name,phone_number,message) VALUES($1,$2,$3,$4)', values)};
  recent.set(id, entry);
  try {
    await entry.request;
  } catch {
    if (recent.get(id) === entry) recent.delete(id);
    return reply(503, 'Could not confirm delivery. Please retry.');
  }
  return reply(200);
}
