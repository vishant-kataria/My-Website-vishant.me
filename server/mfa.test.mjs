import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createEnrollment, verifyFactor } from '../password verification/mfa.mjs';

// RFC 6238 Appendix B, SHA-1 vectors truncated to six digits.
const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const config = JSON.stringify({ secret, recovery: [] });

test('TOTP matches RFC vectors including leading zeros and only adjacent steps', () => {
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'],
    [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'],
    [20000000000, '353130']]) {
    const step = Math.floor(seconds / 30);
    for (const offset of [-1, 0, 1]) {
      assert.deepEqual(verifyFactor(code, config, seconds * 1000 + offset * 30000), { kind: 'totp', step });
    }
    assert.equal(verifyFactor(code, config, seconds * 1000 + 60000), null);
    assert.equal(verifyFactor(code, config, seconds * 1000 - 60000), null);
  }
});

test('recovery codes are random, hashed in config, and case insensitive', () => {
  const enrollment = createEnrollment();
  assert.match(enrollment.secret, /^[A-Z2-7]{32}$/);
  assert.notEqual(enrollment.secret, createEnrollment().secret);
  assert.equal(new Set(enrollment.codes).size, 10);
  for (const code of enrollment.codes) {
    assert.match(code, /^[0-9a-f]{32}$/);
    assert.ok(!enrollment.config.includes(code));
    const digest = createHash('sha256').update(code).digest('hex');
    assert.deepEqual(verifyFactor(code.toUpperCase(), enrollment.config), { kind: 'recovery', digest });
    assert.equal(verifyFactor(code, config), null);
  }
});

test('malformed factors and configurations fail closed', () => {
  for (const code of [287082, null, ['287082'], '287082 ', '94287082', '28708', '000000']) {
    assert.equal(verifyFactor(code, config, 59000), null);
  }
  for (const value of [undefined, '', '{', 'null', '{}', JSON.stringify({ secret, recovery: ['bad'] }),
    JSON.stringify({ secret: secret.toLowerCase(), recovery: [] })]) {
    assert.equal(verifyFactor('287082', value, 59000), null);
  }
});
