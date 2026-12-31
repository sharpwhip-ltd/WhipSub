import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { createServer as createNetServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const serviceDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const smokeEnabled = process.env.WHIPSUB_STARTUP_SMOKE === '1';

test('server entrypoint fails closed with an explicit configuration error', () => {
  const result = spawnSync(process.execPath, ['src/server.js'], {
    cwd: serviceDir,
    encoding: 'utf8',
    env: { PATH: process.env.PATH || '' },
    timeout: 5000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing required environment variable: SUPABASE_URL/);
});

test('npm start serves HTTP health with disposable Supabase configuration', {
  skip: !smokeEnabled,
}, async t => {
  for (const name of [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_ANON_KEY',
    'TRANSACTION_AUTH_RP_ID',
    'TRANSACTION_AUTH_ORIGIN',
  ]) {
    assert.ok(process.env[name], name + ' must come from disposable local Supabase configuration');
  }

  const reservation = createNetServer();
  await new Promise((resolve, reject) => {
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', resolve);
  });
  const port = reservation.address().port;
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));

  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const child = spawn(command, ['start'], {
    cwd: serviceDir,
    detached: process.platform !== 'win32',
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });

  const stop = () => {
    if (child.exitCode !== null) return;
    try {
      if (process.platform === 'win32') child.kill('SIGTERM');
      else process.kill(-child.pid, 'SIGTERM');
    } catch {}
  };
  t.after(async () => {
    stop();
    if (child.exitCode === null) {
      await Promise.race([
        new Promise(resolve => child.once('exit', resolve)),
        new Promise(resolve => setTimeout(resolve, 3000)),
      ]);
    }
  });

  let response;
  let lastError;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      assert.fail('npm start exited before health became available: ' + output);
    }
    try {
      response = await fetch('http://127.0.0.1:' + port + '/health', {
        signal: AbortSignal.timeout(1000),
      });
      break;
    } catch (error) {
      lastError = error;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  assert.ok(response, 'health endpoint did not become available: ' + String(lastError) + '\n' + output);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
  assert.match(output, /WhipSub transaction-auth listening on 127\.0\.0\.1:/);
});
