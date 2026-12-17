// Webhook scaffold. Accept only the provider's POST method, but do not process
// events until signature verification, provider-specific validation and
// idempotent ledger posting have been implemented and independently tested.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async (req) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  return Response.json({
    error: "Payment webhook is not configured",
    code: "WEBHOOK_NOT_CONFIGURED"
  }, { status: 503 });
});
