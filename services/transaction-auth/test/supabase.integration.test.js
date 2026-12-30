import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from '../src/server.js';

const enabled = process.env.WHIPSUB_SUPABASE_INTEGRATION === '1';
const base = (process.env.SUPABASE_URL || process.env.API_URL || '').replace(/\/$/, '');
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;

class LocalSupabaseStore {
  async request(path, { method = 'GET', body, query = {}, prefer } = {}) {
    const url = new URL(base + '/rest/v1/' + path);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    const headers = {
      apikey: serviceKey,
      authorization: 'Bearer ' + serviceKey,
      accept: 'application/json',
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (prefer) headers.prefer = prefer;
    const response = await fetch(url, {
      method, headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error('Local Supabase REST request failed: ' + response.status + ' ' + text);
    return text ? JSON.parse(text) : null;
  }
  select(table, query) { return this.request(table, { query: { select: '*', ...query } }); }
  insert(table, body) { return this.request(table, { method: 'POST', body, prefer: 'return=representation' }); }
  patch(table, query, body) { return this.request(table, { method: 'PATCH', query, body, prefer: 'return=representation' }); }
  rpc(name, body) { return this.request('rpc/' + name, { method: 'POST', body }); }
}

async function adminRequest(path, method, body) {
  const response = await fetch(base + '/auth/v1' + path, {
    method,
    headers: {
      apikey: serviceKey,
      authorization: 'Bearer ' + serviceKey,
      'content-type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error('Local Supabase Auth admin request failed: ' + response.status + ' ' + text);
  return text ? JSON.parse(text) : null;
}

function confirmationChallenge(userId, method, challenge, expiresAt, extra = {}) {
  const orderSnapshot = { purpose: 'run1-disposable-integration', user_id: userId, method };
  return {
    id: randomUUID(),
    user_id: userId,
    method,
    challenge,
    order_snapshot: orderSnapshot,
    snapshot_hash: createHash('sha256').update(JSON.stringify(orderSnapshot)).digest('hex'),
    idempotency_key: 'run1-' + randomUUID(),
    expires_at: expiresAt,
    ...extra,
  };
}

async function createUser(label) {
  const email = 'run1-' + label + '-' + randomUUID() + '@example.invalid';
  const password = 'Local-only-' + randomUUID() + '-A9!';
  const created = await adminRequest('/admin/users', 'POST', {
    email, password, email_confirm: true,
  });
  const loginResponse = await fetch(base + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: anonKey, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const session = await loginResponse.json();
  assert.equal(loginResponse.ok, true, 'local test user must be able to sign in');
  return { id: created.id, email, token: session.access_token };
}

test('disposable Supabase Auth + transaction-auth persistence, replay, expiry, isolation and recovery', {
  skip: !enabled,
}, async t => {
  assert.ok(base && anonKey && serviceKey, 'local Supabase URL and test keys are required');
  const store = new LocalSupabaseStore();
  const first = await createUser('first');
  const second = await createUser('second');
  const createdUsers = [first, second];
  const auth = {
    async getUser(token) {
      const response = await fetch(base + '/auth/v1/user', {
        headers: { apikey: anonKey, authorization: 'Bearer ' + token },
      });
      return response.ok ? response.json() : null;
    },
  };
  const server = createServer({
    store,
    auth,
    config: { rpId: 'localhost', rpName: 'WhipSub Local CI', origin: 'http://localhost' },
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    for (const user of createdUsers) {
      await adminRequest('/admin/users/' + user.id, 'DELETE');
    }
  });
  async function call(user, path, body) {
    return fetch(url + path, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + user.token,
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify(body),
    });
  }

  const enrolled = await call(first, '/v1/pin/enrol', { pin: '739152' });
  assert.equal(enrolled.status, 201);
  const pinRows = await store.select('customer_transaction_credentials', {
    user_id: 'eq.' + first.id, method: 'eq.pin', revoked_at: 'is.null',
  });
  assert.equal(pinRows.length, 1);
  assert.ok(pinRows[0].pin_hash && !pinRows[0].pin_hash.includes('739152'));

  const pinChallengeId = randomUUID();
  await store.insert('customer_confirmation_challenges', confirmationChallenge(
    first.id, 'pin', 'run1-pin-' + randomUUID(),
    new Date(Date.now() + 120000).toISOString(), { id: pinChallengeId },
  ));
  const verified = await call(first, '/v1/pin/verify', {
    challengeId: pinChallengeId, pin: '739152',
  });
  assert.equal(verified.status, 200);
  const replay = await call(first, '/v1/pin/verify', {
    challengeId: pinChallengeId, pin: '739152',
  });
  assert.equal(replay.status, 409);
  const crossUser = await call(second, '/v1/pin/verify', {
    challengeId: pinChallengeId, pin: '739152',
  });
  assert.equal(crossUser.status, 409);

  const expiredId = randomUUID();
  const old = new Date(Date.now() - 120000).toISOString();
  await store.insert('customer_confirmation_challenges', confirmationChallenge(
    first.id, 'pin', 'run1-expired-' + randomUUID(),
    new Date(Date.now() - 60000).toISOString(), { id: expiredId, created_at: old },
  ));
  const expired = await call(first, '/v1/pin/verify', { challengeId: expiredId, pin: '739152' });
  assert.equal(expired.status, 409);

  const badPinId = randomUUID();
  await store.insert('customer_confirmation_challenges', confirmationChallenge(
    first.id, 'pin', 'run1-bad-pin-' + randomUUID(),
    new Date(Date.now() + 120000).toISOString(), { id: badPinId },
  ));
  const badPin = await call(first, '/v1/pin/verify', { challengeId: badPinId, pin: '000000' });
  assert.equal(badPin.status, 401);
  const limitRows = await store.select('customer_transaction_auth_limits', {
    user_id: 'eq.' + first.id, purpose: 'eq.pin-verify',
  });
  assert.equal(limitRows[0].failed_attempts, 1);

  const concurrent = await Promise.all(Array.from({ length: 12 }, () =>
    store.rpc('record_customer_transaction_auth_failure', {
      p_user_id: second.id, p_purpose: 'passkey-register',
    })));
  assert.equal(concurrent.length, 12);
  const concurrentRows = await store.select('customer_transaction_auth_limits', {
    user_id: 'eq.' + second.id, purpose: 'eq.passkey-register',
  });
  assert.equal(concurrentRows[0].failed_attempts, 12);
  assert.ok(concurrentRows[0].locked_until);

  const registrationChallengeId = randomUUID();
  await store.insert('customer_webauthn_challenges', {
    id: registrationChallengeId, user_id: first.id, purpose: 'registration',
    challenge: 'run1-registration-' + randomUUID(),
    expires_at: new Date(Date.now() + 120000).toISOString(),
  });
  const credentialId = 'run1-credential-' + randomUUID();
  const registrationSaved = await store.rpc('complete_customer_webauthn_registration', {
    p_user_id: first.id,
    p_challenge_id: registrationChallengeId,
    p_credential_id: credentialId,
    p_public_key: Buffer.from('local-test-cose-key').toString('base64'),
    p_sign_count: 0,
    p_transports: ['internal'],
    p_device_type: 'singleDevice',
    p_backed_up: false,
  });
  assert.equal(registrationSaved, true);
  const passkeys = await store.select('customer_transaction_credentials', {
    user_id: 'eq.' + first.id, method: 'eq.passkey',
    webauthn_credential_id: 'eq.' + credentialId,
  });
  assert.equal(passkeys.length, 1);
  assert.deepEqual(passkeys[0].webauthn_transports, ['internal']);
  const registrationRows = await store.select('customer_webauthn_challenges', {
    id: 'eq.' + registrationChallengeId,
  });
  assert.ok(registrationRows[0].consumed_at);
  assert.equal(await store.rpc('complete_customer_webauthn_registration', {
    p_user_id: first.id, p_challenge_id: registrationChallengeId,
    p_credential_id: credentialId,
    p_public_key: Buffer.from('local-test-cose-key').toString('base64'),
    p_sign_count: 0, p_transports: ['internal'],
    p_device_type: 'singleDevice', p_backed_up: false,
  }), false);

  const transactionId = randomUUID();
  await store.insert('customer_confirmation_challenges', confirmationChallenge(
    first.id, 'passkey', 'run1-passkey-transaction-' + randomUUID(),
    new Date(Date.now() + 120000).toISOString(), { id: transactionId },
  ));
  const webChallengeId = randomUUID();
  await store.insert('customer_webauthn_challenges', {
    id: webChallengeId, user_id: first.id, purpose: 'transaction',
    challenge: 'run1-authentication-' + randomUUID(),
    transaction_challenge_id: transactionId,
    expires_at: new Date(Date.now() + 120000).toISOString(),
  });
  assert.equal(await store.rpc('complete_customer_webauthn_authentication', {
    p_user_id: first.id, p_challenge_id: webChallengeId,
    p_credential_id: credentialId, p_new_sign_count: 1,
  }), true);
  assert.equal(await store.rpc('complete_customer_webauthn_authentication', {
    p_user_id: first.id, p_challenge_id: webChallengeId,
    p_credential_id: credentialId, p_new_sign_count: 2,
  }), false);
  const updatedPasskeys = await store.select('customer_transaction_credentials', {
    user_id: 'eq.' + first.id, method: 'eq.passkey',
    webauthn_credential_id: 'eq.' + credentialId,
  });
  assert.equal(Number(updatedPasskeys[0].webauthn_sign_count), 1);
  assert.equal(await store.rpc('complete_customer_webauthn_authentication', {
    p_user_id: second.id, p_challenge_id: webChallengeId,
    p_credential_id: credentialId, p_new_sign_count: 2,
  }), false);

  const expiredWebId = randomUUID();
  await store.insert('customer_webauthn_challenges', {
    id: expiredWebId, user_id: first.id, purpose: 'registration',
    challenge: 'run1-expired-web-' + randomUUID(),
    created_at: old, expires_at: new Date(Date.now() - 60000).toISOString(),
  });
  assert.equal(await store.rpc('complete_customer_webauthn_registration', {
    p_user_id: first.id, p_challenge_id: expiredWebId,
    p_credential_id: 'expired-' + randomUUID(),
    p_public_key: Buffer.from('expired-key').toString('base64'),
    p_sign_count: 0, p_transports: [], p_device_type: 'singleDevice', p_backed_up: false,
  }), false);

  const recoveryChallengeId = randomUUID();
  await store.insert('customer_confirmation_challenges', confirmationChallenge(
    first.id, 'pin', 'run1-recovery-' + randomUUID(),
    new Date(Date.now() + 120000).toISOString(), { id: recoveryChallengeId },
  ));
  const recovered = await call(first, '/v1/recovery/revoke-credentials', {});
  assert.equal(recovered.status, 200);
  const revoked = await store.select('customer_transaction_credentials', {
    user_id: 'eq.' + first.id, revoked_at: 'not.is.null',
  });
  assert.ok(revoked.length >= 2);
  const pending = await store.select('customer_confirmation_challenges', {
    id: 'eq.' + recoveryChallengeId,
  });
  assert.ok(pending[0].consumed_at);
});
