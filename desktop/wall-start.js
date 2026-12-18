// Build injects two tiny WebPs. Start the selected image before the desktop modules.
;(() => {
  const previews = /*previews*/{}
  const base = /*base*/null
  if (!base) return
  let wall = 'meadow'
  try {
    const override = !location.pathname.startsWith('/admin') &&
      new URLSearchParams(location.search).get('preview') !== 'defaults' &&
      JSON.parse(localStorage.getItem('vishant-os-v1') || 'null')?.wall
    const choice = override || localStorage.getItem('os-default-wall')
    if (choice === 'island' || choice === 'meadow') wall = choice
  } catch {}
  const root = document.documentElement
  const size = matchMedia('(max-width:740px)').matches ? 'mobile' : 'desktop'
  const file = wall + '-' + size + '.webp'
  const image = new Image()
  image.fetchPriority = 'high'
  const set = src => root.style.setProperty('--login-wall','url("' + src + '")')
  set(previews[wall])
  image.onload = () => set(image.src)
  image.src = base + file
  window.studioRequest = fetch('/api/studio', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:'{}', signal:AbortSignal.timeout(8000)
  }).catch(() => null)
})()
