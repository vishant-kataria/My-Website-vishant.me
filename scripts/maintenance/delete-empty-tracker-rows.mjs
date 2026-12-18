const conn = process.env.DATABASE_URL;
if (!conn) throw new Error('Set DATABASE_URL before running this maintenance script.');
const url = new URL('/sql', 'https://' + new URL(conn).hostname).href;

async function run() {
  let res = await fetch(url, {
    method: 'POST',
    headers: { 'Neon-Connection-String': conn },
    body: JSON.stringify({ query: "DELETE FROM daycount_entries WHERE drinks = '[]'::jsonb AND weights = '[]'::jsonb" })
  });
  console.log('Delete:', await res.text());
}
run();
