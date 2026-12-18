import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const hash = code => createHash('sha256').update(code.toLowerCase()).digest('hex');

export function createEnrollment() {
  // A random five-bit index per character gives a 160-bit TOTP key.
  const secret = Array.from(randomBytes(32), byte => alphabet[byte & 31]).join('');
  const codes = Array.from({ length: 10 }, () => randomBytes(16).toString('hex'));
  const config = JSON.stringify({ secret, recovery: codes.map(hash) });
  return { config, secret, codes };
}

function decodeKey(secret) {
  let bits = 0, value = 0;
  const bytes = [];
  for (const character of secret) {
    value = (value << 5) | alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  return Buffer.from(bytes);
}

function totp(key, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', key).update(counter).digest();
  const value = mac.readUInt32BE(mac[19] & 15) & 0x7fffffff;
  return Buffer.from(String(value % 1000000).padStart(6, '0'));
}

// The caller must atomically consume the matched step or digest before login.
export function verifyFactor(code, config, nowMs = Date.now()) {
  if (typeof code !== 'string' || typeof config !== 'string' ||
      !Number.isSafeInteger(nowMs) || nowMs < 0) return null;
  let parsed;
  try { parsed = JSON.parse(config); } catch { return null; }
  const { secret, recovery } = parsed ?? {};
  if (typeof secret !== 'string' || !/^[A-Z2-7]{32}$/.test(secret) ||
      !Array.isArray(recovery) || !recovery.every(item =>
        typeof item === 'string' && /^[a-f0-9]{64}$/.test(item))) return null;

  if (/^[a-f0-9]{32}$/i.test(code)) {
    const digest = hash(code);
    const candidate = Buffer.from(digest);
    let matched = false;
    for (const item of recovery) matched = timingSafeEqual(candidate, Buffer.from(item)) || matched;
    return matched ? { kind: 'recovery', digest } : null;
  }
  if (!/^\d{6}$/.test(code)) return null;
  const key = decodeKey(secret);
  const current = Math.floor(nowMs / 30000);
  const candidate = Buffer.from(code);
  let match = null;
  for (let step = Math.max(0, current - 1); step <= current + 1; step++) {
    if (timingSafeEqual(candidate, totp(key, step))) match = { kind: 'totp', step };
  }
  return match;
}
