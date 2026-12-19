const sites=new Map([
  [9,'https://digital-twin-sih.vercel.app/'],[10,'https://careerforgeofficial.streamlit.app/'],
  [12,'https://login.vishant.me/'],[21,'https://vishant.me/link-tree'],[24,'https://payments.vishant.me/']
])
export function projectImage(p:{id:number|string;deployed_url:string|null},custom?:string|null){
  if(custom==='')return
  if(custom?.startsWith('data:image/webp;base64,'))return custom
  if(custom && /^azure:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(custom))
    return 'https://assets.vishant.me/projects/'+custom.slice(6)+'.webp'
  return p.deployed_url && sites.get(Number(p.id))===p.deployed_url?'/desktop/screens/'+p.id+'.jpg':undefined
}
