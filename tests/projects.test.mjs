import {createEnrollment} from '../server/auth/mfa.mjs'
import {createVerifier} from '../server/auth/verifier.mjs'
import { createHash } from 'node:crypto'
const proof = createHash('sha256').update('owner-csrf:'+'a'.repeat(64)).digest('hex')
import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../server/database.mjs';
import { admin } from '../server/auth/admin.mjs';
import { projectLink } from '../projects/links.mjs';
import { ownerPreview, preparePreview, removePreview } from '../server/project-assets.mjs';
import sharp from 'sharp';

const metadata = {status:'active',featured:false,github_url:'',description:'',tags:[]};

test('local and public destinations are distinct and do not accept credentials', () => {
  assert.equal(projectLink('http://localhost:3000',true),'http://localhost:3000/');
  assert.equal(projectLink('https://[::1]/',true),'https://[::1]/');
  assert.equal(projectLink('https://example.org',true),null);
  assert.equal(projectLink('https://127.0.0.1'),null);
  assert.equal(projectLink('https://name:pass@localhost',true),null);
  assert.equal(projectLink('http://example.org'),null);
});

test('expired sessions, invalid links and stale changes cannot modify projects', async t => {
  process.env.PROJECTS_DATABASE_URL = 'https://test.neon.tech';
  const revision = 'b'.repeat(32);
  const row = {id:1,type:'deployed',name:'Demo',deployedUrl:'https://example.org',revision};
  let active = false;
  const writes = [];
  const fixture = createEnrollment()
  process.env.PROJECTS_ADMIN_MFA = fixture.config
  process.env.PROJECTS_ADMIN_SCRYPT = await createVerifier('fixture')

  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const {query,params} = JSON.parse(options.body);
    let rows;
    if(query.includes('owner_reserve')) rows=[{allowed:true}]
    else if(query.includes('owner_accept')) rows=[{accepted:true}]
    else if (query.includes('owner_sessions')) {
      assert.match(query,/idle_until>now\(\)/);
      rows = active ? [{}] : [];
    } else {
      assert.match(query,/WHERE id=\$\d+ AND md5\(jsonb_build_array/);
      if(!query.startsWith('SELECT'))writes.push(query.split(' ')[0]);
      rows = params.at(-1) === revision ? [{id:1}] : [];
    }
    return {ok:true,json:async()=>({rows})};
  });
  async function write(method, body) {
    const res = {setHeader(){},end(){}};
    const headers = {origin:'https://vishant.me','content-type':'application/json',
      'x-csrf-token':proof,cookie:'owner_v3='+'a'.repeat(64)};
    headers['x-vercel-forwarded-for']='192.0.2.2'
    const reauth=method==='DELETE'?{password:'fixture',code:fixture.codes.pop()}:undefined
    await admin({method,headers,body:{...body,reauth}},res,'projects');
    return res.statusCode;
  }
  assert.equal(await write('PATCH',row),401);
  active = true;
  assert.equal(await write('PATCH',{...row,deployedUrl:''}),400);
  assert.equal(await write('POST',{type:'local',name:'Demo',localUrl:'https://example.org'}),400);
  assert.equal(await write('DELETE',{id:1}),409);
  for(const extra of [{status:'bogus'},{status:'hidden',featured:true},{tags:['']},{tags:[2]},
    {tags:Array(13).fill('test')},{description:'x'.repeat(1001)},{github_url:'https://github.com.example.org/test/demo'},
    {status:'development',deployedUrl:'javascript:alert(1)'}]){
    assert.equal(await write('PATCH',{...row,...extra}),400);
  }
  assert.deepEqual(writes,[]);
  for (const method of ['PATCH','DELETE']) {
    assert.equal(await write(method,{...row,revision:'c'.repeat(32)}),409);
    assert.equal(await write(method,row),200);
  }
  assert.deepEqual(writes,['UPDATE','DELETE','DELETE']);
  for(const status of ['archived','hidden','development']){
    assert.equal(await write('PATCH',{...row,status,deployedUrl:'',github_url:'https://github.com/test/demo',tags:['TS']}),200);
  }
});

test('project uploads are immutable and hidden screenshots use a distinct private object', async t=>{
  const image=await sharp({create:{width:32,height:32,channels:3,background:'green'}}).webp().toBuffer()
  const shot='data:image/webp;base64,'+image.toString('base64')
  const files=new Map()
  t.mock.method(globalThis,'fetch',async(url,{method,body})=>{
    const path=new URL(url).pathname
    if(method==='PUT'){
      assert.deepEqual(body,image)
      assert.ok(!files.has(path))
      files.set(path,body)
      return new Response(null,{status:201})
    }
    if(method==='DELETE'){
      files.delete(path)
      return new Response(null,{status:204})
    }
    return new Response(files.get(path),{headers:{'Content-Type':'image/webp'}})
  })
  const old=process.env.ASSET_SERVICE_KEY
  process.env.ASSET_SERVICE_KEY='a'.repeat(64)
  t.after(()=>{if(old===undefined)delete process.env.ASSET_SERVICE_KEY;else process.env.ASSET_SERVICE_KEY=old})
  const ref=await preparePreview(null,shot,true)
  assert.match(ref,/^azure-private:/)
  assert.match([...files.keys()][0],/^\/v1\/project-private\//)
  assert.equal(await ownerPreview(ref),shot)
  const published=await preparePreview(ref,undefined,false)
  assert.match(published,/^azure:/)
  assert.match([...files.keys()][1],/^\/v1\/project\//)
  assert.equal(await ownerPreview(published),published)
  assert.equal(await preparePreview(published,undefined,false),null)
  assert.equal(await preparePreview(published,'',false),'')
  const replacement=await preparePreview(published,shot,false)
  assert.notEqual(replacement,published)
  const hidden=await preparePreview(replacement,null,true)
  assert.equal(await ownerPreview(hidden),shot)
  for(const value of [ref,published,replacement,hidden])await removePreview(value)
  assert.equal(files.size,0)
  await assert.rejects(preparePreview(null,published,false),{status:400})
})

test('project details require a valid admin session', async t => {
  process.env.PROJECTS_DATABASE_URL = 'https://test.neon.tech';
  process.env.PROJECTS_READ_DATABASE_URL = 'https://reader.neon.tech';
  const row = { ...metadata,id:1, name:'Example', type:'local', deployed_url:'https://example.org/',
    project_path:'private', start_cmd:'private', drive_link:'private', local_url:'private' };
  let active = false;
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const {query, params} = JSON.parse(options.body);
    assert.equal(options.headers['Neon-Connection-String'], query.startsWith('SELECT id, name, type, deployed_url')
      ? process.env.PROJECTS_READ_DATABASE_URL : process.env.PROJECTS_DATABASE_URL);
    const rows = query.includes('owner_sessions') ? (active ? [{}] : [])
      : params[0] === 2 ? [] : [row];
    return {ok:true, json:async () => ({rows})};
  });
  for (const route of ['/api/project','/api/projects']) {
    assert.deepEqual(await api(route,{id:1}),[{...metadata,id:1,name:'Example',type:'local',deployed_url:null}]);
  }
  row.type = 'deployed';
  assert.equal((await api('/api/projects'))[0].deployed_url,row.deployed_url);
  for (const link of ['javascript:void(0)','https://user:pass@example.org','invalid']) {
    row.deployed_url = link;
    assert.equal((await api('/api/project',{id:1}))[0].deployed_url,null);
  }
  assert.deepEqual(await api('/api/project',{id:2}),[]);
  async function read(id, cookie='', origin='https://vishant.me') {
    const res = {setHeader(k,v){this[k]=v;},end(body){this.body=JSON.parse(body);}};
    await admin({method:'POST',headers:{origin,cookie,'x-csrf-token':proof,'content-type':'application/json'},body:{id}},res,'project');
    assert.match(res['Cache-Control'],/no-store/);
    return res;
  }
  const cookie = 'owner_v3=' + 'a'.repeat(64);
  assert.equal((await read(1)).statusCode,401);
  assert.equal((await read(1,cookie)).statusCode,401);
  active = true;
  assert.equal((await read(1,cookie,'https://example.org')).statusCode,403);
  assert.equal((await read(-1,cookie)).statusCode,400);
  assert.equal((await read(2,cookie)).statusCode,404);
  assert.deepEqual((await read(1,cookie)).body,row);
});

test('project previews return only one image and keep bytes out of listings', async t=>{
  process.env.PROJECTS_READ_DATABASE_URL='https://reader.neon.tech'
  t.mock.method(globalThis,'fetch',async(_,options)=>{
    const {query,params}=JSON.parse(options.body)
    if(query.startsWith('SELECT screenshot')){
      assert.deepEqual(params,[9])
      return {ok:true,json:async()=>({rows:[{screenshot:'image',project_path:'private'}]})}
    }
    return {ok:true,json:async()=>({rows:[{...metadata,id:9,type:'local',name:'Test',preview:'custom',screenshot:'image'}]})}
  })
  assert.deepEqual(await api('/api/projects',{}),[{...metadata,id:9,type:'local',name:'Test',preview:'custom',deployed_url:null}])
  assert.deepEqual(await api('/api/preview',{id:9}),{screenshot:'image'})
  await assert.rejects(api('/api/preview',{id:-1}))
})

test('hidden records and previews are owner-only, archived entries never launch a discarded site',async t=>{
  process.env.PROJECTS_READ_DATABASE_URL='https://reader.neon.tech'
  process.env.PROJECTS_DATABASE_URL='https://admin.neon.tech'
  const archived={...metadata,id:1,name:'Old',type:'deployed',status:'archived',github_url:'https://github.com/test/old',deployed_url:'https://old.example.org/'}
  const hidden={...metadata,id:2,name:'Hidden',type:'deployed',status:'hidden'}
  t.mock.method(globalThis,'fetch',async(_,options)=>{
    const {query,params}=JSON.parse(options.body)
    if(query.includes('owner_sessions'))return {ok:true,json:async()=>({rows:[{}]})}
    if(options.headers['Neon-Connection-String']===process.env.PROJECTS_DATABASE_URL){
      assert.doesNotMatch(query,/local_url|start_cmd|screenshot|drive_link|SELECT \*/)
      return {ok:true,json:async()=>({rows:[hidden]})}
    }
    assert.match(query,/status <> 'hidden'/)
    return {ok:true,json:async()=>({rows:params[0]===2?[]:[archived]})}
  })
  assert.deepEqual(await api('/api/projects',{}),[{...archived,deployed_url:null}])
  assert.deepEqual(await api('/api/project',{id:2}),[])
  assert.deepEqual(await api('/api/preview',{id:2}),{screenshot:null})
  const res={setHeader(){},end(data){this.result=JSON.parse(data)}}
  const headers={}
  await admin({method:'GET',headers},res,'projects')
  assert.equal(res.statusCode,401)
  headers.cookie='owner_v3='+'a'.repeat(64)
  await admin({method:'GET',headers},res,'projects')
  assert.deepEqual(res.result,[hidden])
})
