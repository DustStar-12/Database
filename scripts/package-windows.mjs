import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw Error('Build with the official Windows x64 Node distribution.');
}
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const out = 'build/Citizen-Offline';
mkdirSync('build', { recursive: true });
mkdirSync(out); // Never merge a release with files left from an earlier build.
function copy(source, target = source) {
  const dest = join(out, target);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(source, dest);
}
for (const file of [
  'Start Database.cmd', 'package.json', 'server/offline.mjs', 'server/store.mjs',
  'src/lib/fields.ts', 'src/lib/normUrl.ts', 'src/lib/socialSources.ts'
]) copy(file);
copy('README.md', 'Read me.txt');
copy(process.execPath, 'runtime/node.exe');
copy(join(dirname(process.execPath), 'LICENSE'), 'runtime/LICENSE');
cpSync('dist', join(out, 'dist'), { recursive: true });

const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
for (const name of Object.keys(dependencies)) {
  const folder = join('node_modules', name);
  const license = readdirSync(folder).find(file => /^licen[sc]e(?:[.-].*)?$/i.test(file));
  if (license && existsSync(join(folder, license))) {
    copy(join(folder, license), 'licenses/' + name.replace('/', '-') + '.txt');
  }
}
