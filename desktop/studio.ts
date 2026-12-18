import {adminRequest} from './owner-api.js'
import {thumbnail} from './wallpaper.js'
import {confirmOwner} from './confirm-owner.js'
import {applyIcon,icons} from './catalog.js'

interface Settings {
  wall:string
  fit:'cover'|'contain'
  x:number
  y:number
  position:'bottom'|'top'|'left'|'right'
  size:number
  gap:number
  labels:boolean
  zoom:boolean
  dim:boolean
  floating:boolean
}
interface Wallpaper {id:string, name:string, image:string, visible:boolean}
interface Studio {settings:Settings, revision:string, wallpapers:Wallpaper[],assetWarning?:string}

const builtins = ['island','meadow'].map(id=>({
  id, name:id==='island'?'Island':'Meadow', image:'/desktop/wallpapers/'+id+'.webp', visible:true
}))
const defaults:Settings = {wall:'island',fit:'cover',x:50,y:50,position:'bottom',size:64,gap:24,labels:false,zoom:true,dim:false,floating:false}

function dataUrl(file:Blob) {
  return new Promise<string>((resolve,reject)=>{
    const reader = new FileReader()
    reader.onerror = reader.onabort = ()=>reject(Error('Could not read this file.'))
    reader.onload = ()=>resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

export async function encode(file:File, background='#191237') {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error('Choose a PNG, JPEG or WebP image.')
  const image = new Image()
  image.src = await dataUrl(file)
  await image.decode().catch(()=>{throw Error('Could not decode this image.')})
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) throw Error('Image conversion is unavailable.')
  const longest = Math.max(image.naturalWidth,image.naturalHeight)
  for (let edge=Math.min(1920,longest); edge>=1; edge=Math.floor(edge*.8)) {
    canvas.width = Math.max(1,Math.round(image.naturalWidth*edge/longest))
    canvas.height = Math.max(1,Math.round(image.naturalHeight*edge/longest))
    context.imageSmoothingQuality = 'high'
    context.fillStyle = background
    context.fillRect(0,0,canvas.width,canvas.height)
    context.drawImage(image,0,0,canvas.width,canvas.height)
    for (const quality of [.9,.76,.62]) {
      const blob = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality))
      if (blob?.type!=='image/webp') throw Error('This browser cannot encode WebP.')
      if (blob.size<=500000) return dataUrl(blob)
    }
  }
  throw Error('Choose a smaller image.')
}

function slider(key:string,label:string,min:number,max:number) {
  return `<label class="st-range">${label}<output></output><input type="range" name="${key}" min="${min}" max="${max}"></label>`
}

export function mountStudio(root:HTMLElement):void {
  root.classList.add('studio')
  root.innerHTML = `
    <p role="status">Loading desktop…</p>
    <button type="button" data-id="reload" hidden>Reload from server</button>
    <fieldset disabled hidden>
      <div class="st-layout">
        <div class="st-monitor">
          <h3>Live preview</h3>
          <div class="st-screen">
            <img alt="">
            <div class="st-dock" aria-hidden="true"></div>
          </div>
          <p data-id="summary"></p>
          <div class="st-row">
            <button type="button" data-id="save">Save changes</button>
            <button type="button" data-id="undo">Discard edits</button>
          </div>
          <div class="st-row">
            <button type="button" data-id="export">Export settings</button>
            <button type="button" data-id="reset">Reset defaults</button>
          </div>
        </div>
        <div>
          <h3>Wallpaper</h3>
          <div class="st-gallery"></div>
          <label class="st-file">Add wallpaper<input type="file" accept="image/jpeg,image/png,image/webp"></label>
          <p>Converted on this device to WebP, up to 1920 px and 500 KB. New images start private. Limit of 12 uploads.</p>
          <div data-id="custom">
            <label>Name<input type="text" maxlength="48" required></label>
            <div class="st-row">
              <label><input type="checkbox" name="public"> Public</label>
              <button data-id="remove" type="button">Remove</button>
            </div>
          </div>
          <div class="st-row">
            <button type="button" data-id="default">Set as default</button>
            <label>Fit <select name="fit"><option value="cover">Cover</option><option value="contain">Contain</option></select></label>
          </div>
          <div class="st-pair">${slider('x','Horizontal',0,100)}${slider('y','Vertical',0,100)}</div>
          <h3>Dock pins</h3>
          <p>All apps and Customize stay at the ends. Confirm each pin separately to publish it immediately.</p>
          <div class="st-row st-pins"></div><small role="status" class="pin-feedback"></small>
          <h3>Dock</h3>
          <div class="st-row">
            <button type="button" data-id="classic">Classic</button>
            <button type="button" data-id="compact">Compact</button>
            <button type="button" data-id="sidebar">Sidebar</button>
          </div>
          <label>Position <select name="position"><option value="bottom">Bottom</option><option value="left">Left</option><option value="top">Top</option><option value="right">Right</option></select></label>
          <div class="st-pair">${slider('size','Icon size',28,86)}${slider('gap','Spacing',4,36)}</div>
          <div class="st-pair">
            <label><input type="checkbox" name="labels"> Labels</label>
            <label><input type="checkbox" name="zoom"> Magnify</label>
            <label><input type="checkbox" name="dim"> Auto-dim</label>
            <label><input type="checkbox" name="floating"> Floating</label>
          </div>
        </div>
      </div>
    </fieldset>`
  const find = <T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!
  const button = (id:string)=>find<HTMLButtonElement>('[data-id="'+id+'"]')
  const status = find('[role=status]'), field = find<HTMLFieldSetElement>('fieldset')
  const gallery = find('.st-gallery'), dock = find('.st-dock')
  const image = find<HTMLImageElement>('img'), file = find<HTMLInputElement>('[type=file]')
  const name = find<HTMLInputElement>('[type=text]'), visible = find<HTMLInputElement>('[name=public]')
  const pins=find('.st-pins'),feedback=find('.pin-feedback')
  function renderPins(data:unknown){
    pins.replaceChildren()
    dock.replaceChildren()
    type Pin={revision:string,id:string,icon:keyof typeof icons,icon_image?:string|null,name:string,color:string,visible:boolean,pinned:boolean}
    const rows=data as Pin[]
    for(const app of rows.filter(a=>a.visible && !['apps','settings'].includes(a.id))){
      const toggle=document.createElement('button')
      toggle.type='button'
      toggle.textContent=(app.pinned?'✓ ':'+ ')+app.name
      toggle.setAttribute('aria-pressed',String(app.pinned))
      toggle.onclick=async()=>{
        const reauth=await confirmOwner()
        if(!reauth)return
        field.disabled=true
        try{
          const updated=await adminRequest('apps','PATCH',{id:app.id,revision:app.revision,pinned:!app.pinned,reauth}) as Pin
          Object.assign(app,updated)
          renderPins(rows)
          feedback.textContent=app.name+(app.pinned?' pinned.':' unpinned.')
        }catch(error){feedback.textContent=error instanceof Error?error.message:'Could not update pin.'}
        finally{field.disabled=false}
      }
      pins.append(toggle)
    }
    const entries=[rows.find(a=>a.id==='apps'),...rows.filter(a=>a.visible&&a.pinned&&!['apps','settings'].includes(a.id)),rows.find(a=>a.id==='settings')]
    for(const pin of entries){
      if(!pin || !Object.hasOwn(icons,pin.icon)) continue
      const item=document.createElement('span')
      item.style.setProperty('--swatch','var(--'+pin.color+')')
      item.innerHTML=`<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="${icons[pin.icon]}"/></svg><b></b>`
      item.querySelector('b')!.textContent=pin.name
      applyIcon(item,pin.icon_image)
      dock.append(item)
    }
  }
  void adminRequest('apps','GET').then(renderPins).catch(()=>{dock.textContent='Pins unavailable'})
  let saved:Studio, settings:Settings, selected:string
  let upload:Wallpaper|undefined, remove:string|undefined
  function walls() {
    return [...builtins,...saved.wallpapers.filter(w=>w.id!==remove && w.id!==upload?.id),...(upload?[upload]:[])]
  }
  function preview() {
    const all = walls()
    const current = all.find(w=>w.id===selected) ?? builtins[0]
    if (image.getAttribute('src')!==current.image) image.src = current.image
    image.style.objectFit = settings.fit
    image.style.objectPosition = settings.x+'% '+settings.y+'%'
    dock.dataset.edge = settings.position
    for (const key of ['labels','zoom','dim','floating'] as const) dock.classList.toggle(key,settings[key])
    dock.style.setProperty('--tile',settings.size/12.8+'cqw')
    dock.style.gap = settings.gap/12.8+'cqw'
    find('[data-id=summary]').textContent = 'Preview · '+current.name+'  /  Public default · '+all.find(w=>w.id===settings.wall)?.name
    button('default').disabled = !current.visible || selected===settings.wall
    button('default').textContent = selected===settings.wall?'Current default':'Set as default'
  }
  function render() {
    const all = walls()
    const current = all.find(w=>w.id===selected)!
    gallery.replaceChildren(...all.map(w=>{
      const tile = document.createElement('button')
      tile.type = 'button'
      tile.setAttribute('aria-pressed',String(w.id===selected))
      const thumb = new Image()
      thumb.src = builtins.some(item=>item.id===w.id)?thumbnail(w.id,w.image):w.image
      thumb.onerror=()=>{thumb.onerror=null;thumb.src=w.image}
      thumb.alt = ''
      tile.append(thumb,w.name+(w.visible?'':' · Private'))
      tile.onclick = ()=>{selected=w.id;render();gallery.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()}
      return tile
    }))
    const custom = !builtins.some(w=>w.id===selected)
    find('[data-id=custom]').hidden = !custom
    name.value = current.name
    visible.checked = current.visible
    file.disabled = !!(upload || remove) || saved.wallpapers.length>=12
    name.disabled = visible.disabled = button('remove').disabled = !custom || !!remove || (!!upload && upload.id!==selected)
    button('remove').textContent = saved.wallpapers.some(w=>w.id===selected)?'Remove':'Cancel upload'
    for (const key of ['fit','position','size','gap','x','y','zoom','floating','labels','dim'] as const) {
      const control = find<HTMLInputElement|HTMLSelectElement>('[name="'+key+'"]')
      if (control instanceof HTMLInputElement && control.type==='checkbox') {
        control.checked = Boolean(settings[key])
        control.onchange = ()=>{Object.assign(settings,{[key]:control.checked});preview()}
      } else {
        control.value = String(settings[key])
        const output = control.parentElement?.querySelector('output')
        const update = ()=>{if(output) output.value=control.value+(key==='x'||key==='y'?'%':' px')}
        update()
        control.oninput = ()=>{
          Object.assign(settings,{[key]:output?Number(control.value):control.value})
          update()
          preview()
        }
      }
    }
    preview()
  }
  function restore() {
    settings = {...saved.settings}
    selected = settings.wall
    upload = remove = undefined
    render()
  }
  function edit() {
    upload = {...walls().find(w=>w.id===selected)!,visible:visible.checked,name:name.value.trim()}
    if (!visible.checked && settings.wall===selected) settings.wall='island'
    file.disabled = true
    gallery.querySelector('[aria-pressed=true]')!.lastChild!.textContent = upload.name+(upload.visible?'':' · Private')
    preview()
    status.textContent='Save or discard this wallpaper edit before editing another.'
  }
  name.oninput = edit
  visible.onchange = edit
  button('default').onclick = ()=>{settings.wall=selected;preview()}
  button('remove').onclick = ()=>{
    if (saved.wallpapers.some(w=>w.id===selected)) {
      remove=selected
      status.textContent='Saving will delete this wallpaper. Discard edits to undo.'
    } else status.textContent='Upload canceled.'
    upload=undefined
    if (settings.wall===selected) settings.wall='island'
    selected=settings.wall
    render()
  }
  button('undo').onclick = ()=>{restore();status.textContent='Edits discarded.'}
  button('reset').onclick = ()=>{settings={...defaults};selected=settings.wall;render();status.textContent='Default layout restored in preview. Wallpaper library edits are retained.'}
  button('export').onclick = ()=>{
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(settings,null,2)],{type:'application/json'}))
    link.download = 'desktop-settings.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  const classic = {position:defaults.position,size:defaults.size,gap:defaults.gap,labels:defaults.labels,zoom:defaults.zoom,dim:defaults.dim,floating:defaults.floating}
  for (const [id,preset] of Object.entries({classic,compact:{...classic,size:40,gap:10,zoom:false},sidebar:{...classic,position:'left',size:48,gap:14,floating:false}})) {
    button(id).onclick = ()=>{Object.assign(settings,preset);render()}
  }
  file.onchange = async ()=>{
    const source = file.files?.[0]
    if (!source) return
    field.disabled = true
    status.textContent = 'Preparing wallpaper…'
    try {
      const image = await encode(source)
      selected = 'wall-'+crypto.randomUUID()
      upload = {id:selected,name:source.name.replace(/\.[^.]+$/,'').trim().slice(0,48)||'Wallpaper',image,visible:false}
      render()
      status.textContent='Private preview. Public images are shared on the CDN. Cached copies may remain after hiding.'
    } catch(error) {
      status.textContent=error instanceof Error?error.message:'Cannot prepare this image.'
    } finally {
      file.value=''
      field.disabled=false
    }
  }
  async function sync(write:boolean) {
    if (write && upload && !upload.name) {
      selected=upload.id
      render()
      name.value = ''
      name.reportValidity()
      return
    }
    field.disabled = button('reload').disabled = true
    try {
      const reauth = write?await confirmOwner():null
      if (write && !reauth) return
      status.textContent=write?'Saving desktop…':'Loading desktop…'
      saved = await (write?adminRequest('studio','PATCH',{settings,revision:saved.revision,reauth,upload,remove}):adminRequest('studio','GET')) as Studio
      restore()
      field.hidden = false
      button('reload').hidden = true
      status.textContent=write?saved.assetWarning||'Desktop saved.':''
    } catch(error) {
      status.textContent=error instanceof Error?error.message:'Could not load the desktop.'
      button('reload').hidden = false
    } finally {
      field.disabled = button('reload').disabled = false
    }
  }
  button('save').onclick = ()=>void sync(true)
  button('reload').onclick = ()=>void sync(false)
  void sync(false)
}
