import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const format = /^scrypt-v1:([0-9a-f]{32}):([0-9a-f]{64})$/;

export async function createVerifier(password) {
  if (!password || password.length > 200) throw new Error('Invalid password length');
  const salt = randomBytes(16);
  const key = await derive(password, salt, 32, options);
  return 'scrypt-v1:' + salt.toString('hex') + ':' + key.toString('hex');
}

export async function verifyPassword(password, verifier) {
  const match = format.exec(verifier?.trim());
  if (!match) return null;
  const key = await derive(password, Buffer.from(match[1], 'hex'), 32, options);
  return timingSafeEqual(key, Buffer.from(match[2], 'hex'));
}
