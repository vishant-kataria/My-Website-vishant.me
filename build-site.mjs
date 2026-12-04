import { cp, mkdir, copyFile } from 'node:fs/promises';
import { basename } from 'node:path';

await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
const maintenance = new Set(['create_contact_table.js', 'delete.js', 'test_date.js']);
for (const dir of ['portfolio', 'projects', 'learnings']) {
  await cp(dir, 'dist/' + dir, { recursive: true, filter: path => !maintenance.has(basename(path)) });
}
