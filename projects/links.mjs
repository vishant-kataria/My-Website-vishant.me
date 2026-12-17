export function projectLink(value, local = false) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value) || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (local ? !loopback : loopback || url.protocol !== 'https:') return null;
    return url.href;
  } catch {
    return null;
  }
}
