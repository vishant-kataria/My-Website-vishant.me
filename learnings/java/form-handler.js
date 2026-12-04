async function api(action, data = {}) {
  const response = await fetch('/api/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  if (!response.ok) {
    alert('Database request failed. Check the local server and try again.');
    throw Error('Database request failed');
  }
  return response.json();
}
document.querySelector('form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  try {
    const fields = new FormData(form);
    await api('contact', {...Object.fromEntries(fields), pets: fields.getAll('pets')});
    form.reset();
    alert('Message sent successfully!');
  } finally { button.disabled = false; }
});
