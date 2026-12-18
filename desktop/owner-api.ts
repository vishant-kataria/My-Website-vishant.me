type Action = 'auth' | 'projects' | 'project' | 'apps' | 'history' | 'changes' | 'studio' | 'portfolio'
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

export async function adminRequest(action: Action, method: Method, data?: unknown): Promise<unknown> {
  const headers = new Headers()
  if (data) headers.set('Content-Type','application/json')
  if (method !== 'GET' && !(action === 'auth' && method === 'POST')) {
    if (action === 'apps' || action === 'studio' || (action === 'projects' && method === 'DELETE')) {
      const {password,code} = (data as {reauth?: {password?: string,code?: string}})?.reauth ?? {}
      if (!password || !code || !/^(?:\d{6}|[a-fA-F0-9]{32})$/.test(code)) {
        throw new Error('Confirm your password and code to continue.')
      }
    }
    // Read the current session before writing, without replaying failed writes.
    const session = await adminRequest('auth','GET') as {authenticated:boolean, csrf?:string}
    if (!session.authenticated || !session.csrf) {
      throw Object.assign(new Error('Session expired. Sign in again.'), {status:401})
    }
    headers.set('x-csrf-token',session.csrf)
  }
  const response = await fetch('/projects/api/' + action, {
    method, signal: AbortSignal.timeout(20000), cache: 'no-store',
    credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
    headers,
    body: data ? JSON.stringify(data) : undefined
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw Object.assign(new Error(result?.error || 'Could not confirm the request.'), {status:response.status})
  }
  return result
}
