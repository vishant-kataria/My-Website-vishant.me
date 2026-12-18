import { adminRequest } from '../desktop/owner-api.js'

async function api(action, data = {}) {
  const response = await fetch('/api/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  if (!response.ok) throw Error('Could not load projects.');
  return response.json();
}

async function sessionActive() {
  return (await adminRequest('auth','GET')).authenticated;
}
function loadProjects() { return api('projects'); }
function addProject(data) { return adminRequest('projects','POST',data); }
function updateProject(id,data) { return adminRequest('projects','PATCH',{...data,id}); }
function deleteProject(id,revision,reauth) { return adminRequest('projects','DELETE',{id,revision,reauth}); }
const list = document.getElementById("project-list");
const emptyState = document.getElementById("empty-state");
const loadingState = document.getElementById("loading-state");
const modalOverlay = document.getElementById("modal-overlay");
const modalTitle = document.getElementById("modal-title");
const form = document.getElementById("project-form");
const saveButton = form.querySelector('[type=submit]');
const saveStatus = document.getElementById('save-status');
const projectStatus = document.getElementById('project-status');
const addBtn = document.getElementById("add-btn");
const cancelBtn = document.getElementById("cancel-btn");
const modalCloseBtn = document.getElementById("modal-close");

// Password modal refs
const pwdOverlay = document.getElementById("pwd-overlay");
const pwdInput = document.getElementById("pwd-input");
const pwdCode = document.getElementById("pwd-code");
const pwdError = document.getElementById("pwd-error");
const pwdConfirm = document.getElementById("pwd-confirm");
const pwdCancel = document.getElementById("pwd-cancel");
const pwdClose = document.getElementById("pwd-close");
const pwdMessage = document.getElementById("pwd-message");

// ── Password modal helper ────────────────────────────

async function askPassword(message, expired = false) {
  if (!expired) {
    try {
      if (await sessionActive()) return true;
    } catch {
      projectStatus.textContent = 'Could not check your session. Please try again.';
      return false;
    }
  }
  return promptCredentials(message);
}

function promptCredentials(message, reauth = false) {
  if (pwdOverlay.style.display === 'flex') return Promise.resolve(false);
  return new Promise((resolve) => {
    pwdMessage.textContent = message || "Sign in to continue.";
    pwdInput.value = pwdCode.value = "";
    pwdError.style.display = "none";
    pwdInput.classList.remove("pwd-shake");
    pwdOverlay.style.display = "flex";
    setTimeout(() => pwdInput.focus(), 50);

    function cleanup() {
      pwdInput.value = pwdCode.value = '';
      pwdOverlay.style.display = "none";
      pwdConfirm.removeEventListener("click", onConfirm);
      pwdCancel.removeEventListener("click", onCancel);
      pwdClose.removeEventListener("click", onCancel);
      pwdInput.removeEventListener("keydown", onKeydown);
      pwdCode.removeEventListener("keydown", onKeydown);
    }

    async function onConfirm() {
      if (pwdConfirm.disabled) return;
      if (!pwdInput.reportValidity() || !pwdCode.reportValidity()) return;
      pwdConfirm.disabled = true;
      try {
        const credentials = {password:pwdInput.value,code:pwdCode.value};
        if (reauth) {
          cleanup();
          resolve(credentials);
          return;
        }
        const result = await adminRequest('auth','POST',credentials);
        if (!result.authenticated) throw Error('Sign-in failed. Please try again.');
        cleanup();
        resolve(true);
      } catch (error) {
        pwdError.textContent = error.message;
        pwdError.style.display = "block";
        pwdInput.classList.remove("pwd-shake");
        void pwdInput.offsetWidth; // force reflow for re-trigger
        pwdInput.classList.add("pwd-shake");
        pwdInput.value = pwdCode.value = "";
        pwdInput.focus();
      } finally { pwdConfirm.disabled = false; }
    }

    function onCancel() {
      if (pwdConfirm.disabled) return;
      cleanup();
      resolve(false);
    }

    function onKeydown(e) {
      if (e.key === "Enter") { e.preventDefault(); onConfirm(); }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
    }

    pwdConfirm.addEventListener("click", onConfirm);
    pwdCancel.addEventListener("click", onCancel);
    pwdClose.addEventListener("click", onCancel);
    pwdInput.addEventListener("keydown", onKeydown);
    pwdCode.addEventListener("keydown", onKeydown);
  });
}

const inputType = document.getElementById("input-type");
const inputName = document.getElementById("input-name");
const inputLocal = document.getElementById("input-local");
const inputDeployed = document.getElementById("input-deployed");
const inputPath = document.getElementById("input-path");
const inputCmd = document.getElementById("input-cmd");
const inputDrive = document.getElementById("input-drive");

const typeToggle = document.getElementById("type-toggle");
const localFields = document.getElementById("local-fields");
const deployedFields = document.getElementById("deployed-fields");

let editingId = null;
let editingRevision = null;
let saving = false;

// ── Type toggle ──────────────────────────────────────

function setFormType(type) {
  inputType.value = type;
  inputDeployed.required = type === 'deployed';
  inputDeployed.disabled = type !== 'deployed';
  inputLocal.disabled = inputDrive.disabled = type !== 'local';
  typeToggle.querySelectorAll(".type-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.type === type);
  });
  if (type === "local") {
    localFields.style.display = "";
    deployedFields.style.display = "none";
  } else {
    localFields.style.display = "none";
    deployedFields.style.display = "";
  }
}

typeToggle.addEventListener("click", (e) => {
  const btn = e.target.closest(".type-btn");
  if (btn) setFormType(btn.dataset.type);
});

// ── Render ───────────────────────────────────────────

async function render() {
  let projects;
  try {
    projects = await loadProjects();
  } catch {
    loadingState.style.display = 'none';
    projectStatus.textContent += ' Could not load the project list. Refresh to try again.';
    return;
  }
  list.innerHTML = "";
  loadingState.style.display = "none";

  if (projects.length === 0) {
    list.style.display = "none";
    emptyState.style.display = "block";
    return;
  }

  list.style.display = "";
  emptyState.style.display = "none";

  projects.forEach((p, index) => {
    const row = document.createElement("div");
    row.className = "project-row";

    const isLocal = p.type === "local";
    const link = isLocal ? `local_instructions.html?id=${p.id}` : (p.deployed_url || "");

    if (link) {
      row.style.cursor = "pointer";
      row.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        window.open(link, "_blank", "noopener");
      });
    }

    row.innerHTML = `
      <span class="row-number">${index + 1}.</span>
      <span class="row-name">${esc(p.name)}</span>
      <div class="row-right">
        <button class="edit-btn" data-id="${p.id}" title="Edit">✎</button>
        <button class="delete-btn" data-id="${p.id}" title="Delete">✕</button>
      </div>
    `;

    list.appendChild(row);
  });
}

function esc(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

// ── Copy helper ──────────────────────────────────────

function copyToClipboard(text, btnEl) {
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    const original = btnEl.innerHTML;
    btnEl.textContent = "✓ Copied!";
    btnEl.classList.add("copied");
    setTimeout(() => {
      btnEl.innerHTML = original;
      btnEl.classList.remove("copied");
    }, 1200);
  });
}

// ── Modal helpers ────────────────────────────────────

function openModal(project) {
  saveStatus.textContent = '';
  editingRevision = project?.revision;
  if (project) {
    editingId = project.id;
    modalTitle.textContent = "Edit Project";
    setFormType(project.type || "local");
    inputName.value = project.name;
    inputLocal.value = project.local_url || "";
    inputDeployed.value = project.deployed_url || "";
    inputPath.value = project.project_path || "";
    inputCmd.value = project.start_cmd || "";
    inputDrive.value = project.drive_link || "";
  } else {
    editingId = null;
    modalTitle.textContent = "Add Project";
    form.reset();
    setFormType("local");
  }
  modalOverlay.style.display = "flex";
  inputName.focus();
}

function closeModal() {
  if (saving) return;
  modalOverlay.style.display = "none";
  form.reset();
  editingId = null;
}

// ── Event listeners ──────────────────────────────────

addBtn.addEventListener("click", async () => {
  const ok = await askPassword("Sign in to add a project.");
  if (!ok) return;
  openModal(null);
});
cancelBtn.addEventListener("click", closeModal);
modalCloseBtn.addEventListener("click", closeModal);

modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && pwdOverlay.style.display !== 'flex' && modalOverlay.style.display === "flex") closeModal();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving) return;
  const type = inputType.value;

  const data = {
    type,
    name: inputName.value.trim(),
    localUrl: "",
    deployedUrl: "",
    projectPath: "",
    startCmd: "",
    driveLink: "",
  };

  if (type === "local") {
    data.localUrl = inputLocal.value.trim();
    data.projectPath = inputPath.value.trim();
    data.startCmd = inputCmd.value.trim();
    data.driveLink = inputDrive.value.trim();
  } else {
    data.deployedUrl = inputDeployed.value.trim();
  }

  if (!data.name) {
    saveStatus.textContent = 'Enter a project name.';
    return;
  }
  const write = () => editingId
    ? updateProject(editingId, {...data,revision:editingRevision})
    : addProject(data);
  saving = true;
  modalOverlay.inert = true;
  saveButton.disabled = true;
  saveStatus.textContent = 'Saving…';
  try {
    try {
      await write();
    } catch (error) {
      if (error.status !== 401) throw error;
      if (!await askPassword('Your session expired. Sign in to save your changes.', true)) {
        saveStatus.textContent = 'Not saved. Your changes are still here.';
        return;
      }
      await write();
    }
  } catch (error) {
    saveStatus.textContent = error.status && error.status < 500
      ? error.message : 'Could not confirm the save. Your draft is here. Check the project list in another tab before retrying.';
    return;
  } finally {
    saving = false;
    modalOverlay.inert = false;
    saveButton.disabled = false;
  }
  closeModal();
  projectStatus.textContent = 'Project saved.';
  await render();
});

list.addEventListener("click", async (e) => {
  const cmdBtn = e.target.closest(".cmd-btn");
  if (cmdBtn) {
    e.stopPropagation();
    copyToClipboard(cmdBtn.dataset.copy, cmdBtn);
    return;
  }

  const id = e.target.dataset.id;
  if (!id) return;

  if (e.target.classList.contains("edit-btn")) {
    e.stopPropagation();
    if (!await askPassword("Sign in to edit this project.")) return;
    try {
      openModal(await adminRequest('project','POST',{id:Number(id)}));
    } catch (error) {
      alert(error.message);
    }
  }

  if (e.target.classList.contains("delete-btn")) {
    e.stopPropagation();
    const ok = await askPassword("Sign in to delete this project.");
    if (!ok) return;
    try {
      const project = await adminRequest('project','POST',{id:Number(id)});
      if (!window.confirm(`Are you sure you want to delete “${project.name}”?`)) return;
      const reauth = await promptCredentials('To delete “' + project.name + '”, enter your password and a fresh code. If you just signed in, wait for the next code or use an unused recovery code.', true);
      if (!reauth) return;
      await deleteProject(Number(id),project.revision,reauth);
      projectStatus.textContent = 'Project deleted.';
      await render();
    } catch (error) {
      projectStatus.textContent = error.status === 401 ? 'Session expired. Sign in and try again.' : error.message;
    }
  }
});

// ── Theme toggle ─────────────────────────────────────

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
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

themeToggle.addEventListener("click", () => {
  const current = document.body.classList.contains("dark") ? "dark" : "light";
  applyTheme(current === "dark" ? "light" : "dark");
});

// ── Init ─────────────────────────────────────────────

applyTheme(getPreferredTheme());
render();
