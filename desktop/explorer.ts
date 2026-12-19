import { projectImage } from './project-image.js'
import { folder } from './folders.js'
import { projectLink } from '../projects/links.mjs'

interface Project {
  id:string|number
  name:string
  deployed_url:string|null
  preview?:string
  status:'active'|'development'|'archived'
  featured?:boolean
  github_url?:string|null
  description?:string
  tags?:string[]
}
const sections = {
  'Featured':(p:Project)=>p.status==='active' && p.featured===true,
  'All Projects':(p:Project)=>p.status==='active',
  'In development':(p:Project)=>p.status==='development',
  'Recycle Bin':(p:Project)=>p.status==='archived'
}
type Section=keyof typeof sections
const descriptions = new Map<number,string>([
  [24,'Open my payment page to make or verify a payment.'],
  [21,'Find all my social profiles in one place.'],
  [9,'Explore the DRDO digital twin demo.'],
  [10,'Try CareerForge in your browser on Streamlit.'],
  [12,'Explore my standalone sign-in page.']
])
function element<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,text=''){
  const el=document.createElement(tag)
  el.className=cls
  el.textContent=text
  return el
}
function repository(p:Project){
  const link=projectLink(p.github_url)
  return link&&new URL(link).hostname==='github.com'?link:null
}
function website(p:Project){
  return p.status==='archived'?null:projectLink(p.deployed_url)
}
function anchor(href:string,cls:string,label:string){
  const a=element('a',cls,label)
  a.href=href
  a.target='_blank'
  a.rel='noopener'
  return a
}
export async function projects(content:HTMLElement,bin=false){
  const root=element('div','explorer')
  root.innerHTML=`<div class="ex-tools"><strong>Desktop / Projects</strong>
    <input type="search" aria-label="Search projects" placeholder="Search projects…  /">
    <button aria-label="Keyboard shortcuts">?</button></div>
    <div class="ex-body"><div class="ex-side" role="group" aria-label="Project folders"><small>Browse</small></div>
    <div class="ex-grid"></div><div class="ex-detail"></div></div>
    <div class="ex-status" role="status">Loading projects…</div>
    <dialog class="ex-preview" aria-label="Quick look"></dialog>`
  content.append(root)
  const find=(cls:string)=>root.querySelector<HTMLElement>('.ex-'+cls)!
  const search=root.querySelector('input')!, dialog=root.querySelector('dialog')!
  const grid=find('grid'),side=find('side'),detail=find('detail'),status=find('status')
  let rows:Project[]=[],items:Project[]=[],selected=0,error=false,loaded=false
  let filter:Section=bin?'Recycle Bin':'All Projects'
  const files=()=>Array.from(grid.querySelectorAll<HTMLElement>('.ex-file'))
  const shots=new Map<Project,Promise<HTMLImageElement|undefined>>()
  async function screenshot(p:Project,priority:'high'|'low'){
    if(p.preview==='removed')return
    const fallback=projectImage(p)
    let preview=p.preview
    if(preview==='custom'){
      const response=await fetch('/api/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:Number(p.id)})})
      if(!response.ok)throw Error('Preview unavailable')
      preview=(await response.json()).screenshot
    }
    const src=projectImage(p,preview)
    if(!src)return
    const img=new Image()
    img.alt=p.name+' screenshot'
    img.fetchPriority=priority
    img.src=src
    try{await img.decode()}
    catch{
      if(!fallback||fallback===src)return
      img.src=fallback
      await img.decode()
    }
    return img
  }
  function load(p:Project,priority:'high'|'low'){
    const cached=shots.get(p)
    if(cached)return cached
    const pending=screenshot(p,priority).catch(()=>{shots.delete(p);return undefined})
    shots.set(p,pending)
    return pending
  }
  function describe(target:HTMLElement,p:Project){
    const cover=element('div','ex-cover')
    cover.append(folder(Number(p.id)))
    void load(p,'high').then(img=>{
      if(img&&cover.isConnected)cover.replaceChildren(img.isConnected?img.cloneNode():img)
    })
    const href=website(p),repo=repository(p)
    const source=p.status==='archived'?'Archived':p.status==='development'?'In development':href?new URL(href).hostname:'Project'
    target.append(cover,element('h2','',p.name),element('small','',source))
    const description=p.description?.trim() || (p.status==='active'?descriptions.get(Number(p.id)):undefined)
    if(description)target.append(element('p','ex-description',description))
    if(p.tags?.length){
      const tags=element('div','ex-tags')
      for(const tag of p.tags)tags.append(element('span','',tag))
      target.append(tags)
    }
    if(href)target.append(anchor(href,'btn','Open site ↗'))
    // Keep the archived folder opening Quick Look. Only the preserved lab is still browsable.
    if(p.status==='archived' && /^html labs?$/i.test(p.name.trim()))
      target.append(anchor('https://vishant.me/learnings/','btn','Open webpage ↗'))
    if(repo)target.append(anchor(repo,'btn','View GitHub ↗'))
  }
  function select(index:number){
    selected=index
    files().forEach((el,i)=>el.setAttribute('aria-current',String(i===index)))
    detail.replaceChildren()
    const p=items[index]
    if(!p)return
    describe(detail,p)
    const peek=element('button','btn','Quick look')
    peek.onclick=()=>preview()
    detail.append(peek)
  }
  function preview(help=false){
    const p=items[selected]
    if(!p&&!help)return
    const close=element('button','ex-dismiss','×')
    close.setAttribute('aria-label','Close preview')
    close.onclick=()=>dialog.close()
    dialog.replaceChildren(close)
    if(help){
      dialog.append(element('h2','','Shortcuts'))
      for(const line of ['Arrow keys  ·  Choose a folder','Space  ·  Preview or dismiss','Enter  ·  Open project','/  ·  Search projects','Esc  ·  Back','?  ·  Show shortcuts'])dialog.append(element('p','',line))
    }else describe(dialog,p)
    if(!help&&items.length>1){
      const controls=element('div','ex-switch')
      for(const step of [-1,1]){
        const button=element('button','btn',step<0?'← Previous':'Next →')
        button.onclick=()=>{select((selected+step+items.length)%items.length);preview()}
        controls.append(button)
      }
      dialog.append(controls)
    }
    dialog.setAttribute('aria-label',help?'Keyboard shortcuts':p.name)
    if(!dialog.open)dialog.showModal()
    const action=dialog.querySelector('a')
    ;(action??close).focus()
  }
  root.querySelector('button')!.onclick=()=>preview(true)
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if(e.key===' '&&!e.repeat){e.preventDefault();dialog.close()}
    if(e.key==='Escape'){e.preventDefault();dialog.close()}
    if(['ArrowRight','ArrowLeft'].includes(e.key)&&dialog.querySelector('.ex-cover')){
      e.preventDefault()
      select((selected+(e.key==='ArrowRight'?1:-1)+items.length)%items.length)
      preview()
    }
  }
  function render(){
    grid.replaceChildren()
    const archived=filter==='Recycle Bin'
    root.classList.toggle('ex-archive',archived)
    root.querySelector('strong')!.textContent=archived?'Desktop / Recycle Bin':'Desktop / Projects'
    const query=search.value.trim().toLowerCase()
    const group=rows.filter(sections[filter])
    items=group.filter(p=>[p.name,p.description,...(p.tags??[])].join(' ').toLowerCase().includes(query))
    for(const btn of side.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(filter===btn.textContent))
    items.forEach((p,i)=>{
      const entry=element('div','ex-entry'),href=website(p)
      const a=href?anchor(href,'ex-file',p.name):element('button','ex-file',p.name)
      if(!href)a.onclick=()=>{select(i);preview()}
      const icon=element('span','ex-folder')
      icon.append(folder(Number(p.id)))
      a.prepend(icon)
      a.onfocus=()=>select(i)
      a.onpointerenter=e=>{if(e.pointerType==='mouse'&&!dialog.open&&document.activeElement!==search)select(i)}
      const eye=element('button','ex-peek')
      eye.setAttribute('aria-label','Preview '+p.name)
      eye.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>'
      eye.onclick=()=>{select(i);preview()}
      entry.append(a)
      if(href)entry.append(eye)
      grid.append(entry)
    })
    select(0)
    // Warm visible projects only. Legacy database previews remain on demand.
    for(const p of items.slice(1,9))if(p.preview!=='custom')void load(p,'low')
    if(!items.length){
      const text=!loaded?'Loading…':error?'Could not load projects. Reopen Projects to retry.':
        query?'No matching projects.':archived?'The Recycle Bin is empty.':filter==='In development'?'No projects in development.':
        filter==='Featured'?'No featured projects yet.':'No active projects yet.'
      grid.append(element('p','ex-empty',text))
    }
    status.textContent=!loaded?'Loading…':error?'Projects unavailable':items.length+' of '+group.length+
      (archived?' archived  ·  Open a folder to explore its history.':'   ·   Space to preview   ·   ? for shortcuts')
  }
  for(const label of Object.keys(sections) as Section[]){
    const button=element('button','',label)
    button.onclick=()=>{filter=label;search.value='';render();grid.scrollTop=0}
    side.append(button)
  }
  search.oninput=render
  root.onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return
    if(e.target===search){
      if(e.key==='Escape'){e.stopPropagation();e.preventDefault();search.value='';render();files()[0]?.focus()}
      if(e.key==='ArrowDown'||e.key==='Enter'){e.preventDefault();files()[0]?.focus()}
      return
    }
    if(e.key==='/'){e.preventDefault();search.focus();search.select();return}
    if(e.key==='?'){e.preventDefault();preview(true);return}
    const links=files()
    if(!links.length)return
    if(e.key==='Enter'&&e.target instanceof HTMLElement&&e.target.classList.contains('ex-file')&&!e.ctrlKey&&!e.shiftKey){
      e.preventDefault()
      links[selected].click()
      return
    }
    if(e.key===' '&&e.target instanceof HTMLElement&&e.target.classList.contains('ex-file')){
      e.preventDefault()
      if(!e.repeat)preview()
    }
    if(!e.key.startsWith('Arrow'))return
    e.preventDefault()
    const cols=links.filter(a=>a.getBoundingClientRect().top===links[0].getBoundingClientRect().top).length
    const delta=({ArrowLeft:-1,ArrowRight:1,ArrowDown:cols,ArrowUp:-cols} as Record<string,number>)[e.key]
    links[Math.max(0,Math.min(links.length-1,selected+delta))]?.focus()
  }
  render()
  try{
    const res=await fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(9000)})
    if(!res.ok)throw Error()
    const data=await res.json()
    if(!Array.isArray(data))throw Error()
    rows=data.filter(p=>p&&typeof p.name==='string'&&/^\d+$/.test(String(p.id))&&
      ['active','development','archived'].includes(p.status??'active'))
      .map(p=>({...p,status:p.status??(Number(p.id)===11?'archived':'active'),
        description:typeof p.description==='string'?p.description:'',
        tags:Array.isArray(p.tags)?p.tags.filter((tag:unknown)=>typeof tag==='string'):[]}))
    // Before the archive migration, HTML Lab exists only in the app catalog.
    // Once statuses are available, always respect the owner's visibility choices.
    if(rows.length && data.every(p=>p && !('status' in Object(p))) &&
       !rows.some(p=>/^html labs?$/i.test(p.name.trim())||p.deployed_url==='https://vishant.me/learnings/')){
      rows.push({id:'lab',name:'HTML Lab',status:'archived',deployed_url:null,
        github_url:'https://github.com/vishant-kataria/vishant-os',
        description:'My first HTML exercises and experiments. Kept as a record of where I started.',
        tags:['HTML','CSS','JavaScript']})
    }
  }catch{error=true}
  loaded=true
  render()
  if(document.activeElement===side.querySelector('[aria-pressed=true]'))files()[0]?.focus()
}
