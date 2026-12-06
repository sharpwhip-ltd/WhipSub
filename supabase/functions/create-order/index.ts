// Safe fail-closed endpoint. Replace the deliberate 503 only after integrating
// an approved payment provider and a real VTU aggregator server-side.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const auth = req.headers.get("Authorization");
  if (!auth) return Response.json({ error: "Authentication required" }, { status: 401 });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } }
  );
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: "Invalid session" }, { status: 401 });

  // Intentionally disabled: no payment or supplier credentials are configured.
  return Response.json({
    error: "Vending is not activated. Approved payment and supplier integrations are required.",
    code: "VENDING_NOT_CONFIGURED"
  }, { status: 503 });
});
