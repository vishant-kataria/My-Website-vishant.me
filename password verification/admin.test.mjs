import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVerifier, verifyPassword } from './verifier.mjs';
import { admin } from './admin.mjs';

test('salted verifiers, invalid credentials and session lifecycle', async t => {
  const password = 'test-only-🔑-credential';
  const verifier = await createVerifier(password);
  assert.notEqual(verifier, await createVerifier(password));
  assert.equal(await verifyPassword(password, 'a'.repeat(64)), null);
  assert.equal(await verifyPassword(password, verifier + 'bad'), null);
  process.env.PROJECTS_DATABASE_URL = 'https://example.neon.tech';
  let session;
  let limited = false;
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const { query, params } = JSON.parse(options.body);
    let rows = [];
    if (query.includes('project_admin_login')) {
      if (params[1] && !limited) session = params[2];
      rows = [{ status: limited ? 429 : params[1] ? 200 : 401 }];
    } else if (params[0] === session) {
      if (query.startsWith('DELETE')) session = undefined;
      else rows = [{}];
    }
    return { ok: true, json: async () => ({ rows }) };
  });
  async function request(method, body, cookie, origin = 'https://vishant.me', action = 'auth') {
    const res = { setHeader(k,v) { this[k] = v; }, end(data) { this.data = JSON.parse(data); } };
    await admin({ method, body, headers: { origin, cookie, 'content-type':'application/json',
      'x-vercel-forwarded-for':'192.0.2.2' } }, res, action);
    return res;
  }
  delete process.env.PROJECTS_ADMIN_SCRYPT;
  assert.equal((await request('POST',{password})).statusCode,503);
  process.env.PROJECTS_ADMIN_SCRYPT = verifier;
  assert.equal((await request('POST',{password},'', 'https://example.org')).statusCode,403);
  assert.equal((await request('POST',{})).statusCode,400);
  assert.equal((await request('POST',{password:'wrong'})).statusCode,401);
  assert.equal((await request('PATCH',{},'',undefined,'projects')).statusCode,401);
  limited = true;
  assert.equal((await request('POST',{password})).statusCode,429);
  limited = false;
  const login = await request('POST',{password});
  assert.equal(login.statusCode,200);
  assert.match(login['Set-Cookie'], /HttpOnly; SameSite=Strict; Max-Age=300; Secure/);
  const cookie = login['Set-Cookie'].split(';')[0];
  assert.equal((await request('GET',{},cookie)).data.authenticated,true);
  await request('DELETE',{},cookie);
  assert.equal((await request('GET',{},cookie)).data.authenticated,false);
});
