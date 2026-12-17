import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from './database.mjs';

test('contact, tracker and project reads use separate connections and fail closed', async t => {
  process.env.DATABASE_URL = 'https://tracker.neon.tech';
  process.env.CONTACT_DATABASE_URL = 'https://contact.neon.tech';
  process.env.PROJECTS_DATABASE_URL = 'https://admin.neon.tech';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([options.headers['Neon-Connection-String'], JSON.parse(options.body).query]);
    return {ok:true, json:async () => ({rows:[]})};
  });
  await api('/api/contact', {});
  await api('/api/days', {});
  await api('/api/day', {date:'2026-01-01', field:'weights', value:'70'});
  assert.deepEqual(calls.map(([db]) => db), [
    process.env.CONTACT_DATABASE_URL, process.env.DATABASE_URL, process.env.DATABASE_URL
  ]);
  assert.match(calls[2][1], /public\.site_append_day/);
  delete process.env.CONTACT_DATABASE_URL;
  delete process.env.PROJECTS_READ_DATABASE_URL;
  await assert.rejects(api('/api/contact', {}), /Missing database configuration/);
  await assert.rejects(api('/api/projects', {}), /Missing database configuration/);
  assert.equal(calls.length, 3);
});
