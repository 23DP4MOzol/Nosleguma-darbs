import { parseMoney } from './money.js';
﻿import { supabase } from './supabase.js';
import { i18n } from './i18n.js';

const pending = new Map();
export function validateMoney(value) {
  try { return parseMoney(value); } catch { throw new Error(i18n.t('wallet_amount_error')); }
}

// A failed/unknown network result retains its request id for an idempotent retry.
// The database, not browser flags, owns authorization, stock and money changes.
export async function marketplaceAction(action, payload = {}, key = action + ':' + (payload.order_id || payload.product_id || '')) {
  if (action === 'checkout') {
    const ignored = new Set(['created_at','updated_at','order_status','status','buyer_id','seller_id','unit_price','total_amount','shipping_cost']);
    payload = Object.fromEntries(Object.entries(payload).filter(([key]) => !ignored.has(key)).sort(([a],[b]) => a.localeCompare(b)));
  }
  const { data, error: authError } = await supabase.auth.getUser();
  if (authError || !data?.user) throw new Error(i18n.t('loginFirst'));
  const actorKey = data.user.id + ':' + key;
  if (pending.has(actorKey)) return pending.get(actorKey);
  const operation = (async () => {
    const storageKey = 'vendly_request:' + actorKey;
    const fingerprint = JSON.stringify(payload);
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch {}
    if (saved && saved.fingerprint !== fingerprint) throw new Error(i18n.t('pending_action_check'));
    const requestId = saved?.id || crypto.randomUUID();
    try { sessionStorage.setItem(storageKey, JSON.stringify({ id: requestId, fingerprint })); } catch {}
    const { data: result, error } = await supabase.rpc('vendly_marketplace_action', { p_action: action, p_payload: payload, p_request_id: requestId });
    if (error) {
      if (['P0001','42501','23514','23505','22P02','PGRST202','42883'].includes(error.code)) { try { sessionStorage.removeItem(storageKey); } catch {} }
      if (['PGRST202', '42883'].includes(error.code)) throw new Error(i18n.t('secure_backend_required'));
      throw error;
    }
    if (!result || result.success !== true) throw new Error(i18n.t('secure_backend_required'));
    try { sessionStorage.removeItem(storageKey); localStorage.removeItem('vendly_balance'); sessionStorage.removeItem('vendly_balance_cache'); } catch {}
    return result;
  })();
  pending.set(actorKey, operation);
  try { return await operation; } finally { pending.delete(actorKey); }
}

export async function requestWalletOperation(kind, value) {
  const amount = validateMoney(value);
  const { data, error: authError } = await supabase.auth.getUser();
  if (authError || !data?.user) throw new Error(i18n.t('loginFirst'));
  const key = data.user.id + ':wallet:' + kind;
  if (pending.has(key)) return pending.get(key);
  const operation = (async () => {
    const storageKey = 'vendly_request:' + key;
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch {}
    if (saved && saved.amount !== amount) throw new Error(i18n.t('pending_action_check'));
    const id = saved?.id || crypto.randomUUID();
    try { sessionStorage.setItem(storageKey, JSON.stringify({ id, amount })); } catch {}
    const { data: result, error } = await supabase.functions.invoke(kind === 'topup' ? 'create-topup-session' : 'request-withdrawal', { body: { amount, request_id: id } });
    if (error || !result?.success) {
      // The server answered and refused (e.g. too low balance, function missing): nothing
      // happened, so forget this request. Only a network failure keeps it for a safe retry.
      const answered = error?.name === 'FunctionsHttpError' || (!error && result);
      if (answered) { try { sessionStorage.removeItem(storageKey); } catch {} }
      let message = '';
      try { message = (await error?.context?.json?.())?.error || result?.error || ''; } catch {}
      if (/insufficient balance/i.test(message)) throw new Error(i18n.t('wallet_insufficient_balance'));
      throw new Error(i18n.t('payment_backend_required'));
    }
    if (kind === 'topup') {
      let destination;
      try { destination = new URL(result.checkout_url); } catch { throw new Error(i18n.t('payment_backend_required')); }
      if (destination.protocol !== 'https:') throw new Error(i18n.t('payment_backend_required'));
      window.location.assign(destination.href);
    } else if (!result.request_id) throw new Error(i18n.t('payment_backend_required'));
    try { sessionStorage.removeItem(storageKey); } catch {}
    return result;
  })();
  pending.set(key, operation);
  try { return await operation; } finally { pending.delete(key); }
}
