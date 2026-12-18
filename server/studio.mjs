const fail=(status,message)=>Object.assign(new Error(message),{status})
const builtins=['island','meadow']
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
const custom=id=>typeof id==='string' && /^[a-z][a-z0-9_-]{0,47}$/.test(id) && !builtins.includes(id)
export function wallpaper(value){
  const {id,name,image,visible}=value
  if(!custom(id)||typeof name!=='string'||!name.trim()||name.length>48||typeof visible!=='boolean'||
    typeof image!=='string'||!image.startsWith('data:image/webp;base64,')) throw fail(400,'Invalid wallpaper')
  const bytes=Buffer.from(image.slice(23),'base64')
  const invalid=()=>fail(400,'Choose a still WebP up to 1920 pixels and 500 KiB')
  if(bytes.length<30||bytes.length>512000||bytes.toString('latin1',0,4)!=='RIFF'||
    bytes.toString('latin1',8,12)!=='WEBP'||bytes.readUInt32LE(4)!==bytes.length-8) throw invalid()
  // Browsers may add a color profile. Keep only the opaque VP8 image.
  let frame
  for(let pos=12;pos<bytes.length;){
    if(pos+8>bytes.length)throw invalid()
    const kind=bytes.toString('latin1',pos,pos+4)
    const length=bytes.readUInt32LE(pos+4)
    const end=pos+8+length+(length%2)
    if(end>bytes.length)throw invalid()
    if(kind==='VP8 '){
      if(frame||length<10||bytes.toString('hex',pos+11,pos+14)!=='9d012a'||
        ![14,16].every(i=>integer(bytes.readUInt16LE(pos+i)&16383,1,1920)))throw invalid()
      frame=bytes.subarray(pos,end)
    }else if(!['VP8X','ICCP'].includes(kind))throw invalid()
    pos=end
  }
  if(!frame)throw invalid()
  const clean=Buffer.concat([bytes.subarray(0,12),frame])
  clean.writeUInt32LE(clean.length-8,4)
  return {id,name:name.trim(),image:'data:image/webp;base64,'+clean.toString('base64'),visible}
}
export function nextStudio(current,data){
  let wallpapers=current.wallpapers
  if(data.upload && data.remove) throw fail(400,'Change one image at a time')
  if(data.upload){
    const prior=wallpapers.find(w=>w.id===data.upload.id)
    let item
    if(prior){
      const {id,image,name,visible}=data.upload
      if(image!==prior.image || typeof name!=='string'||!name.trim()||name.length>48||typeof visible!=='boolean') throw fail(400,'Invalid wallpaper edit')
      item={id,image,name:name.trim(),visible}
    } else item=wallpaper(data.upload)
    wallpapers=[...wallpapers.filter(w=>w.id!==item.id),item]
    if(wallpapers.length>12) throw fail(400,'Remove a wallpaper before adding another')
  }
  if(data.remove){
    if(!custom(data.remove)||!wallpapers.some(w=>w.id===data.remove)) throw fail(400,'Unknown wallpaper')
    wallpapers=wallpapers.filter(w=>w.id!==data.remove)
  }
  const {wall,fit,x,y,position,size,gap,labels,zoom,dim,floating}=data.settings??{}
  if(!builtins.includes(wall)&&!wallpapers.some(w=>w.visible&&w.id===wall))
    throw fail(400,'Select a public default wallpaper')
  if(!['cover','contain'].includes(fit)||!['top','bottom','left','right'].includes(position)||
    !integer(x,0,100)||!integer(y,0,100)||!integer(size,28,86)||!integer(gap,4,36)||
    ![labels,zoom,dim,floating].every(v=>typeof v==='boolean')) throw fail(400,'Invalid desktop settings')
  return {wallpapers,settings:{wall,fit,x,y,position,size,gap,labels,zoom,dim,floating}}
}
export async function manageStudio(sql,method,data){
  if(!['GET','PATCH'].includes(method))throw fail(405,'Unsupported method')
  const fields='settings,wallpapers,revision::text AS revision'
  const [current]=await sql('SELECT '+fields+' FROM public.desktop_studio')
  if(method==='GET')return current
  const conflict=()=>fail(409,'Desktop changed. Reload before saving.')
  if(current.revision!==data.revision)throw conflict()
  const {settings,wallpapers}=nextStudio(current,data)
  const added=wallpapers.find(w=>w.image?.startsWith('data:'))
  const bytes=added?.image.slice(23)
  if(added)added.image='/projects/api/wallpaper?id='+added.id
  const [updated]=await sql(`WITH changed AS (
    UPDATE public.desktop_studio SET settings=$1::jsonb,wallpapers=$2::jsonb,revision=revision+1
    WHERE revision=$3 RETURNING ${fields}
  ), inserted AS (
    INSERT INTO public.wallpaper_files(id,image) SELECT $4::text,decode($5,'base64') FROM changed WHERE $4::text IS NOT NULL
  ), removed AS (
    DELETE FROM public.wallpaper_files WHERE id=$6 AND EXISTS(SELECT 1 FROM changed)
  ) SELECT * FROM changed`,
    [JSON.stringify(settings),JSON.stringify(wallpapers),current.revision,added?.id??null,bytes??null,data.remove??null])
  if(!updated)throw conflict()
  return updated
}

export async function serveWallpaper(res,sql,id,owner=false){
  if(!custom(id))return res.writeHead(404).end()
  const source=owner?'wallpaper_files':'public_wallpaper_files'
  const [file]=await sql("SELECT encode(image,'base64') AS image FROM public."+source+" WHERE id=$1",[id])
  if(!file)return res.writeHead(404).end()
  res.setHeader('Content-Type','image/webp')
  res.setHeader('Cache-Control',owner?'private, no-store':'private, no-cache')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.end(Buffer.from(file.image,'base64'))
}
