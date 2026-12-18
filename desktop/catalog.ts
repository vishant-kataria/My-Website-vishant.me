import { validApp } from '../projects/app-schema.mjs'
export type Panel = 'apps' | 'bin' | 'projects' | 'settings'
export type Wallpaper = string

export function isWebp(value:unknown):value is string {
  return typeof value==='string' && /^data:image\/webp;base64,[a-zA-Z0-9+/]+={0,2}$/.test(value)
}

export function applyIcon(tile:HTMLElement, source:unknown) {
  const fallback = tile.querySelector('svg')
  if (!fallback || !isWebp(source)) return
  const image = new Image()
  image.alt = ''
  image.onload = ()=>fallback.replaceWith(image)
  image.src = source
}

export const icons = {
  apps: 'M3 3h5v5H3z M10 3h5v5h-5z M17 3h5v5h-5z M3 10h5v5H3z M10 10h5v5h-5z M17 10h5v5h-5z M3 17h5v5H3z M10 17h5v5h-5z M17 17h5v5h-5z',
  projects: 'M2 4h8l3 3h9v14H2z',
  links: 'M10 6H7a6 6 0 000 12h3v-3H7a3 3 0 010-6h3z M14 6h3a6 6 0 010 12h-3v-3h3a3 3 0 000-6h-3z M7 10.5h10v3H7z',
  pay: 'M2 4h20v16H2z M5 7v2h14V7z M5 13v4h14v-4z',
  bin: 'M3 4h6V2h6v2h6v3H3z M5 8h14l-1 14H6z M8 10l.5 9H10l-.5-9z M14.5 10l-.5 9h1.5l.5-9z',
  lab: 'M9 4L1 12l8 8 2-2-6-6 6-6z M15 4l8 8-8 8-2-2 6-6-6-6z',
  settings: 'M2 4h20v2H2z M2 11h20v2H2z M2 18h20v2H2z M6 2h3v6H6z M15 9h3v6h-3z M8 16h3v6H8z',
  about: 'M12 2a5 5 0 110 10 5 5 0 010-10M2 22v-3q10-11 20 0v3z',
  resume: 'M4 2h11l5 5v15H4z M8 11v2h8v-2z M8 16v2h8v-2z',
  email: 'M2 4h20v16H2z M4 6v3l8 5 8-5V6l-8 5z',
  wall: 'M2 2h20v20H2z M4 18h16l-5-9-5 6-3-3z M6 7a2 2 0 104 0 2 2 0 10-4 0',
} as const

type Launch =
  | { mode: 'window'; panel: Panel }
  | { mode: 'page'; url: '/learnings/' | '/portfolio/' }
  | { mode: 'external'; url: `https://${string}` }
  | { mode: 'email'; url: `mailto:${string}` }

export type App = Launch & {
  name: string
  icon: keyof typeof icons
  icon_image?: string|null
  color: 'paper' | 'yellow' | 'pink' | 'mint' | 'lav' | 'blue'
  order: number
  visible: boolean
  pinned: boolean
}

export function createCatalog(resume: string) {
  if (!resume.startsWith('https://')) throw new Error('Expected HTTPS résumé link')
  return {
    apps: {
      name: 'All apps', icon: 'apps', color: 'paper', order: 0, visible: false, pinned: false,
      mode: 'window', panel: 'apps'
    },
    projects: {
      name: 'Projects', icon: 'projects', color: 'yellow', order: 10, visible: true, pinned: true,
      mode: 'window', panel: 'projects'
    },
    links: {
      name: 'My links', icon: 'links', color: 'pink', order: 20, visible: true, pinned: true,
      mode: 'external', url: 'https://vishant.me/link-tree'
    },
    pay: {
      name: 'Payments', icon: 'pay', color: 'mint', order: 30, visible: true, pinned: true,
      mode: 'external', url: 'https://payments.vishant.me/'
    },
    bin: {
      name: 'Recycle Bin', icon: 'bin', color: 'lav', order: 40, visible: true, pinned: true,
      mode: 'window', panel: 'bin'
    },
    settings: {
      name: 'Customize', icon: 'settings', color: 'blue', order: 50, visible: true, pinned: false,
      mode: 'window', panel: 'settings'
    },
    about: {
      name: 'About', icon: 'about', color: 'pink', order: 60, visible: true, pinned: false,
      mode: 'page', url: '/portfolio/'
    },
    resume: {
      name: 'Resume', icon: 'resume', color: 'yellow', order: 70, visible: true, pinned: false,
      mode: 'external', url: resume as `https://${string}`
    },
    email: {
      name: 'Email', icon: 'email', color: 'mint', order: 80, visible: true, pinned: false,
      mode: 'email', url: 'mailto:vishantkataria161@gmail.com'
    },
    wall: {
      name: 'Wallpaper', icon: 'wall', color: 'blue', order: 90, visible: true, pinned: false,
      mode: 'window', panel: 'settings'
    },
  } as const satisfies Record<string, App>
}

export type AppId = string

export function fromPublished(data: unknown, fallback: ReturnType<typeof createCatalog>): Record<string,App> {
  if (!Array.isArray(data)) throw Error('Invalid application list')
  const result: Record<string,App> = Object.create(null)
  // Both controls always remain available, even when the public list is empty.
  result.apps = fallback.apps
  result.settings = fallback.settings
  for (const row of data) {
    if (!validApp(row) || row.id==='lab' || !row.visible || row.id in result) continue
    const {name,icon,color,pinned,sort_order:order,visible} = row
    let launch: Launch
    switch (row.mode) {
      case 'window': launch = {mode:row.mode,panel:row.destination}; break
      case 'external': launch = {mode:row.mode,url:row.id==='resume' ? fallback.resume.url : row.destination}; break
      case 'page': launch = {mode:row.mode,url:row.destination}; break
      case 'email': launch = {mode:row.mode,url:row.destination}; break
    }
    result[row.id] = {name,icon,color,pinned,order,visible,...launch}
    if ('icon_image' in row && isWebp(row.icon_image)) result[row.id].icon_image = row.icon_image
  }
  return result
}
export function launcherIds(catalog: Record<AppId, App>) {
  const drawer = (Object.keys(catalog) as AppId[])
    .filter(id => catalog[id].visible)
    .sort((a,b) => catalog[a].order - catalog[b].order)
  const favorites = drawer.filter(id => catalog[id].pinned && id !== 'settings' && id !== 'apps')
  return { drawer, favorites }
}

export interface Preferences { wall: Wallpaper; order: AppId[]; hidden: AppId[] }

// Keep each known ID once. Append new pins without resetting a visitor's layout.
export function reconcile(saved: unknown, favorites: AppId[], defaultWall = 'island', walls: readonly string[] = ['island','meadow']): Preferences {
  const value = saved && typeof saved === 'object' ? saved as Partial<Preferences> : {}
  function keep(ids: unknown) {
    if (!Array.isArray(ids)) return []
    return [...new Set(ids.filter((id): id is AppId => favorites.includes(id)))]
  }
  const order = keep(value.order)
  return {
    wall: typeof value.wall === 'string' && walls.includes(value.wall) ? value.wall : defaultWall,
    order: [...order, ...favorites.filter(id => !order.includes(id))],
    hidden: keep(value.hidden)
  }
}
