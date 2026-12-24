// Authenticated, bounded, read-only VTUAgent catalogue retrieval.
// This endpoint never purchases, debits a supplier wallet, or creates an order.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://sharpwhip-ltd.github.io",
  "http://127.0.0.1:3000",
]);
const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_PLANS = 500;
const corsHeaders = (origin: string | null) => ({
  "Cache-Control": "no-store",
  ...(origin && allowedOrigins.has(origin)
    ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Vary": "Origin",
      }
    : {}),
});
const json = (body: Record<string, unknown>, status = 200, origin: string | null = null) =>
  Response.json(body, { status, headers: corsHeaders(origin) });

function isSafePlan(candidate: unknown): candidate is Record<string, unknown> {
  if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) return false;
  const plan = candidate as Record<string, unknown>;
  if (
    typeof plan.plan_id !== "string" ||
    !/^[A-Za-z0-9._:-]{1,80}$/.test(plan.plan_id) ||
    typeof plan.network !== "string" ||
    !/^[A-Za-z0-9 ._-]{1,32}$/.test(plan.network) ||
    typeof plan.name !== "string" ||
    plan.name.trim().length < 1 ||
    plan.name.length > 120 ||
    typeof plan.price !== "string" ||
    !/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(plan.price) ||
    Number(plan.price) <= 0 ||
    plan.is_active !== true
  ) return false;
  return true;
}

serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) {
    return json({ error: "Origin not allowed" }, 403);
  }
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Authentication required" }, 401, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const supplierKey = Deno.env.get("VTUAGENT_API_KEY");
  if (!supabaseUrl || !anonKey) {
    return json({ error: "Supabase function configuration is incomplete" }, 503, origin);
  }
  if (!supplierKey) {
    return json({ error: "VTUAgent server secret is not configured" }, 503, origin);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  let user: { id: string; email_confirmed_at?: string | null; confirmed_at?: string | null } | null = null;
  let authError: unknown = null;
  try {
    const authResult = await supabase.auth.getUser();
    user = authResult.data.user;
    authError = authResult.error;
  } catch {
    return json({ error: "Unable to verify the signed-in session" }, 503, origin);
  }
  if (authError || !user) return json({ error: "Invalid session" }, 401, origin);
  // Enforce the same verified-email requirement on the server, not only in the browser.
  if (!user.email_confirmed_at && !user.confirmed_at) {
    return json({ error: "Email verification required" }, 403, origin);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch("https://api.vtuagent.com/v1/data/plans", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${supplierKey}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    if (response.status === 401) {
      return json({ error: "VTUAgent rejected the stored API credential" }, 502, origin);
    }
    if (!response.ok) {
      return json({ error: "VTUAgent catalogue request failed", providerStatus: response.status }, 502, origin);
    }

    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > MAX_RESPONSE_BYTES) {
      return json({ error: "VTUAgent catalogue response is too large" }, 502, origin);
    }
    if (!response.body) {
      return json({ error: "VTUAgent catalogue response is empty" }, 502, origin);
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        return json({ error: "VTUAgent catalogue response is too large" }, 502, origin);
      }
      chunks.push(value);
    }
    const responseBytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      responseBytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const responseText = new TextDecoder().decode(responseBytes);

    let payload: unknown;
    try {
      payload = JSON.parse(responseText);
    } catch {
      return json({ error: "VTUAgent returned an invalid catalogue response" }, 502, origin);
    }
    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload) ||
      (payload as Record<string, unknown>).status !== "success" ||
      !Array.isArray((payload as Record<string, unknown>).data)
    ) {
      return json({ error: "VTUAgent returned an unexpected catalogue response" }, 502, origin);
    }

    const rawPlans = (payload as { data: unknown[] }).data;
    if (rawPlans.length > MAX_PLANS) {
      return json({ error: "VTUAgent catalogue contains too many plans" }, 502, origin);
    }
    const safePlans = rawPlans.filter(isSafePlan);
    // Diagnostic counts help distinguish a missing validity property from a
    // provider type mismatch without exposing raw supplier records or secrets.
    const validityFieldTypeCounts = { string: 0, number: 0, boolean: 0, object: 0, missing: 0 };
    safePlans.forEach((plan) => {
      const value = plan.validity;
      if (value === null || value === undefined) validityFieldTypeCounts.missing += 1;
      else if (typeof value === "string") validityFieldTypeCounts.string += 1;
      else if (typeof value === "number") validityFieldTypeCounts.number += 1;
      else if (typeof value === "boolean") validityFieldTypeCounts.boolean += 1;
      else validityFieldTypeCounts.object += 1;
    });
    const plans = safePlans.map((plan) => ({
      plan_id: plan.plan_id,
      network: plan.network,
      name: plan.name,
      plan_name: typeof plan.plan_name === "string" && plan.plan_name.trim().length > 0 && plan.plan_name.length <= 120
        ? plan.plan_name
        : plan.name,
      price: plan.price,
      // VTUAgent documents `validity`; blank strings are treated as missing.
      validity: typeof plan.validity === "string" &&
          plan.validity.trim().length > 0 &&
          plan.validity.length <= 60
        ? plan.validity.trim()
        : null,
    }));

    const validitySuppliedCount = plans.filter((plan) => typeof plan.validity === "string" && plan.validity.trim().length > 0).length;
    return json({
      connected: true,
      mode: "read_only_catalogue_check",
      purchaseOperationsPerformed: false,
      planCount: plans.length,
      validitySuppliedCount,
      validityMissingCount: plans.length - validitySuppliedCount,
      validityFieldTypeCounts,
      plans,
    }, 200, origin);
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return json({
      error: timedOut ? "VTUAgent request timed out" : "Unable to reach VTUAgent",
    }, 502, origin);
  } finally {
    clearTimeout(timeout);
  }
});
