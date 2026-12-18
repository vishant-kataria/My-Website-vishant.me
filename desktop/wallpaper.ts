import {isWebp} from './catalog.js'

declare global {
  interface Window { studioRequest?:Promise<Response|null> }
}
const local='/desktop/wallpapers/'
const compact=matchMedia('(max-width:740px)')
const customAssets=new Set<string>()
const builtin=(id:string)=>id==='island'||id==='meadow'
function source(id:string,thumb=false) {
  const suffix=(thumb?'-thumb':compact.matches?'-mobile':'-desktop')+'.webp'
  if(builtin(id))return local+id+suffix
  const url=walls.get(id)?.image
  if(customAssets.has(id)&&url)return url+'&size='+(thumb?'thumb':compact.matches?'mobile':'desktop')
  return url
}
export function thumbnail(id:string,fallback:string) {
  return source(id,true)??fallback
}
let generation=0
let displayed=''
export function preloadWallpaper(id:string) {
  const src=source(id)
  if(src && !src.startsWith('data:')){
    const image=new Image()
    image.fetchPriority='low'
    image.src=src
  }
}
export function paintWallpaper(id:string,direct?:string){
  const request=++generation
  const selected=direct||source(id)
  if(!selected)return
  if(displayed===selected && document.body.dataset.wall===id)return
  const apply=(src:string)=>{
    if(request!==generation)return
    displayed=selected
    document.body.dataset.wall=id
    document.body.style.setProperty('--login-wall','url("'+src+'")')
  }
  if(selected.startsWith('data:'))return apply(selected)
  const image=new Image()
  image.onload=()=>apply(image.src)
  image.onerror=()=>{
    if(request!==generation)return
    image.onerror=null
    const fallback=builtin(id)?local+id+'.webp':walls.get(id)?.image
    if(fallback&&fallback!==selected)image.src=fallback
  }
  image.src=selected
}
compact.addEventListener('change',()=>{
  const id=document.body.dataset.wall
  if(id && (builtin(id)||customAssets.has(id)))paintWallpaper(id)
})

export const walls = new Map([
  ['island',{name:'Island',image:'/desktop/wallpapers/island.webp'}],
  ['meadow',{name:'Meadow',image:'/desktop/wallpapers/meadow.webp'}]
])
export const localId = 'local:photo'

export async function publishedWallpaper(){
  try {
    const request=window.studioRequest
    delete window.studioRequest
    const response=await (request??fetch('/api/studio',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8000)}))
    if(!response?.ok) return undefined
    const {settings:s,wallpapers}=await response.json()
    for(const w of wallpapers) {
      if(w?.visible===true && typeof w.id==='string' && w.id!==localId && !walls.has(w.id) &&
        typeof w.name==='string' && (isWebp(w.image) ||
          (/^wall-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(w.id) && w.image==='/api/wallpaper?id='+w.id))) {
        walls.set(w.id,{name:w.name,image:w.image})
        if(w.image==='/api/wallpaper?id='+w.id)customAssets.add(w.id)
      }
    }
    const limit=(n:number,min:number,max:number,fallback:number)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback
    const {body}=document
    body.dataset.fit=body.style.backgroundSize=s.fit==='contain'?'contain':'cover'
    body.dataset.x=String(limit(s.x,0,100,50))
    body.dataset.y=String(limit(s.y,0,100,50))
    body.style.backgroundPosition=body.dataset.x+'% '+body.dataset.y+'%'
    try {if(builtin(s.wall))localStorage.setItem('os-default-wall',s.wall)}catch{}
    return s
  } catch { return undefined }
}
