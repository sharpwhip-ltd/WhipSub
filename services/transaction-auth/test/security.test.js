import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import argon2 from 'argon2';

const userId = '11111111-1111-4111-8111-111111111111';
const otherUserId = '22222222-2222-4222-8222-222222222222';
const challengeId = '33333333-3333-4333-8333-333333333333';

function token(authTime = Math.floor(Date.now() / 1000)) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, auth_time: authTime, aud: 'authenticated' })).toString('base64url');
  return 'header.' + payload + '.signature';
}

function harness({ challengeOwner = userId, expired = false, verified = false, locked = false, rpcResult = true } = {}) {
  const state = { calls: [], challengeOwner, rpcResult, pinHash: null };
  const store = {
    async select(table, query) {
      state.calls.push({ op: 'select', table, query });
      if (table === 'customer_transaction_auth_limits') {
        return locked ? [{ locked_until: new Date(Date.now() + 60_000).toISOString() }] : [];
      }
      if (table === 'customer_confirmation_challenges') {
        if (query.user_id !== 'eq.' + challengeOwner || query.id !== 'eq.' + challengeId) return [];
        return [{
          id: challengeId,
          user_id: challengeOwner,
          method: 'pin',
          challenge: 'unused-test-challenge',
          expires_at: new Date(Date.now() + (expired ? -60_000 : 60_000)).toISOString(),
          verified_at: verified ? new Date().toISOString() : null,
          consumed_at: null,
        }];
      }
      if (table === 'customer_transaction_credentials') {
        return state.pinHash ? [{ id: '44444444-4444-4444-8444-444444444444', pin_hash: state.pinHash }] : [];
      }
      return [];
    },
    async insert(table, body) {
      state.calls.push({ op: 'insert', table, body });
      return [body];
    },
    async patch(table, query, body) {
      state.calls.push({ op: 'patch', table, query, body });
      return [];
    },
    async remove(table, query) {
      state.calls.push({ op: 'delete', table, query });
      return [];
    },
    async rpc(name, body) {
      state.calls.push({ op: 'rpc', name, body });
      if (name === 'mark_customer_confirmation_verified') return state.rpcResult;
      return true;
    },
  };
  const auth = { async getUser() { return { id: userId, email: 'ci-user@example.invalid' }; } };
  const server = createServer({
    store, auth,
    config: { rpId: 'localhost', rpName: 'WhipSub Test', origin: 'http://localhost' },
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        state,
        url: 'http://127.0.0.1:' + address.port,
        close: () => new Promise(done => server.close(done)),
      });
    });
  });
}

async function request(h, path, body, authToken = token()) {
  return fetch(h.url + path, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + authToken, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('unauthenticated calls are rejected before reading request data', async () => {
  const h = await harness();
  try {
    const response = await fetch(h.url + '/v1/pin/verify', { method: 'POST' });
    assert.equal(response.status, 401);
    assert.equal(h.state.calls.length, 0);
  } finally { await h.close(); }
});

test('PIN verification is user-bound and marks the challenge once', async () => {
  const h = await harness();
  h.state.pinHash = await argon2.hash('739152', { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  try {
    const response = await request(h, '/v1/pin/verify', { challengeId, pin: '739152' });
    assert.equal(response.status, 200);
    const challengeQuery = h.state.calls.find(c => c.table === 'customer_confirmation_challenges').query;
    assert.equal(challengeQuery.user_id, 'eq.' + userId);
    assert.ok(h.state.calls.some(c => c.op === 'rpc' && c.name === 'mark_customer_confirmation_verified'));
  } finally { await h.close(); }
});

test('another user cannot use a transaction challenge', async () => {
  const h = await harness({ challengeOwner: otherUserId });
  try {
    const response = await request(h, '/v1/pin/verify', { challengeId, pin: '739152' });
    assert.equal(response.status, 409);
    assert.equal(h.state.calls.some(c => c.op === 'rpc' && c.name === 'mark_customer_confirmation_verified'), false);
  } finally { await h.close(); }
});

test('expired transaction challenges are rejected', async () => {
  const h = await harness({ expired: true });
  try {
    const response = await request(h, '/v1/pin/verify', { challengeId, pin: '739152' });
    assert.equal(response.status, 409);
  } finally { await h.close(); }
});

test('replayed transaction confirmation is rejected atomically', async () => {
  const h = await harness({ rpcResult: false });
  h.state.pinHash = await argon2.hash('739152', { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  try {
    const response = await request(h, '/v1/pin/verify', { challengeId, pin: '739152' });
    assert.equal(response.status, 409);
  } finally { await h.close(); }
});

test('persisted throttle lock blocks PIN verification', async () => {
  const h = await harness({ locked: true });
  try {
    const response = await request(h, '/v1/pin/verify', { challengeId, pin: '739152' });
    assert.equal(response.status, 429);
  } finally { await h.close(); }
});

test('invalid PIN increments the persistent failure counter', async () => {
  const h = await harness();
  h.state.pinHash = await argon2.hash('739152', { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  try {
    const response = await request(h, '/v1/pin/verify', { challengeId, pin: '000000' });
    assert.equal(response.status, 401);
    assert.ok(h.state.calls.some(c => c.op === 'rpc' && c.name === 'record_customer_transaction_auth_failure'));
  } finally { await h.close(); }
});

test('PIN enrolment requires a recent authenticated sign-in', async () => {
  const h = await harness();
  try {
    const response = await request(h, '/v1/pin/enrol', { pin: '739152' }, token(Math.floor(Date.now() / 1000) - 600));
    assert.equal(response.status, 403);
    assert.equal(h.state.calls.some(c => c.op === 'insert'), false);
  } finally { await h.close(); }
});

test('recovery revokes only the authenticated user credentials and pending challenges', async () => {
  const h = await harness();
  try {
    const response = await request(h, '/v1/recovery/revoke-credentials', {});
    assert.equal(response.status, 200);
    const patches = h.state.calls.filter(c => c.op === 'patch');
    assert.equal(patches.length, 3);
    assert.ok(patches.every(c => c.query.user_id === 'eq.' + userId));
  } finally { await h.close(); }
});
