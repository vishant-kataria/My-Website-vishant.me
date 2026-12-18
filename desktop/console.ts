import {adminRequest} from './owner-api.js'
import {mountApps} from './manage.js'
import {mountStudio} from './studio.js'
import {confirmOwner} from './confirm-owner.js'

const view=document.getElementById('view')!
const security=document.getElementById('signed')!
const tabs=document.querySelectorAll<HTMLButtonElement>('#sections button')
interface Entry {id:string;name:string;color:string;visible:boolean;pinned:boolean;revision:string;destination:string}
interface Change {id:string;previous:Entry|null;published:Entry|null;operation:string;changed_at:string}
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
  root.querySelector('img')!.src=studio.wallpapers.find(w=>w.id===wall)?.image || (wall==='meadow'?'/desktop/meadow.png':'/desktop/island.png')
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
  const entries=await adminRequest('changes','GET') as Change[]
  root.innerHTML='<h1>Application history</h1><p>Undo the latest change to each app. Restoring an earlier version creates a new record.</p>'
  if(!entries.length)root.append('No changes yet.')
  const seen=new Set<string>()
  for(const change of entries){
    const app=change.published??change.previous!
    const row=document.createElement('div')
    row.className='change'
    const info=document.createElement('span')
    info.textContent=change.operation+' · '+app.name+' · '+app.destination
    const date=document.createElement('time')
    date.textContent=new Date(change.changed_at).toLocaleString()
    info.append(date)
    row.append(info)
    if(!seen.has(app.id)){
      seen.add(app.id)
      const button=document.createElement('button')
      button.className='btn'
      button.textContent=change.previous?'Restore '+change.previous.name:'Remove added app'
      button.onclick=async()=>{
        const reauth=await confirmOwner()
        if(!reauth)return
        button.disabled=true
        try{
          const {revision,...fields}=change.previous??app
          const method=!change.previous?'DELETE':change.published?'PATCH':'POST'
          const body=method==='DELETE'?{id:app.id}:fields
          await adminRequest('apps',method,{...body,revision:change.published?String(change.published.revision):undefined,reauth})
          await changes(root)
        }catch(error){button.disabled=false;row.append(error instanceof Error?error.message:'Could not restore.')}
      }
      row.append(button)
    }
    root.append(row)
  }
}
export function select(tab:string) {
  const root=document.createElement('div')
  view.replaceChildren(root)
  security.hidden=tab!=='security'
  for(const button of tabs)button.toggleAttribute('aria-current',button.dataset.tab===tab)
  if(tab==='apps')mountApps(root)
  if(tab==='studio')mountStudio(root)
  if(tab==='overview'||tab==='changes'){
    root.textContent='Loading…'
    void (tab==='changes'?changes(root):overview(root)).catch(()=>{root.textContent='Could not load data. Check your session and try again.'})
  }
}
for(const button of tabs)button.onclick=()=>select(button.dataset.tab!)
