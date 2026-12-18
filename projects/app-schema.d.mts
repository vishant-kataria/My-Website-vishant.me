import type { App } from '../desktop/catalog.js'
type Destination<T> = T extends { mode: infer M, url: infer U }
  ? { mode: M, destination: U }
  : { mode: 'window', destination: 'projects' | 'bin' | 'settings' }
type Row = Pick<App, 'name' | 'color' | 'icon' | 'visible' | 'pinned'> &
  { id: string, sort_order: number } & Destination<App>
export function validApp(value: unknown): value is Row
export function validAppId(value: unknown): value is string
