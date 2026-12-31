import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8');
const service = read('services/transaction-auth/src/server.js');
const manifest = JSON.parse(read('services/transaction-auth/package.json'));
const migration = read('supabase/migrations/202612290003_run45_node22_transaction_auth.sql');
const createOrder = read('supabase/functions/create-order/index.ts');
const paymentWebhook = read('supabase/functions/payment-webhook/index.ts');
const adminUpdate = read('supabase/functions/admin-update-order/index.ts');

assert.equal(manifest.engines.node, '>=22 <23');
assert.equal(manifest.dependencies['@simplewebauthn/server'], '14.2.1');
assert.equal(manifest.dependencies.argon2, '0.45.3');
assert.match(service, /argon2\.hash\(pin,[\s\S]*?type:\s*crypto\.argon2\.argon2id/);
assert.match(service, /argon2\.verify\(/);
assert.match(service, /requireUserVerification:\s*true/g);
assert.match(service, /expectedChallenge:\s*challenge\.challenge/g);
assert.match(service, /expectedOrigin:\s*config\.origin/g);
assert.match(service, /expectedRPID:\s*config\.rpId/g);
assert.match(service, /challengeTtlMs\s*=\s*5\s*\*\s*60\s*\*\s*1000/);
assert.match(service, /mark_customer_confirmation_verified/);
assert.match(service, /complete_customer_webauthn_authentication/);
assert.match(service, /record_customer_transaction_auth_failure/);
assert.match(service, /Fresh sign-in required/);
assert.match(service, /Recovery does not authorize a transaction/);
assert.match(service, /user_id:\s*'eq\.'\s*\+\s*userId/g);
assert.doesNotMatch(service, /PAYSTACK|VTUAGENT|create-order|payment-webhook|admin-update-order/i);
assert.doesNotMatch(service, /consume_customer_confirmation/);
assert.match(migration, /alter table public\.customer_webauthn_challenges enable row level security/i);
assert.match(migration, /alter table public\.customer_transaction_auth_limits enable row level security/i);
assert.match(migration, /from public, anon, authenticated/i);
assert.match(migration, /grant execute on function public\.complete_customer_webauthn_authentication[\s\S]*?to service_role/i);
assert.match(migration, /on conflict \(user_id, purpose\) do update/i);
assert.match(createOrder, /VENDING_NOT_CONFIGURED[\s\S]*?503/);
assert.match(paymentWebhook, /WEBHOOK_NOT_CONFIGURED[\s\S]*?503/);
assert.match(adminUpdate, /ADMIN_FLOW_NOT_CONFIGURED[\s\S]*?503/);

console.log('WhipSub Node 22 transaction-auth isolation and fail-closed contracts passed.');
