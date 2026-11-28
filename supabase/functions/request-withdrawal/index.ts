// TEST MODE withdrawal: removes the amount from the balance immediately and records it.
// A real version would create a payout request for an admin/payment provider instead.
import { corsHeaders, json, runWallet } from "../_shared/wallet.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, 405, { success: false, error: "Method not allowed" });
  try {
    const { status, body } = await runWallet(req, "withdraw");
    return json(req, status, { ...body, test_mode: true });
  } catch (err) {
    console.error("request-withdrawal failed", err);
    return json(req, 500, { success: false, error: "Withdrawal failed" });
  }
});
