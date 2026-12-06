// Webhook scaffold. Do not accept payment events until signature verification,
// provider-specific event validation and idempotent ledger posting are implemented.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
serve(async (_req) => Response.json({
  error: "Payment webhook is not configured",
  code: "WEBHOOK_NOT_CONFIGURED"
}, { status: 503 }));
