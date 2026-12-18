import { applyIcon, createCatalog, fromPublished, icons, isWebp, launcherIds, reconcile, type App, type AppId, type Panel, type Wallpaper } from './catalog.js'
import { projectLink } from '../projects/links.mjs'
import './island.js'
function $<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error('Missing desktop element '+selector)
  return element
}
interface Project { id: number | string; name: string; type: 'local' | 'deployed'; deployed_url: string | null }
function isProject(value: unknown): value is Project {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<Project>
  return (typeof p.id==='number' || typeof p.id==='string') && typeof p.name==='string' &&
    (p.type==='local'||p.type==='deployed') && (p.deployed_url===null || typeof p.deployed_url==='string')
}
const panel = $('#panel'), content = $('#content'), dock = $('nav')
const mobile = matchMedia('(max-width:740px)')
const fallback = createCatalog($<HTMLAnchorElement>('#resume').href)
let apps: Record<string,App> = fallback
let { drawer: drawerIds, favorites } = launcherIds(apps)
const walls = new Map([
  ['island',{name:'Island',image:'/desktop/island.png'}],
  ['meadow',{name:'Meadow',image:'/desktop/meadow.png'}]
])
const localId = 'local:photo'
let defaultWall = 'island'
let defaults = reconcile(null, favorites)
const key = 'vishant-os-v1'
let prefs = defaults, minimized = false
let lastFocus: HTMLElement | undefined
let restorePreview: (()=>void) | undefined
let active: Panel | null = null
const previewDefaults=new URLSearchParams(location.search).get('preview')==='defaults'
let saved: unknown
try { if(!previewDefaults) saved = JSON.parse(localStorage.getItem(key) ?? 'null') } catch {}
prefs = reconcile(saved, favorites)
function refreshPreferences() {
  const ids = launcherIds(apps)
  drawerIds = ids.drawer
  favorites = ids.favorites
  defaults = reconcile(null, favorites,defaultWall)
  prefs = reconcile(saved, favorites,defaultWall,[...walls.keys()])
  paint(prefs.wall)
  renderDock()
  mark()
  if(active === 'apps') content.querySelector('input')?.dispatchEvent(new Event('input'))
}
async function loadCatalog(){
  try {
    const response = await fetch('/api/apps',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(6000)})
    if(!response.ok) return
    apps = fromPublished(await response.json(),fallback)
  } catch { return } // Keep the bundled catalog when offline.
  refreshPreferences()
}
async function loadStudio(){
  try {
    const response=await fetch('/api/studio',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8000)})
    if(!response.ok) return
    const {settings:s,wallpapers}=await response.json()
    for(const w of wallpapers) {
      if(w?.visible===true && typeof w.id==='string' && w.id!==localId && !walls.has(w.id) &&
        typeof w.name==='string' && (isWebp(w.image) ||
          (/^wall-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(w.id) && w.image==='/api/wallpaper?id='+w.id))) {
        walls.set(w.id,{name:w.name,image:w.image})
      }
    }
    if(walls.has(s.wall)) defaultWall=s.wall
    const limit=(n:number,min:number,max:number,fallback:number)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback
    const {body}=document
    body.dataset.fit=body.style.backgroundSize=s.fit==='contain'?'contain':'cover'
    body.dataset.x=String(limit(s.x,0,100,50))
    body.dataset.y=String(limit(s.y,0,100,50))
    body.style.backgroundPosition=body.dataset.x+'% '+body.dataset.y+'%'
    body.dataset.position=['top','left','right','bottom'].includes(s.position)?s.position:'bottom'
    dock.style.setProperty('--size',limit(s.size,28,86,64)+'px')
    dock.style.setProperty('--gap',limit(s.gap,4,36,24)+'px')
    for(const key of ['labels','zoom','dim','floating']) dock.classList.toggle(key,s[key]===true)
    panel.removeAttribute('style')
    refreshPreferences()
  } catch { /* The desktop works with bundled artwork offline. */ }
}
function photoStore(photo?: string|null): Promise<string|undefined>{
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('vishant-desktop',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('photos')
    open.onerror=open.onblocked=()=>reject(Error('Storage unavailable'))
    open.onsuccess=()=>{
      const db=open.result
      const transaction=db.transaction('photos',photo===undefined?'readonly':'readwrite')
      const store=transaction.objectStore('photos')
      const request=photo===null?store.delete(localId):photo?store.put(photo,localId):store.get(localId)
      transaction.oncomplete=()=>resolve(request.result)
      transaction.onabort=()=>reject(transaction.error)
      db.close()
    }
  })
}
async function loadPhoto(){
  try{
    const image=await photoStore()
    if(image && /^data:image\/(webp|png);base64,[a-z0-9+/]+=*$/i.test(image)){
      walls.set(localId,{name:'My photo',image})
      refreshPreferences()
    }
  }catch{ /* Storage may be disabled in private browsing. */ }
}
function paint(wall: Wallpaper) {
  document.body.dataset.wall=wall
  document.body.style.backgroundImage='url("'+walls.get(wall)!.image+'")'
}
function node<K extends keyof HTMLElementTagNameMap>(tag: K,text?: string,cls?: string) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (cls) el.className = cls
  return el
}
function link(text: string,url: string,cls?: string) {
  const a = node('a',text,cls)
  a.href = url
  if (url.startsWith('https:')) { a.target = '_blank'; a.rel = 'noopener' }
  return a
}
function tile(id: AppId) {
  const el = node('span','','tile')
  el.style.setProperty('--color','var(--'+apps[id].color+')')
  // Only static, locally defined paths are inserted here.
  el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="'+(id==='settings'?'nonzero':'evenodd')+'" d="'+icons[apps[id].icon]+'"/></svg>'
  applyIcon(el,apps[id].icon_image)
  return el
}
function shortcut(id: AppId) {
  const app = apps[id]
  const { name } = app
  const el = app.mode === 'window' ? node('button') : link('',app.url)
  el.className = 'launch'
  if (app.mode === 'window') el.dataset.app = app.panel
  el.setAttribute('aria-label',name)
  el.title=name
  el.append(tile(id),node('span',name,'caption'))
  return el
}
function renderDock() {
  const pinned: AppId[]=['apps',...prefs.order.filter(id=>!prefs.hidden.includes(id)),'settings']
  dock.replaceChildren(...pinned.map(shortcut))
}
const side=()=>['left','right'].includes(document.body.dataset.position??'')
new ResizeObserver(()=>{
  document.body.style.setProperty('--dock-width',dock.offsetWidth+'px')
  document.body.style.setProperty('--dock-height',dock.offsetHeight+'px')
}).observe(dock)
dock.addEventListener('wheel',event=>{
  if(side() || !event.deltaY || event.deltaX || event.ctrlKey || dock.scrollWidth<=dock.clientWidth) return
  event.preventDefault()
  dock.scrollLeft+=event.deltaY
},{passive:false})
function mark() {
  for(const el of dock.querySelectorAll<HTMLElement>(".launch")) {
    if(active && el.dataset.app===active) el.setAttribute('aria-current','true')
    else el.removeAttribute('aria-current')
  }
}
let transition: Animation | undefined
function animatePanel(opening: boolean, minimize=false) {
  transition?.cancel()
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return null
  const target = dock.querySelector('[aria-current]') || dock
  const rect = target.getBoundingClientRect()
  const box = panel.getBoundingClientRect()
  const x = rect.left + rect.width/2 - box.left - box.width/2
  const y = rect.top - box.top - box.height/2
  const away = minimize
    ? {opacity:0,scale:'.18',translate:x+'px '+y+'px'}
    : {opacity:0,scale:'.94',translate:'0 20px'}
  const shown = {opacity:1,scale:'1',translate:'0 0'}
  transition = panel.animate(opening ? [away,shown] : [shown,away], {
    duration:opening ? 270 : 160, easing:opening?'cubic-bezier(.16,1,.3,1)':'ease-in'
  })
  return transition
}
function closeWindow(minimize=false) {
  if(panel.inert || panel.hidden) return
  const exit = animatePanel(false,minimize)
  panel.inert = true
  paint(prefs.wall)
  minimized = minimize
  if (!minimize) active = null
  $('#shade').hidden = true
  if(exit) exit.onfinish=()=>{if(exit===transition) panel.hidden=true}
  else panel.hidden=true
  mark()
  if(lastFocus?.isConnected && !lastFocus.closest('[hidden]')) lastFocus.focus()
  else dock.querySelector<HTMLElement>('.launch')?.focus()
}
function show(id: Panel,trigger: HTMLElement) {
  if (!panel.contains(trigger)) lastFocus = trigger
  if(!panel.hidden && !panel.inert && active===id) return closeWindow()
  const fromDock = panel.hidden || panel.inert
  panel.inert = false
  if(!minimized || active!==id) {
    panel.removeAttribute('style')
    paint(prefs.wall)
    panel.dataset.view = id
    content.replaceChildren()
    $('#title').textContent = id==='projects'?'Projects.exe':fallback[id].name
    $('#max').hidden = id!=='projects'
    if(id==='apps') drawer()
    if(id==='settings') void settings()
    if(id==='projects') projects()
    content.scrollTop = 0
  } else if(id==='settings') restorePreview?.()
  active = id
  minimized = panel.hidden = $('#shade').hidden = false
  mark()
  animatePanel(true,fromDock)
  $('#close').focus()
}
document.addEventListener('click',e=>{
  if (!(e.target instanceof Element)) return
  const el = e.target.closest<HTMLElement>('[data-app]')
  if (!el || e.ctrlKey || e.metaKey || e.shiftKey) return
  e.preventDefault()
  const id = el.dataset.app
  if(id==='projects'||id==='apps'||id==='settings') show(id,el)
})
$('#dismiss').onclick=()=>$('#welcome').hidden=true
$('#close').onclick=$('#shade').onclick=()=>closeWindow()
$('#min').onclick=()=>closeWindow(true)
document.addEventListener('keydown',e=>{
  if(panel.hidden) return
  if(e.key==='Escape') closeWindow()
  if(e.key==='Tab' && mobile.matches){
    const list=[...panel.querySelectorAll<HTMLElement>('button:not(:disabled),input,a')].filter(el=>el.getClientRects().length)
    if(e.shiftKey && document.activeElement===list[0]) {e.preventDefault();list.at(-1)?.focus()}
    else if(!e.shiftKey && document.activeElement===list.at(-1)){e.preventDefault();list[0].focus()}
  }
})
const handle=$('#handle')
function placePanel(left:number,top:number){
  const bounds=$('main').getBoundingClientRect()
  const halfWidth=panel.offsetWidth/2, halfHeight=panel.offsetHeight/2
  panel.style.left=Math.max(bounds.left+halfWidth,Math.min(bounds.right-halfWidth,left))+'px'
  panel.style.top=Math.max(bounds.top+halfHeight,Math.min(bounds.bottom-halfHeight,top))+'px'
}
new ResizeObserver(()=>{
  if(!panel.hidden && panel.style.left) placePanel(panel.offsetLeft,panel.offsetTop)
}).observe(panel)
handle.onpointerdown=e=>{
  if(mobile.matches || !(e.target instanceof Element) || e.target.closest('button,a') || e.button!==0) return
  const dx=e.clientX-panel.offsetLeft, dy=e.clientY-panel.offsetTop
  handle.setPointerCapture(e.pointerId)
  handle.onpointermove=event=>placePanel(event.clientX-dx,event.clientY-dy)
}
handle.onlostpointercapture=()=>handle.onpointermove=null
window.addEventListener('resize',()=>panel.removeAttribute('style'))
function drawer(){
  const search=node('input'), grid=node('div')
  search.type='search'
  search.placeholder='Search apps…'
  search.setAttribute('aria-label','Search apps')
  grid.id='grid'
  content.append(search,grid)
  const filter=()=>{
    grid.replaceChildren(...drawerIds.filter(id=>apps[id].name.toLowerCase().includes(search.value.trim().toLowerCase())).map(shortcut))
    if(!grid.children.length) grid.textContent='No apps found.'
  }
  search.oninput=filter
  filter()
}
async function settings(){
  restorePreview=undefined
  const loading=node('p','Loading preferences…')
  content.append(loading)
  await ready
  if(!loading.isConnected) return
  loading.remove()
  content.append($<HTMLTemplateElement>('#settingsView').content.cloneNode(true))
  let draft = structuredClone(prefs)
  const list=$('#favorites'), choices=$('.choices'), photo=$<HTMLInputElement>('#photo')
  const apply=$<HTMLButtonElement>('#apply'), reset=$<HTMLButtonElement>('#reset'), status=$('#photoStatus')
  let pendingPhoto='', resetRequested=false, wallSelected=false, orderChanged=false, forgetPhoto=false
  const forget=node('button','Remove my photo','btn')
  status.before(forget)
  forget.onclick=()=>{
    forgetPhoto=true
    pendingPhoto=''
    if(draft.wall===localId){draft.wall=resetRequested || prefs.wall===localId?defaultWall:prefs.wall;wallSelected=false}
    status.textContent='Apply to remove your photo from this browser.'
    drawChoices()
  }
  function preview(){
    if(draft.wall===localId && pendingPhoto){
      document.body.dataset.wall=localId
      document.body.style.backgroundImage='url("'+pendingPhoto+'")'
    } else paint(draft.wall)
    for(const el of choices.querySelectorAll<HTMLElement>('[data-wall]')){
      el.setAttribute('aria-pressed',String(el.dataset.wall===draft.wall))
    }
  }
  restorePreview=preview
  function drawChoices(){
    const options=new Map(walls)
    if(forgetPhoto) options.delete(localId)
    if(pendingPhoto) options.set(localId,{name:'My photo',image:pendingPhoto})
    forget.hidden=!options.has(localId)
    choices.replaceChildren()
    for(const [id,{name,image}] of options){
      const button=node('button',name+(id===defaultWall?' · Default':''))
      button.dataset.wall=id
      button.style.backgroundImage='url("'+image+'")'
      button.onclick=()=>{draft.wall=id;wallSelected=true;preview()}
      choices.append(button)
    }
    preview()
  }
  photo.onchange=async()=>{
    const file=photo.files?.[0]
    if(!file) return
    apply.disabled=reset.disabled=photo.disabled=true
    try{
      if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>12*1024*1024) throw Error()
      const bitmap=await createImageBitmap(file)
      const scale=Math.min(1,2560/Math.max(bitmap.width,bitmap.height))
      const canvas=node('canvas')
      canvas.width=Math.max(1,Math.round(bitmap.width*scale))
      canvas.height=Math.max(1,Math.round(bitmap.height*scale))
      canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height)
      bitmap.close()
      if(!photo.isConnected || panel.inert) return
      pendingPhoto=canvas.toDataURL('image/webp',.9)
      draft.wall=localId
      wallSelected=true
      drawChoices()
      status.textContent='Select Apply to save your photo in this browser.'
    }catch{status.textContent='Choose a readable JPEG, PNG or WebP file up to 12 MB.'}
    finally{apply.disabled=reset.disabled=photo.disabled=false;photo.value=''}
  }
  function draw(){
    list.replaceChildren()
    draft.order.forEach((id,i)=>{
      const row=node('div'), label=node('label',apps[id].name), check=node('input')
      check.type='checkbox'
      check.checked=!draft.hidden.includes(id)
      check.onchange=()=>{orderChanged=true;draft.hidden=check.checked?draft.hidden.filter(v=>v!==id):[...draft.hidden,id]}
      label.prepend(check)
      row.append(label)
      row.draggable=true
      row.ondragstart=e=>e.dataTransfer?.setData('text/plain',id)
      row.ondragover=e=>e.preventDefault()
      row.ondrop=e=>{e.preventDefault();move(draft.order.findIndex(id=>id===e.dataTransfer?.getData('text/plain')),i)}
      for (const step of [-1,1]) {
        const b=node('button',step<0?'←':'→')
        b.disabled=!draft.order[i+step]
        b.setAttribute('aria-label','Move '+apps[id].name+(step<0?' earlier':' later'))
        b.onclick=()=>move(i,i+step)
        row.append(b)
      }
      list.append(row)
    })
  }
  function move(from: number,to: number){
    if(from<0 || from===to) return
    orderChanged=true
    draft.order.splice(to,0,draft.order.splice(from,1)[0])
    draw()
    list.children[to].querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }
  reset.onclick=()=>{
    draft=structuredClone(defaults)
    resetRequested=true
    wallSelected=orderChanged=false
    forgetPhoto=false
    pendingPhoto=''
    status.textContent='Apply to follow the site defaults.'
    drawChoices()
    draw()
  }
  apply.onclick=async()=>{
    if(pendingPhoto && draft.wall===localId) walls.set(localId,{name:'My photo',image:pendingPhoto})
    else if(forgetPhoto) walls.delete(localId)
    prefs=draft
    const overrides=resetRequested || !saved || typeof saved!=='object'?{}:{...saved}
    if(forgetPhoto && 'wall' in overrides && overrides.wall===localId) delete overrides.wall
    if(wallSelected) Object.assign(overrides,{wall:draft.wall})
    if(orderChanged) Object.assign(overrides,{order:draft.order,hidden:draft.hidden})
    saved=overrides
    renderDock()
    closeWindow()
    if(previewDefaults)return
    try{
      if(pendingPhoto && draft.wall===localId) await photoStore(pendingPhoto)
      else if(forgetPhoto) await photoStore(null)
      if(Object.keys(overrides).length) localStorage.setItem(key,JSON.stringify(overrides))
      else localStorage.removeItem(key)
    }catch{alert('Changes apply to this tab only. Browser storage is unavailable.')}
  }
  drawChoices()
  draw()
}
async function projects(){
  content.append($<HTMLTemplateElement>('#projectView').content.cloneNode(true))
  const search=$<HTMLInputElement>('#content input'), featured=$('#featured'), directory=$('#directory')
  let rows: Project[]=[], status='Loading projects…'
  for(const id of ['links','pay'] as const){
    const app = apps[id]
    if (app?.mode !== 'external') continue
    const card=node('article')
    card.append(tile(id),node('h2',app.name),node('p',id==='links'?'My profiles and socials in one place.':'A quick way to pay me online.'),link('Open site ↗',app.url,'btn'))
    featured.append(card)
  }
  const filter=()=>{
    const query=search.value.trim().toLowerCase()
    for(const card of featured.querySelectorAll('article')) card.hidden=!card.dataset.search?.includes(query)
    $<HTMLElement>('#content h3').hidden=![...featured.querySelectorAll('article')].some(c=>!c.hidden)
    directory.replaceChildren()
    for (const project of rows) {
      if(!project.name.toLowerCase().includes(query)) continue
      const row=node('div','','item')
      const local=project.type==='local'
      const url=local?'/projects/local_instructions.html?id='+encodeURIComponent(project.id):projectLink(project.deployed_url)
      row.append(node('span',project.name))
      if(url) row.append(link(local?'Setup →':'Visit ↗',url))
      directory.append(row)
    }
    if(!directory.children.length) directory.textContent=status || 'No matching projects.'
  }
  for(const card of featured.querySelectorAll('article')) card.dataset.search=(card.textContent ?? '').toLowerCase()
  search.oninput=filter
  filter()
  try{
    const response=await fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(9000)})
    if(!response.ok) throw Error()
    const cards=[...featured.querySelectorAll('article')]
    const data: unknown = await response.json()
    if(!Array.isArray(data)) throw Error('Invalid project list')
    rows=data.filter(isProject).filter(p=>{
      const card=cards.find(c=>c.querySelector('a')?.href===projectLink(p.deployed_url))
      if(!card) return true
      card.dataset.search+=' '+p.name.toLowerCase()
      return false
    })
    status=rows.length?'':'No other projects yet.'
  }catch{status='The directory is unavailable. Try again later.'}
  filter()
}
function clock(){
  $('time').textContent=new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'})
}
paint(prefs.wall)
renderDock()
const ready=Promise.all([loadCatalog(),loadStudio(),previewDefaults?undefined:loadPhoto()])
clock()
setInterval(clock,10000)
