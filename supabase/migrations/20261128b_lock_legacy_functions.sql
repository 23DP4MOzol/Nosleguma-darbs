-- Vendly: lock down legacy database functions (applied 2026-11-28). See DATABASE.md.
-- The site only calls vendly_marketplace_action() for money/order actions. These older
-- SECURITY DEFINER functions were still callable by anyone through /rest/v1/rpc/...,
-- e.g. refund_order() let a logged-out visitor refund any paid order.
-- They are kept (not dropped) but can no longer be called from the browser.
REVOKE EXECUTE ON FUNCTION public.process_order_payment(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refund_order(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_escrow(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_order_from_product(uuid, uuid, integer, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rpc_topup(numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rpc_topup_safe(numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rpc_withdraw(numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rpc_withdraw_safe(numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rpc_charge_admin_fee(numeric, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rpc_charge_admin_fee_safe(numeric, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rpc_send_message(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rpc_send_message_safe(uuid, text) FROM PUBLIC, anon, authenticated;
-- Trigger functions never need to be called directly.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.vendly_provision_profile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_product_likes_count() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_product_views_count() FROM PUBLIC, anon, authenticated;

-- Fixed search_path on every function the advisor flagged (stops search_path hijacking).
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
  WHERE p.pronamespace='public'::regnamespace AND p.prokind='f'
    AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig,'{}')) c WHERE c LIKE 'search_path=%')
 LOOP
  EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', f.sig);
 END LOOP;
END $$;
