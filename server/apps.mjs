import { validApp, validAppId } from '../projects/app-schema.mjs'

const editable = ['name','icon','color','sort_order','visible','pinned','mode','destination','icon_image']
const columns = ['id', ...editable].join(',')
const adminColumns = columns + ',revision::text AS revision'
const table = 'public.desktop_apps'
const fail = (status,message) => Object.assign(new Error(message), {status})
const conflict = () => fail(409,'Application changed or missing. Refresh the catalog.')
const builtins = new Set(['apps','settings','projects','links','pay','bin','lab','about','email','resume','wall'])

export async function publishedApps(sql) {
  const rows = await sql(`SELECT ${columns} FROM ${table} WHERE visible AND id <> 'apps' ORDER BY sort_order,id`,[])
  return rows.filter(row => row.visible && row.id !== 'apps' && validApp(row))
}

// Called only after the existing owner session and request checks.
export async function manageApps(sql,method,data) {
  if (method === 'GET') return sql(`SELECT ${adminColumns} FROM ${table} ORDER BY sort_order,id`,[])
  if (!['POST','PATCH','DELETE'].includes(method)) throw fail(405,'Unsupported method')
  if (!data || !validAppId(data.id)) throw fail(400,'Invalid application ID')
  const {id,revision} = data
  if (id === 'apps' || id === 'settings') throw fail(400,'Reserved desktop control')
  const create = method === 'POST'
  const remove = method === 'DELETE'
  const keys = Object.keys(data)
  const allowed = ['id',...create ? [] : ['revision'],...remove ? [] : editable]
  if (keys.some(key => !allowed.includes(key))) throw fail(400,'Unexpected field')
  if (!create && (typeof revision !== 'string' || !/^[1-9]\d{0,18}$/.test(revision) ||
    BigInt(revision) > 9223372036854775807n)) throw fail(400,'Expected a revision string')
  if (remove) {
    if (builtins.has(id)) throw fail(400,'Hide built-in apps instead')
    const [deleted] = await sql(`DELETE FROM ${table} WHERE id=$1 AND revision=$2 RETURNING id`,[id,revision])
    if (!deleted) throw conflict()
    return deleted
  }
  let app = data
  if (!create) {
    if (keys.length < 3) throw fail(400,'No changes supplied')
    const [current] = await sql(`SELECT ${adminColumns} FROM ${table} WHERE id=$1 AND revision=$2`,[id,revision])
    if (!current) throw conflict()
    app = {...current,...data}
  }
  if (!validApp(app) || !validIcon(app.icon_image)) throw fail(400,'Invalid application fields or icon')
  const params = [id,...editable.map(field=>app[field]??null)]
  if (create) {
    const [added] = await sql(`INSERT INTO ${table} (${columns}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (id) DO NOTHING RETURNING ${adminColumns}`,params)
    if (!added) throw fail(409,'Application ID already exists')
    return added
  }
  const assignments = editable.map((field,i)=>field+'=$'+(i+2)).join(',')
  const [updated] = await sql(`UPDATE ${table} SET ${assignments} WHERE id=$1 AND revision=$11 RETURNING ${adminColumns}`,[...params,revision])
  if (!updated) throw conflict()
  return updated
}

export function validIcon(image){
  if(image==null)return true
  if(typeof image!=='string'||image.length>43715||!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(image))return false
  const b=Buffer.from(image.slice(23),'base64')
  if(b.length<30||b.length>32768||b.toString('latin1',0,4)!=='RIFF'||b.toString('latin1',8,12)!=='WEBP'||b.readUInt32LE(4)!==b.length-8)return false
  let frame=false
  for(let p=12;p<b.length;){
    if(p+8>b.length)return false
    const type=b.toString('latin1',p,p+4), n=b.readUInt32LE(p+4)
    if(p+8+n+(n%2)>b.length)return false
    if(type==='VP8 '){
      if(frame||n<10||b.toString('hex',p+11,p+14)!=='9d012a')return false
      frame=[14,16].every(offset=>{const size=b.readUInt16LE(p+offset)&16383;return size>0&&size<=128})
      if(!frame)return false
    }else if(type==='VP8X'){
      if(n!==10||b[p+8]&2||[12,15].some(k=>b.readUIntLE(p+k,3)>=128))return false
    }else if(!['ALPH','ICCP'].includes(type))return false
    p+=8+n+(n%2)
  }
  return frame
}
