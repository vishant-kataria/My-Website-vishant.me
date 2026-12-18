import {assetStore} from './asset-store.mjs'

const sizes = {thumb:[320,65],mobile:[960,78],desktop:[1920,84]}

export async function variants(input) {
  const {default:sharp}=await import('sharp')
  return Promise.all(Object.entries(sizes).map(async ([size,[edge,quality]])=>{
    const bytes=await sharp(input,{limitInputPixels:4096000})
      .resize(edge,edge,{fit:'inside',withoutEnlargement:true}).webp({quality}).toBuffer()
    return [size,size==='desktop' && input.length<bytes.length ? input : bytes]
  }))
}

export async function publishAssets(id,input,store=assetStore) {
  const files=await variants(input)
  const jobs=await Promise.allSettled(files.map(([size,bytes])=>store(size).put(id,bytes)))
  if(jobs.some(job=>job.status==='rejected')){
    await removeAssets(id,store).catch(()=>{})
    throw Error('Could not store wallpaper')
  }
}

export async function removeAssets(id,store=assetStore) {
  await Promise.all(Object.keys(sizes).map(size=>store(size).remove(id)))
}
