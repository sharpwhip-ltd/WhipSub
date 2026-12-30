import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import {
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';

// Minimal deterministic CBOR encoder for the authenticator data structures used here.
// This produces actual CBOR attestation objects and COSE public keys; it does not
// mock or replace the SimpleWebAuthn verifier.
function head(major, value) {
  const n = Number(value);
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 256) return Buffer.from([(major << 5) | 24, n]);
  if (n < 65536) {
    const b = Buffer.alloc(3); b[0] = (major << 5) | 25; b.writeUInt16BE(n, 1); return b;
  }
  throw new Error('CBOR test value too large');
}
function cbor(value) {
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    const b = Buffer.from(value); return Buffer.concat([head(2, b.length), b]);
  }
  if (typeof value === 'string') {
    const b = Buffer.from(value); return Buffer.concat([head(3, b.length), b]);
  }
  if (typeof value === 'number') {
    return value >= 0 ? head(0, value) : head(1, -1 - value);
  }
  if (value instanceof Map) {
    const entries = [...value.entries()];
    return Buffer.concat([head(5, entries.length), ...entries.flatMap(([k, v]) => [cbor(k), cbor(v)])]);
  }
  throw new TypeError('Unsupported CBOR test value');
}
const b64u = value => Buffer.from(value).toString('base64url');
const sha256 = value => createHash('sha256').update(value).digest();
const rpId = 'localhost';
const origin = 'http://localhost';
const challenge = b64u(randomBytes(32));
const credentialId = randomBytes(32);
const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = publicKey.export({ format: 'jwk' });
const coseKey = new Map([
  [1, 2], [3, -7], [-1, 1],
  [-2, Buffer.from(jwk.x, 'base64url')],
  [-3, Buffer.from(jwk.y, 'base64url')],
]);
const rpHash = sha256(rpId);
const registrationAuthData = Buffer.concat([
  rpHash,
  Buffer.from([0x45]), // UP | UV | AT
  Buffer.alloc(4),
  Buffer.alloc(16), // AAGUID
  Buffer.from([credentialId.length >> 8, credentialId.length & 255]),
  credentialId,
  cbor(coseKey),
]);
const clientData = (type, value, requestOrigin = origin) => Buffer.from(JSON.stringify({
  type, challenge: value, origin: requestOrigin, crossOrigin: false,
}));
const registrationClientData = clientData('webauthn.create', challenge);
const registrationAttestationSignature = sign(
  'sha256',
  Buffer.concat([registrationAuthData, sha256(registrationClientData)]),
  privateKey,
);
const registrationResponse = {
  id: b64u(credentialId),
  rawId: b64u(credentialId),
  type: 'public-key',
  response: {
    clientDataJSON: b64u(registrationClientData),
    attestationObject: b64u(cbor(new Map([
      ['fmt', 'packed'],
      ['attStmt', new Map([['alg', -7], ['sig', registrationAttestationSignature]])],
      ['authData', registrationAuthData],
    ]))),
    transports: ['internal'],
  },
  clientExtensionResults: {},
  authenticatorAttachment: 'platform',
};

async function register(options = {}) {
  const { response = registrationResponse, ...overrides } = options;
  return verifyRegistrationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpId,
    requireUserVerification: true,
    ...overrides,
  });
}

function assertion({ counter = 1, challengeValue = challenge, requestOrigin = origin, tamper = false } = {}) {
  const authData = Buffer.concat([
    rpHash, Buffer.from([0x05]), // UP | UV
    Buffer.from([(counter >>> 24) & 255, (counter >>> 16) & 255, (counter >>> 8) & 255, counter & 255]),
  ]);
  const clientJSON = clientData('webauthn.get', challengeValue, requestOrigin);
  const signed = Buffer.concat([authData, sha256(clientJSON)]);
  const signature = sign('sha256', signed, privateKey);
  if (tamper) signature[signature.length - 1] ^= 0x01;
  return {
    id: b64u(credentialId),
    rawId: b64u(credentialId),
    type: 'public-key',
    response: {
      clientDataJSON: b64u(clientJSON),
      authenticatorData: b64u(authData),
      signature: b64u(signature),
      userHandle: null,
    },
    clientExtensionResults: {},
    authenticatorAttachment: 'platform',
  };
}

async function authenticate(response, options = {}) {
  return verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpId,
    credential: {
      id: b64u(credentialId),
      publicKey: Buffer.from(cbor(coseKey)),
      counter: 0,
      transports: ['internal'],
    },
    requireUserVerification: true,
    ...options,
  });
}

test('real CBOR none-attestation registration verifies with SimpleWebAuthn', async () => {
  const result = await register();
  assert.equal(result.verified, true);
  assert.equal(result.registrationInfo.credential.id, b64u(credentialId));
  assert.equal(result.registrationInfo.credential.counter, 0);
});

test('registration rejects tampered attestation signature, wrong challenge, origin and RP ID', async () => {
  const attestationObject = Buffer.from(registrationResponse.response.attestationObject, 'base64url');
  attestationObject[attestationObject.length - 1] ^= 0x01;
  const tampered = {
    ...registrationResponse,
    response: { ...registrationResponse.response, attestationObject: b64u(attestationObject) },
  };
  await assert.rejects(async () => {
    const result = await register({ response: tampered });
    assert.equal(result.verified, true, 'tampered attestation must not verify');
  });
  await assert.rejects(register({ expectedChallenge: b64u(randomBytes(32)) }));
  await assert.rejects(register({ expectedOrigin: 'https://attacker.invalid' }));
  await assert.rejects(register({ expectedRPID: 'attacker.invalid' }));
});

test('genuine signed assertion verifies and returns the authenticator counter', async () => {
  const result = await authenticate(assertion());
  assert.equal(result.verified, true);
  assert.equal(result.authenticationInfo.newCounter, 1);
});

async function assertAuthenticationRejected(promise) {
  await assert.rejects(async () => {
    const result = await promise;
    assert.equal(result.verified, true, 'invalid authenticator response must not verify');
  });
}

test('assertion rejects a tampered signature, wrong challenge, origin and RP ID', async () => {
  await assertAuthenticationRejected(authenticate(assertion({ tamper: true })));
  await assertAuthenticationRejected(authenticate(assertion({ challengeValue: b64u(randomBytes(32)) })));
  await assertAuthenticationRejected(authenticate(assertion({ requestOrigin: 'https://attacker.invalid' })));
  await assertAuthenticationRejected(authenticate(assertion(), { expectedRPID: 'attacker.invalid' }));
});

test('assertion counter rollback is rejected by the real verifier', async () => {
  await assert.rejects(authenticate(assertion({ counter: 1 }), {
    credential: {
      id: b64u(credentialId),
      publicKey: Buffer.from(cbor(coseKey)),
      counter: 1,
      transports: ['internal'],
    },
  }));
});
