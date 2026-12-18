import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVerifier, verifyPassword } from '../server/auth/verifier.mjs';
// Session lifecycle and rate limits are covered by owner.test.mjs.

test('salted verifiers and invalid credentials', async () => {
  const password = 'test-only-🔑-credential';
  const verifier = await createVerifier(password);
  assert.notEqual(verifier, await createVerifier(password));
  assert.equal(await verifyPassword(password, 'a'.repeat(64)), null);
  assert.equal(await verifyPassword(password, verifier + 'bad'), null);
  assert.equal(await verifyPassword(password, verifier), true);
  assert.equal(await verifyPassword(password + 'x', verifier), false);
});
