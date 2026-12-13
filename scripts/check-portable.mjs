import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const cwd = resolve(process.argv[2] || 'build/Citizen-Offline');
const dir = mkdtempSync(join(tmpdir(), 'citizen-test-'));
const port = '5198';
const origin = 'http://127.0.0.1:' + port;
const child = spawn(join(cwd, 'runtime/node.exe'), ['server/offline.mjs'], {
  cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
  env: { SystemRoot: process.env.SystemRoot, PATH: '', PROFILE_DATA_DIR: dir, PROFILE_PORT: port }
});
const closed = once(child, 'close');
const timer = setTimeout(() => child.kill(), 15000);
try {
  const [output] = await Promise.race([once(child.stdout, 'data'), closed]);
  assert.match(String(output), /Citizen Profile Database/);
  const page = await fetch(origin);
  assert.equal(page.status, 200);
  const script = (await page.text()).match(/src="(\/assets\/[^"]+\.js)"/);
  assert.ok(script);
  assert.equal((await fetch(origin + script[1])).status, 200);
  const response = await fetch(origin + '/db/snapshot', {
    method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: '{}'
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.file, join(dir, 'profiles.sqlite'));
  assert.deepEqual(data.profiles, []);
  assert.deepEqual(data.friends, []);
  console.log('Portable app and empty SQLite database verified without PATH.');
} finally {
  clearTimeout(timer);
  child.kill();
  await closed;
}
