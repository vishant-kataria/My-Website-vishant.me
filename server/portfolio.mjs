import { createHmac, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { cacheImage } from './asset-store.mjs';
import { queryDatabase } from './database.mjs';
import { wallpaper } from './studio.mjs';
import { portfolioStore } from './portfolio-store.mjs';
export { portfolioStore };

const fail = (status, message) => Object.assign(new Error(message), {status});
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const imagePath = '/api/portfolio-image?id=';
const sectionIds = ['about', 'work', 'life', 'notes', 'guestbook'];

function list(values) {
  if (!Array.isArray(values) || values.length > 100) throw fail(400, 'Use up to 100 items per list.');
  return values;
}

function text(value, max = 2048) {
  if (typeof value !== 'string' || value.length > max || value.includes('\0'))
    throw fail(400, 'Check the text fields and their lengths.');
  return value;
}

function link(value, relative) {
  if (!value) return;
  if (relative && /^\/(?!\/)[^\s\\]*$/.test(value)) return;
  if (/^https:\/\//i.test(value) && URL.canParse(value)) {
    const url = new URL(value);
    if (!url.username && !url.password) return;
  }
  throw fail(400, 'Use an HTTPS link without credentials.');
}

function fields(item, keys) {
  const result = {};
  for (const key of keys.split(' ')) {
    const value = item?.[key] ?? '';
    if (['hidden','featured','draft'].includes(key)) {
      if (typeof value !== 'boolean' && value !== '') throw fail(400,'Invalid visibility or draft setting.');
      result[key] = value === true;
      continue;
    }
    result[key] = text(value, key === 'body' ? 50000 : 2048);
    if (key === 'id' && (!value.trim() || value.length > 100)) throw fail(400,'Invalid item ID.');
    if (['url','github','linkedin'].includes(key)) link(value, key === 'url');
    if (key === 'email' && value && !/^[^\s@?&#]+@[^\s@?&#]+$/.test(value)) throw fail(400,'Enter a valid email address.');
    if (key === 'date' && value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw fail(400,'Enter a date in YYYY-MM-DD format.');
    if (key === 'image' && value && value !== '/portfolio/tree.svg' &&
        !(value.startsWith(imagePath) && uuid(value.slice(imagePath.length)))) throw fail(400,'Upload a valid portfolio image.');
  }
  return result;
}

function items(values, keys) {
  const rows = list(values).map(item => fields(item,'id hidden' + (keys ? ' ' + keys : '')));
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw fail(400,'Duplicate entry.');
  return rows;
}

export function validatePortfolio(data) {
  const sections = items(data?.sections);
  if (sections.length !== sectionIds.length || sections.some(item => !sectionIds.includes(item.id)))
    throw fail(400,'Check the section order.');
  const cleaned = {
    intro: fields(data.intro,'name greeting title line1 line2 image'),
    about: {...fields(data.about,'title'),lines:list(data.about?.lines).map(line => text(line))},
    social: fields(data.social,'email github linkedin'),
    projects: items(data.projects,'title description url featured'),
    photos: items(data.photos,'title description location date image'),
    interests: items(data.interests,'title description'),
    stories: items(data.stories,'title category body url image draft'),
    music: items(data.music,'title url'),
    sections
  };
  if (Buffer.byteLength(JSON.stringify(cleaned)) > 600000) throw fail(413,'Portfolio text exceeds 600 KB.');
  return cleaned;
}

// Never expose draft text or private images by relying on CSS visibility.
function visible(data, id) {
  return !data?.sections.some(section => section.id === id && section.hidden);
}
export function publishedPortfolio(data) {
  const rows = (key,id) => visible(data,id) ? data[key].filter(item => !item.hidden && !item.draft) : [];
  return {
    ...data,
    about:visible(data,'about') ? data.about : {title:'',lines:[]},
    projects:rows('projects','work'),
    interests:rows('interests','life'),
    photos:rows('photos','life'),
    stories:rows('stories','notes'),
    music:rows('music','notes')
  };
}
export function imageIds(data) {
  if (!data) return [];
  return [data.intro, ...data.photos, ...data.stories]
    .filter(item => item.image.startsWith(imagePath)).map(item => item.image.slice(imagePath.length));
}

export async function managePortfolio(store, body) {
  const {action,id,status,revision} = body;
  if (action === 'replace-cv') {
    const pdf = body.pdf;
    if (typeof pdf !== 'string' || pdf.length > 2796204) throw fail(400,'Choose a PDF up to 2 MB.');
    const bytes = Buffer.from(pdf,'base64');
    if (bytes.length > 2097152 || bytes.toString('base64') !== pdf ||
        !bytes.subarray(0,8).toString('latin1').startsWith('%PDF-') ||
        !bytes.subarray(-1024).toString('latin1').trimEnd().endsWith('%%EOF'))
      throw fail(400,'Choose a valid PDF up to 2 MB.');
    await store.replaceCv(pdf);
    return {ok:true};
  }
  if (action === 'load') return store.load(true);
  if (action === 'save' || action === 'publish') {
    if (typeof revision !== 'string' || !/^\d{1,18}$/.test(revision)) throw fail(409,'Refresh the portfolio and try again.');
    const draft = validatePortfolio(body.data);
    const published = action === 'publish' ? publishedPortfolio(draft) : null;
    const next = await store.save(draft,published,revision,imageIds(draft),imageIds(published));
    if (!next) throw fail(409,'Portfolio changed or an image is missing. Reload before saving.');
    return {ok:true, revision:next};
  }
  if (action === 'upload') {
    const {image} = wallpaper({id:'photo',name:'Photo',visible:true,image:body.image});
    const key = randomUUID();
    await store.upload(key,image.slice(23));
    return {image:imagePath+key};
  }
  if (action === 'moderate') {
    if (!uuid(id) || !['pending','published','hidden','deleted'].includes(status)) throw fail(400,'Invalid moderation request.');
    if (!await store.moderate(id,status)) throw fail(409,'This letter is private or no longer available.');
    return {ok:true};
  }
  throw fail(400,'Unknown portfolio action.');
}

export async function portfolioImage(res,store,id,owner=false) {
  const bytes = uuid(id) && await store.image(id,owner);
  if (!bytes) return res.writeHead(404).end();
  cacheImage(res,owner);
  res.setHeader('Content-Type','image/webp');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.end(Buffer.from(bytes,'base64'));
}

const guestbookHosts = new Set(['vishant.me','www.vishant.me']);

function guestbookSiteKey(host) {
  return guestbookHosts.has(host) && process.env.TURNSTILE_SECRET_KEY?.trim()
    ? process.env.TURNSTILE_SITE_KEY?.trim() || null : null;
}

async function verifyGuestbook(host, token) {
  const unavailable = fail(503,'Verification is unavailable. Please try again later.');
  const rejected = fail(403,'Please complete verification again.');
  if (!guestbookSiteKey(host)) throw unavailable;
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) throw rejected;
  let result;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000),
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY.trim(), response: token })
    });
    if (!response.ok) throw unavailable;
    result = await response.json();
  } catch {
    throw unavailable;
  }
  if (result?.success !== true || result.action !== 'guestbook' || result.hostname !== host) throw rejected;
}

export async function publicPortfolio(req,res,action,demo,local=false) {
  const reply = (status,data) => {
    res.statusCode = status;
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify(data));
  };
  const connection = process.env.PROJECTS_READ_DATABASE_URL;
  const store = demo || portfolioStore((q,p) => queryDatabase(connection,q,p));
  try {
    if (action === 'cv') {
      if (!['GET','HEAD'].includes(req.method)) throw fail(405,'Unsupported method.');
      const pdf = await store.cv();
      if (!pdf) throw fail(404,'CV unavailable.');
      const bytes = Buffer.from(pdf,'base64');
      res.setHeader('Content-Type','application/pdf');
      res.setHeader('Content-Disposition','inline; filename="Vishant-Kataria-CV.pdf"');
      res.setHeader('X-Content-Type-Options','nosniff');
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Content-Length',bytes.length);
      res.statusCode = 200;
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    }
    if (action === 'portfolio-image' && req.method === 'GET')
      return await portfolioImage(res,store,req.query.id);
    if (req.method !== 'POST') throw fail(405,'Unsupported method.');
    if (req.headers.origin !== (local ? 'http://' : 'https://') + req.headers.host) throw fail(403,'Invalid origin.');
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw fail(415,'Expected JSON.');
    if (Buffer.byteLength(JSON.stringify(req.body ?? null)) > 4096) throw fail(413,'Request too large.');
    const isolated = local && !!demo;
    if (action === 'portfolio') {
      const {data,letters} = await store.load(false);
      return reply(200,{data,letters:visible(data,'guestbook') ? letters : [],
        siteKey: isolated ? false : guestbookSiteKey(req.headers.host)});
    }
    if (action !== 'letter') throw fail(404,'Unknown route.');
    const input = req.body;
    const message = text(input?.text,280).trim();
    if (!message || input.website || typeof input.private !== 'boolean') throw fail(400,'Write a note of up to 280 characters.');
    const ip = local ? '127.0.0.1' : req.headers['x-vercel-forwarded-for'];
    if (!isIP(ip)) throw fail(503,'Unable to accept your note. Try again later.');
    if (!isolated) await verifyGuestbook(req.headers.host,input['cf-turnstile-response']);
    const key = createHmac('sha256',demo ? 'demo' : connection).update('portfolio:'+ip).digest('hex');
    const accepted = await store.submit(key,message,input.private);
    if (!accepted) throw fail(429,'Guestbook unavailable or submission limit reached. Please try again later.');
    return reply(200,{ok:true});
  } catch (error) {
    reply(error.status || 503,{error:error.status ? error.message : 'Portfolio service unavailable. Please try again later.'});
  }
}
