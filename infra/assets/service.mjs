import {createServer} from 'node:http'
import {timingSafeEqual} from 'node:crypto'
import {readFile,writeFile,unlink} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

// The tunnel is transport only. Only public project previews have an anonymous read route.
export function imageServer(root,key) {
  if(!/^[a-f0-9]{64}$/.test(key||'')) throw Error('Missing asset service key')
  const expected=Buffer.from('Bearer '+key)
  return createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const end=status=>res.writeHead(status).end()
    if(req.method==='GET'&&req.url==='/health')return end(204)
    const preview=/^\/projects\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.webp$/.exec(req.url)
    if(preview && (req.method==='GET'||req.method==='HEAD')){
      try{
        const bytes=await readFile(join(root,'project-'+preview[1]+'.webp'))
        res.writeHead(200,{
          'Content-Type':'image/webp','Content-Length':bytes.length,
          'Cache-Control':'public, max-age=86400, immutable',
          'Timing-Allow-Origin':'*'
        }).end(req.method==='HEAD'?undefined:bytes)
      }catch(e){end(e.code==='ENOENT'?404:500)}
      return
    }
    const auth=Buffer.from(req.headers.authorization||'')
    if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return end(403)
    const match=/^\/v1\/(photo|desktop|mobile|thumb|project|project-private)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.webp$/.exec(req.url)
    if(!match)return end(404)
    const file=join(root,match[1]+'-'+match[2]+'.webp')
    try {
      if(req.method==='GET'){
        const bytes=await readFile(file)
        res.writeHead(200,{'Content-Type':'image/webp','Content-Length':bytes.length}).end(bytes)
      }else if(req.method==='PUT'){
        if(req.headers['content-type']!=='image/webp')return end(415)
        let size=0
        const chunks=[]
        for await(const chunk of req){
          size+=chunk.length
          if(size>1024000)return end(413)
          chunks.push(chunk)
        }
        const b=Buffer.concat(chunks)
        if(size<30||b.toString('ascii',0,4)!=='RIFF'||b.readUInt32LE(4)!==size-8||b.toString('ascii',8,12)!=='WEBP')return end(400)
        await writeFile(file,b,{flag:'wx',mode:0o600})
        end(201)
      }else if(req.method==='DELETE'){
        await unlink(file)
        end(204)
      }else end(405)
    }catch(e){end(e.code==='ENOENT'?(req.method==='DELETE'?204:404):e.code==='EEXIST'?409:500)}
  })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  imageServer('/var/lib/vishant-assets',process.env.ASSET_SERVICE_KEY).listen(4386,'127.0.0.1')
}
