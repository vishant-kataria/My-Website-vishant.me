import { cp, mkdir, copyFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { checkTree, maintenance } from './server/secret-check.mjs';

for (const dir of ['api', 'server', 'password verification', 'portfolio', 'projects', 'learnings']) {
  await checkTree(dir, false);
}

await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
for (const dir of ['portfolio', 'projects', 'learnings']) {
  await cp(dir, 'dist/' + dir, { recursive: true, filter: path => !maintenance.has(basename(path)) });
}
await checkTree('dist', true);
console.log('Public build passed credential and maintenance file checks.');
