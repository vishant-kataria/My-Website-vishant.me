import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { managePortfolio, publicPortfolio, validatePortfolio } from '../server/portfolio.mjs';
import { createDemoStore, demoApi } from '../server/portfolio-demo.mjs';
import { admin } from '../server/auth/admin.mjs';

function fixture(t) {
  const folder = mkdtempSync(join(tmpdir(),'portfolio-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  return {folder,store:createDemoStore(folder),data:JSON.parse(readFileSync('portfolio/defaults.json','utf8'))};
}

function response() {
  return {
    setHeader(){},
    writeHead(code){this.statusCode=code;return this;},
    end(body){this.data=JSON.parse(body);}
  };
}

const host = '127.0.0.1:42763';
const headers = {host,origin:'http://'+host,'content-type':'application/json'};

test('only published sections, photos and stories become public, including after a restart',async t=>{
  const {store,folder,data} = fixture(t);
  const image = 'data:image/webp;base64,'+readFileSync('desktop/wallpapers/meadow.webp','base64');
  const upload = await managePortfolio(store,{action:'upload',image});
  const key = upload.image.split('=')[1];
  data.photos.push({id:'photo',image:upload.image,title:'River'});
  data.sections.find(s=>s.id==='work').hidden = true;
  data.stories.push({id:'1',body:'draft',draft:true},{id:'2',body:'hello'},{id:'3',body:'hidden',hidden:true});
  const result = await managePortfolio(store,{action:'save',revision:'1',data});
  assert.equal(store.image(key,false),undefined);
  assert.ok(store.image(key,true));
  assert.equal(store.load(false).data,null);
  await assert.rejects(managePortfolio(store,{action:'publish',revision:'1',data}),{status:409});
  const published = await managePortfolio(store,{action:'publish',revision:result.revision,data});
  const view = createDemoStore(folder);
  assert.deepEqual(view.load(false).data.projects,[]);
  assert.deepEqual(view.load(false).data.stories.map(s=>s.body),['hello']);
  assert.equal(view.load(true).data.stories.length,3);
  assert.ok(view.image(key,false));
  data.photos[0].hidden = true;
  await managePortfolio(view,{action:'publish',revision:published.revision,data});
  assert.equal(view.image(key,false),undefined);
});

test('letters require same origin, throttle submissions and never publish private notes',async t=>{
  const {store} = fixture(t);
  async function letter(body,requestHeaders=headers) {
    const res = response();
    await publicPortfolio({method:'POST',headers:requestHeaders,body},res,'letter',store,true);
    return res.statusCode;
  }
  const note = {text:'Hello',private:false};
  assert.equal(await letter(note,{...headers,origin:'https://example.org'}),403);
  assert.equal(await letter({...note,text:' '.repeat(3)}),400);
  assert.equal(await letter({...note,text:'x'.repeat(281)}),400);
  assert.equal(await letter({...note,website:'spam'}),400);
  assert.equal(await letter(note),200);
  assert.equal(await letter({...note,private:true}),200);
  const [secret,waiting] = store.load(true).letters;
  assert.deepEqual(store.load(false).letters,[]);
  const moderate = (id,status)=>managePortfolio(store,{action:'moderate',id,status});
  await assert.rejects(moderate(secret.id,'published'),{status:409});
  await moderate(waiting.id,'published');
  assert.deepEqual(store.load(false).letters,[{id:waiting.id,text:'Hello'}]);
  await moderate(waiting.id,'hidden');
  await moderate(secret.id,'deleted');
  assert.equal(store.load(true).letters.length,1);
  assert.deepEqual(store.load(false).letters,[]);
  for (let i=0;i<3;i++) assert.equal(await letter(note),200);
  assert.equal(await letter(note),429);
});

test('rejects invalid image data, invalid fields and unsafe links',async t=>{
  const {store,data} = fixture(t);
  await assert.rejects(managePortfolio(store,{action:'upload',image:'data:image/svg+xml;base64,abcd'}),{status:400});
  for (const url of ['javascript:alert(1)','//example.org','https://user:secret@example.org']) {
    assert.throws(()=>validatePortfolio({...data,projects:[{id:'a',url}]}),{status:400});
  }
  assert.throws(()=>validatePortfolio({...data,sections:[]}),{status:400});
  assert.throws(()=>validatePortfolio({...data,stories:[{id:'a',body:'x'.repeat(50001)}]}),{status:400});
});

test('demo authorization is loopback-only and cannot authorize production requests',async t=>{
  const {store} = fixture(t);
  const session = response();
  const req = {socket:{remoteAddress:'127.0.0.1'},method:'GET',headers};
  await demoApi(req,session,'/projects/api/auth',store);
  assert.equal(session.data.demo,true);
  const blocked = response();
  await demoApi({...req,socket:{remoteAddress:'192.0.2.1'}},blocked,'/projects/api/auth',store);
  assert.equal(blocked.statusCode,403);
  const res = response();
  await admin({method:'POST',body:{action:'load'},headers:{origin:'https://vishant.me',
    'content-type':'application/json','x-csrf-token':session.data.csrf}},res,'portfolio');
  assert.equal(res.statusCode,401);
});

test('CV is served inline, survives invalid replacements and is separate from portfolio drafts',async t=>{
  const {store,folder,data}=fixture(t);
  const bytes=Buffer.from('%PDF-1.7\n%%EOF\n');
  const replace=pdf=>managePortfolio(store,{action:'replace-cv',pdf});
  await replace(bytes.toString('base64'));
  for(const invalid of ['ZmFrZQ==','A'.repeat(2796205),null])
    await assert.rejects(replace(invalid),{status:400});
  await managePortfolio(store,{action:'save',revision:'1',data});
  const headers={};
  const res={setHeader(k,v){headers[k]=v;},end(body){this.body=body;}};
  await publicPortfolio({method:'GET'},res,'cv',createDemoStore(folder),true);
  assert.equal(res.statusCode,200);
  assert.deepEqual(res.body,bytes);
  assert.equal(headers['Content-Type'],'application/pdf');
  assert.match(headers['Content-Disposition'],/^inline/);
  assert.equal(headers['Cache-Control'],'no-store');
});
