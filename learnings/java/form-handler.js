const form = document.querySelector('form');
const statusLine = document.querySelector('#contact-status');
const submit = form.querySelector('[type=submit]');

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  submit.disabled = true;
  form.setAttribute('aria-busy', 'true');
  statusLine.textContent = 'Sending your message…';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(form.action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields), signal: controller.signal
    });
    const result = await response.json();
    if (!response.ok || result.ok !== true) {
      statusLine.textContent = result.error || 'Could not send your message. Please try again.';
      return;
    }
    // Keep any new edits made while the request was pending.
    const current = new FormData(form);
    if (Object.entries(fields).every(([key, value]) => current.get(key) === value)) {
      form.reset();
      statusLine.textContent = 'Thank you. Your message was sent.';
    } else {
      statusLine.textContent = 'Message sent. Your latest edits are still here and have not been sent.';
    }
  } catch {
    statusLine.textContent = 'Could not confirm delivery. Your message is still here. Please retry.';
  } finally {
    clearTimeout(timer);
    submit.disabled = false;
    form.removeAttribute('aria-busy');
  }
});
