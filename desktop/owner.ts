import {publishedWallpaper, paintWallpaper} from './wallpaper.js'
import {adminRequest} from './owner-api.js'
import {select} from './console.js'
const shell=document.getElementById('console')!
const gate=document.getElementById('gate')!

const form = document.querySelector('form')!
const password = form.querySelector('input')!
const code = form.querySelector<HTMLInputElement>('#code')!
const logoutAll = document.querySelector<HTMLButtonElement>('#logout-all')!
const historyList = document.querySelector<HTMLElement>('#history')!
let historyVersion = 0

async function loadHistory() {
  const version = ++historyVersion
  historyList.textContent = 'Loading…'
  try {
    const rows = await adminRequest('history','GET')
    if (version !== historyVersion) return
    if (!Array.isArray(rows)) throw Error()
    historyList.replaceChildren(...rows.map(({occurred_at,event}) => {
      const item = document.createElement('li')
      item.textContent = new Date(occurred_at).toLocaleString() + ' · ' + String(event).replaceAll('_',' ')
      return item
    }))
    if (!rows.length) historyList.textContent = 'No recent activity.'
  } catch {
    if (version === historyVersion) historyList.textContent = 'Could not load login history.'
  }
}
const login = form.querySelector('button')!
const logout = document.querySelector<HTMLButtonElement>('#logout')!
const signed = document.querySelector<HTMLElement>('#signed')!
const status = document.querySelector<HTMLElement>('#status')!
const timer = document.querySelector<HTMLElement>('#timer')!
let interval: number | undefined
let pending = false

async function loginWallpaper(){
  const settings=await publishedWallpaper()
  if(settings?.wall)paintWallpaper(settings.wall)
}
void loginWallpaper()

function locked(message: string) {
  if(!shell.hidden)void loginWallpaper()
  document.querySelectorAll('dialog').forEach(d=>d.close())
  document.getElementById('view')!.replaceChildren()
  shell.hidden=true
  gate.hidden=false
  document.body.classList.remove('console')
  document.title='Owner sign-in · Vishant OS'
  window.clearInterval(interval)
  signed.hidden = true
  historyVersion++
  historyList.replaceChildren()
  form.hidden = false
  timer.textContent = ''
  status.textContent = message
}

async function session(method: 'GET'|'POST'|'DELETE', all = false) {
  if (pending) return
  pending = login.disabled = logout.disabled = logoutAll.disabled = true
  const started = Date.now()
  try {
    const data = method==='POST' ? {password:password.value,code:code.value} : all ? {all:true} : undefined
    const result = await adminRequest('auth',method,data)
    if (!result || typeof result !== 'object' || !('authenticated' in result)) throw Error()
    if (!result.authenticated) {
      locked(method==='DELETE'?(all?'Signed out everywhere.':'Signed out.'):shell.hidden?'':'Session expired. Sign in again.')
      return
    }
    if (!('expiresIn' in result) || typeof result.expiresIn !== 'number' || !(result.expiresIn>0)) throw Error()
    window.clearInterval(interval)
    const deadline = started + result.expiresIn * 1000
    form.hidden = true
    if(shell.hidden){
      gate.hidden=true
      document.body.classList.add('console')
      document.title='Owner console · Vishant OS'
      shell.hidden=false
      const preview = location.hostname === '127.0.0.1' && 'demo' in result && result.demo === true
      if(preview){
        document.getElementById('notice')!.textContent='Local preview · Only the portfolio editor is available. Your changes stay on this computer.'
        shell.querySelectorAll<HTMLButtonElement>('#sections button:not([data-tab=portfolio])').forEach(button=>button.disabled=true)
        const link=shell.querySelector<HTMLAnchorElement>('.mast a[target]')!
        link.href='/portfolio/'
        link.textContent='View portfolio ↗'
      }
      select(preview ? 'portfolio' : 'overview')
    }
    status.textContent = 'Signed in to Vishant OS.'
    function tick(){
      const left = Math.ceil((deadline-Date.now())/1000)
      if (left <= 0) return locked('Session expired. Sign in again.')
      timer.textContent = 'Time left · '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
    }
    interval = window.setInterval(tick,1000)
    tick()
    if (!shell.hidden) void loadHistory()
  } catch(error) {
    if (method==='DELETE' && error instanceof Error && 'status' in error && error.status===401) locked('Session expired. Sign in again.')
    else if (method==='DELETE') document.getElementById('notice')!.textContent='Sign-out could not be confirmed. Please retry.'
    else locked(error instanceof Error && 'status' in error ? error.message : 'Cannot verify your session. Please retry.')
  } finally {
    if(method==='POST'||form.hidden) form.reset()
    pending = login.disabled = logout.disabled = logoutAll.disabled = false
  }
}

form.onsubmit = e => {e.preventDefault(); void session('POST')}
logout.onclick = () => void session('DELETE')
logoutAll.onclick = () => void session('DELETE',true)
window.addEventListener('pageshow',()=>void session('GET'))
document.addEventListener('visibilitychange',()=>{if(!document.hidden) void session('GET')})
