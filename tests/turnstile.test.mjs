import test from 'node:test';
import assert from 'node:assert/strict';
import { publicPortfolio } from '../server/portfolio.mjs';

function setup(t) {
  for (const [name,value] of Object.entries({TURNSTILE_SECRET_KEY:'private-test',TURNSTILE_SITE_KEY:'public-test'})) {
    const original = process.env[name];
    t.after(() => {
      if (original === undefined) delete process.env[name];
      else process.env[name] = original;
    });
    process.env[name] = value;
  }
  const submitted = [];
  const store = {
    load: () => ({data:null,letters:[]}),
    submit(key,text,privateNote) { submitted.push({text,privateNote}); return true; }
  };
  async function request(token, host='vishant.me', action='letter', local=false) {
    const headers = {
      host,origin:(local ? 'http://' : 'https://') + host,
      'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.5'
    };
    const body = {text:'Private guestbook entry',private:true,'cf-turnstile-response':token};
    const res = {setHeader(){},end(json){this.payload=JSON.parse(json);}};
    await publicPortfolio({headers,body,method:'POST'},res,action,store,local);
    return res;
  }
  return {request,submitted};
}

test('guestbook only returns a public key on trusted hosts and fails closed without configuration', async t => {
  const {request,submitted} = setup(t);
  const verify = t.mock.method(globalThis,'fetch',async () => { throw Error('Unexpected call'); });
  assert.deepEqual((await request(null,'vishant.me','portfolio')).payload,
    {data:null,letters:[],siteKey:'public-test'});
  assert.equal((await request(null,'127.0.0.1:42763','portfolio',true)).payload.siteKey,false);
  assert.equal((await request('token','untrusted.example')).statusCode,503);
  for (const token of ['',null,undefined,123,'a'.repeat(2049)]) {
    assert.equal((await request(token)).statusCode,403);
  }
  delete process.env.TURNSTILE_SECRET_KEY;
  assert.equal((await request(null,'vishant.me','portfolio')).payload.siteKey,null);
  assert.equal((await request('token')).statusCode,503);
  assert.equal(verify.mock.calls.length,0);
  assert.equal(submitted.length,0);
});

test('private notes require Siteverify success with exact hostname and guestbook action', async t => {
  const {request,submitted} = setup(t);
  const valid = {success:true,action:'guestbook',hostname:'vishant.me'};
  let result;
  const verify = t.mock.method(globalThis,'fetch',async () => result);
  for (const invalid of [{success:false},{action:'contact'},{hostname:'www.vishant.me'},{success:'true'}]) {
    result = Response.json({...valid,...invalid});
    assert.equal((await request('token')).statusCode,403);
  }
  result = Response.json(valid,{status:500});
  assert.equal((await request('token')).statusCode,503);
  result = new Response('bad gateway');
  assert.equal((await request('token')).statusCode,503);
  assert.equal(submitted.length,0);
  result = Response.json(valid);
  assert.equal((await request('token')).statusCode,200);
  const [url,options] = verify.mock.calls.at(-1).arguments;
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(options.method,'POST');
  assert.deepEqual(Object.fromEntries(options.body),{secret:'private-test',response:'token'});
  assert.deepEqual(submitted,[{text:'Private guestbook entry',privateNote:true}]);
});
