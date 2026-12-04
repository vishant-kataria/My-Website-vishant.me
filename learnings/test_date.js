const conn = process.env.DATABASE_URL;
if (!conn) throw new Error('Set DATABASE_URL before running this maintenance script.');
const url = new URL('/sql', 'https://' + new URL(conn).hostname).href;

async function run() {
  await fetch(url, { method: 'POST', headers: { 'Neon-Connection-String': conn }, body: JSON.stringify({ query: 'DROP TABLE IF EXISTS test_date' }) });
  await fetch(url, { method: 'POST', headers: { 'Neon-Connection-String': conn }, body: JSON.stringify({ query: 'CREATE TABLE test_date (date DATE PRIMARY KEY)' }) });
  let res = await fetch(url, { method: 'POST', headers: { 'Neon-Connection-String': conn }, body: JSON.stringify({ query: "INSERT INTO test_date (date) VALUES ('25 May 2026')" }) });
  console.log('Insert:', await res.text());
  res = await fetch(url, { method: 'POST', headers: { 'Neon-Connection-String': conn }, body: JSON.stringify({ query: "SELECT date FROM test_date" }) });
  console.log('Select:', await res.text());
}
run();
