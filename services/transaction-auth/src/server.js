import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import argon2 from 'argon2';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pinPattern = /^[0-9]{6}$/;
const maxBodyBytes = 32 * 1024;
const challengeTtlMs = 5 * 60 * 1000;
const freshAuthSeconds = 5 * 60;

function json(res, status, value) {
  res.writeHead(status, JSON_HEADERS);
  res.end(JSON.stringify(value));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBodyBytes) {
        reject(Object.assign(new Error('Request too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function bearer(req) {
  const value = req.headers.authorization || '';
  const match = /^Bearer ([A-Za-z0-9._~-]+)$/.exec(value);
  return match?.[1] || null;
}

function tokenClaims(token) {
  try {
    const part = token.split('.')[1];
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return {};
  }
}

function isFreshAuth(token, nowSeconds = Math.floor(Date.now() / 1000)) {
  const claims = tokenClaims(token);
  // Supabase GoTrue access tokens expose recent authentication in the signed
  // AMR claim. Keep auth_time support for providers that emit the OIDC claim.
  const amrTimes = Array.isArray(claims.amr)
    ? claims.amr
      .filter(entry => entry && typeof entry === 'object'
        && Number.isInteger(entry.timestamp) && entry.timestamp >= 0)
      .map(entry => entry.timestamp)
    : [];
  const authTime = Number.isInteger(claims.auth_time)
    ? claims.auth_time
    : (amrTimes.length ? Math.max(...amrTimes) : null);
  return Number.isInteger(authTime)
    && authTime <= nowSeconds
    && nowSeconds - authTime <= freshAuthSeconds;
}

function assertUuid(value, field) {
  if (typeof value !== 'string' || !uuid.test(value)) {
    throw Object.assign(new Error('Invalid request'), { status: 400 });
  }
  return value;
}

function assertPin(value) {
  if (typeof value !== 'string' || !pinPattern.test(value)) {
    throw Object.assign(new Error('PIN must contain six digits'), { status: 400 });
  }
  return value;
}

class SupabaseStore {
  constructor(url, serviceKey) {
    this.base = url.replace(/\/$/, '');
    this.key = serviceKey;
  }

  async request(path, { method = 'GET', body, query = {}, prefer } = {}) {
    const url = new URL(this.base + '/rest/v1/' + path);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    const headers = {
      apikey: this.key,
      authorization: 'Bearer ' + this.key,
      accept: 'application/json',
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (prefer) headers.prefer = prefer;
    const response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const text = await response.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { throw new Error('Storage returned invalid data'); }
    }
    if (!response.ok) throw new Error('Secure storage operation failed (' + response.status + ')');
    return data;
  }

  select(table, query) {
    return this.request(table, { query: { select: '*', ...query } });
  }

  insert(table, body) {
    return this.request(table, { method: 'POST', body, prefer: 'return=representation' });
  }

  patch(table, query, body) {
    return this.request(table, { method: 'PATCH', query, body, prefer: 'return=representation' });
  }

  remove(table, query) {
    return this.request(table, { method: 'DELETE', query, prefer: 'return=minimal' });
  }

  rpc(name, body) {
    return this.request('rpc/' + name, { method: 'POST', body });
  }
}

export function createAuthService({
  store,
  auth,
  crypto = { argon2 },
  webauthn = {
    generateAuthenticationOptions,
    generateRegistrationOptions,
    verifyAuthenticationResponse,
    verifyRegistrationResponse,
  },
  config,
  now = () => Date.now(),
}) {
  async function rateAllowed(userId, purpose) {
    const rows = await store.select('customer_transaction_auth_limits', {
      user_id: 'eq.' + userId,
      purpose: 'eq.' + purpose,
      limit: '1',
    });
    return !rows?.[0]?.locked_until || Date.parse(rows[0].locked_until) <= now();
  }

  async function failed(userId, purpose) {
    await store.rpc('record_customer_transaction_auth_failure', {
      p_user_id: userId,
      p_purpose: purpose,
    });
  }

  async function succeeded(userId, purpose) {
    await store.rpc('clear_customer_transaction_auth_failures', {
      p_user_id: userId,
      p_purpose: purpose,
    });
  }

  async function ensureChallengeCapacity(userId, purpose) {
    const active = await store.select('customer_webauthn_challenges', {
      user_id: 'eq.' + userId,
      purpose: 'eq.' + purpose,
      consumed_at: 'is.null',
      expires_at: 'gt.' + new Date(now()).toISOString(),
      select: 'id',
      limit: '5',
    });
    if (active?.length >= 5) {
      throw Object.assign(new Error('Too many pending authentication challenges'), { status: 429 });
    }
  }

  async function transactionChallenge(userId, id, method) {
    assertUuid(id, 'challengeId');
    const rows = await store.select('customer_confirmation_challenges', {
      id: 'eq.' + id,
      user_id: 'eq.' + userId,
      method: 'eq.' + method,
      select: 'id,user_id,method,challenge,expires_at,verified_at,consumed_at',
      limit: '1',
    });
    const row = rows?.[0];
    if (!row || row.consumed_at || row.verified_at || Date.parse(row.expires_at) <= now()) {
      throw Object.assign(new Error('Transaction confirmation unavailable'), { status: 409 });
    }
    return row;
  }

  async function markPinVerified(userId, challengeId) {
    const result = await store.rpc('mark_customer_confirmation_verified', {
      p_user_id: userId,
      p_challenge_id: challengeId,
    });
    if (result !== true) throw Object.assign(new Error('Transaction confirmation already used or expired'), { status: 409 });
  }

  async function handle(req, res) {
    const origin = req.headers.origin;
    if (origin && origin !== config.origin) return json(res, 403, { error: 'Origin not allowed' });
    if (origin === config.origin) {
      res.setHeader('access-control-allow-origin', config.origin);
      res.setHeader('vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...JSON_HEADERS,
        'access-control-allow-origin': config.origin,
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'authorization, content-type',
        'vary': 'Origin',
      });
      return res.end();
    }
    if (req.url === '/health' && req.method === 'GET') return json(res, 200, { status: 'ok' });
    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });

    try {
      const token = bearer(req);
      if (!token) return json(res, 401, { error: 'Authentication required' });
      const user = await auth.getUser(token);
      if (!user?.id) return json(res, 401, { error: 'Invalid session' });
      const userId = user.id;
      const body = await readBody(req);
      const path = new URL(req.url, 'http://localhost').pathname;

      if (path === '/v1/pin/enrol') {
        if (!isFreshAuth(token)) return json(res, 403, { error: 'Fresh sign-in required' });
        const pin = assertPin(body.pin);
        if (!(await rateAllowed(userId, 'pin-enrol'))) return json(res, 429, { error: 'Try again later' });
        const existing = await store.select('customer_transaction_credentials', {
          user_id: 'eq.' + userId, method: 'eq.pin', revoked_at: 'is.null', limit: '1',
        });
        if (existing?.length) return json(res, 409, { error: 'An active PIN already exists' });
        const hash = await crypto.argon2.hash(pin, {
          type: crypto.argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1,
        });
        await store.insert('customer_transaction_credentials', {
          user_id: userId, method: 'pin', pin_hash: hash,
        });
        await succeeded(userId, 'pin-enrol');
        return json(res, 201, { enrolled: true });
      }

      if (path === '/v1/pin/verify') {
        const challenge = await transactionChallenge(userId, body.challengeId, 'pin');
        if (!(await rateAllowed(userId, 'pin-verify'))) return json(res, 429, { error: 'Try again later' });
        const pin = assertPin(body.pin);
        const rows = await store.select('customer_transaction_credentials', {
          user_id: 'eq.' + userId, method: 'eq.pin', revoked_at: 'is.null',
          select: 'id,pin_hash', limit: '1',
        });
        const credential = rows?.[0];
        const valid = Boolean(credential?.pin_hash)
          && await crypto.argon2.verify(credential.pin_hash, pin).catch(() => false);
        if (!valid) {
          await failed(userId, 'pin-verify');
          return json(res, 401, { error: 'Transaction confirmation failed' });
        }
        await markPinVerified(userId, challenge.id);
        await succeeded(userId, 'pin-verify');
        return json(res, 200, { verified: true });
      }

      if (path === '/v1/passkey/registration/options') {
        if (!isFreshAuth(token)) return json(res, 403, { error: 'Fresh sign-in required' });
        if (!(await rateAllowed(userId, 'passkey-register'))) return json(res, 429, { error: 'Try again later' });
        await ensureChallengeCapacity(userId, 'registration');
        const rows = await store.select('customer_transaction_credentials', {
          user_id: 'eq.' + userId, method: 'eq.passkey', revoked_at: 'is.null',
          select: 'webauthn_credential_id,webauthn_transports',
        });
        const options = await webauthn.generateRegistrationOptions({
          rpName: config.rpName,
          rpID: config.rpId,
          userName: user.email || userId,
          userID: Buffer.from(userId, 'utf8'),
          attestationType: 'none',
          authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
          excludeCredentials: (rows || []).map(row => ({
            id: row.webauthn_credential_id,
            transports: row.webauthn_transports || [],
          })),
        });
        const challengeId = randomUUID();
        await store.insert('customer_webauthn_challenges', {
          id: challengeId, user_id: userId, purpose: 'registration',
          challenge: options.challenge,
          expires_at: new Date(now() + challengeTtlMs).toISOString(),
        });
        await succeeded(userId, 'passkey-register');
        return json(res, 200, { challengeId, options });
      }

      if (path === '/v1/passkey/registration/verify') {
        if (!isFreshAuth(token)) return json(res, 403, { error: 'Fresh sign-in required' });
        const challengeId = assertUuid(body.challengeId, 'challengeId');
        const rows = await store.select('customer_webauthn_challenges', {
          id: 'eq.' + challengeId, user_id: 'eq.' + userId,
          purpose: 'eq.registration', consumed_at: 'is.null', limit: '1',
        });
        const challenge = rows?.[0];
        if (!challenge || Date.parse(challenge.expires_at) <= now()) return json(res, 409, { error: 'Registration challenge expired' });
        if (!(await rateAllowed(userId, 'passkey-register'))) return json(res, 429, { error: 'Try again later' });
        let verification;
        try {
          verification = await webauthn.verifyRegistrationResponse({
            response: body.response,
            expectedChallenge: challenge.challenge,
            expectedOrigin: config.origin,
            expectedRPID: config.rpId,
            requireUserVerification: true,
          });
        } catch {
          await failed(userId, 'passkey-register');
          return json(res, 401, { error: 'Passkey registration failed' });
        }
        if (!verification.verified || !verification.registrationInfo) {
          await failed(userId, 'passkey-register');
          return json(res, 401, { error: 'Passkey registration failed' });
        }
        const info = verification.registrationInfo;
        const credential = info.credential;
        const saved = await store.rpc('complete_customer_webauthn_registration', {
          p_user_id: userId,
          p_challenge_id: challengeId,
          p_credential_id: credential.id,
          p_public_key: Buffer.from(credential.publicKey).toString('base64'),
          p_sign_count: credential.counter,
          p_transports: credential.transports || [],
          p_device_type: info.credentialDeviceType,
          p_backed_up: info.credentialBackedUp,
        });
        if (saved !== true) return json(res, 409, { error: 'Registration challenge already used' });
        await succeeded(userId, 'passkey-register');
        return json(res, 201, { registered: true });
      }

      if (path === '/v1/passkey/authentication/options') {
        const tx = await transactionChallenge(userId, body.transactionChallengeId, 'passkey');
        if (!(await rateAllowed(userId, 'passkey-verify'))) return json(res, 429, { error: 'Try again later' });
        await ensureChallengeCapacity(userId, 'transaction');
        const rows = await store.select('customer_transaction_credentials', {
          user_id: 'eq.' + userId, method: 'eq.passkey', revoked_at: 'is.null',
          select: 'webauthn_credential_id,webauthn_transports',
        });
        if (!rows?.length) return json(res, 409, { error: 'No active passkey is enrolled' });
        const options = await webauthn.generateAuthenticationOptions({
          rpID: config.rpId,
          allowCredentials: rows.map(row => ({
            id: row.webauthn_credential_id,
            transports: row.webauthn_transports || [],
          })),
          userVerification: 'required',
        });
        const challengeId = randomUUID();
        await store.insert('customer_webauthn_challenges', {
          id: challengeId, user_id: userId, purpose: 'transaction',
          challenge: options.challenge,
          transaction_challenge_id: tx.id,
          expires_at: new Date(now() + challengeTtlMs).toISOString(),
        });
        return json(res, 200, { challengeId, options });
      }

      if (path === '/v1/passkey/authentication/verify') {
        const challengeId = assertUuid(body.challengeId, 'challengeId');
        const rows = await store.select('customer_webauthn_challenges', {
          id: 'eq.' + challengeId, user_id: 'eq.' + userId,
          purpose: 'eq.transaction', consumed_at: 'is.null', limit: '1',
        });
        const challenge = rows?.[0];
        if (!challenge || Date.parse(challenge.expires_at) <= now()) return json(res, 409, { error: 'Authentication challenge expired' });
        if (!(await rateAllowed(userId, 'passkey-verify'))) return json(res, 429, { error: 'Try again later' });
        const credentialId = body.response?.id;
        if (typeof credentialId !== 'string' || credentialId.length > 2048) return json(res, 400, { error: 'Invalid passkey response' });
        const creds = await store.select('customer_transaction_credentials', {
          user_id: 'eq.' + userId, method: 'eq.passkey',
          webauthn_credential_id: 'eq.' + credentialId, revoked_at: 'is.null',
          select: 'id,webauthn_credential_id,webauthn_public_key,webauthn_sign_count,webauthn_transports',
          limit: '1',
        });
        const saved = creds?.[0];
        if (!saved) {
          await failed(userId, 'passkey-verify');
          return json(res, 401, { error: 'Transaction confirmation failed' });
        }
        let verification;
        try {
          verification = await webauthn.verifyAuthenticationResponse({
            response: body.response,
            expectedChallenge: challenge.challenge,
            expectedOrigin: config.origin,
            expectedRPID: config.rpId,
            credential: {
              id: saved.webauthn_credential_id,
              publicKey: Buffer.from(saved.webauthn_public_key, 'base64'),
              counter: Number(saved.webauthn_sign_count),
              transports: saved.webauthn_transports || [],
            },
            requireUserVerification: true,
          });
        } catch {
          await failed(userId, 'passkey-verify');
          return json(res, 401, { error: 'Transaction confirmation failed' });
        }
        if (!verification.verified) {
          await failed(userId, 'passkey-verify');
          return json(res, 401, { error: 'Transaction confirmation failed' });
        }
        const accepted = await store.rpc('complete_customer_webauthn_authentication', {
          p_user_id: userId,
          p_challenge_id: challengeId,
          p_credential_id: saved.webauthn_credential_id,
          p_new_sign_count: verification.authenticationInfo.newCounter,
        });
        if (accepted !== true) return json(res, 409, { error: 'Transaction confirmation already used or expired' });
        await succeeded(userId, 'passkey-verify');
        return json(res, 200, { verified: true });
      }

      if (path === '/v1/recovery/revoke-credentials') {
        if (!isFreshAuth(token)) return json(res, 403, { error: 'Fresh sign-in required' });
        if (!(await rateAllowed(userId, 'recovery'))) return json(res, 429, { error: 'Try again later' });
        const stamp = new Date(now()).toISOString();
        const revoked = await store.rpc('revoke_customer_transaction_credentials', {
          p_user_id: userId,
        });
        if (revoked !== true) throw new Error('Credential recovery revocation failed');
        await succeeded(userId, 'recovery');
        return json(res, 200, {
          revoked: true,
          nextStep: 'Re-enrol a new transaction PIN or passkey after account recovery. Recovery does not authorize a transaction.',
        });
      }

      return json(res, 404, { error: 'Not found' });
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 503;
      if (status >= 500) {
        // Deliberately omit error details, tokens, credential material and request bodies.
        return json(res, 503, { error: 'Transaction authentication temporarily unavailable' });
      }
      return json(res, status, { error: error.message || 'Request rejected' });
    }
  }

  return { handle };
}

export function createServer(options) {
  const service = createAuthService(options);
  return http.createServer((req, res) => {
    service.handle(req, res);
  });
}

export function createRuntimeConfig(env = process.env) {
  const required = name => {
    const value = env[name]?.trim();
    if (!value) throw new Error('Missing required environment variable: ' + name);
    return value;
  };
  const supabaseUrl = required('SUPABASE_URL');
  const serviceKey = required('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = required('SUPABASE_ANON_KEY');
  const rpId = required('TRANSACTION_AUTH_RP_ID');
  const origin = required('TRANSACTION_AUTH_ORIGIN');
  let parsedUrl, parsedOrigin;
  try { parsedUrl = new URL(supabaseUrl); } catch { throw new Error('SUPABASE_URL must be a valid URL'); }
  try { parsedOrigin = new URL(origin); } catch { throw new Error('TRANSACTION_AUTH_ORIGIN must be a valid origin'); }
  if (!['https:', 'http:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) {
    throw new Error('SUPABASE_URL must use HTTP(S) without embedded credentials');
  }
  if (!['https:', 'http:'].includes(parsedOrigin.protocol)
      || parsedOrigin.origin !== origin || parsedOrigin.username || parsedOrigin.password) {
    throw new Error('TRANSACTION_AUTH_ORIGIN must contain only an HTTP(S) origin');
  }
  if (!/^[a-zA-Z0-9.-]{1,253}$/.test(rpId)) throw new Error('TRANSACTION_AUTH_RP_ID is invalid');
  const port = Number(env.PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535');
  return {
    supabaseUrl: parsedUrl.toString().replace(/\/$/, ''),
    serviceKey, anonKey, rpId, origin,
    rpName: env.TRANSACTION_AUTH_RP_NAME?.trim() || 'WhipSub',
    port, host: env.HOST?.trim() || '0.0.0.0',
  };
}

export function createSupabaseAuth(supabaseUrl, anonKey, fetchImpl = fetch) {
  const base = supabaseUrl.replace(/\/$/, '');
  return {
    async getUser(token) {
      const response = await fetchImpl(base + '/auth/v1/user', {
        headers: { apikey: anonKey, authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return null;
      const user = await response.json();
      return typeof user?.id === 'string' ? user : null;
    },
  };
}

export function startFromEnvironment({ env = process.env, fetchImpl = fetch } = {}) {
  const runtime = createRuntimeConfig(env);
  const server = createServer({
    store: new SupabaseStore(runtime.supabaseUrl, runtime.serviceKey),
    auth: createSupabaseAuth(runtime.supabaseUrl, runtime.anonKey, fetchImpl),
    config: { rpId: runtime.rpId, rpName: runtime.rpName, origin: runtime.origin },
  });
  server.listen(runtime.port, runtime.host);
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const server = startFromEnvironment();
    server.once('listening', () => {
      const address = server.address();
      if (address && typeof address === 'object') {
        console.log('WhipSub transaction-auth listening on ' + address.address + ':' + address.port);
      } else {
        console.log('WhipSub transaction-auth listening');
      }
    });
    const shutdown = () => server.close(() => process.exit(0));
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    server.on('error', () => {
      console.error('WhipSub transaction-auth server error');
      process.exitCode = 1;
    });
  } catch (error) {
    console.error('WhipSub transaction-auth failed to start: ' + error.message);
    process.exitCode = 1;
  }
}
