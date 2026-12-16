// Read-only VTUAgent connectivity check. This endpoint never purchases or debits.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://sharpwhip-ltd.github.io",
  "http://127.0.0.1:3000",
]);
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
  let user: { id: string } | null = null;
  let authError: unknown = null;
  try {
    const authResult = await supabase.auth.getUser();
    user = authResult.data.user;
    authError = authResult.error;
  } catch {
    return json({ error: "Unable to verify the signed-in session" }, 503, origin);
  }
  if (authError || !user) return json({ error: "Invalid session" }, 401, origin);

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

    const payload = await response.json();
    if (
      !payload ||
      payload.status !== "success" ||
      !Array.isArray(payload.data)
    ) {
      return json({ error: "VTUAgent returned an unexpected catalogue response" }, 502, origin);
    }

    const plans = payload.data
      .filter((candidate: unknown): candidate is Record<string, unknown> => {
        if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) {
          return false;
        }
        const plan = candidate as Record<string, unknown>;
        return typeof plan.plan_id === "string" &&
          typeof plan.network === "string" &&
          typeof plan.name === "string" &&
          typeof plan.price === "string" &&
          typeof plan.is_active === "boolean" &&
          plan.is_active;
      })
      .map((plan: Record<string, unknown>) => ({
        plan_id: plan.plan_id,
        network: plan.network,
        name: plan.name,
        plan_name: typeof plan.plan_name === "string" ? plan.plan_name : plan.name,
        price: plan.price,
        validity: typeof plan.validity === "string" ? plan.validity : null,
      }));

    return json({
      connected: true,
      mode: "read_only_catalogue_check",
      purchaseOperationsPerformed: false,
      planCount: plans.length,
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
