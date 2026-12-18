import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFile } from '../server/secret-check.mjs';

test('block hardcoded credentials even in unpublished maintenance scripts', () => {
  const fake = ['npg', 'syntheticExample'].join('_');
  for (const value of [fake, ['postgresql', '://test:example@localhost/db'].join('')]) {
    assert.throws(() => checkFile('learnings/test_date.js', value, false),
      err => err.message.includes('test_date.js') && !err.message.includes(value));
  }
  checkFile('learnings/test_date.js', 'process.env.DATABASE_URL', false);
});

test('reject private files and configured secrets in public output', () => {
  for (const path of ['.env.local','delete.js','test_date.js','create_contact_table.js','backup.sql']) {
    assert.throws(() => checkFile(path, '', true), /Blocked/);
  }
  assert.throws(() => checkFile('app.js', 'key=example-value', true, ['example-value']), /Blocked/);
  checkFile('app.js', 'fetch("/api/projects")', true);
});
