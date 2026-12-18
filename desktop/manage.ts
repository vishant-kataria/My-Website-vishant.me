import {icons, type App} from './catalog.js'
import {adminRequest} from './owner-api.js'
import {confirmOwner} from './confirm-owner.js'
import {validApp, validAppId} from '../projects/app-schema.mjs'

type Entry = Pick<App,'name'|'icon'|'color'|'visible'|'pinned'|'mode'> & {
  id:string, destination:string, sort_order:number, revision:string
  icon_image?:string|null
}
const builtin = new Set(['projects','links','pay','bin','lab','about','email','resume','wall'])
const fixed = ['apps','settings']
const targets = {window:['projects','bin','settings'],page:['/portfolio/','/learnings/'],external:[],email:[]}

function element<K extends keyof HTMLElementTagNameMap>(tag:K, content = '', className = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = content
  return node
}

function button(label:string, click:()=>void, style='') {
  const node = element('button',label,style)
  node.type = 'button'
  node.onclick = click
  return node
}

async function encodeIcon(file:File) {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = element('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')!
    const scale = 128 / Math.max(bitmap.width,bitmap.height)
    const w = bitmap.width * scale, h = bitmap.height * scale
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap,(128-w)/2,(128-h)/2,w,h)
    const prefix = 'data:image/webp;base64,'
    for (const quality of [.92,.75,.5]) {
      const url = canvas.toDataURL('image/webp',quality)
      if (url.startsWith(prefix) && atob(url.slice(prefix.length)).length <= 32*1024) return url
    }
    throw Error('Could not encode icon')
  } finally {
    bitmap.close()
  }
}

function icon(key:string, color:string, image?:string|null) {
  const tile = element('span','','am-icon am-'+color)
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path = document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',icons[key as keyof typeof icons])
  path.setAttribute('fill-rule','evenodd')
  svg.append(path)
  tile.append(svg)
  if (image) {
    const img = element('img')
    img.alt = ''
    img.onerror = ()=>tile.replaceChildren(svg)
    img.src = image
    tile.replaceChildren(img)
  }
  return tile
}

export function mountApps(root:HTMLElement):void {
  const shell = element('div','','app-manager')
  const view = element('div')
  const status = element('div','','am-status')
  status.setAttribute('role','status')
  status.tabIndex = -1
  shell.append(status,view)
  root.replaceChildren(shell)
  let entries:Entry[] = []
  let query = ''
  let busy = false

  function notice(message='', error=false) {
    status.textContent = message
    status.classList.toggle('am-error',error)
    if (error) status.focus()
  }

  async function refresh() {
    if (busy) return
    busy = view.inert = true
    notice('Loading apps…')
    try {
      const data = await adminRequest('apps','GET')
      if (!Array.isArray(data)) throw Error('Unexpected app list.')
      entries = data.filter(row=>!fixed.includes(row.id) && validApp(row))
      list()
    } catch (error) {
      notice(error instanceof Error ? error.message : 'Could not load apps.',true)
      if (!view.childElementCount) view.append(button('Try again',refresh))
    } finally {
      busy = view.inert = false
    }
  }

  async function write(method:'POST'|'PATCH'|'DELETE', data:Partial<Entry>, message:string) {
    if (busy) return
    busy = view.inert = true
    notice()
    try {
      const reauth = await confirmOwner()
      if (!reauth || !shell.isConnected) return
      notice('Saving…')
      const result = await adminRequest('apps',method,{...data,reauth}) as Entry
      if (result.id !== data.id || (method !== 'DELETE' && !validApp(result)))
        throw Error('Could not verify the change. Refresh before trying again.')
      entries = entries.filter(item=>item.id !== result.id)
      if (method !== 'DELETE') entries.push(result)
      entries.sort((a,b)=>a.sort_order-b.sort_order || a.id.localeCompare(b.id))
      if (method === 'POST' || data.name) query = ''
      list()
      notice(message)
      status.focus()
    } catch (error) {
      notice(error instanceof Error ? error.message : 'Save failed. Refresh before trying again.',true)
      if ((error as {status?:number})?.status === 409) {
        status.append(' ',button('Reload apps',()=>{
          if (!view.querySelector('form') || confirm('Discard this draft and reload the latest apps?')) void refresh()
        }))
      }
    } finally {
      busy = view.inert = false
    }
  }

  function list() {
    notice()
    const tools = element('div','','am-tools')
    const search = element('input')
    search.type = 'search'
    search.placeholder = 'Search apps'
    search.setAttribute('aria-label','Search apps')
    search.value = query
    const rows = element('div','','am-list')
    const summary = element('div','','am-caption')
    tools.append(search,button('Refresh',refresh),button('+ Add app',()=>editor(),'am-yellow'))
    view.replaceChildren(tools,summary,rows)
    function render() {
      query = search.value
      const matches = entries.filter(app=>[app.name,app.id,app.destination].some(s=>s.toLowerCase().includes(query.trim().toLowerCase())))
      summary.textContent = matches.length+' of '+entries.length+' apps · '+entries.filter(a=>a.visible).length+' visible · '+entries.filter(a=>a.pinned && a.visible).length+' on dock'
      rows.replaceChildren()
      if (!matches.length) rows.append(element('p',entries.length?'No matching apps.':'Add your first app.'))
      for (const app of matches) {
        const row = element('div','','am-row')
        const details = element('div','','am-detail')
        details.append(element('strong',app.name),element('span',app.sort_order+' · '+(app.visible ? app.pinned?'On dock':'Visible':'Hidden')+' · '+app.destination))
        const actions = element('div','','am-actions')
        const {id,revision,visible,pinned} = app
        const show = button(visible?'Hide':'Show',()=>write('PATCH',{id,revision,visible:!visible},app.name+(visible?' hidden.':' shown.')))
        const pin = button(pinned?'Unpin':'Pin',()=>write('PATCH',{id,revision,pinned:!pinned},app.name+(pinned?' unpinned.':' pinned.')),pinned?'am-mint':'')
        pin.disabled = !visible && !pinned
        if (pin.disabled) pin.title = 'Show this app before pinning it.'
        actions.append(show,pin,button('Edit',()=>editor(app)))
        for (const control of actions.children) control.setAttribute('aria-label',control.textContent+' '+app.name)
        row.append(icon(app.icon,app.color,app.icon_image),details,actions)
        rows.append(row)
      }
    }
    search.oninput = render
    render()
  }

  function editor(app?:Entry) {
    notice()
    const form = element('form','','am-editor')
    const preview = element('div','','am-preview')
    const heading = element('h2',app?'Edit app':'Add app')
    const cancel = button('Cancel',()=>list())
    const tools = element('div','','am-tools')
    tools.append(heading,cancel)
    view.replaceChildren(tools,preview,form)

    function field(title:string, control:HTMLElement) {
      const label = element('label',title)
      label.append(control)
      form.append(label)
      return label
    }
    function input(title:string,value='',type='text') {
      const control = element('input')
      control.type = type
      control.value = value
      control.required = true
      field(title,control)
      return control
    }
    function select(title:string,values:string[],value:string) {
      const control = element('select')
      for (const choice of values) control.add(new Option(choice==='lav'?'Lavender':choice[0].toUpperCase()+choice.slice(1),choice))
      control.value = value
      field(title,control)
      return control
    }
    function check(title:string,on:boolean) {
      const control = element('input')
      control.type = 'checkbox'
      control.checked = on
      field(title,control).className = 'am-check'
      return control
    }
    const name = input('Name',app?.name)
    const id = input('App ID',app?.id)
    name.maxLength = id.maxLength = 48
    id.readOnly = !!app
    id.placeholder = 'my-app'
    let customId = !!app
    id.oninput = ()=>{customId = !!id.value}
    name.oninput = ()=>{
      if (!customId) id.value = name.value.toLowerCase().trim().replace(/^[^a-z]+/,'').replace(/[^a-z0-9_-]+/g,'-')
    }
    const glyph = select('Built-in icon',Object.keys(icons),app?.icon ?? 'links')
    const color = select('Color',['paper','yellow','pink','mint','lav','blue'],app?.color ?? 'mint')
    let image = app?.icon_image ?? null
    const upload = element('input')
    upload.type = 'file'
    upload.accept = 'image/png,image/jpeg,image/webp'
    const picker = field('Custom icon (PNG, JPEG or WebP)',upload)
    picker.className = 'am-wide'
    const reset = button('Use built-in icon',()=>{
      image = null
      notice()
      update()
    })
    picker.after(reset)
    reset.className = 'am-wide'
    upload.onchange = async ()=>{
      const file = upload.files?.[0]
      if (!file) return
      upload.value = ''
      form.inert = true
      notice('Preparing icon…')
      try {
        image = await encodeIcon(file)
        if (form.isConnected) {
          notice()
          update()
        }
      } catch {
        if (form.isConnected) notice('Could not prepare this icon. Try another PNG, JPEG or WebP image.',true)
      } finally {
        form.inert = false
      }
    }
    const mode = select('Open as',Object.keys(targets),app?.mode ?? 'external')
    const order = input('Display order',String(app?.sort_order ?? Math.min(2147483647,(entries.at(-1)?.sort_order ?? 0)+10)),'number')
    order.min = '0'
    order.max = '2147483647'
    const destination = input('Destination')
    const target = select('Destination',[], '')
    const label = destination.parentElement!
    const targetLabel = target.parentElement!
    label.className = targetLabel.className = 'am-wide'
    function changeMode() {
      const options = targets[mode.value as Entry['mode']]
      targetLabel.hidden = target.disabled = !options.length
      label.hidden = destination.disabled = !!options.length
      target.replaceChildren(...options.map(value=>new Option(value,value)))
      destination.placeholder = mode.value==='email'?'mailto:you@example.com':'https://example.com/'
      destination.value = ''
      if (app?.mode === mode.value) (options.length?target:destination).value = app.destination
    }
    changeMode()
    mode.onchange = changeMode
    const visible = check('Visible',app?.visible ?? true)
    const pinned = check('Pin to dock',app?.pinned ?? false)
    function update() {
      reset.hidden = !image
      preview.replaceChildren(icon(glyph.value,color.value,image),element('strong',name.value.trim() || 'App preview'),
        element('span',!visible.checked?'Hidden':pinned.checked?'On dock':'All apps'))
    }
    form.oninput = update
    update()

    const actions = element('div','','am-tools am-wide')
    if (app && !builtin.has(app.id)) actions.append(button('Delete',()=>{
      if (confirm('Permanently delete “'+app.name+'”?')) void write('DELETE',{id:app.id,revision:app.revision},app.name+' deleted.')
    },'am-pink'))
    const submit = element('button',app?'Save changes':'Add app','am-yellow')
    submit.type = 'submit'
    actions.append(submit)
    form.append(actions)
    form.onsubmit = event=>{
      event.preventDefault()
      if (!validAppId(id.value) || fixed.includes(id.value) || (!app && entries.some(row=>row.id===id.value)))
        return notice('Choose a unique ID starting with a lowercase letter. Use lowercase letters, digits, - or _.',true)
      const data = {
        id:id.value,name:name.value.trim(),icon:glyph.value,color:color.value,mode:mode.value,
        destination:target.disabled?destination.value.trim():target.value,sort_order:order.valueAsNumber,
        pinned:pinned.checked,visible:visible.checked,icon_image:image
      }
      if (!validApp(data)) return notice('Check the app name and destination. Use an HTTPS link or a mailto: address for email.',true)
      void write(app?'PATCH':'POST',app?{...data,revision:app.revision}:data,data.name+(app?' updated.':' added.'))
    }
    name.focus()
  }
  void refresh()
}
