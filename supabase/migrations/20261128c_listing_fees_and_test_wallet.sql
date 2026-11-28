-- Vendly: real listing fees paid to the admin account + test-mode wallet
-- (applied 2026-11-28). See DATABASE.md.

-- 1. Where fees go ----------------------------------------------------------------
-- platform_settings.fee_recipient_id = the account that receives listing fees.
-- Currently admin@example.com. To change it later:
--   UPDATE public.platform_settings SET fee_recipient_id = (SELECT id FROM public.users WHERE email = 'you@real-admin.lv');
ALTER TABLE public.platform_settings ADD COLUMN IF NOT EXISTS fee_recipient_id uuid REFERENCES public.users(id) ON DELETE SET NULL;
UPDATE public.platform_settings
   SET fee_recipient_id = (SELECT id FROM public.users WHERE email='admin@example.com')
 WHERE fee_recipient_id IS NULL;

-- Moves a fee from the payer to the fee account and writes both ledger lines.
-- Raises INSUFFICIENT_BALANCE_LISTING_FEE when the payer cannot afford it.
CREATE OR REPLACE FUNCTION public.vendly_collect_fee(p_payer uuid, p_fee numeric, p_description text, p_reference uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE recipient uuid; payer_name text;
BEGIN
  IF p_fee IS NULL OR p_fee <= 0 THEN RETURN; END IF;
  SELECT fee_recipient_id INTO recipient FROM public.platform_settings LIMIT 1;
  IF recipient IS NULL THEN
    SELECT id INTO recipient FROM public.users WHERE role='admin' ORDER BY created_at LIMIT 1;
  END IF;

  UPDATE public.users SET balance=balance-p_fee, updated_at=now()
   WHERE id=p_payer AND balance>=p_fee
   RETURNING username INTO payer_name;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'INSUFFICIENT_BALANCE_LISTING_FEE: the listing fee is €% and your balance is too low', to_char(p_fee,'FM0.00')
      USING ERRCODE='P0001';
  END IF;
  INSERT INTO public.user_transactions(user_id,transaction_type,amount,description,reference_id)
  VALUES(p_payer,'fee',-p_fee,p_description,p_reference);

  IF recipient IS NOT NULL THEN
    UPDATE public.users SET balance=balance+p_fee, updated_at=now() WHERE id=recipient;
    INSERT INTO public.user_transactions(user_id,transaction_type,amount,description,reference_id)
    VALUES(recipient,'fee',p_fee,'Fee received from '||COALESCE(payer_name,'user')||': '||p_description,p_reference);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.vendly_collect_fee(uuid,numeric,text,uuid) FROM PUBLIC, anon, authenticated;

-- 2. Listing fee on publish -------------------------------------------------------
-- €0.50 per month of publication (1–3 months = €0.50 / €1.00 / €1.50), same as
-- getListingFeeForDuration() in src/listing-utils.js. Charged in the database, so it
-- cannot be skipped from the browser. Not enough balance = the listing is refused.
CREATE OR REPLACE FUNCTION public.vendly_charge_listing_fee() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE months int; fee numeric; caller text := current_setting('request.jwt.claims', true)::jsonb->>'role';
BEGIN
  -- Only listings created from the website (signed-in users) are charged;
  -- SQL maintenance and seed data are not.
  IF COALESCE(caller,'') <> 'authenticated' THEN RETURN NEW; END IF;
  IF NEW.valid_until IS NULL THEN NEW.valid_until := now() + interval '30 days'; END IF;
  months := LEAST(3, GREATEST(1, ceil(extract(epoch FROM (NEW.valid_until - now())) / (30*24*3600))::int));
  NEW.valid_until := now() + months * interval '30 days';
  fee := 0.50 * months;
  PERFORM public.vendly_collect_fee(NEW.seller_id, fee,
    'Listing fee ('||months||' month'||CASE WHEN months>1 THEN 's' ELSE '' END||'): '||left(NEW.name,80), NEW.id);
  NEW.listing_fee := fee;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.vendly_charge_listing_fee() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS vendly_charge_listing_fee ON public.products;
CREATE TRIGGER vendly_charge_listing_fee BEFORE INSERT ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.vendly_charge_listing_fee();

-- 3. Listing fee on renew ("Pagarināt") -------------------------------------------
-- The renew action inside vendly_marketplace_action() used to set listing_fee=0.
-- It now charges €0.50 per month the same way (patched in place).
DO $$
DECLARE def text; old_txt text; new_txt text;
BEGIN
  def := pg_get_functiondef('public.vendly_marketplace_action(text,jsonb,uuid)'::regprocedure);
  old_txt := 'UPDATE public.products SET valid_until=GREATEST(COALESCE(product.valid_until,now_time),now_time)+quantity*interval ''30 days'', listing_fee=0, updated_at=now_time WHERE id=product.id RETURNING * INTO product;';
  new_txt := 'PERFORM public.vendly_collect_fee(actor, quantity*0.50, ''Listing renewal (''||quantity||'' month''||CASE WHEN quantity>1 THEN ''s'' ELSE '''' END||''): ''||left(product.name,80), product.id);
   UPDATE public.products SET valid_until=GREATEST(COALESCE(product.valid_until,now_time),now_time)+quantity*interval ''30 days'', listing_fee=quantity*0.50, updated_at=now_time WHERE id=product.id RETURNING * INTO product;';
  IF position('vendly_collect_fee' in def) > 0 THEN RETURN; END IF;   -- already patched
  IF (length(def) - length(replace(def, old_txt, ''))) / length(old_txt) <> 1 THEN
    RAISE EXCEPTION 'renew branch of vendly_marketplace_action not found exactly once; not patched';
  END IF;
  EXECUTE replace(def, old_txt, new_txt);
END $$;

-- 4. Test-mode wallet --------------------------------------------------------------
-- Called only by the Edge Functions create-topup-session / request-withdrawal (service
-- role). Adds or removes balance instantly and records it in user_transactions.
-- Replace with a real payment provider before taking real money.
CREATE OR REPLACE FUNCTION public.vendly_wallet_test(p_user uuid, p_kind text, p_amount numeric, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE prev jsonb; new_balance numeric; result jsonb;
BEGIN
  IF p_kind NOT IN ('topup','withdraw') THEN RAISE EXCEPTION 'Invalid wallet operation'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 5000 OR round(p_amount,2) <> p_amount THEN
    RAISE EXCEPTION 'Amount must be between €0.01 and €5000.00';
  END IF;
  -- Same request id twice (double click, retry) returns the first result.
  SELECT response INTO prev FROM public.vendly_requests WHERE actor_id=p_user AND request_id=p_request_id;
  IF FOUND AND prev IS NOT NULL THEN RETURN prev; END IF;
  PERFORM 1 FROM public.users WHERE id=p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
  IF p_kind='topup' THEN
    UPDATE public.users SET balance=balance+p_amount, updated_at=now() WHERE id=p_user RETURNING balance INTO new_balance;
    INSERT INTO public.user_transactions(user_id,transaction_type,amount,description,reference_id)
    VALUES(p_user,'deposit',p_amount,'Balance top-up (test mode)',p_request_id);
  ELSE
    UPDATE public.users SET balance=balance-p_amount, updated_at=now()
      WHERE id=p_user AND balance>=p_amount RETURNING balance INTO new_balance;
    IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
    INSERT INTO public.user_transactions(user_id,transaction_type,amount,description,reference_id)
    VALUES(p_user,'withdrawal',-p_amount,'Withdrawal (test mode)',p_request_id);
  END IF;
  result := jsonb_build_object('success',true,'kind',p_kind,'amount',p_amount,'balance',new_balance,'request_id',p_request_id);
  INSERT INTO public.vendly_requests(actor_id,request_id,action,fingerprint,response)
  VALUES(p_user,p_request_id,'wallet_'||p_kind,p_amount::text,result)
  ON CONFLICT(actor_id,request_id) DO UPDATE SET response=EXCLUDED.response;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.vendly_wallet_test(uuid,text,numeric,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vendly_wallet_test(uuid,text,numeric,uuid) TO service_role;
