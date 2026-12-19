import {adminRequest} from './owner-api.js'
import {confirmOwner} from './confirm-owner.js'
import {projectImage} from './project-image.js'

const labels={active:'Active',development:'In development',archived:'Recycle Bin',hidden:'Hidden'}
type State=keyof typeof labels
type Summary={id:number;name:string;type:string;status:State;featured:boolean;description:string;github_url:string;tags:string[]}
type Row=Summary & {revision:string;screenshot:string|null;deployed_url:string|null;local_url:string;drive_link:string;project_path:string;start_cmd:string}
async function compress(file:File){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Choose a PNG, JPEG or WebP up to 12 MB.')
  const image=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1280/Math.max(image.width,image.height))
  canvas.width=Math.max(1,Math.round(image.width*scale))
  canvas.height=Math.max(1,Math.round(image.height*scale))
  const ctx=canvas.getContext('2d')!
  ctx.imageSmoothingQuality='high'
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  image.close()
  for(const quality of [.8,.68,.55]){
    const data=canvas.toDataURL('image/webp',quality)
    if(data.startsWith('data:image/webp;')&&data.length<=(quality===.55?682687:245760))return data
  }
  throw Error('Choose a smaller screenshot.')
}
export function projectManager(root:HTMLElement){
  root.className='project-manager'
  const message=(e:unknown)=>e instanceof Error?e.message:'Please retry.'
  async function list(notice=''){
    root.innerHTML='<h1>Projects</h1><button class="btn">Add project</button><p role="status">Loading…</p><div class="pm-filters"></div><div class="pm-list"></div>'
    const guidance='The Recycle Bin is public. Hidden projects only appear here.'
    const status=root.querySelector('p')!,rows=root.querySelector<HTMLElement>('.pm-list')!,filters=root.querySelector('.pm-filters')!
    root.querySelector('button')!.onclick=()=>edit()
    try{
      const projects=await adminRequest('projects','GET') as Summary[]
      if(!rows.isConnected)return
      for(const p of projects){
        const row=document.createElement('div'),name=document.createElement('span'),btn=document.createElement('button')
        row.className='change'
        row.dataset.state=p.status
        name.textContent=p.name
        const badge=document.createElement('strong')
        badge.textContent=(p.featured?'★ ':'')+labels[p.status]
        if(p.tags.length){
          const tags=document.createElement('small')
          tags.textContent=p.tags.join(' · ')
          name.append(tags)
        }
        btn.className='btn'
        btn.textContent='Edit'
        async function open(next?:State){
          rows.inert=true
          try{
            const data=await adminRequest('project','POST',{id:Number(p.id)}) as Row
            if(rows.isConnected)edit(data,next)
          }catch(e){status.textContent=message(e)}
          finally{rows.inert=false}
        }
        btn.onclick=()=>open()
        row.append(name,badge,btn)
        if(p.status!=='hidden'){
          const action=document.createElement('button')
          const archived=p.status==='archived'
          action.textContent=archived?'Restore':'Archive'
          action.onclick=()=>open(archived?'active':'archived')
          row.append(action)
        }
        rows.append(row)
      }
      for(const [state,label] of Object.entries({all:'All',...labels})){
        const filter=document.createElement('button')
        const count=projects.filter(p=>state==='all'||p.status===state).length
        filter.textContent=label+' · '+count
        filter.setAttribute('aria-pressed',String(state==='all'))
        filter.onclick=()=>{
          filters.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===filter)))
          rows.querySelectorAll<HTMLElement>('.change').forEach(row=>row.hidden=state!=='all'&&row.dataset.state!==state)
          status.textContent=count?guidance:'No projects in this view.'
        }
        filters.append(filter)
      }
      status.textContent=notice||guidance
    }catch(e){status.textContent=message(e)}
  }
  function edit(p?:Row,next?:State){
    root.innerHTML=`<h1>${p?'Edit':'Add'} project</h1><form>
      <label>Name<input name="title" required maxlength="180"></label>
      <label>Status<select name="status"><option value="active">Active</option><option value="development">In development</option><option value="archived">Recycle Bin</option><option value="hidden">Hidden</option></select></label>
      <p class="pm-note"></p>
      <label class="pm-feature"><input type="checkbox" name="featured"> Feature in Explorer</label>
      <label>Description<textarea name="description" rows="3" maxlength="1000" placeholder="What does it do?"></textarea></label>
      <label>Technology tags<input name="tags" placeholder="TypeScript, Neon, Vercel"></label>
      <label>GitHub repository<input name="github_url" type="url" placeholder="https://github.com/owner/repo" maxlength="2048"></label>
      <label>Launch method<select name="kind"><option value="deployed">Website</option><option value="local">Existing setup guide</option></select></label>
      <label>Website<input name="deployedUrl" type="url" placeholder="https://"></label>
      <fieldset><label>Local URL<input name="localUrl" type="url"></label>
      <label>Download URL<input name="driveLink" type="url"></label>
      <label>Project folder<input name="projectPath"></label>
      <label>Start command<input name="startCmd"></label></fieldset>
      <label>Screenshot (optional)<input type="file" accept="image/jpeg,image/png,image/webp"></label>
      <img hidden alt="Screenshot preview"><button type="button" class="btn" hidden>Remove screenshot</button>
      <p role="status"></p><div><button class="btn">Save</button> <button type="button" class="btn">Cancel</button> <button type="button" class="pm-delete">Delete permanently</button></div></form>`
    const form=root.querySelector('form')!,input=(name:string)=>form.elements.namedItem(name) as HTMLInputElement
    const local=form.querySelector('fieldset')!,status=form.querySelector('p')!,file=form.querySelector<HTMLInputElement>('[type=file]')!,img=form.querySelector('img')!
    const [remove,,cancel,del]=form.querySelectorAll('button')
    input('title').value=p?.name??''
    input('status').value=next??p?.status??'active'
    input('featured').checked=p?.featured??false
    input('description').value=p?.description??''
    input('tags').value=p?.tags.join(', ')??''
    input('github_url').value=p?.github_url??''
    input('kind').value=p?.type??'deployed'
    input('kind').parentElement!.hidden=p?.type!=='local'
    input('deployedUrl').value=p?.deployed_url??''
    input('localUrl').value=p?.local_url??''
    input('driveLink').value=p?.drive_link??''
    input('projectPath').value=p?.project_path??''
    input('startCmd').value=p?.start_cmd??''
    function toggle(){
      local.disabled=local.hidden=input('kind').value!=='local'
      input('deployedUrl').disabled=input('deployedUrl').parentElement!.hidden=!local.hidden
      const state=input('status').value as State
      input('deployedUrl').required=local.hidden&&state==='active'
      input('featured').disabled=input('featured').parentElement!.hidden=state!=='active'
      form.querySelector('.pm-note')!.textContent={
        active:'Shown in All Projects. Featured projects also appear in Featured.',
        archived:'Visible in the public Recycle Bin with its GitHub link. The original website and setup details are kept.',
        development:'Visible in In development. You can add the website later.',
        hidden:'Removed from Explorer and the Recycle Bin. Direct website and GitHub links can still work.'
      }[state]
    }
    toggle()
    input('kind').onchange=toggle
    input('status').onchange=toggle
    let screenshot:string|undefined
    function show(src?:string){
      img.onerror=null
      img.hidden=remove.hidden=!src
      if(!src){img.removeAttribute('src');return}
      img.onerror=()=>{
        img.onerror=null
        const fallback=p&&projectImage(p)
        if(fallback&&fallback!==src)img.src=fallback
        else img.hidden=true
        status.textContent='Screenshot unavailable.'+(fallback&&fallback!==src?' Showing the bundled preview.':'')
      }
      img.src=src
    }
    if(p)show(projectImage(p,p.screenshot))
    remove.onclick=()=>{screenshot='';file.value='';show()}
    file.onchange=async()=>{
      const chosen=file.files?.[0]
      if(!chosen)return
      form.inert=true
      try{screenshot=await compress(chosen);show(screenshot);status.textContent='Ready to publish.'}
      catch(e){status.textContent=message(e);file.value=''}
      finally{form.inert=false}
    }
    cancel.onclick=()=>void list()
    del.hidden=!p
    del.onclick=async()=>{
      if(!p||!confirm('Permanently delete '+p.name+'? This cannot be undone. To keep it, choose Recycle Bin instead.'))return
      const reauth=await confirmOwner()
      if(!reauth)return
      form.inert=true
      try{const result=await adminRequest('projects','DELETE',{id:Number(p.id),revision:p.revision,reauth}) as {assetWarning?:string};await list(result.assetWarning)}
      catch(e){status.textContent=message(e);form.inert=false}
    }
    form.onsubmit=async e=>{
      e.preventDefault()
      const tags=[...new Set(input('tags').value.split(',').map(tag=>tag.trim()).filter(Boolean))]
      if(tags.length>12||tags.some(tag=>tag.length>32)){
        status.textContent='Use up to 12 comma-separated tags, each 32 characters or fewer.'
        input('tags').focus()
        return
      }
      const data=Object.fromEntries(new FormData(form))
      const featured=data.status==='active'&&input('featured').checked
      const changedSite=p&&(p.type!==data.kind||(p.deployed_url??'')!==(data.deployedUrl??''))
      if(p?.type==='local'&&data.kind==='deployed'&&!confirm('Replace the existing local setup details with the new website?'))return
      form.inert=true
      try{
        const result=await adminRequest('projects',p?'PATCH':'POST',{...data,type:data.kind,name:data.title,featured,tags,screenshot:screenshot??(changedSite?'':undefined),...(p?{id:Number(p.id),revision:p.revision}:{})}) as {assetWarning?:string}
        await list(result.assetWarning??'Saved '+data.title+' · '+labels[input('status').value as State])
      }catch(e){form.inert=false;status.textContent=message(e)}
    }
  }
  void list()
}
