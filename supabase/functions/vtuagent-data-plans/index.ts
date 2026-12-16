// Read-only VTUAgent connectivity check. This endpoint never purchases or debits.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

serve(async (req) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const supplierKey = Deno.env.get("VTUAGENT_API_KEY");
  if (!supabaseUrl || !anonKey) {
    return json({ error: "Supabase function configuration is incomplete" }, 503);
  }
  if (!supplierKey) {
    return json({ error: "VTUAgent server secret is not configured" }, 503);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return json({ error: "Invalid session" }, 401);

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
      return json({ error: "VTUAgent rejected the stored API credential" }, 502);
    }
    if (!response.ok) {
      return json({ error: "VTUAgent catalogue request failed", providerStatus: response.status }, 502);
    }

    const payload = await response.json();
    if (
      !payload ||
      payload.status !== "success" ||
      !Array.isArray(payload.data)
    ) {
      return json({ error: "VTUAgent returned an unexpected catalogue response" }, 502);
    }

    const plans = payload.data
      .filter((plan: Record<string, unknown>) =>
        typeof plan.plan_id === "string" &&
        typeof plan.network === "string" &&
        typeof plan.name === "string" &&
        typeof plan.price === "string" &&
        typeof plan.is_active === "boolean" &&
        plan.is_active
      )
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
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return json({
      error: timedOut ? "VTUAgent request timed out" : "Unable to reach VTUAgent",
    }, 502);
  } finally {
    clearTimeout(timeout);
  }
});
