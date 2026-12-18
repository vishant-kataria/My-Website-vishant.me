import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {isIP} from 'node:net'
import {verifyPassword} from './verifier.mjs'
import {verifyFactor} from './mfa.mjs'

const fail = (status,message) => Object.assign(new Error(message),{status})
const hash = input => createHash('sha256').update(input).digest('hex')
const sessionHash = token => hash(['owner-v3',process.env.PROJECTS_ADMIN_SCRYPT,process.env.PROJECTS_ADMIN_MFA,token].join(':'))
const csrf = token => hash('owner-csrf:'+token)
const rejected = () => fail(401,'Check your password and use a fresh authenticator or unused recovery code.')
let busy = 0

async function confirm(req,local,sql,credentials,digest,recheck) {
  const {password,code} = credentials ?? {}
  const config = process.env.PROJECTS_ADMIN_MFA
  if (!config || !process.env.PROJECTS_ADMIN_SCRYPT) throw fail(503,'Owner sign-in needs configuration.')
  if (typeof password !== 'string' || !password.length || password.length>200 ||
      typeof code !== 'string' || !/^(?:[a-fA-F0-9]{32}|[0-9]{6})$/.test(code)) throw fail(400,'Password and code required.')
  const ip = local ? '127.0.0.1' : req.headers['x-vercel-forwarded-for']
  if (typeof ip !== 'string' || !isIP(ip)) throw fail(503,'Client address unavailable.')
  const [capacity] = await sql('SELECT public.owner_reserve($1::inet) AS allowed',[ip])
  if (!capacity?.allowed || busy>=2) throw fail(429,'Too many attempts. Try again later.')
  let matched
  busy++
  try { matched = await verifyPassword(password,process.env.PROJECTS_ADMIN_SCRYPT) }
  finally { busy-- }
  if (matched===null) throw fail(503,'Owner sign-in needs configuration.')
  const factor = verifyFactor(code,config)
  if (!matched || !factor) {
    await sql("INSERT INTO public.owner_history(event) VALUES ('Failed verification')")
    throw rejected()
  }
  const recovery = factor.kind==='recovery'
  const key = recovery ? 'recovery:'+factor.digest : 'totp:'+hash(JSON.parse(config).secret)
  const [row] = await sql('SELECT public.owner_accept($1::inet,$2,$3,$4,$5,$6) AS accepted',
    [ip,key,recovery?1:factor.step,digest,recheck,recovery])
  if (!row?.accepted) throw rejected()
}

export async function ownerSession(req,res,action,local,sql) {
  const origin = local ? 'http://127.0.0.1:4173' : 'https://vishant.me'
  const {method,headers} = req
  if ((method!=='GET' && headers.origin!==origin) ||
      (headers['sec-fetch-site'] && headers['sec-fetch-site']!=='same-origin')) throw fail(403,'Invalid origin')
  const data = req.body ?? {}
  if ((['POST','PATCH'].includes(method) || (method==='DELETE' && action==='apps')) && headers['content-type']?.split(';')[0]!=='application/json') throw fail(415,'Expected JSON')
  if (Buffer.byteLength(JSON.stringify(data))>(action==='portfolio' && data.action==='replace-cv'?2900000:['studio','projects','portfolio'].includes(action)?710000:action==='apps'?65536:16384)) throw fail(413,'Request too large')
  const cookie = (value,age) => res.setHeader('Set-Cookie','owner_v3='+value+
    '; Path=/projects; HttpOnly; SameSite=Strict; Max-Age='+age+(local?'':'; Secure'))
  if (action==='auth' && method==='POST') {
    const fresh = randomBytes(32).toString('hex')
    await confirm(req,local,sql,data,sessionHash(fresh),false)
    cookie(fresh,7200)
    return {authenticated:true,expiresIn:900,csrf:csrf(fresh)}
  }
  if (action==='auth' && !['GET','DELETE'].includes(method)) throw fail(405,'Unsupported method')
  const token = headers.cookie?.match(/(?:^|;\s*)owner_v3=([a-f0-9]{64})(?:;|$)/)?.[1]
  const absent = () => {
    if (action==='auth' && method==='GET') return {authenticated:false}
    throw fail(401,'Session expired. Sign in again.')
  }
  if (!token) return absent()
  const digest=sessionHash(token)
  const proof=csrf(token)
  const supplied=headers['x-csrf-token']
  if (method!=='GET' && (typeof supplied!=='string' || !/^[a-f0-9]{64}$/.test(supplied) ||
    !timingSafeEqual(Buffer.from(supplied),Buffer.from(proof)))) throw fail(403,'Invalid session confirmation.')
  const [session]=await sql(`UPDATE public.owner_sessions SET idle_until=LEAST(now()+interval '15 minutes',issued+interval '2 hours')
    WHERE digest=$1 AND idle_until>now() AND issued>now()-interval '2 hours'
    RETURNING ceil(extract(epoch FROM idle_until-now()))::int AS remaining`,[digest])
  if (!session) return absent()
  if (action==='auth' && method==='DELETE') {
    const all=data.all===true
    await sql(`WITH removed AS (DELETE FROM public.owner_sessions WHERE digest=$1 OR $2::boolean)
      INSERT INTO public.owner_history(event) VALUES ($3)`,[digest,all,all?'Signed out everywhere':'Signed out'])
    cookie('',0)
    return {authenticated:false}
  }
  if ((['apps','studio'].includes(action) && ['POST','PATCH','DELETE'].includes(method)) || (action==='projects' && method==='DELETE')) {
    await confirm(req,local,sql,data.reauth,digest,true)
  }
  return {authenticated:true,expiresIn:Number(session.remaining),csrf:proof}
}
