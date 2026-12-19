import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'
import {assetStore,cacheImage} from '../server/asset-store.mjs'
import {imageServer} from '../infra/assets/service.mjs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {variants,publishAssets,removeAssets} from '../server/wallpaper-assets.mjs'
import {nextStudio} from '../server/studio.mjs'

test('three optimized wallpaper sizes',async()=>{
  const bytes=await readFile('desktop/wallpapers/meadow.webp')
  const files=await variants(bytes)
  for(const [size,body] of files){
    const {width}=await sharp(body).metadata()
    assert.equal(width,{thumb:320,mobile:960,desktop:1536}[size])
    assert.ok(body.length<=bytes.length)
  }
})

test('private Azure service authenticates, isolates images and prevents overwrite',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'image-test-'))
  const token=randomBytes(32).toString('hex')
  const server=imageServer(folder,token).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{server.close();await rm(folder,{recursive:true,force:true})})
  const url='http://127.0.0.1:'+server.address().port
  const request=(path,init)=>fetch(url+new URL(path).pathname,init)
  const store=kind=>assetStore(kind,token,request)
  const id=randomUUID()
  const bytes=await readFile('desktop/wallpapers/meadow.webp')
  assert.equal((await fetch(url+'/v1/photo/'+id+'.webp')).status,403)
  await assert.rejects(store('photo').put(id,Buffer.from('bad')))
  await store('photo').put(id,bytes)
  const publicPath=url+'/projects/'+id+'.webp'
  await store('project-private').put(id,bytes)
  assert.equal((await fetch(publicPath)).status,404)
  assert.equal((await fetch(publicPath,{method:'PUT',body:bytes})).status,403)
  await store('project').put(id,bytes)
  const preview=await fetch(publicPath)
  assert.match(preview.headers.get('cache-control'),/public, max-age=86400, immutable/)
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()),bytes)
  await store('project').remove(id)
  assert.equal((await fetch(publicPath)).status,404)
  await store('project-private').remove(id)
  await assert.rejects(store('photo').put(id,bytes))
  await publishAssets(id,bytes,store)
  assert.deepEqual(await store('photo').get(id),bytes)
  assert.ok((await store('thumb').get(id)).length<bytes.length)
  await removeAssets(id,store)
  assert.equal(await store('mobile').get(id),undefined)
  await store('photo').remove(id)
  assert.equal(await store('photo').get(id),undefined)
})

test('only public image responses are cacheable',()=>{
  for(const owner of [true,false]){
    const headers={}
    cacheImage({setHeader:(k,v)=>headers[k]=v},owner)
    assert.equal(headers['Cache-Control'],owner?'private, no-store':'public, max-age=300, must-revalidate')
    assert.equal(Boolean(headers['Vercel-CDN-Cache-Control']),!owner)
  }
})

test('a hidden wallpaper keeps its private storage pointer, ignoring client input',()=>{
  const settings={wall:'meadow',fit:'cover',position:'bottom',x:50,y:50,size:60,gap:12,
    labels:true,zoom:true,dim:false,floating:false}
  const item={id:'sky',image:'/projects/api/wallpaper?id=sky',name:'Sky',visible:true,asset:'original'}
  const {wallpapers}=nextStudio({wallpapers:[item]},{settings,upload:{...item,visible:false,asset:'other'}})
  assert.equal(wallpapers[0].asset,'original')
  assert.equal(wallpapers[0].visible,false)
})
