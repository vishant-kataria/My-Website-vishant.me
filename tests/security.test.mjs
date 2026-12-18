import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import cleanup from '../api/project-cleanup.mjs';

test('cleanup fails closed and only removes expired login records', async t => {
  let calls = 0;
  process.env.PROJECTS_DATABASE_URL = 'https://example.neon.tech';
  t.mock.method(globalThis, 'fetch', async (_,options) => {
    calls++;
    const {query} = JSON.parse(options.body);
    assert.match(query,/project_admin_attempts WHERE window_end <= now\(\)/);
    assert.match(query,/project_admin_sessions WHERE expires_at <= now\(\)/);
    return {ok:true,json:async()=>({rows:[]})};
  });
  async function check(method, authorization) {
    const res = {setHeader(){},status(code){this.code=code;return this;},end(){}};
    await cleanup({method,headers:{authorization}},res);
    return res.code;
  }
  delete process.env.CRON_SECRET;
  assert.equal(await check('GET','Bearer undefined'),403);
  process.env.CRON_SECRET='fixture';
  assert.equal(await check('GET'),403);
  assert.equal(await check('GET','Bearer wrong'),403);
  assert.equal(await check('POST','Bearer fixture'),403);
  assert.equal(await check('GET','Bearer fixture'),204);
  assert.equal(calls,1);
});

test('chart source is pinned with integrity and allowed by the site policy', () => {
  const script = readFileSync('learnings/java/script.js','utf8');
  const url = script.match(/script\.src = "([^"]+)"/)[1];
  assert.match(url,/chart\.js@\d+\.\d+\.\d+\/dist\/chart\.umd\.min\.js$/);
  assert.match(script,/integrity = "sha384-[a-zA-Z0-9+/]{64}"/);
  const headers = JSON.parse(readFileSync('vercel.json','utf8')).headers.flatMap(rule=>rule.headers);
  const policies = headers.filter(h=>h.key==='Content-Security-Policy').map(h=>h.value);
  assert.ok(policies.some(p=>p.includes(url)));
  assert.ok(policies.every(p=>p.includes("frame-ancestors 'none'")));
});
