const conn = process.env.DATABASE_URL;
if (!conn) throw new Error('Set DATABASE_URL before running this maintenance script.');
const url = new URL('/sql', 'https://' + new URL(conn).hostname).href;

async function run() {
  const query = `
    CREATE TABLE IF NOT EXISTS contact_messages (
      id SERIAL PRIMARY KEY,
      first_name VARCHAR(255),
      last_name VARCHAR(255),
      phone_number VARCHAR(20),
      favorite_decade INT,
      country VARCHAR(255),
      food VARCHAR(255),
      pets JSONB,
      message TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;
  try {
    let res = await fetch(url, {
      method: 'POST',
      headers: { 'Neon-Connection-String': conn },
      body: JSON.stringify({ query })
    });
    console.log('Create table status:', res.status, await res.text());
  } catch(e) {
    console.error(e);
  }
}
run();
