import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createVerifier } from '../password verification/verifier.mjs'
import { createEnrollment } from '../password verification/mfa.mjs'
import { admin } from '../password verification/admin.mjs'

test('owner MFA, replay protection, expiry, CSRF and revocation apply to both APIs', async t => {
  const password = randomUUID()
  const {config,codes} = createEnrollment()
  const credentials = {password,code:codes[0]}
  process.env.PROJECTS_ADMIN_SCRYPT = await createVerifier(password)
  process.env.PROJECTS_DATABASE_URL = 'https://fixture.neon.tech'
  let digest, cookie = '', blocked = false, proof = ''
  const consumed = new Set()
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    const {query,params} = JSON.parse(options.body)
    let rows = []
    if(query.includes('owner_reserve')) rows=[{allowed:!blocked}]
    else if(query.includes('owner_accept')){
      const accepted = !consumed.has(params[1])
      consumed.add(params[1])
      if(accepted) digest=params[3]
      rows=[{accepted}]
    } else if(query.includes('DELETE FROM public.owner_sessions')){
      assert.equal(params[0],digest)
      assert.equal(params[1],true)
      digest=undefined
    } else if(query.includes('UPDATE public.owner_sessions')){
      assert.match(query,/idle_until>now\(\)/)
      assert.match(query,/issued>now\(\)-interval '2 hours'/)
      if(digest===params[0]) rows=[{remaining:120}]
    } else if(query.includes('FROM public.projects')) rows=[{id:1}]
    return {ok:true,json:async()=>({rows})}
  })
  async function call(action,method='GET',body={},extra={}){
    const headers={origin:'https://vishant.me','content-type':'application/json',
      'x-vercel-forwarded-for':'192.0.2.1',cookie,'x-csrf-token':proof,...extra}
    const res={setHeader(k,v){this[k]=v},end(v){this.body=JSON.parse(v)}}
    await admin({method,body,headers},res,action)
    assert.equal(res['Cache-Control'],'private, no-store')
    return res
  }
  async function access(expected){
    assert.equal((await call('apps')).statusCode,expected)
    assert.equal((await call('project','POST',{id:1})).statusCode,expected)
  }
  delete process.env.PROJECTS_ADMIN_MFA
  await access(401)
  assert.equal((await call('auth','POST',credentials)).statusCode,503)
  process.env.PROJECTS_ADMIN_MFA=config
  assert.equal((await call('auth','POST',credentials,{origin:'https://example.org'})).statusCode,403)
  assert.equal((await call('auth','POST',{password})).statusCode,400)
  assert.equal((await call('auth','POST',{...credentials,password:'incorrect'})).statusCode,401)
  blocked=true
  assert.equal((await call('auth','POST',credentials)).statusCode,429)
  blocked=false
  const login=await call('auth','POST',credentials)
  assert.equal(login.body.expiresIn,900)
  assert.match(login['Set-Cookie'],/Path=\/projects; HttpOnly; SameSite=Strict; Max-Age=7200; Secure$/)
  cookie=login['Set-Cookie'].split(';')[0]
  assert.equal((await call('auth','DELETE')).statusCode,403)
  proof=login.body.csrf
  assert.match(proof,/^[a-f0-9]{64}$/)
  assert.equal(cookie.includes(digest),false)
  assert.equal((await call('auth','POST',credentials)).statusCode,401)
  await access(200)
  assert.equal((await call('auth')).body.expiresIn,120)
  assert.equal((await call('apps','POST',{})).statusCode,400)
  assert.equal((await call('apps','GET',{},{'sec-fetch-site':'cross-site'})).statusCode,403)
  const previous=digest
  digest=undefined
  await access(401)
  digest=previous
  assert.match((await call('auth','DELETE',{all:true}))['Set-Cookie'],/Max-Age=0/)
  await access(401)
})
