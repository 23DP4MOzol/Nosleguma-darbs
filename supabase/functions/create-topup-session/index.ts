// TEST MODE top-up: credits the balance immediately and sends the user back to the
// balance page. Swap this for a real checkout session (e.g. Stripe) before going live.
import { corsHeaders, json, runWallet, siteOrigin } from "../_shared/wallet.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, 405, { success: false, error: "Method not allowed" });
  try {
    const { status, body } = await runWallet(req, "topup");
    if (status !== 200) return json(req, status, body);
    const back = new URL("/balance.html", siteOrigin(req));
    back.searchParams.set("topup", "success");
    back.searchParams.set("amount", String(body.amount));
    return json(req, 200, { ...body, test_mode: true, checkout_url: back.toString() });
  } catch (err) {
    console.error("create-topup-session failed", err);
    return json(req, 500, { success: false, error: "Top-up failed" });
  }
});
