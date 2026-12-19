import {randomUUID} from 'node:crypto'
import {assetStore} from './asset-store.mjs'
import {wallpaper} from './studio.mjs'

function asset(ref){
  const match=/^azure(-private)?:([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(ref)
  if(match)return {store:assetStore(match[1]?'project-private':'project'),id:match[2],hidden:!!match[1]}
}

async function read(file){
  const bytes=await file.store.get(file.id)
  if(!bytes)throw new Error('Missing screenshot')
  return bytes
}

export async function ownerPreview(ref){
  const file=asset(ref)
  return file?.hidden?'data:image/webp;base64,'+(await read(file)).toString('base64'):ref
}

// Every new image gets an immutable URL. Hidden images never share a public key.
export async function preparePreview(previous,shot,hidden){
  const prior=asset(previous)
  if(shot==='')return ''
  if(shot==null&&(!prior||prior.hidden===hidden))return null
  let bytes
  if(shot!=null){
    const validated=wallpaper({id:'preview',name:'Screenshot',visible:true,image:shot})
    bytes=Buffer.from(validated.image.slice(23),'base64')
  }
  const ref=(hidden?'azure-private:':'azure:')+randomUUID()
  const next=asset(ref)
  try{
    await next.store.put(next.id,bytes??await read(prior))
  }catch{
    throw Object.assign(new Error('Screenshot storage unavailable. Try again.'),{status:503})
  }
  return ref
}

export async function removePreview(ref){
  const file=asset(ref)
  if(file)await file.store.remove(file.id)
}
