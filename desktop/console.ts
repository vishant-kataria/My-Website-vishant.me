import { projectManager } from './project-manager.js'
import { mountPortfolio } from './portfolio-manager.js'
import {adminRequest} from './owner-api.js'
import {mountApps} from './manage.js'
import {mountStudio} from './studio.js'
import {confirmOwner} from './confirm-owner.js'

const view=document.getElementById('view')!
const security=document.getElementById('signed')!
const tabs=document.querySelectorAll<HTMLButtonElement>('#sections button')
interface Entry {id:string;name:string;color:string;visible:boolean;pinned:boolean;revision:string;destination:string}
interface Change {id:string;previous:Entry|null;published:Entry|null;operation:string;changed_at:string}
interface DesktopState {settings:Record<string,string|number|boolean> & {wall:string};wallpapers:{id:string,name:string}[]}
interface StudioChange {operation:string;previous:DesktopState|null;published:DesktopState;changed_at:string}
function describeStudio({previous,published}:StudioChange){
  const title=(state:DesktopState)=>state.wallpapers.find(w=>w.id===state.settings.wall)?.name ??
    (state.settings.wall==='island'?'Island':'Meadow')
  if(!previous)return 'Starting snapshot · '+title(published)+' · Dock '+published.settings.position
  const result:string[]=[]
  if(previous.settings.wall!==published.settings.wall)result.push('Wallpaper: '+title(previous)+' → '+title(published))
  if(JSON.stringify(previous.wallpapers)!==JSON.stringify(published.wallpapers))result.push('Wallpaper library updated')
  const labels:Record<string,string>={position:'Dock position',size:'Icon size',gap:'Spacing',dim:'Auto-dim',zoom:'Magnify',x:'Horizontal',y:'Vertical',labels:'Labels',floating:'Floating',fit:'Wallpaper fit'}
  for(const [key,label] of Object.entries(labels)){
    const a=previous.settings[key],b=published.settings[key]
    if(a!==b)result.push(label+': '+a+' → '+b)
  }
  return result.join(' · ') || 'Desktop settings updated'
}
async function overview(root:HTMLElement){
  const [apps,studio]=await Promise.all([adminRequest('apps','GET'),adminRequest('studio','GET')]) as
    [Entry[],{settings:{wall:string},wallpapers:{id:string,image:string}[]}]
  const shown=apps.filter(a=>a.visible)
  const pinned=shown.filter(a=>a.pinned)
  const wall=studio.settings.wall
  root.innerHTML=`<h1>Welcome, Vishant!</h1><p>Manage the desktop visitors see on their first visit.</p>
    <div class="overview"><img alt="Default wallpaper"><div class="summary">
    <h3>Desktop defaults</h3><div>Visible apps<strong>${shown.length}</strong></div>
    <div>Dock favorites<strong>${pinned.length}</strong></div><div>Wallpapers<strong>${2+studio.wallpapers.length}</strong></div>
    <button class="btn">Manage apps →</button></div></div>
    <h2>Pinned to the dock</h2><div class="pinned-list"></div><button class="btn">Customize desktop →</button>`
  root.querySelector('img')!.src=studio.wallpapers.find(w=>w.id===wall)?.image || (wall==='meadow'?'/desktop/wallpapers/meadow.webp':'/desktop/wallpapers/island.webp')
  const buttons=root.querySelectorAll('button')
  buttons[0].onclick=()=>select('apps')
  buttons[1].onclick=()=>select('studio')
  for(const app of pinned){
    const button=document.createElement('button')
    button.className='pinned-app'
    button.style.backgroundColor='var(--'+app.color+')'
    button.textContent=app.name
    button.onclick=()=>select('apps')
    root.querySelector('.pinned-list')!.append(button)
  }
}
async function changes(root:HTMLElement){
  const entries=await adminRequest('changes','GET') as (Change|StudioChange)[]
  root.innerHTML='<h1>Change history</h1><p>Undo the latest edit to each app. Dock and wallpaper settings are recorded for reference. Earlier desktop edits are summarized by the starting snapshot.</p>'
  if(!entries.length)root.append('No changes yet.')
  const seen=new Set<string>()
  for(const change of entries){

    const row=document.createElement('div')
    row.className='change'
    const info=document.createElement('span')

    const date=document.createElement('time')
    date.textContent=new Date(change.changed_at).toLocaleString()
    info.append(date)
    row.append(info)
    if(change.published && 'settings' in change.published){
      info.prepend(describeStudio(change as StudioChange))
      root.append(row)
      continue
    }
    const app=(change.published??change.previous) as Entry
    const before=change.previous as Entry|null
    const label=before && change.published && before.pinned!==app.pinned?(app.pinned?'Pinned':'Unpinned'):change.operation
    info.prepend(label+' · '+app.name+' · '+app.destination)
    if(!seen.has(app.id)){
      seen.add(app.id)
      const button=document.createElement('button')
      button.className='btn'
      button.textContent=before?'Restore '+before.name:'Remove added app'
      button.onclick=async()=>{
        const reauth=await confirmOwner()
        if(!reauth)return
        button.disabled=true
        try{
          const {revision,...fields}=before??app
          const method=!change.previous?'DELETE':change.published?'PATCH':'POST'
          const body=method==='DELETE'?{id:app.id}:fields
          await adminRequest('apps',method,{...body,revision:change.published?String(app.revision):undefined,reauth})
          await changes(root)
        }catch(error){button.disabled=false;row.append(error instanceof Error?error.message:'Could not restore.')}
      }
      row.append(button)
    }
    root.append(row)
  }
}
export function select(tab:string) {
  if(view.querySelector('.portfolio-manager[data-unsaved]') && !confirm('Leave Manage Portfolio and discard unsaved edits?'))return
  const root=document.createElement('div')
  view.replaceChildren(root)
  security.hidden=tab!=='security'
  for(const button of tabs)button.toggleAttribute('aria-current',button.dataset.tab===tab)
  if(tab==='projects')projectManager(root)
  if(tab==='portfolio')void mountPortfolio(root)
  if(tab==='apps')mountApps(root)
  if(tab==='studio')mountStudio(root)
  if(tab==='overview'||tab==='changes'){
    root.textContent='Loading…'
    void (tab==='changes'?changes(root):overview(root)).catch(()=>{root.textContent='Could not load data. Check your session and try again.'})
  }
}
for(const button of tabs)button.onclick=()=>select(button.dataset.tab!)
window.addEventListener('beforeunload',event=>{
  if(view.querySelector('.portfolio-manager[data-unsaved]'))event.preventDefault()
})
