// Admin endpoint scaffold. Accept only POST, but do not mutate orders until
// JWT, admin role, MFA assurance, request schema, audit trail, idempotency
// and provider reconciliation are implemented and independently tested.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async (req) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  return Response.json({
    error: "Admin transaction operations are not configured",
    code: "ADMIN_FLOW_NOT_CONFIGURED"
  }, { status: 503 });
});
