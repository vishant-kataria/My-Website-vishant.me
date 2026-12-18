import test from 'node:test'
import assert from 'node:assert/strict'
import { createCatalog, launcherIds, reconcile } from '../desktop/catalog.ts'

const apps = createCatalog('https://example.org/resume')
const {favorites, drawer} = launcherIds(apps)

test('existing launchers retain their order and destinations', () => {
  assert.deepEqual(favorites, ['projects','links','pay','lab'])
  assert.deepEqual(drawer, [...favorites,'settings','about','resume','email','wall'])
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
    wall:'meadow',order:['lab','projects','pay','about'],hidden:['pay']
  })
})

test('corrupt storage cannot inject unknown or duplicate shortcuts',()=>{
  const saved = {wall:'unknown', order:['links','links',null,'__proto__'],hidden:'lab'}
  assert.deepEqual(reconcile(saved,favorites), {
    wall:'island',order:['links','projects','pay','lab'],hidden:[]
  })
  assert.deepEqual(reconcile(null,favorites), {wall:'island',order:favorites,hidden:[]})
})
