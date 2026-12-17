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
async function loadProject(id) { return (await api('project', {id}))[0]; }
async function init() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');

  if (!id) {
    document.getElementById('loading').textContent = 'Error: No project ID provided.';
    return;
  }

  let project = await loadProject(Number(id));
  
  if (!project) {
    document.getElementById('loading').textContent = 'Error: Project not found.';
    return;
  }

  const loading = document.getElementById('loading');
  try {
    const response = await fetch('/projects/api/project', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: Number(id) })
    });
    if (response.ok) project = await response.json();
    else if (response.status !== 401) throw Error();
    loading.textContent = response.ok ? '' : 'Local setup links are private. Administrators can sign in from the Projects page.';
  } catch {
    loading.textContent = 'Could not load private setup links.';
  }
  document.getElementById('content').style.display = 'block';

  document.getElementById('proj-name').textContent = project.name;

  for (const [id, value] of [['download', project.drive_link], ['launch', project.local_url]]) {
    const link = document.getElementById(id);
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) {
        link.href = url.href;
        link.hidden = false;
      }
    } catch { /* Projects may omit either link. */ }
  }

}

// Theme toggle
const THEME_KEY = "theme_preference";
const themeToggle = document.getElementById("theme-toggle");

function applyTheme(theme) {
  if (theme === "dark") {
    document.body.classList.add("dark");
    themeToggle.textContent = "☀️ Light";
  } else {
    document.body.classList.remove("dark");
    themeToggle.textContent = "🌙 Dark";
  }
  localStorage.setItem(THEME_KEY, theme);
}

function getPreferredTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved) return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

themeToggle.addEventListener("click", () => {
  const current = document.body.classList.contains("dark") ? "dark" : "light";
  applyTheme(current === "dark" ? "light" : "dark");
});

applyTheme(getPreferredTheme());
init();
