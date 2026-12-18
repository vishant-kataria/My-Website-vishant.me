const $ = selector => document.querySelector(selector);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Animate only as elements enter the viewport. Content stays visible without JS.
function arrive(node, delay = 0, distance = 15, duration = 540) {
  if (reducedMotion.matches || !node.animate) return;
  node.animate([
    { opacity: 0, translate: '0 ' + distance + 'px' },
    { opacity: 1, translate: '0 0' }
  ], { duration, delay, easing: 'cubic-bezier(.22,.68,.25,1)', fill: 'backwards' });
}

function revealOnScroll() {
  if (reducedMotion.matches || !window.IntersectionObserver) return;
  const observer = new IntersectionObserver(entries => {
    let stagger = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      arrive(entry.target, Math.min(stagger++ * 55, 165));
    }
  }, { rootMargin: '0px 0px -3% 0px' });
  document.querySelectorAll(
    '#about > *, #work h2, .row, .small-row, #life h2, #photos button, #interests > div, ' +
    '#notes h2, #guestbook > div, #guestbook form, .letters-heading, #letters li'
  ).forEach(node => observer.observe(node));
}
const preview = new URLSearchParams(location.search).get('preview') === '1';
const published = items => items.filter(item => !item.hidden && !item.draft &&
  (item.title?.trim() || item.description?.trim() || item.image || item.body?.trim()));

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function post(path, body) {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json();
  if (!response.ok || payload.error) throw new Error(payload.error || 'Could not complete the request.');
  return payload;
}

async function load() {
  if (preview) {
    window.opener = null;
    $('#preview').hidden = false;
    const data = JSON.parse(sessionStorage.getItem('portfolio-preview'));
    if (!data) throw new Error('Reopen preview from Manage Portfolio.');
    return { data, letters: [] };
  }
  const result = await post('portfolio', {}).catch(() => ({}));
  if (!result.data) result.data = await (await fetch('/portfolio/defaults.json')).json();
  return result;
}

function imageURL(src) {
  if (src === '/portfolio/tree.svg') return src;
  if (!/^\/api\/portfolio-image\?id=[a-z0-9-]+$/i.test(src)) return '';
  return preview ? '/projects' + src : src;
}

function safeURL(url) {
  return /^(?:https:\/\/|\/(?!\/))[^\s\\]+$/i.test(url) ? url : '';
}

function link(text, href) {
  if (!href) return el('span', text);
  const anchor = el('a', text);
  anchor.href = href;
  if (href.startsWith('https://')) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  return anchor;
}

function row(container, title, detail, href) {
  const node = el(href ? 'a' : 'div', '', 'row');
  node.append(el('h3', title), el('p', detail));
  if (href) {
    node.href = href;
    const arrow = el('span', '↗', 'arrow');
    arrow.setAttribute('aria-hidden', 'true');
    node.append(arrow);
  }
  $(container + ' .rows').append(node);
}

function renderIntro({ intro, social }) {
  document.querySelectorAll('.brand').forEach(a => { a.textContent = intro.name; });
  $('[lang=ja]').textContent = intro.greeting;
  $('#welcome h1').textContent = intro.title;
  $('.intro').textContent = [intro.line1, intro.line2].filter(Boolean).join('\n');
  const src = imageURL(intro.image);
  if (src) {
    $('#welcome img').src = src;
    if (src !== '/portfolio/tree.svg') $('#welcome img').alt = intro.name;
  } else {
    $('#welcome img').hidden = true;
  }
  for (const id of ['email', 'linkedin', 'github']) {
    const href = id === 'email' && social.email ? 'mailto:' + social.email : safeURL(social[id]);
    if (!href) continue;
    const anchor = $('#' + id);
    anchor.href = href;
    anchor.hidden = false;
  }
}

function renderAbout({ about }) {
  const lines = about.lines.filter(line => line.trim());
  $('#about h2').textContent = about.title;
  $('#about div').append(...lines.map(line => el('p', line)));
  return lines.length > 0;
}

function renderWork({ projects }) {
  const list = published(projects);
  for (const item of list) {
    const href = safeURL(item.url);
    if (item.featured) {
      row('#work', item.title, item.description, href);
    } else {
      $('#work .small-row').hidden = false;
      $('#work .small-row div').append(link(item.title + (href ? ' ↗' : ''), href));
    }
  }
  return list.length > 0;
}

function showPhoto(photo) {
  const viewer = $('#viewer');
  $('#viewer img').src = imageURL(photo.image);
  $('#viewer img').alt = photo.title || photo.description || '';
  $('#viewer h3').textContent = photo.title;
  $('#viewer p').textContent = photo.description;
  $('#viewer small').textContent = [photo.location, photo.date].filter(Boolean).join(' · ');
  viewer.showModal();
  arrive(viewer, 0, 9, 320);
}

function renderLife({ photos, interests }) {
  for (const photo of published(photos)) {
    const src = imageURL(photo.image);
    if (!src) continue;
    const button = el('button');
    const img = el('img');
    img.alt = photo.title || photo.description || 'View photograph';
    img.loading = 'lazy';
    img.src = src;
    button.append(img);
    button.addEventListener('click', () => showPhoto(photo));
    $('#photos').append(button);
  }
  for (const item of published(interests)) {
    const entry = el('div');
    entry.append(el('h3', item.title), el('p', item.description));
    $('#interests').append(entry);
  }
  return $('#photos').childElementCount + $('#interests').childElementCount > 0;
}

const stories = new Map();
function renderNotes(data) {
  for (const item of published(data.stories)) {
    const hash = '#story/' + encodeURIComponent(item.id);
    const internal = item.body || item.image;
    if (internal) stories.set(hash, item);
    row('#notes', item.category, item.title, internal ? hash : safeURL(item.url));
  }
  for (const item of published(data.music)) {
    const songs = $('#notes .small-row div');
    $('#notes .small-row').hidden = false;
    if (songs.childElementCount) songs.append(el('span', '/'));
    songs.append(link(item.title, safeURL(item.url)));
  }
  return $('#notes .rows').childElementCount + $('#notes .small-row div').childElementCount > 0;
}

// Stories use a hash so that sharing a reading page works on a static host.
function enableReading(name) {
  const page = $('#story');
  $('.skip').addEventListener('click', event => {
    if (page.hidden) return;
    event.preventDefault();
    $('#story h1').focus();
  });
  function navigate() {
    const story = stories.get(location.hash);
    const wasReading = !page.hidden;
    page.hidden = !story;
    $('#content').hidden = !!story;
    document.title = story ? story.title + ' — ' + name : name + ' — Portfolio';
    if (story) {
      const heading = el('h1', story.title);
      page.replaceChildren(link('← Notes & other things', '#notes'), heading);
      const src = imageURL(story.image);
      if (src) {
        const image = el('img');
        image.src = src;
        image.alt = '';
        page.append(image);
      }
      for (const paragraph of (story.body || '').split(/\n\s*\n/)) page.append(el('p', paragraph));
      if (safeURL(story.url)) page.append(link('Related link ↗', story.url));
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
      arrive(page, 0, 12, 390);
    } else if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target && (!target.hidden || wasReading)) {
        target.scrollIntoView({ behavior: wasReading ? 'instant' : 'auto' });
        if (wasReading) arrive(target, 0, 9, 330);
      }
    }
  }
  window.addEventListener('hashchange', navigate);
  navigate();
}

function renderLetters(letters) {
  if (!letters?.length) return;
  const area = $('#letters');
  area.hidden = false;
  const list = $('#letters ul');
  const shuffle = $('#shuffle');
  const motion = $('#motion');
  shuffle.hidden = letters.length === 1;
  const queue = letters.slice();
  const display = () => list.replaceChildren(...queue.slice(0, 6).map(note => el('li', note.text)));
  display();
  shuffle.addEventListener('click', () => {
    // Cycle every entry before repeating the same set, including older notes.
    const batch = queue.splice(0, Math.min(6, queue.length - 1));
    for (let i = batch.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [batch[i], batch[j]] = [batch[j], batch[i]];
    }
    queue.push(...batch);
    display();
    Array.from(list.children).forEach((note, i) => arrive(note, i * 40, 10, 350));
  });
  motion.addEventListener('click', () => {
    motion.textContent = area.classList.toggle('paused') ? 'Resume motion' : 'Pause motion';
  });
}

// Load the third-party check only when someone starts writing a note.
function guestbookCheck(form, siteKey) {
  const container = el('div');
  const feedback = el('p');
  feedback.setAttribute('role', 'status');
  form.querySelector('.actions').before(container, feedback);
  let widget, token = '', started = false;
  const failed = () => {
    token = '';
    feedback.textContent = 'Verification failed. Allow Cloudflare challenges and reload to try again.';
    return true;
  };
  function start() {
    if (started) return;
    started = true;
    feedback.textContent = 'Verifying…';
    const script = el('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onerror = failed;
    script.onload = () => {
      try {
        widget = window.turnstile.render(container, {
          sitekey: siteKey, action: 'guestbook', theme: 'light',
          appearance: 'interaction-only', size: container.clientWidth < 300 ? 'compact' : 'flexible',
          'response-field': false,
          callback(value) { token = value; feedback.textContent = ''; },
          'error-callback': failed,
          'expired-callback'() { token = ''; feedback.textContent = 'Verifying…'; },
          'before-interactive-callback'() { feedback.textContent = 'Complete the check above to send your note.'; }
        });
      } catch { failed(); }
    };
    document.head.append(script);
  }
  form.addEventListener('focusin', start, { once: true });
  return {
    response() { start(); return token; },
    reset() {
      token = '';
      window.turnstile.reset(widget);
    }
  };
}

function renderGuestbook({ letters, siteKey }) {
  renderLetters(letters);
  const form = $('#guestbook form');
  const input = $('#message');
  const button = $('.actions button');
  const status = $('#status');
  const isPrivate = () => form.elements.visibility.value === 'private';
  const update = () => {
    $('#count').textContent = input.value.length + ' / 280';
    button.textContent = isPrivate() ? 'Send privately' : 'Submit for review';
  };
  form.addEventListener('input', () => {
    if (!button.disabled) status.textContent = '';
    update();
  });
  if (preview || (!siteKey && siteKey !== false)) {
    button.disabled = true;
    if (!preview) status.textContent = 'The guestbook is temporarily closed. Please try again later.';
    form.addEventListener('submit', event => event.preventDefault());
    return true;
  }
  const check = siteKey ? guestbookCheck(form, siteKey) : null;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const text = input.value.trim();
    if (!text) {
      status.textContent = 'Write a few words before sending.';
      input.focus();
      return;
    }
    const personal = isPrivate();
    const website = form.elements.website.value;
    const token = check?.response();
    if (check && !token) return;
    for (const control of form.elements) control.disabled = true;
    status.textContent = 'Sending…';
    try {
      const result = await post('letter', { text, private: personal, website, 'cf-turnstile-response': token });
      if (!result.ok) throw new Error();
      form.reset();
      update();
      status.textContent = personal ? 'Thank you. Your note was sent privately.' : 'Thank you. Your note is waiting for review.';
    } catch (error) {
      status.textContent = error.name === 'Error' && error.message ? error.message : 'Could not send your note. Please try again.';
    } finally {
      for (const control of form.elements) control.disabled = false;
      check?.reset();
    }
  });
  return true;
}

function enableMenu() {
  const menu = $('#menu');
  const open = () => menu.getAttribute('aria-expanded') === 'true';
  function setMenu(value) {
    menu.setAttribute('aria-expanded', String(value));
    menu.textContent = value ? 'Close' : 'Menu';
    if (value) arrive($('#navigation'), 0, -6, 220);
  }
  menu.addEventListener('click', () => setMenu(!open()));
  document.addEventListener('click', event => {
    if (event.target !== menu && open()) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && open()) {
      setMenu(false);
      menu.focus();
    }
  });
}

function enableChimes() {
  const toggle = $('#chime');
  if (!window.AudioContext) {
    toggle.hidden = true;
    return;
  }
  let audio, enabled = false, timer;
  const steps = [$('#welcome'), ...document.querySelectorAll('main section:not([hidden]):not(#welcome)'), $('#story')];
  const pitch = [392, 440, 523.25, 587.33, 659.25, 783.99, 880];
  const current = () => steps.findLastIndex(section =>
    section.getClientRects().length && section.getBoundingClientRect().top <= innerHeight * .48);
  let last = current();
  function play(index) {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    const now = audio.currentTime;
    oscillator.frequency.value = pitch[Math.max(0, index) % pitch.length];
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(.055, now + .012);
    volume.gain.exponentialRampToValueAtTime(.0001, now + .75);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + .8);
  }
  toggle.addEventListener('click', async () => {
    audio ??= new AudioContext();
    await audio.resume();
    enabled = !enabled;
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.title = enabled ? 'Turn off section chimes' : 'Turn on section chimes';
    last = current();
    if (enabled) play(last);
  });
  window.addEventListener('scroll', () => {
    if (!enabled) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const next = current();
      if (enabled && next !== last && !document.hidden) play(next);
      last = next;
    }, 100);
  }, { passive: true });
}

function render({ data, letters, siteKey }) {
  renderIntro(data);
  const sections = {
    about: renderAbout, work: renderWork, life: renderLife, notes: renderNotes, guestbook: renderGuestbook
  };
  const active = [];
  for (const { id, hidden } of data.sections) {
    if (hidden || !Object.hasOwn(sections, id) || !sections[id]({ ...data, letters, siteKey })) continue;
    const section = document.getElementById(id);
    section.hidden = false;
    $('#content').append(section);
    active.push(id);
  }
  $('#explore').hidden = !active.length;
  if (active.length) $('#explore').href = '#' + active[0];
  for (const id of active) {
    if (['work', 'life', 'guestbook'].includes(id) || (id === 'notes' && !active.includes('life'))) {
      $('#sections').append(link(id[0].toUpperCase() + id.slice(1), '#' + id));
    }
  }
  if (!$('#sections').children.length && !$('#contact a:not([hidden])')) $('#menu').hidden = true;
  enableMenu();
  enableReading(data.intro.name);
  enableChimes();
  revealOnScroll();
}

load().then(render).catch(() => {
  $('#preview').hidden = false;
  $('#preview').textContent = preview ? 'Preview unavailable. Reopen it from Manage Portfolio.' : 'The portfolio could not load. Please refresh the page.';
  $('#explore').hidden = true;
});
