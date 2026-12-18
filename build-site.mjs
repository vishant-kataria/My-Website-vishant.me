import { cp, mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkTree, maintenance } from './server/secret-check.mjs';
import {buildWallpapers} from './server/build-wallpapers.mjs';

for (const dir of ['api', 'server', 'password verification', 'portfolio', 'projects', 'learnings']) {
  await checkTree(dir, false);
}

await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await checkTree('desktop', false);
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'], { stdio: 'inherit' });
await cp('desktop', 'dist/desktop', { recursive: true, filter: path => !path.endsWith('.ts') });
for (const dir of ['admin', 'portfolio', 'projects', 'learnings']) {
  await cp(dir, 'dist/' + dir, { recursive: true, filter: path => !path.endsWith('.d.mts') && !maintenance.has(basename(path)) });
}
await buildWallpapers();
const shell = await readFile('index.html','utf8');
await writeFile('dist/projects/index.html',shell.replace(/<title>.*?<\/title>/,'<title>Projects | Vishant OS</title>').replace('href="https://vishant.me/"','href="https://vishant.me/projects/"'));
await checkTree('dist', true);
console.log('Public build passed credential and maintenance file checks.');
