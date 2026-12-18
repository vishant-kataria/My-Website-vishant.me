import { readdir, readFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { execFileSync } from 'node:child_process';

export const maintenance = new Set(['create_contact_table.js', 'delete.js', 'test_date.js']);

function configuredSecrets() {
  const values = [];
  for (const [key, value] of Object.entries(process.env)) {
    if (!value) continue;
    if (/^(?:\w+_)?DATABASE_URL$/.test(key)) {
      values.push(value);
      try {
        const password = new URL(value).password;
        values.push(password, decodeURIComponent(password));
      } catch { /* Still check the complete value. */ }
    } else if (key === 'PROJECTS_ADMIN_MFA') {
      values.push(value);
      try {
        const secret = JSON.parse(value)?.secret;
        if (typeof secret === 'string') values.push(secret);
      } catch {}
    } else if (/^(CRON_SECRET|PROJECTS_ADMIN_SCRYPT|PROJECTS_ADMIN_PASSWORD_HASH)$/.test(key)) {
      values.push(value);
    }
  }
  return values.filter(value => value.length >= 8);
}

export function checkFile(path, data, isPublic, secrets = []) {
  const name = basename(path).toLowerCase();
  const envFile = /^\.env(?:\.|$)/.test(name) && (isPublic || name !== '.env.example');
  const privateFile = isPublic && (maintenance.has(name) || /\.(?:sql|dump|backup|pem|key)$/.test(name));
  const text = data.toString('utf8');
  const credential = /postgres(?:ql)?:\/\/[^\s/'"@]+:[^\s'"@]+@|\bnpg_[a-z0-9_-]{10,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i;
  if (envFile || privateFile || credential.test(text) || secrets.some(value => text.includes(value))
      || (isPublic && /Neon-Connection-String|postgres(?:ql)?:\/\//i.test(text))) {
    throw new Error('Blocked potential secret or private file in ' + path);
  }
}

export async function checkTree(root, isPublic, secrets = configuredSecrets()) {
  for (const item of await readdir(root, { withFileTypes: true })) {
    const path = join(root, item.name);
    if (item.isDirectory()) await checkTree(path, isPublic, secrets);
    else if (item.isFile()) checkFile(path, await readFile(path), isPublic, secrets);
    else throw new Error('Unexpected build entry: ' + path);
  }
}

// Read the index, including partially staged files and unpublished scripts.
if (process.argv[2] === '--staged') {
  const git = (...args) => execFileSync('git', args, {maxBuffer: 64 * 1024 * 1024});
  const paths = git('diff','--cached','--name-only','--diff-filter=ACMRT','-z')
    .toString().split('\0').filter(Boolean);
  const secrets = configuredSecrets();
  for (const path of paths) checkFile(path, git('show', ':' + path), false, secrets);
}
