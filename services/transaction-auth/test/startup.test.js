import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

test('server entrypoint fails closed with an explicit configuration error', () => {
  const result = spawnSync(process.execPath, ['src/server.js'], {
    cwd: resolve(fileURLToPath(new URL('..', import.meta.url))),
    encoding: 'utf8',
    env: { PATH: process.env.PATH || '' },
    timeout: 5000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing required environment variable: SUPABASE_URL/);
});
