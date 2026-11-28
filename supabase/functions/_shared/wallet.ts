// Shared code for the TEST-MODE wallet Edge Functions (create-topup-session, request-withdrawal).
// Money is added/removed instantly through the database function vendly_wallet_test().
// No real payment provider is involved yet. See DATABASE.md.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://vendly.cc", "https://www.vendly.cc", "http://localhost:5173", "http://localhost:4173"];

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

export function siteOrigin(req: Request): string {
  const origin = req.headers.get("Origin") ?? "";
  return ALLOWED_ORIGINS.includes(origin) && origin.startsWith("https://") ? origin : "https://vendly.cc";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Checks the caller's login, validates the body and runs the wallet operation.
export async function runWallet(req: Request, kind: "topup" | "withdraw") {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return { status: 401, body: { success: false, error: "Not signed in" } };

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) return { status: 401, body: { success: false, error: "Not signed in" } };

  let payload: { amount?: unknown; request_id?: unknown };
  try { payload = await req.json(); } catch { return { status: 400, body: { success: false, error: "Invalid request" } }; }

  const amount = Number(payload.amount);
  const requestId = String(payload.request_id ?? "");
  if (!Number.isFinite(amount) || amount <= 0 || amount > 5000 || Math.round(amount * 100) !== amount * 100) {
    return { status: 400, body: { success: false, error: "Amount must be between €0.01 and €5000.00" } };
  }
  if (!UUID_RE.test(requestId)) return { status: 400, body: { success: false, error: "Invalid request id" } };

  const { data, error } = await admin.rpc("vendly_wallet_test", {
    p_user: userData.user.id, p_kind: kind, p_amount: amount, p_request_id: requestId,
  });
  if (error) return { status: 400, body: { success: false, error: error.message } };
  return { status: 200, body: data as Record<string, unknown> };
}
