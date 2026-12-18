import {isWebp} from './catalog.js'

export const walls = new Map([
  ['island',{name:'Island',image:'/desktop/wallpapers/island.webp'}],
  ['meadow',{name:'Meadow',image:'/desktop/wallpapers/meadow.webp'}]
])
export const localId = 'local:photo'

export async function publishedWallpaper(){
  try {
    const response=await fetch('/api/studio',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8000)})
    if(!response.ok) return undefined
    const {settings:s,wallpapers}=await response.json()
    for(const w of wallpapers) {
      if(w?.visible===true && typeof w.id==='string' && w.id!==localId && !walls.has(w.id) &&
        typeof w.name==='string' && (isWebp(w.image) ||
          (/^wall-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(w.id) && w.image==='/api/wallpaper?id='+w.id))) {
        walls.set(w.id,{name:w.name,image:w.image})
      }
    }
    const limit=(n:number,min:number,max:number,fallback:number)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback
    const {body}=document
    body.dataset.fit=body.style.backgroundSize=s.fit==='contain'?'contain':'cover'
    body.dataset.x=String(limit(s.x,0,100,50))
    body.dataset.y=String(limit(s.y,0,100,50))
    body.style.backgroundPosition=body.dataset.x+'% '+body.dataset.y+'%'
    return s
  } catch { return undefined }
}

export function wallpaperURL(id:string){
  return 'url("'+(walls.get(id)??walls.get('island')!).image+'")'
}
