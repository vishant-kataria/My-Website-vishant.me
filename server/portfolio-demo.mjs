// Imported exclusively by the explicit loopback preview. No access to database credentials.
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { imageIds, managePortfolio, portfolioImage } from './portfolio.mjs';
import {imageServer} from '../infra/assets/service.mjs';
import {assetStore} from './asset-store.mjs';
import {once} from 'node:events';

// Exercise the same authenticated service locally, without Azure credentials.
export async function startDemo(folder){
  const key=randomBytes(32).toString('hex');
  const service=imageServer(folder,key).listen(0,'127.0.0.1');
  await once(service,'listening');
  const origin='http://127.0.0.1:'+service.address().port;
  const photos=assetStore('photo',key,(url,options)=>fetch(origin+new URL(url).pathname,options));
  return createDemoStore(folder,photos);
}

export function createDemoStore(folder,photos) {
  mkdirSync(folder,{recursive:true});
  const filename = join(folder,'preview.json');
  const state = existsSync(filename) ? JSON.parse(readFileSync(filename,'utf8')) :
    {draft:null,published:null,revision:'1',letters:[]};
  function persist(next) {
    writeFileSync(filename+'.tmp',JSON.stringify(next),{mode:0o600});
    renameSync(filename+'.tmp',filename);
    Object.assign(state,next);
  }
  const recent = [];
  const photo = id => join(folder,id+'.webp');
  const stored = id => join(folder,'photo-'+id+'.webp');
  return {
    cv() { return state.cv; },
    replaceCv(cv) { persist({...state,cv}); },
    load(owner) {
      if (owner) return {data:state.draft,revision:state.revision,letters:state.letters};
      return {data:state.published,letters:state.letters.filter(l=>l.status==='published')
        .slice(0,100).map(({id,text})=>({id,text}))};
    },
    save(draft,published,revision,ids) {
      if (revision !== state.revision || ids.some(id=>!existsSync(photo(id))&&!existsSync(stored(id)))) return;
      persist({...state,draft,published:published ?? state.published,revision:String(Number(revision)+1)});
      return state.revision;
    },
    upload(id,image) {
      if(photos)return photos.put(id,Buffer.from(image,'base64'));
      writeFileSync(photo(id),Buffer.from(image,'base64'),{mode:0o600});
    },
    image(id,owner) {
      if (!owner && !imageIds(state.published).includes(id)) return;
      if(photos)return (async()=>{
        if(!existsSync(stored(id))&&existsSync(photo(id))){
          try {await photos.put(id,readFileSync(photo(id)))} catch(error){if(!existsSync(stored(id)))throw error}
        }
        return (await photos.get(id))?.toString('base64');
      })();
      if (existsSync(photo(id))) return readFileSync(photo(id),'base64');
    },
    submit(key,text,privateNote) {
      if (state.published?.sections.some(row=>row.id==='guestbook' && row.hidden)) return false;
      const now = Date.now();
      while (recent[0] <= now-900000) recent.shift();
      if (recent.length >= 5) return false;
      recent.push(now);
      const letter = {id:randomUUID(),text,status:privateNote?'private':'pending',createdAt:new Date(now).toISOString()};
      persist({...state,letters:[letter,...state.letters]});
      return true;
    },
    moderate(id,status) {
      const letter = state.letters.find(item=>item.id===id);
      if (!letter || (letter.status==='private' && status!=='deleted')) return false;
      const letters = status==='deleted' ? state.letters.filter(item=>item!==letter)
        : state.letters.map(item=>item===letter?{...item,status}:item);
      persist({...state,letters});
      return true;
    }
  };
}

const csrf = randomBytes(32).toString('hex');
export async function demoApi(req,res,path,store) {
  const reply = (code,data) => {
    res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(data));
  };
  if (req.socket.remoteAddress!=='127.0.0.1' || req.headers.host!=='127.0.0.1:42763' ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin') ||
      (req.method!=='GET' && req.headers.origin!=='http://127.0.0.1:42763')) return reply(403,{error:'Local demo only.'});
  try {
    if (path==='/projects/api/auth') return reply(200,req.method==='DELETE'?{authenticated:false}:
      {authenticated:true,expiresIn:7200,csrf,demo:true});
    if (path==='/projects/api/portfolio-image' && req.method==='GET')
      return await portfolioImage(res,store,req.query.id,true);
    if (path==='/projects/api/portfolio' && req.method==='POST') {
      if (req.headers['x-csrf-token']!==csrf || req.headers['content-type']!=='application/json')
        return reply(403,{error:'Invalid demo request.'});
      return reply(200,await managePortfolio(store,req.body));
    }
    if (req.method==='GET' || !path.startsWith('/projects/')) {
      if (['/projects/api/studio','/api/studio'].includes(path))
        return reply(200,{settings:{wall:'meadow',fit:'cover',x:50,y:50,position:'bottom',size:64,gap:12,labels:true,zoom:true},wallpapers:[]});
      if (['/projects/api/apps','/projects/api/history','/projects/api/changes','/projects/api/projects','/api/apps','/api/projects'].includes(path))
        return reply(200,[]);
    }
    reply(404,{error:'Only portfolio editing is available in this preview.'});
  } catch (error) {
    reply(error.status || 500,{error:error.status ? error.message : 'Unable to persist the local preview.'});
  }
}
