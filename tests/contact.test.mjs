import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/website.mjs';

const form = { FirstName: "O'Neil", lastName: 'Test', message: 'नमस्ते 🌍' };
async function send(body, ip, type = 'application/json') {
  const res = {
    setHeader(k,v) { this[k] = v; },
    writeHead(code, headers) { this.code = code; Object.assign(this, headers); },
    end(text) { this.text = text; }
  };
  await handler({method:'POST', query:{action:'contact'}, body, headers:{
    host:'vishant.me', origin:'https://vishant.me', 'content-type':type, 'x-vercel-forwarded-for':ip
  }}, res);
  return res;
}

test('contact validates input before writing', async t => {
  const mock = t.mock.method(globalThis, 'fetch', () => { throw Error(); });
  for (const fields of [{message:' '}, {message:'x'.repeat(2001)}, {FirstName:42},
    {lastName:''}, {'Phone Number':'123'}, {pets:['test']}, {message:'a\0b'}]) {
    assert.equal((await send({...form,...fields}, '192.0.2.1')).code,400);
  }
  assert.equal((await send({message:'x'.repeat(33000)}, '192.0.2.1')).code,413);
  assert.equal(mock.mock.callCount(),0);
});

test('JSON and native retries share one private insert and respect the rate limit', async t => {
  process.env.CONTACT_DATABASE_URL = 'https://contact.neon.tech';
  const mock = t.mock.method(globalThis, 'fetch', async () => ({ok:true,json:async()=>({rows:[]})}));
  const ip = '192.0.2.2';
  const [json, native] = await Promise.all([send(form, ip),
    send(new URLSearchParams(form).toString(), ip, 'application/x-www-form-urlencoded')]);
  assert.equal(json.code,200);
  assert.equal(native.code,303);
  assert.equal(native.Location,'/learnings/html/sent.html');
  assert.equal(mock.mock.callCount(),1);
  const options = mock.mock.calls[0].arguments[1];
  assert.equal(options.headers['Neon-Connection-String'],process.env.CONTACT_DATABASE_URL);
  assert.deepEqual(JSON.parse(options.body).params,[form.FirstName,form.lastName,null,form.message]);
  for (let i=1; i<5; i++) assert.equal((await send({...form,message:String(i)},ip)).code,200);
  assert.equal((await send({...form,message:'extra'},ip)).code,429);
  assert.equal(mock.mock.callCount(),5);
});

test('a failed insert can be retried without leaking database errors', async t => {
  const ip = '192.0.2.3';
  delete process.env.CONTACT_DATABASE_URL;
  assert.equal((await send(form,ip)).code,503);
  process.env.CONTACT_DATABASE_URL = 'https://contact.neon.tech';
  let offline = true;
  t.mock.method(globalThis, 'fetch', async () => {
    if (offline) throw Error('internal detail');
    return {ok:true,json:async()=>({rows:[]})};
  });
  const response = await send(form,ip);
  assert.equal(response.code,503);
  assert.doesNotMatch(response.text,/internal detail/);
  offline = false;
  assert.equal((await send(form,ip)).code,200);
});
