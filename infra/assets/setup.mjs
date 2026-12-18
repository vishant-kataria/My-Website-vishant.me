// Run from the website repository in an interactive Windows terminal.
// Do not pass the service key on a command line or write it to a local file.
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {assetStore} from '../../server/asset-store.mjs'

const project=JSON.parse(readFileSync('.vercel/repo.json','utf8')).projects.find(p=>p.directory==='.')
if(project?.name!=='my-website-vishant-me')throw Error('Check the Vercel project link first')
const files=['install.sh','service.mjs','vishant-assets.service']
const copy=files.map(name=>{
  const bytes=readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n')
  return 'echo '+Buffer.from(bytes).toString('base64')+' | base64 -d > '+name
})
const command=['set -eu','umask 077','work=$(mktemp -d)','cd "$work"',...copy,
  'runtime=$(ls -1d "$HOME"/.nvm/versions/node/v24.*/bin/node | sort -V | tail -1)',
  'sudo -n sh ./install.sh "${runtime:-/usr/bin/node}" >&2','rm -f install.sh service.mjs vishant-assets.service',
  'cd /','rmdir "$work"','sudo -n cat /etc/vishant-assets.env'].join('; ')
const ssh=spawnSync('ssh.exe',['-T','-o','IdentityAgent=SSH_AUTH_SOCK','-o','StrictHostKeyChecking=yes','azure',command],
  {stdio:['inherit','pipe','inherit'],encoding:'utf8'})
const key=ssh.stdout?.trim().match(/^ASSET_SERVICE_KEY=([0-9a-f]{64})$/m)?.[1]
if(ssh.status!==0||!key)throw Error('Azure setup failed. Check SSH and sudo permissions.')
const photos=assetStore('photo',key)
const id=randomUUID()
const sample=readFileSync('desktop/wallpapers/meadow.webp')
await photos.put(id,sample)
try{
  if(!(await photos.get(id))?.equals(sample))throw Error('Storage read failed')
}finally{await photos.remove(id)}
console.log('Azure image upload, read and removal verified.')
const saved=spawnSync('cmd.exe',['/d','/c','vercel.cmd env add ASSET_SERVICE_KEY production --sensitive --yes'],
  {input:key,windowsHide:true,stdio:['pipe','ignore','inherit']})
if(saved.status!==0)throw Error('Check Vercel configuration. No existing key was overwritten.')
console.log('Vercel image service configured. No website deployment performed.')
