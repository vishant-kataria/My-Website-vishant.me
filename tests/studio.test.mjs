import test from 'node:test'
import assert from 'node:assert/strict'
import {manageStudio,nextStudio} from '../server/studio.mjs'
import {api} from '../server/database.mjs'

const settings={wall:'island',fit:'cover',x:50,y:50,position:'bottom',size:64,gap:24,
  labels:false,zoom:true,dim:false,floating:false}
const current={settings,revision:'1',wallpapers:[{id:'private',visible:false},{id:'sky',visible:true}]}
test('private and removed wallpapers cannot be defaults',()=>{
  for(const wall of ['private','missing'])assert.throws(()=>nextStudio(current,{settings:{...settings,wall}}),{status:400})
  assert.throws(()=>nextStudio(current,{settings:{...settings,wall:'sky'},remove:'sky'}),{status:400})
  assert.equal(nextStudio(current,{settings,remove:'sky'}).wallpapers.length,1)
})
test('invalid images and dock dimensions fail closed',()=>{
  for(const patch of [{gap:99},{position:'invalid'},{size:0},{zoom:1},{x:-1},{y:101}]){
    assert.throws(()=>nextStudio(current,{settings:{...settings,...patch}}),{status:400})
  }
  for(const image of ['data:image/svg+xml;base64,abcd','data:image/webp;base64,abcd']){
    assert.throws(()=>nextStudio(current,{settings,upload:{id:'test',name:'test',image,visible:true}}),{status:400})
  }
})
test('concurrent updates use a revision check during the write',async()=>{
  const sql=async(query,args)=>{
    if(query.startsWith('SELECT'))return [current]
    assert.match(query,/WHERE revision=\$3/)
    assert.equal(args[2],'1')
    return []
  }
  await assert.rejects(manageStudio(sql,'PATCH',{revision:'1',settings}),{status:409})
  await assert.rejects(manageStudio(sql,'PATCH',{revision:'0',settings}),{status:409})
})
test('public settings use restricted connection and filtered view',async t=>{
  process.env.PROJECTS_READ_DATABASE_URL='https://reader.neon.tech'
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://reader.neon.tech/sql')
    assert.match(JSON.parse(options.body).query,/FROM public.published_studio/)
    return {ok:true,json:async()=>({rows:[{settings,wallpapers:[]}]})}
  })
  assert.deepEqual(await api('/api/studio',{}),{settings,wallpapers:[]})
})
