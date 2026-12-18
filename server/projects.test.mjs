import {createEnrollment} from '../password verification/mfa.mjs'
import {createVerifier} from '../password verification/verifier.mjs'
import { createHash } from 'node:crypto'
const proof = createHash('sha256').update('owner-csrf:'+'a'.repeat(64)).digest('hex')
import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from './database.mjs';
import { admin } from '../password verification/admin.mjs';
import { projectLink } from '../projects/links.mjs';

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
      assert.match(query,/WHERE id=\$\d AND md5\(jsonb_build_array/);
      writes.push(query.split(' ')[0]);
      rows = params.at(-1) === revision ? [{id:1}] : [];
    }
    return {ok:true,json:async()=>({rows})};
  });
  async function write(method, body) {
    const res = {setHeader(){},end(){}};
    const headers = {origin:'https://vishant.me','content-type':'application/json',
      'x-csrf-token':proof,cookie:'owner_v3='+'a'.repeat(64)};
    headers['x-vercel-forwarded-for']='192.0.2.2'
    const reauth={password:'fixture',code:fixture.codes.pop()}
    await admin({method,headers,body:{...body,reauth}},res,'projects');
    return res.statusCode;
  }
  assert.equal(await write('PATCH',row),401);
  active = true;
  assert.equal(await write('PATCH',{...row,deployedUrl:''}),400);
  assert.equal(await write('POST',{type:'local',name:'Demo',localUrl:'https://example.org'}),400);
  assert.equal(await write('DELETE',{id:1}),409);
  assert.deepEqual(writes,[]);
  for (const method of ['PATCH','DELETE']) {
    assert.equal(await write(method,{...row,revision:'c'.repeat(32)}),409);
    assert.equal(await write(method,row),200);
  }
  assert.deepEqual(writes,['UPDATE','UPDATE','DELETE','DELETE']);
});

test('project details require a valid admin session', async t => {
  process.env.PROJECTS_DATABASE_URL = 'https://test.neon.tech';
  process.env.PROJECTS_READ_DATABASE_URL = 'https://reader.neon.tech';
  const row = { id:1, name:'Example', type:'local', deployed_url:'https://example.org/',
    project_path:'private', start_cmd:'private', drive_link:'private', local_url:'private' };
  let active = false;
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const {query, params} = JSON.parse(options.body);
    assert.equal(options.headers['Neon-Connection-String'], query.startsWith('SELECT id, name, type, deployed_url FROM')
      ? process.env.PROJECTS_READ_DATABASE_URL : process.env.PROJECTS_DATABASE_URL);
    const rows = query.includes('owner_sessions') ? (active ? [{}] : [])
      : params[0] === 2 ? [] : [row];
    return {ok:true, json:async () => ({rows})};
  });
  for (const route of ['/api/project','/api/projects']) {
    assert.deepEqual(await api(route,{id:1}),[{id:1,name:'Example',type:'local',deployed_url:null}]);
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
