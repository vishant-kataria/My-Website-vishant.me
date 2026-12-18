import test from 'node:test'
import assert from 'node:assert/strict'
import { createCatalog, fromPublished, launcherIds, reconcile } from '../desktop/catalog.ts'

const apps = createCatalog('https://example.org/resume')
const {favorites, drawer} = launcherIds(apps)

test('existing launchers retain their order and destinations', () => {
  assert.deepEqual(favorites, ['projects','links','pay','bin'])
  assert.deepEqual(drawer, [...favorites,'settings','about','resume','email','wall'])
  assert.equal(apps.bin.panel,'bin')
  assert.equal(drawer.includes('lab'),false)
  assert.equal(apps.wall.panel,'settings')
  assert.equal(apps.links.url,'https://vishant.me/link-tree')
  assert.throws(() => createCatalog('javascript:alert(1)'))
})

test('catalog changes preserve visitor order, hidden pins and wallpaper', () => {
  const changed = structuredClone(apps)
  changed.links.visible = false
  changed.about.pinned = true
  changed.about.order = 1
  const next = launcherIds(changed)
  assert.equal(next.drawer[0], 'about')
  assert.equal(next.drawer.includes('links'), false)
  const saved = {wall:'meadow',order:['lab','projects','pay','links'],hidden:['links','pay']}
  assert.deepEqual(reconcile(saved,next.favorites), {
    wall:'meadow',order:['projects','pay','about','bin'],hidden:['pay']
  })
})

test('corrupt storage cannot inject unknown or duplicate shortcuts',()=>{
  const saved = {wall:'unknown', order:['links','links',null,'__proto__'],hidden:'lab'}
  assert.deepEqual(reconcile(saved,favorites), {
    wall:'island',order:['links','projects','pay','bin'],hidden:[]
  })
  assert.deepEqual(reconcile(null,favorites), {wall:'island',order:favorites,hidden:[]})
})

test('old published HTML Lab pin stays out of the desktop',()=>{
  const catalog=fromPublished([{id:'lab',name:'HTML Lab',mode:'page',destination:'/learnings/',sort_order:40,visible:true,pinned:true,icon:'lab',color:'lav'}],apps)
  assert.equal(launcherIds(catalog).drawer.includes('lab'),false)
})
