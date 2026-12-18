import { createHash } from 'node:crypto'
const proof = createHash('sha256').update('owner-csrf:'+'a'.repeat(64)).digest('hex')
import test from 'node:test'
import assert from 'node:assert/strict'
import { admin } from '../server/auth/admin.mjs'
import { manageApps } from '../server/apps.mjs'
import { api } from '../server/database.mjs'
import { createCatalog, fromPublished, launcherIds } from '../desktop/catalog.ts'

const discord = {id:'discord',name:'Discord',icon:'links',color:'lav',sort_order:90,
  pinned:true,visible:true,mode:'external',destination:'https://discord.gg/example'}
const fallback=createCatalog('https://example.org/resume')

test('public reader selects only published fields, new pins reach the drawer and dock',async t=>{
  process.env.PROJECTS_READ_DATABASE_URL='https://read.neon.tech'
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://read.neon.tech/sql')
    const {query}=JSON.parse(options.body)
    assert.match(query,/WHERE visible/)
    assert.doesNotMatch(query,/revision|SELECT \*/)
    return {ok:true,json:async()=>({rows:[discord,{...discord,id:'hidden',visible:false}]})}
  })
  const rows=await api('/api/apps',{})
  assert.deepEqual(rows,[discord])
  const apps=fromPublished(rows,fallback)
  assert.equal(apps.discord.url,discord.destination)
  assert.deepEqual(launcherIds(apps).favorites,['discord'])
  assert.ok(launcherIds(apps).drawer.includes('discord'))
  assert.equal(apps.pay,undefined)
  assert.equal(apps.apps,fallback.apps)
})

test('management requires active session, valid origin and JSON',async t=>{
  process.env.PROJECTS_DATABASE_URL='https://admin.neon.tech'
  let authenticated=false
  t.mock.method(globalThis,'fetch',async(_,options)=>{
    const {query}=JSON.parse(options.body)
    if(query.includes('owner_sessions')) return {ok:true,json:async()=>({rows:authenticated?[{}]:[]})}
    assert.match(query,/^SELECT .*revision.* FROM public.desktop_apps/)
    return {ok:true,json:async()=>({rows:[]})}
  })
  async function request(method,headers={}) {
    const res={setHeader(){},end(){}}
    await admin({method,body:discord,headers:{origin:'https://vishant.me','content-type':'application/json',
      'x-csrf-token':proof,cookie:'owner_v3='+'a'.repeat(64),...headers}},res,'apps')
    return res.statusCode
  }
  for (const method of ['GET','POST','DELETE','PATCH']) assert.equal(await request(method),401)
  authenticated=true
  assert.equal(await request('GET'),200)
  assert.equal(await request('POST',{origin:'https://example.org'}),403)
  assert.equal(await request('DELETE',{'content-type':'text/plain'}),415)
})

test('create, partial edit and delete use bound fields and optimistic revisions',async()=>{
  let current
  async function sql(query,params){
    assert.ok(!query.includes('discord'))
    if(query.startsWith('INSERT')) {
      if(current) return []
      assert.deepEqual(params,[discord.id,discord.name,discord.icon,discord.color,90,true,true,'external',discord.destination,null])
      current={...discord,revision:'1'}
      return [current]
    }
    assert.match(query,/WHERE id=\$1 AND revision=\$/)
    if(!current || params.at(-1)!==current.revision) return []
    if(query.startsWith('UPDATE')) current={...current,visible:params[5],revision:'2'}
    if(query.startsWith('DELETE')) {current=null;return [{id:'discord'}]}
    return [current]
  }
  assert.equal((await manageApps(sql,'POST',discord)).revision,'1')
  await assert.rejects(manageApps(sql,'POST',discord),{status:409})
  assert.equal((await manageApps(sql,'PATCH',{id:'discord',revision:'1',visible:false})).visible,false)
  await assert.rejects(manageApps(sql,'PATCH',{id:'discord',revision:'1',pinned:false}),{status:409})
  await assert.rejects(manageApps(sql,'DELETE',{id:'discord',revision:'1'}),{status:409})
  await manageApps(sql,'DELETE',{id:'discord',revision:'2'})
  assert.equal(current,null)
})

test('unsupported destinations, injected artwork and protected controls are rejected',async()=>{
  const sql=()=>assert.fail('Unexpected query')
  for(const patch of [{destination:'javascript:alert(1)'},{destination:'https://user@example.org'},
    {mode:'page',destination:'/private'},{icon:'<svg>'},{id:'apps'},{id:'settings'},{visible:1},{order:3}]){
    await assert.rejects(manageApps(sql,'POST',{...discord,...patch}),{status:400})
    if(!('order' in patch)) assert.equal(fromPublished([{...discord,...patch}],fallback).discord,undefined)
  }
  await assert.rejects(manageApps(sql,'DELETE',{id:'projects',revision:'1'}),{status:400})
})

test('custom icons reject non-WebP, malformed and oversized payloads before writing', async () => {
  for (const icon_image of ['data:image/svg+xml;base64,AAAA','data:image/webp;base64,AAAA','data:image/webp;base64,'+'A'.repeat(44000)]) {
    await assert.rejects(manageApps(() => assert.fail('unexpected write'),'POST',{...discord,icon_image}),{status:400})
  }
})
