import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, createRuntimeConfig, createSupabaseAuth } from '../src/server.js';
import argon2 from 'argon2';

const userId = '11111111-1111-4111-8111-111111111111';
const otherUserId = '22222222-2222-4222-8222-222222222222';
const challengeId = '33333333-3333-4333-8333-333333333333';
const webChallengeId = '55555555-5555-4555-8555-555555555555';

function token(authTime = Math.floor(Date.now() / 1000)) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, auth_time: authTime, aud: 'authenticated' })).toString('base64url');
  return 'header.' + payload + '.signature';
}

function supabaseToken(amrTimestamp) {
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    aud: 'authenticated',
    amr: [{ method: 'password', timestamp: amrTimestamp }],
  })).toString('base64url');
  return 'header.' + payload + '.signature';
}

function harness({
  challengeOwner = userId,
  expired = false,
  verified = false,
  locked = false,
  rpcResult = true,
  webChallengePurpose = 'transaction',
  webChallengeExpired = false,
  passkeyCredentialOwner = userId,
  webauthn = {},
} = {}) {
  const state = { calls: [], challengeOwner, rpcResult, pinHash: null, passkeyCredentialOwner, webauthnCalls: [] };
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
          method: query.method?.slice(3) || 'pin',
          challenge: 'unused-test-challenge',
          expires_at: new Date(Date.now() + (expired ? -60_000 : 60_000)).toISOString(),
          verified_at: verified ? new Date().toISOString() : null,
          consumed_at: null,
        }];
      }
      if (table === 'customer_webauthn_challenges') {
        if (query.user_id !== 'eq.' + userId || query.id !== 'eq.' + webChallengeId
          || query.purpose !== 'eq.' + webChallengePurpose) return [];
        return [{
          id: webChallengeId,
          user_id: userId,
          purpose: webChallengePurpose,
          challenge: 'webauthn-challenge-unique-value',
          transaction_challenge_id: challengeId,
          expires_at: new Date(Date.now() + (webChallengeExpired ? -60_000 : 60_000)).toISOString(),
          consumed_at: null,
        }];
      }
      if (table === 'customer_transaction_credentials') {
        if (query.method === 'eq.pin') {
          return state.pinHash ? [{ id: '44444444-4444-4444-8444-444444444444', pin_hash: state.pinHash }] : [];
        }
        if (query.method === 'eq.passkey' && query.user_id === 'eq.' + passkeyCredentialOwner) {
          return [{
            id: '66666666-6666-4666-8666-666666666666',
            webauthn_credential_id: 'credential-id-1',
            webauthn_public_key: Buffer.from('public-key-fixture').toString('base64'),
            webauthn_sign_count: 1,
            webauthn_transports: ['internal'],
          }];
        }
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
      if (['mark_customer_confirmation_verified', 'complete_customer_webauthn_registration', 'complete_customer_webauthn_authentication'].includes(name)) {
        return state.rpcResult;
      }
      return true;
    },
  };
  const auth = { async getUser() { return { id: userId, email: 'ci-user@example.invalid' }; } };
  const defaultWebauthn = {
    async generateRegistrationOptions(options) {
      state.webauthnCalls.push({ name: 'generateRegistrationOptions', options });
      return { challenge: 'generated-registration-challenge', rp: { id: 'localhost', name: 'WhipSub Test' } };
    },
    async generateAuthenticationOptions(options) {
      state.webauthnCalls.push({ name: 'generateAuthenticationOptions', options });
      return { challenge: 'generated-authentication-challenge', rpId: 'localhost' };
    },
    async verifyRegistrationResponse(options) {
      state.webauthnCalls.push({ name: 'verifyRegistrationResponse', options });
      return {
        verified: true,
        registrationInfo: {
          credential: { id: 'new-credential-id', publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ['internal'] },
          credentialDeviceType: 'singleDevice',
          credentialBackedUp: false,
        },
      };
    },
    async verifyAuthenticationResponse(options) {
      state.webauthnCalls.push({ name: 'verifyAuthenticationResponse', options });
      return { verified: true, authenticationInfo: { newCounter: 2 } };
    },
    ...webauthn,
  };
  const server = createServer({
    store, auth, webauthn: defaultWebauthn,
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

test('Supabase AMR timestamp permits PIN enrolment after a recent password sign-in', async () => {
  const h = await harness();
  try {
    const response = await request(h, '/v1/pin/enrol', { pin: '739152' }, supabaseToken(Math.floor(Date.now() / 1000)));
    assert.equal(response.status, 201);
  } finally { await h.close(); }
});

test('stale Supabase AMR timestamp cannot enrol a transaction PIN', async () => {
  const h = await harness();
  try {
    const response = await request(h, '/v1/pin/enrol', { pin: '739152' }, supabaseToken(Math.floor(Date.now() / 1000) - 600));
    assert.equal(response.status, 403);
    assert.equal(h.state.calls.some(c => c.op === 'insert'), false);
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

test('passkey registration challenge is persisted and verified against the configured RP and origin', async () => {
  const h = await harness({ webChallengePurpose: 'registration' });
  try {
    const options = await request(h, '/v1/passkey/registration/options', {});
    assert.equal(options.status, 200);
    assert.ok(h.state.calls.some(c => c.op === 'insert' && c.table === 'customer_webauthn_challenges'));
    const response = await request(h, '/v1/passkey/registration/verify', {
      challengeId: webChallengeId,
      response: { id: 'new-credential-id', rawId: 'new-credential-id', type: 'public-key', response: {} },
    });
    assert.equal(response.status, 201);
    const verify = h.state.webauthnCalls.find(c => c.name === 'verifyRegistrationResponse').options;
    assert.equal(verify.expectedChallenge, 'webauthn-challenge-unique-value');
    assert.equal(verify.expectedOrigin, 'http://localhost');
    assert.equal(verify.expectedRPID, 'localhost');
    assert.equal(verify.requireUserVerification, true);
    const completion = h.state.calls.find(c => c.op === 'rpc' && c.name === 'complete_customer_webauthn_registration');
    assert.equal(completion.body.p_user_id, userId);
    assert.equal(completion.body.p_challenge_id, webChallengeId);
  } finally { await h.close(); }
});

test('passkey transaction verification is user-bound and atomically consumes its challenge', async () => {
  const h = await harness();
  const options = await request(h, '/v1/passkey/authentication/options', { transactionChallengeId: challengeId });
  assert.equal(options.status, 200);
  try {
    const response = await request(h, '/v1/passkey/authentication/verify', {
      challengeId: webChallengeId,
      response: { id: 'credential-id-1', rawId: 'credential-id-1', type: 'public-key', response: {} },
    });
    assert.equal(response.status, 200);
    const verify = h.state.webauthnCalls.find(c => c.name === 'verifyAuthenticationResponse').options;
    assert.equal(verify.expectedChallenge, 'webauthn-challenge-unique-value');
    assert.equal(verify.expectedOrigin, 'http://localhost');
    assert.equal(verify.expectedRPID, 'localhost');
    assert.equal(verify.requireUserVerification, true);
    assert.equal(verify.credential.id, 'credential-id-1');
    const completion = h.state.calls.find(c => c.op === 'rpc' && c.name === 'complete_customer_webauthn_authentication');
    assert.equal(completion.body.p_user_id, userId);
    assert.equal(completion.body.p_challenge_id, webChallengeId);
    assert.equal(completion.body.p_new_sign_count, 2);
  } finally { await h.close(); }
});

test('passkey authentication cannot load a credential belonging to another user', async () => {
  const h = await harness({ passkeyCredentialOwner: otherUserId });
  try {
    const response = await request(h, '/v1/passkey/authentication/verify', {
      challengeId: webChallengeId,
      response: { id: 'credential-id-1', rawId: 'credential-id-1', type: 'public-key', response: {} },
    });
    assert.equal(response.status, 401);
    assert.equal(h.state.webauthnCalls.some(c => c.name === 'verifyAuthenticationResponse'), false);
  } finally { await h.close(); }
});

test('expired WebAuthn challenges are rejected', async () => {
  const h = await harness({ webChallengeExpired: true });
  try {
    const response = await request(h, '/v1/passkey/authentication/verify', {
      challengeId: webChallengeId,
      response: { id: 'credential-id-1', response: {} },
    });
    assert.equal(response.status, 409);
  } finally { await h.close(); }
});

test('recovery revokes only the authenticated user credentials and pending challenges', async () => {
  const h = await harness();
  try {
    const response = await request(h, '/v1/recovery/revoke-credentials', {});
    assert.equal(response.status, 200);
    const revocation = h.state.calls.find(c => c.op === 'rpc' && c.name === 'revoke_customer_transaction_credentials');
    assert.deepEqual(revocation.body, { p_user_id: userId });
    assert.equal(h.state.calls.some(c => c.op === 'patch'), false);
  } finally { await h.close(); }
});

test('runtime configuration requires server-only Supabase and WebAuthn settings', () => {
  assert.throws(() => createRuntimeConfig({}), /SUPABASE_URL/);
  const config = createRuntimeConfig({
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'local-service-role-test-key',
    SUPABASE_ANON_KEY: 'local-anon-test-key',
    TRANSACTION_AUTH_RP_ID: 'localhost',
    TRANSACTION_AUTH_ORIGIN: 'http://localhost',
    PORT: '8787',
  });
  assert.equal(config.port, 8787);
  assert.equal(config.rpId, 'localhost');
  assert.equal(config.serviceKey, 'local-service-role-test-key');
  assert.equal(config.anonKey, 'local-anon-test-key');
  assert.throws(() => createRuntimeConfig({
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'local-service-role-test-key',
    TRANSACTION_AUTH_RP_ID: 'localhost',
    TRANSACTION_AUTH_ORIGIN: 'http://localhost',
  }), /SUPABASE_ANON_KEY/);
  assert.throws(() => createRuntimeConfig({
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'test',
    SUPABASE_ANON_KEY: 'anon-test',
    TRANSACTION_AUTH_RP_ID: 'localhost',
    TRANSACTION_AUTH_ORIGIN: 'http://localhost/path',
  }), /only an HTTP\(S\) origin/);
});

test('Supabase Auth adapter validates the supplied bearer token through Auth API', async () => {
  let seen;
  const auth = createSupabaseAuth('http://127.0.0.1:54321', 'public-anon-test-key', async (url, options) => {
    seen = { url, options };
    return new Response(JSON.stringify({ id: userId, email: 'ci@example.invalid' }), { status: 200 });
  });
  assert.equal((await auth.getUser('opaque-user-access-token')).id, userId);
  assert.equal(seen.url, 'http://127.0.0.1:54321/auth/v1/user');
  assert.equal(seen.options.headers.apikey, 'public-anon-test-key');
  assert.equal(seen.options.headers.authorization, 'Bearer opaque-user-access-token');
});
