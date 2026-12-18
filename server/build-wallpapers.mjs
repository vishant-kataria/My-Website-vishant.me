import {readFile,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {variants} from './wallpaper-assets.mjs'

export async function buildWallpapers() {
  const local='/desktop/wallpapers/'
  const previews={}

  for(const id of ['meadow','island']) {
    const input=await readFile('desktop/wallpapers/'+id+'.webp')
    previews[id]='data:image/webp;base64,'+(await sharp(input).resize(72).webp({quality:45}).toBuffer()).toString('base64')
    const files=await variants(input)
    await Promise.all(files.map(async ([size,bytes])=>{
      const key=id+'-'+size
      await writeFile('dist'+local+key+'.webp',bytes)

    }))
  }
  const source=await readFile('desktop/wall-start.js','utf8')
  await writeFile('dist/desktop/wall-start.js',source.replace('/*previews*/{}',JSON.stringify(previews))
    .replace('/*base*/null',JSON.stringify(local)))
}
