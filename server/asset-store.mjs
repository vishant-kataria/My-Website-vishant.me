export function assetStore(kind='photo',key=process.env.ASSET_SERVICE_KEY,request=fetch){
  async function send(method,id,body){
    if(!/^[a-f0-9]{64}$/.test(key||''))throw Error('Image storage unavailable')
    if(!['photo','desktop','mobile','thumb','project','project-private'].includes(kind)||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
      throw Error('Invalid asset')
    const response=await request('https://assets.vishant.me/v1/'+kind+'/'+id+'.webp',{
      method,body,headers:{Authorization:'Bearer '+key,'Content-Type':'image/webp'},
      signal:AbortSignal.timeout(8500),redirect:'error'
    })
    if(method==='GET'&&response.status===404)return
    if(method==='GET'&&response.status===200&&response.headers.get('content-type')==='image/webp')
      return Buffer.from(await response.arrayBuffer())
    if(response.status!==(method==='PUT'?201:204))throw Error('Asset service failed: '+response.status)
  }
  return {put:(id,b)=>send('PUT',id,b),get:id=>send('GET',id),remove:id=>send('DELETE',id)}
}

export function cacheImage(res,owner){
  res.setHeader('Cache-Control',owner?'private, no-store':'public, max-age=300, must-revalidate')
  if(!owner)res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=300, must-revalidate')
}
