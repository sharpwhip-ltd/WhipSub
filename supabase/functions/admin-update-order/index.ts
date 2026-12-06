// Admin endpoint scaffold. A production implementation must verify JWT, admin role,
// request schema, audit trail, idempotency and provider reconciliation.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
serve(async (_req) => Response.json({
  error: "Admin transaction operations are not configured",
  code: "ADMIN_FLOW_NOT_CONFIGURED"
}, { status: 503 }));
