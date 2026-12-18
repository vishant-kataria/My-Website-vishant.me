import {adminRequest} from './owner-api.js'
import {encode} from './studio.js'

type Visibility = {id:string, hidden?:boolean}
interface Item extends Visibility {
  title:string
  description?:string
  image?:string
  location?:string
  date?:string
  featured?:boolean
  draft?:boolean
  url?:string
  category?:string
  body?:string
}
type Collection = 'projects'|'photos'|'interests'|'stories'|'music'
type Portfolio = Record<Collection,Item[]> & {
  intro:{name:string,greeting:string,title:string,line1:string,line2:string,image:string}
  about:{title:string,lines:string[]}
  social:{email:string,github:string,linkedin:string}
  sections:Visibility[]
}
type Status = 'pending'|'published'|'private'|'hidden'
type Letter = {id:string,text:string,status:Status,createdAt:string}
type Snapshot = {data:Portfolio|null,letters:Letter[],revision:string}
const tabs = {
  welcome:'Welcome', about:'About', projects:'Work', photos:'Photography', interests:'Interests',
  stories:'Stories', music:'Music', sections:'Page layout', guestbook:'Guestbook'
}
type Tab = keyof typeof tabs
const sections:Record<string,string> = {about:'About', work:'Selected work', life:'Life lately', notes:'Notes & other things', guestbook:'Guestbook'}
const itemNames = {projects:'project',photos:'photo',interests:'interest',stories:'story',music:'song'}
const defaults = {
  projects:{description:'',url:'',featured:true}, photos:{description:'',location:'',date:'',image:''},
  interests:{description:''}, stories:{category:'Writing',url:'',image:'',body:'',draft:true}, music:{url:''}
}
const states:Record<Status,string> = {pending:'Pending',published:'Published',private:'Private',hidden:'Hidden'}

function el<T extends keyof HTMLElementTagNameMap>(tag:T, cls='', text=''){
  const node=document.createElement(tag)
  node.className=cls
  node.textContent=text
  return node
}
function button(text:string,run:()=>void,cls=''){
  const node=el('button',cls,text)
  node.type='button'
  node.onclick=run
  return node
}
function call<T>(action:string,payload:object={}){
  return adminRequest('portfolio','POST',{action,...payload}) as Promise<T>
}
function message(error:unknown){
  return error instanceof Error ? error.message : 'Something went wrong. Check your session and try again.'
}

export async function mountPortfolio(root:HTMLElement){
  root.className='portfolio-manager'
  root.textContent='Loading portfolio…'
  try{
    const snapshot=await call<Snapshot>('load')
    if(!snapshot.data){
      const response=await fetch('/portfolio/defaults.json',{cache:'no-store'})
      if(!response.ok)throw Error('Could not load the initial portfolio.')
      snapshot.data=await response.json() as Portfolio
    }
    editor(root,snapshot.data,snapshot.letters,snapshot.revision)
  }catch(error){
    root.replaceChildren(el('p','',message(error)),button('Retry',()=>void mountPortfolio(root)))
  }
}

function editor(root:HTMLElement,data:Portfolio,letters:Letter[],revision:string){
  let active:Tab='welcome'
  let filter:Status='pending'
  const toolbar=el('div','pf-toolbar')
  const notice=el('p','pf-notice')
  notice.setAttribute('role','status')
  const menu=el('div','pf-tabs')
  const pane=el('div','pf-body')
  const main=el('div','pf-main')
  const tools=el('div','pf-actions')
  tools.append(button('Preview ↗',preview),button('Save draft',()=>void save(false)),button('Publish',()=>void save(true),'pf-primary'))
  toolbar.append(el('h1','','Manage Portfolio'),tools,notice)
  main.append(menu,pane)
  root.replaceChildren(toolbar,main)
  function say(text:string,error=false){
    notice.textContent=text
    notice.classList.toggle('pf-error',error)
  }
  function dirty(){
    root.toggleAttribute('data-unsaved',true)
    say('Unsaved changes · Save a draft before leaving.')
  }
  async function busy(text:string,run:()=>Promise<void>){
    if(main.inert)return
    main.inert=tools.inert=true
    say(text)
    try{await run()}catch(error){say(message(error),true)}
    finally{main.inert=tools.inert=false}
  }
  function preview(){
    const key='portfolio-preview'
    try{
      const copy=structuredClone(data)
      for(const kind of Object.keys(itemNames) as Collection[]){
        copy[kind]=copy[kind].filter(item=>!item.hidden)
      }
      for(const story of copy.stories)story.draft=false
      sessionStorage.setItem(key,JSON.stringify(copy))
      const popup=window.open('/portfolio/?preview=1','_blank')
      if(popup)popup.opener=null
      else say('Allow pop-ups to open a local preview.',true)
    }catch{say('Preview needs session storage in your browser.',true)}
    finally{try{sessionStorage.removeItem(key)}catch{/* Storage disabled */}}
  }
  function validate(){
    for(const kind of Object.keys(itemNames) as Collection[]){
      const index=data[kind].findIndex(item=>!item.hidden&&!item.draft&&(
        !item.title.trim() || (kind==='photos'&&!item.image) ||
        (kind==='stories'&&!item.body?.trim()&&!item.url?.trim())
      ))
      if(index>=0){
        active=kind
        render(index)
        say('Complete or hide '+itemNames[kind]+' '+(index+1)+' before publishing. Add a title and, for photos or stories, an image or story content.',true)
        return false
      }
    }
    return true
  }
  async function save(publish:boolean){
    if(publish&&(!validate()||!confirm('Publish the current portfolio? Hidden items and draft stories will stay private.')))return
    await busy(publish?'Publishing…':'Saving draft…',async()=>{
      const result=await call<{revision:string}>(publish?'publish':'save',{data,revision})
      revision=result.revision
      root.removeAttribute('data-unsaved')
      say(publish?'Portfolio published.':'Draft saved. Your public page is unchanged.')
    })
  }
  function field(label:string,value:string|undefined,apply:(value:string)=>void,kind='text'){
    const wrap=el('label','pf-field',label)
    const input=kind==='body'||kind==='lines'||kind==='description'?el('textarea'):el('input')
    if(input instanceof HTMLTextAreaElement)input.rows=kind==='body'?10:kind==='lines'?4:2
    else input.type=kind
    input.maxLength=kind==='body'?50000:kind==='lines'?205000:2048
    input.value=value||''
    input.oninput=()=>{apply(input.value);dirty()}
    wrap.append(input)
    return wrap
  }
  function toggle(label:string,checked:boolean,apply:(checked:boolean)=>void){
    const wrap=el('label','pf-toggle')
    const input=el('input')
    input.type='checkbox'
    input.checked=checked
    input.onchange=()=>{apply(input.checked);dirty()}
    wrap.append(input,label)
    return wrap
  }
  function imageEditor(record:{image?:string},isIntro=false,thumb?:HTMLImageElement){
    const container=el('div','pf-media')
    const img=el('img')
    img.alt=isIntro?'Welcome illustration':'Uploaded image'
    const file=el('input')
    file.type='file'
    file.accept='image/jpeg,image/png,image/webp'
    file.hidden=true
    const actions=el('div','pf-actions')
    const choose=button('',()=>file.click())
    const clear=button(isIntro?'Restore tree':'Remove image',()=>{
      record.image=isIntro?'/portfolio/tree.svg':''
      dirty()
      refresh()
    })
    function refresh(){
      const url=record.image||''
      for(const image of thumb?[img,thumb]:[img]){
        image.hidden=!url
        image.loading='lazy'
        if(url)image.src=url.replace(/^\/api\/portfolio-image\?/,'/projects/api/portfolio-image?')
        else image.removeAttribute('src')
      }
      choose.textContent=url?'Replace image':'Upload image'
      clear.hidden=!url||url==='/portfolio/tree.svg'
    }
    file.onchange=()=>{
      const source=file.files?.[0]
      if(!source)return
      file.value=''
      void busy('Compressing and uploading…',async()=>{
        const image=await encode(source,'#fefae9')
        const result=await call<{image:string}>('upload',{image})
        record.image=result.image
        refresh()
        dirty()
      })
    }
    actions.append(choose,clear,file,el('span','pf-hint','JPEG, PNG or WebP · Compressed to 500 KB or less.'))
    container.append(img,actions)
    refresh()
    return container
  }
  function render(open=-1){
    menu.replaceChildren()
    for(const key of Object.keys(tabs) as Tab[]){
      const nav=button(tabs[key],()=>{active=key;render()})
      if(active===key)nav.setAttribute('aria-current','page')
      menu.append(nav)
    }
    pane.replaceChildren(el('h2','',tabs[active]))
    if(active==='welcome'){
      const {intro,social}=data
      const cv=el('input')
      cv.type='file'
      cv.accept='application/pdf,.pdf'
      cv.hidden=true
      const view=el('a','','View current CV ↗')
      view.href='/api/cv'
      view.target='_blank'
      view.rel='noopener'
      const actions=el('div','pf-actions')
      actions.append(view,cv,button('Upload new CV',()=>cv.click()))
      cv.onchange=()=>{
        const file=cv.files?.[0]
        cv.value=''
        if(!file)return
        if(!file.name.toLowerCase().endsWith('.pdf')||file.size>2097152||!file.size)
          return say('Choose a PDF up to 2 MB.',true)
        if(!confirm('Publish '+file.name+' as your public CV on both the portfolio and Vishant OS now?'))return
        void busy('Updating CV…',async()=>{
          const bytes=new Uint8Array(await file.arrayBuffer())
          let raw=''
          for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
          await call('replace-cv',{pdf:btoa(raw)})
          say('CV updated on both sites. Other edits are unchanged.')
        })
      }
      pane.append(
        el('h2','','CV'),el('p','','PDF up to 2 MB. Replaces the public CV on both sites immediately after confirmation.'),actions,
        field('Name',intro.name,v=>intro.name=v),field('Greeting',intro.greeting,v=>intro.greeting=v),
        field('Headline',intro.title,v=>intro.title=v),field('First line',intro.line1,v=>intro.line1=v),
        field('Second line',intro.line2,v=>intro.line2=v),imageEditor(intro,true),
        el('h2','','Contact links'),field('Email',social.email,v=>social.email=v,'email'),
        field('GitHub URL',social.github,v=>social.github=v,'url'),field('LinkedIn URL',social.linkedin,v=>social.linkedin=v,'url')
      )
    }else if(active==='about'){
      pane.append(field('Heading',data.about.title,v=>data.about.title=v),
        field('Education and achievements · one per line',data.about.lines.join('\n'),v=>data.about.lines=v.split('\n'),'lines'))
    }else if(active==='guestbook')guestbook()
    else if(active==='sections'){
      pane.append(el('p','pf-hint','Welcome stays first. Drag the handles or use arrows to reorder sections. Empty sections disappear automatically.'))
      order(data.sections,(item,row)=>{
        row.append(el('strong','',sections[item.id]),toggle('Show',!item.hidden,v=>item.hidden=!v))
      })
    }else collection(active,open)
  }
  function order<T extends Visibility>(items:T[],fill:(item:T,row:HTMLElement,index:number)=>void){
    let from=-1
    items.forEach((item,index)=>{
      const block=el('div','pf-block')
      const row=el('div','pf-row')
      const controls=el('div','pf-actions')
      const handle=el('span','pf-handle','⠿')
      handle.title='Drag to reorder'
      handle.draggable=true
      const up=button('↑',()=>move(index,index-1))
      const down=button('↓',()=>move(index,index+1))
      up.disabled=index===0
      down.disabled=index===items.length-1
      up.setAttribute('aria-label','Move item '+(index+1)+' up')
      down.setAttribute('aria-label','Move item '+(index+1)+' down')
      function move(a:number,b:number){
        if(a===b||a<0||b<0||b>=items.length)return
        items.splice(b,0,items.splice(a,1)[0])
        dirty()
        render(b)
      }
      handle.ondragstart=event=>{
        from=index
        event.dataTransfer?.setData('text/plain',String(index))
      }
      handle.ondragend=()=>{from=-1}
      block.ondragover=event=>{if(from>=0)event.preventDefault()}
      block.ondrop=event=>{
        if(from<0)return
        event.preventDefault()
        move(from,index)
      }
      controls.append(handle,up,down)
      row.append(controls)
      block.append(row)
      pane.append(block)
      fill(item,row,index)
    })
  }
  function collection(kind:Collection,open:number){
    const items=data[kind]
    const add=button('+ Add '+itemNames[kind],()=>{
      items.push({id:crypto.randomUUID(),title:'',hidden:false,...defaults[kind]})
      dirty()
      render(items.length-1)
    },'pf-primary')
    add.disabled=items.length>=100
    const hints={
      photos:'Each photo has its own caption. Drag to reorder or use the arrows. Hide photos to change how many visitors see.',
      stories:'Write a post or link to a page. Preview includes draft stories. Uncheck “Draft” before publishing a story.',
      interests:'Short updates appear below your photos. Add as many as you want to show.',
      projects:'Featured projects get their own row. Others appear as compact links.',
      music:'Songs appear under “On repeat”. Add an optional link to each track.'
    }
    pane.append(el('p','pf-hint',hints[kind]),add)
    if(!items.length)pane.append(el('p','pf-empty','Nothing here yet. This list will stay hidden until you add something.'))
    order(items,(item,row,index)=>{
      const title=el('strong')
      function updateTitle(){
        title.textContent=(item.title||'Untitled '+itemNames[kind])+(item.draft?' · Draft':'')+(item.hidden?' · Hidden':'')
      }
      updateTitle()
      const content=el('div','pf-fields')
      const edit=button('',()=>toggleEditor(content.hidden))
      function toggleEditor(show:boolean){
        edit.textContent=show?'Close':'Edit'
        edit.setAttribute('aria-expanded',String(show))
        content.hidden=!show
      }
      toggleEditor(index===open)
      const thumb=kind==='photos'?el('img','pf-thumb'):undefined
      if(thumb){
        thumb.alt=''
        row.append(thumb)
      }
      row.append(title,edit)
      row.parentElement!.append(content)
      const options=el('div','pf-actions')
      options.append(toggle('Show',!item.hidden,v=>{item.hidden=!v;updateTitle()}))
      if(kind==='stories')options.append(toggle('Draft',!!item.draft,v=>{item.draft=v;updateTitle()}))
      if(kind==='projects')options.append(toggle('Featured',!!item.featured,v=>item.featured=v))
      options.append(button('Remove',()=>{
        if(!confirm('Remove this '+itemNames[kind]+' from your edits?'))return
        items.splice(index,1)
        dirty()
        render()
      },'pf-danger'))
      content.append(options,field('Title',item.title,v=>{item.title=v;updateTitle()}))
      if(kind==='stories')content.append(field('Category',item.category,v=>item.category=v),field('Story',item.body,v=>item.body=v,'body'))
      if(kind==='projects'||kind==='photos'||kind==='interests')content.append(field('Description',item.description,v=>item.description=v,'description'))
      if(kind==='photos')content.append(field('Location',item.location,v=>item.location=v),field('Date',item.date,v=>item.date=v,'date'))
      if(kind==='projects'||kind==='music'||kind==='stories')content.append(field('Link',item.url,v=>item.url=v))
      if(kind==='photos'||kind==='stories')content.append(imageEditor(item,false,thumb))
      if(index===open){
        row.scrollIntoView({block:'nearest'})
        content.querySelector<HTMLInputElement>('input[type=text]')?.focus({preventScroll:true})
      }
    })
  }
  function guestbook(){
    pane.append(el('p','pf-hint','Moderation takes effect immediately. Private notes can only be read here or deleted.'))
    const filters=el('div','pf-actions')
    for(const key of Object.keys(states) as Status[]){
      const count=letters.filter(letter=>letter.status===key).length
      const tab=button(states[key]+' ('+count+')',()=>{filter=key;render()})
      tab.setAttribute('aria-pressed',String(filter===key))
      filters.append(tab)
    }
    filters.append(button('Refresh',()=>void busy('Checking for letters…',async()=>{
      letters=(await call<Snapshot>('load')).letters
      render()
      say('Guestbook refreshed.'+(root.hasAttribute('data-unsaved')?' You have unsaved edits.':''))
    })))
    pane.append(filters)
    const visible=letters.filter(letter=>letter.status===filter)
    if(!visible.length)pane.append(el('p','pf-empty','No '+states[filter].toLowerCase()+' notes.'))
    for(const letter of visible){
      const block=el('div','pf-block pf-letter')
      block.append(el('time','',new Date(letter.createdAt).toLocaleString()),el('p','',letter.text))
      const actions=el('div','pf-actions')
      function moderate(status:Status|'deleted'){
        if(status==='deleted'&&!confirm('Permanently delete this note? This cannot be undone.'))return
        void busy('Updating guestbook…',async()=>{
          await call('moderate',{id:letter.id,status})
          if(status==='deleted')letters=letters.filter(l=>l.id!==letter.id)
          else letter.status=status
          render()
          say('Note '+status+'.'+(root.hasAttribute('data-unsaved')?' You have unsaved edits.':''))
        })
      }
      if(filter!=='private'){
        if(filter!=='published')actions.append(button('Publish',()=>moderate('published'),'pf-primary'))
        if(filter!=='hidden')actions.append(button('Hide',()=>moderate('hidden')))
      }
      actions.append(button('Delete',()=>moderate('deleted'),'pf-danger'))
      block.append(actions)
      pane.append(block)
    }
  }
  render()
}
