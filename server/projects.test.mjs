import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from './database.mjs';
import { admin } from '../password verification/admin.mjs';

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
    const rows = query.includes('project_admin_sessions') ? (active ? [{}] : [])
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
    await admin({method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:{id}},res,'project');
    assert.match(res['Cache-Control'],/no-store/);
    return res;
  }
  const cookie = 'projects_session_v2=' + 'a'.repeat(72);
  assert.equal((await read(1)).statusCode,401);
  assert.equal((await read(1,cookie)).statusCode,401);
  active = true;
  assert.equal((await read(1,cookie,'https://example.org')).statusCode,403);
  assert.equal((await read(-1,cookie)).statusCode,400);
  assert.equal((await read(2,cookie)).statusCode,404);
  assert.deepEqual((await read(1,cookie)).body,row);
});
