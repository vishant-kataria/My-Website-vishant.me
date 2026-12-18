import { projectLink } from '../projects/links.mjs'
import './island.js'
function $<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error('Missing desktop element '+selector)
  return element
}
type Panel = 'apps' | 'projects' | 'settings'
type Wallpaper = 'island' | 'meadow'
type Favorite = 'projects' | 'links' | 'pay' | 'lab'
interface Preferences { wall: Wallpaper; order: Favorite[]; hidden: Favorite[] }
interface Project { id: number | string; name: string; type: 'local' | 'deployed'; deployed_url: string | null }
function isProject(value: unknown): value is Project {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<Project>
  return (typeof p.id==='number' || typeof p.id==='string') && typeof p.name==='string' &&
    (p.type==='local'||p.type==='deployed') && (p.deployed_url===null || typeof p.deployed_url==='string')
}
const panel = $('#panel'), content = $('#content'), dock = $('nav')
const mobile = matchMedia('(max-width:740px)')
const apps = {
  apps:['All apps','paper','M3 3h5v5H3z M10 3h5v5h-5z M17 3h5v5h-5z M3 10h5v5H3z M10 10h5v5h-5z M17 10h5v5h-5z M3 17h5v5H3z M10 17h5v5h-5z M17 17h5v5h-5z'],
  projects:['Projects','yellow','M2 4h8l3 3h9v14H2z'],
  links:['My links','pink','M10 6H7a6 6 0 000 12h3v-3H7a3 3 0 010-6h3z M14 6h3a6 6 0 010 12h-3v-3h3a3 3 0 000-6h-3z M7 10.5h10v3H7z','https://vishant.me/link-tree'],
  pay:['Payments','mint','M2 4h20v16H2z M5 7v2h14V7z M5 13v4h14v-4z','https://payments.vishant.me/'],
  lab:['HTML lab','lav','M9 4L1 12l8 8 2-2-6-6 6-6z M15 4l8 8-8 8-2-2 6-6-6-6z','/learnings/'],
  settings:['Customize','blue','M2 4h20v2H2z M2 11h20v2H2z M2 18h20v2H2z M6 2h3v6H6z M15 9h3v6h-3z M8 16h3v6H8z'],
  about:['About','pink','M12 2a5 5 0 110 10 5 5 0 010-10M2 22v-3q10-11 20 0v3z','/portfolio/'],
  resume:['Resume','yellow','M4 2h11l5 5v15H4z M8 11v2h8v-2z M8 16v2h8v-2z',$<HTMLAnchorElement>('#resume').href],
  email:['Email','mint','M2 4h20v16H2z M4 6v3l8 5 8-5V6l-8 5z','mailto:vishantkataria161@gmail.com'],
  wall:['Wallpaper','blue','M2 2h20v20H2z M4 18h16l-5-9-5 6-3-3z M6 7a2 2 0 104 0 2 2 0 10-4 0']
} as const
type AppId = keyof typeof apps
const defaults: Preferences = {wall:'island', order:['projects','links','pay','lab'], hidden:[]}
const key = 'vishant-os-v1'
let prefs = defaults, minimized = false
let lastFocus: HTMLElement | undefined
let active: Panel | null = null
try {
  const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Preferences | null
  if (saved && ['island','meadow'].includes(saved.wall) && Array.isArray(saved.hidden) &&
    Array.isArray(saved.order) && [...saved.order].sort().join('|') === [...defaults.order].sort().join('|') &&
    saved.order.every(id => defaults.order.includes(id))) prefs = saved
} catch {}
function paint(wall: Wallpaper) { document.body.classList.toggle('meadow',wall === 'meadow') }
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
  el.style.setProperty('--color','var(--'+apps[id][1]+')')
  // Only static, locally defined paths are inserted here.
  el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="'+(id==='settings'?'nonzero':'evenodd')+'" d="'+apps[id][2]+'"/></svg>'
  return el
}
function shortcut(id: AppId) {
  const [name,,,url]: readonly [string,string,string,string?] = apps[id]
  const el = url ? link('',url) : node('button')
  el.className = 'launch'
  if (!url) el.dataset.app = id==='wall'?'settings':id
  el.setAttribute('aria-label',name)
  el.append(tile(id),node('span',name,'caption'))
  return el
}
function renderDock() {
  const pinned: AppId[]=['apps',...prefs.order.filter(id=>!prefs.hidden.includes(id)),'settings']
  dock.replaceChildren(...pinned.map(shortcut))
}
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
    $('#title').textContent = id==='projects'?'Projects.exe':apps[id][0]
    $('#max').hidden = id!=='projects'
    if(id==='apps') drawer()
    if(id==='settings') settings()
    if(id==='projects') projects()
    content.scrollTop = 0
  }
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
handle.onpointerdown=e=>{
  if(mobile.matches || !(e.target instanceof Element) || e.target.closest('button,a') || e.button!==0) return
  const dx=e.clientX-panel.offsetLeft, dy=e.clientY-panel.offsetTop
  handle.setPointerCapture(e.pointerId)
  handle.onpointermove=event=>{
    const rect=panel.getBoundingClientRect()
    const offsetX=panel.offsetLeft-rect.left, offsetY=panel.offsetTop-rect.top
    panel.style.left=Math.max(offsetX,Math.min(innerWidth-rect.width+offsetX,event.clientX-dx))+'px'
    panel.style.top=Math.max(50+offsetY,Math.min(innerHeight-rect.height+offsetY,event.clientY-dy))+'px'
  }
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
    grid.replaceChildren(...(Object.keys(apps) as AppId[]).filter(id=>id!=='apps' && apps[id][0].toLowerCase().includes(search.value.trim().toLowerCase())).map(shortcut))
    if(!grid.children.length) grid.textContent='No apps found.'
  }
  search.oninput=filter
  filter()
}
function settings(){
  content.append($<HTMLTemplateElement>('#settingsView').content.cloneNode(true))
  let draft = structuredClone(prefs)
  const list=$('#favorites')
  function draw(){
    paint(draft.wall)
    for (const el of content.querySelectorAll<HTMLElement>('[data-wall]')) {
      el.setAttribute('aria-pressed',String(el.dataset.wall===draft.wall))
      el.onclick=()=>{draft.wall=el.dataset.wall==='meadow'?'meadow':'island';draw()}
    }
    list.replaceChildren()
    draft.order.forEach((id,i)=>{
      const row=node('div'), label=node('label',apps[id][0]), check=node('input')
      check.type='checkbox'
      check.checked=!draft.hidden.includes(id)
      check.onchange=()=>{draft.hidden=check.checked?draft.hidden.filter(v=>v!==id):[...draft.hidden,id]}
      label.prepend(check)
      row.append(label)
      row.draggable=true
      row.ondragstart=e=>e.dataTransfer?.setData('text/plain',id)
      row.ondragover=e=>e.preventDefault()
      row.ondrop=e=>{e.preventDefault();move(draft.order.findIndex(id=>id===e.dataTransfer?.getData('text/plain')),i)}
      for (const step of [-1,1]) {
        const b=node('button',step<0?'←':'→')
        b.disabled=!draft.order[i+step]
        b.setAttribute('aria-label','Move '+apps[id][0]+(step<0?' earlier':' later'))
        b.onclick=()=>move(i,i+step)
        row.append(b)
      }
      list.append(row)
    })
  }
  function move(from: number,to: number){
    if(from<0 || from===to) return
    draft.order.splice(to,0,draft.order.splice(from,1)[0])
    draw()
    list.children[to].querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }
  $('#reset').onclick=()=>{draft=structuredClone(defaults);draw()}
  $('#apply').onclick=()=>{
    prefs=draft
    try{localStorage.setItem(key,JSON.stringify(prefs))}catch{alert('Changes apply to this tab only. Browser storage is unavailable.')}
    renderDock()
    closeWindow()
  }
  draw()
}
async function projects(){
  content.append($<HTMLTemplateElement>('#projectView').content.cloneNode(true))
  const search=$<HTMLInputElement>('#content input'), featured=$('#featured'), directory=$('#directory')
  let rows: Project[]=[], status='Loading projects…'
  for(const id of ['links','pay'] as const){
    const card=node('article')
    card.append(tile(id),node('h2',apps[id][0]),node('p',id==='links'?'My profiles and socials in one place.':'A quick way to pay me online.'),link('Open site ↗',apps[id][3],'btn'))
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
clock()
setInterval(clock,10000)
