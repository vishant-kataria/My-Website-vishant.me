import { projectLink } from './links.mjs'

const icons = new Set(['apps','projects','links','pay','bin','lab','settings','about','resume','email','wall'])
const colors = new Set(['paper','yellow','pink','mint','lav','blue'])

export function validAppId(id) {
  return typeof id === 'string' && /^[a-z][a-z0-9_-]{0,47}$/.test(id) && id !== 'constructor'
}

// Shared by the server and desktop. Only local icons and known window handlers are supported.
export function validApp(app) {
  if (!app || !validAppId(app.id) || typeof app.name !== 'string' ||
      app.name !== app.name.trim() || !app.name || app.name.length > 48 ||
      /[\x00-\x1f\x7f]/.test(app.name) || !icons.has(app.icon) || !colors.has(app.color) ||
      !Number.isInteger(app.sort_order) || app.sort_order < 0 || app.sort_order > 2147483647 ||
      typeof app.visible !== 'boolean' || typeof app.pinned !== 'boolean') return false
  const url = app.destination
  if (typeof url !== 'string' || url.length > 2048 || /[\s\\\x00-\x1f\x7f]/.test(url)) return false
  switch (app.mode) {
    case 'window': return ['projects','bin','settings'].includes(url)
    case 'page': return ['/portfolio/','/learnings/'].includes(url)
    case 'external': return /^https:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?([/?#].*)?$/.test(url) && !!projectLink(url)
    case 'email': return /^mailto:[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(url)
    default: return false
  }
}
