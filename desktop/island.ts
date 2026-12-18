// Keep the streams and lights registered to the island as its crop changes.
const canvas = document.createElement('canvas')
canvas.id = 'ambience'
canvas.setAttribute('aria-hidden','true')
document.body.prepend(canvas)
const ctx = canvas.getContext('2d')!
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const stars = [[65,220],[137,329],[55,568],[135,734],[241,472],[98,487],
  [351,133],[373,72],[768,92],[896,119],[1002,84],[1027,265],[1158,146],
  [1160,373],[1221,470],[1054,639],[1192,693],[1036,746],[1120,547],[195,649]]
// Stream beds in wallpaper coordinates, from lip to mist.
const streams = [
  [599,307,34,123,-9],[537,457,24,80,-7],[502,529,28,82,-8],
  [479,604,23,112,-12],[276,679,60,171,-8],[996,565,46,252,-14],
  [932,657,24,93,0],[837,398,12,72,0]
]
let frame = 0, previous=0
function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  const ratio=Math.min(devicePixelRatio,1.5)
  canvas.width=Math.round(w*ratio)
  canvas.height=Math.round(h*ratio)
  const {fit,x,y}=document.body.dataset
  const scale=(fit==='contain'?Math.min:Math.max)(canvas.width/1280,canvas.height/(1280/1.5))
  ctx.setTransform(scale,0,0,scale,(canvas.width-1280*scale)*Number(x??50)/100,(canvas.height-1280*scale/1.5)*Number(y??50)/100)
}
function tick(now: number){
  frame=requestAnimationFrame(tick)
  if(now-previous<40) return
  previous=now
  const t=now/1000
  ctx.clearRect(0,0,1280,854)
  ctx.fillStyle='#fff4cf'
  stars.forEach(([x,y],i)=>{
    const glow=Math.pow((1+Math.sin(t*(1+i%4*.24)+i*7.3))/2,4)
    ctx.globalAlpha=.18+.8*glow
    const r=1+Math.round(4*glow)
    ctx.fillRect(x-r,y,2*r+2,2)
    ctx.fillRect(x,y-r,2,2*r+2)
  })
  ctx.fillStyle='#b8ffff'
  for(const [x,y,w,h,drift] of streams){
    for(let i=0;i<w*.55;i++){
      const u=(t*(.65+(i%5)*.15)+i*.618)%1
      const px=x+(i*17.3%w)+drift*u
      ctx.globalAlpha=.48*Math.sin(Math.PI*u)
      ctx.fillRect(Math.round(px),Math.round(y+h*u*u),i%2+1,2+Math.round(u*10))
    }
  }
  // Fireflies along the paths.
  ctx.fillStyle='#ffec79'
  for(let i=0;i<18;i++){
    const x=Math.round(355+i*32+13*Math.sin(t*.63+i))
    const y=Math.round(465+120*Math.sin(i*7)+10*Math.cos(t+i))
    ctx.globalAlpha=.8*Math.pow(Math.sin(t*.8+i),4)
    ctx.fillRect(x,y,3,3)
    ctx.globalAlpha*=.22
    ctx.fillRect(x-3,y-3,9,9)
  }
}
function sync(){
  cancelAnimationFrame(frame)
  canvas.hidden=reduce.matches || document.hidden || (document.body.dataset.wall ?? 'island')!=='island'
  if(!canvas.hidden){resize();frame=requestAnimationFrame(tick)}
}
window.addEventListener('resize',sync)
reduce.addEventListener('change',sync)
document.addEventListener('visibilitychange',sync)
new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-wall','data-fit','data-x','data-y']})
sync()
