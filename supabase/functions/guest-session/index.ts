const SESSION_TTL_SECONDS = 30 * 60;
const encoder = new TextEncoder();

function jsonResponse(status: number, payload: Record<string, unknown>, origin: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Pragma": "no-cache",
    "Vary": "Origin"
  };
  if (origin && allowedOrigins().includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "authorization, x-client-info, apikey, content-type";
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function allowedOrigins(): string[] {
  return (Deno.env.get("GUEST_SESSION_ALLOWED_ORIGINS") ?? "")
    .split(",").map(value => value.trim()).filter(Boolean);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid token encoding.");
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function sign(value: string, key: CryptoKey): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

async function issueToken(key: CryptoKey): Promise<{ token: string; expiresAt: number }> {
  const now = Math.floor(Date.now() / 1000);
  const payload = { version: 1, issuedAt: now, expiresAt: now + SESSION_TTL_SECONDS, nonce: crypto.randomUUID() };
  const encodedPayload = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const token = encodedPayload + "." + await sign(encodedPayload, key);
  return { token, expiresAt: payload.expiresAt * 1000 };
}

async function verifyToken(token: unknown, key: CryptoKey): Promise<boolean> {
  if (typeof token !== "string" || token.length > 2048) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  try {
    const expected = await sign(parts[0], key);
    if (!constantTimeEqual(expected, parts[1])) return false;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    const now = Math.floor(Date.now() / 1000);
    return payload?.version === 1 &&
      Number.isSafeInteger(payload.issuedAt) &&
      Number.isSafeInteger(payload.expiresAt) &&
      payload.issuedAt <= now + 60 &&
      payload.expiresAt > now &&
      payload.expiresAt - payload.issuedAt === SESSION_TTL_SECONDS &&
      typeof payload.nonce === "string" && payload.nonce.length >= 20;
  } catch {
    return false;
  }
}

Deno.serve(async request => {
  const origin = request.headers.get("origin") ?? "";
  const origins = allowedOrigins();
  const secret = Deno.env.get("GUEST_SESSION_SIGNING_SECRET") ?? "";

  if (request.method === "OPTIONS") {
    if (!origins.includes(origin)) return new Response(null, { status: 403, headers: { "Vary": "Origin" } });
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Max-Age": "600",
        "Vary": "Origin"
      }
    });
  }
  if (request.method !== "POST") return jsonResponse(405, { error: "METHOD_NOT_ALLOWED" }, origin);
  if (origins.length === 0 || secret.length < 32) {
    return jsonResponse(503, { error: "GUEST_SESSION_NOT_CONFIGURED" }, origin);
  }
  if (!origins.includes(origin)) return jsonResponse(403, { error: "ORIGIN_NOT_ALLOWED" }, origin);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return jsonResponse(415, { error: "JSON_REQUIRED" }, origin);
  }

  let body: { action?: unknown; token?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 2048) return jsonResponse(413, { error: "REQUEST_TOO_LARGE" }, origin);
    body = JSON.parse(raw);
  } catch {
    return jsonResponse(400, { error: "INVALID_REQUEST" }, origin);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse(400, { error: "INVALID_REQUEST" }, origin);
  }

  const key = await hmacKey(secret);
  if (body.action === "start") {
    return jsonResponse(200, await issueToken(key), origin);
  }
  if (body.action === "refresh" || body.action === "validate") {
    if (!await verifyToken(body.token, key)) return jsonResponse(401, { error: "GUEST_SESSION_INVALID_OR_EXPIRED" }, origin);
    if (body.action === "validate") {
      const parts = String(body.token).split(".");
      const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
      return jsonResponse(200, { valid: true, expiresAt: payload.expiresAt * 1000 }, origin);
    }
    return jsonResponse(200, await issueToken(key), origin);
  }
  return jsonResponse(400, { error: "UNSUPPORTED_ACTION" }, origin);
});
