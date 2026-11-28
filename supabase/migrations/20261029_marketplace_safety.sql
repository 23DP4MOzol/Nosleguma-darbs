-- STAGING FIRST. Not applied to a live project by this audit.
-- Requires the existing Vendly users/products/orders/user_transactions schema.
BEGIN;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS notification_preferences jsonb DEFAULT '{"orders":true,"reviews":true,"comments":true}';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_status text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS package_weight_kg numeric;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS refunded_at timestamptz;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS issue_type text DEFAULT 'general_support';
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS description text DEFAULT '';
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id);
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS is_read boolean DEFAULT false;

CREATE TABLE IF NOT EXISTS public.vendly_requests (
  actor_id uuid NOT NULL, request_id uuid NOT NULL, action text NOT NULL,
  fingerprint text NOT NULL, response jsonb, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, request_id)
);
ALTER TABLE public.vendly_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendly_requests FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.vendly_is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin')
$$;
REVOKE ALL ON FUNCTION public.vendly_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vendly_is_admin() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.vendly_guard_account() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 IF current_user IN ('anon','authenticated') THEN
   IF TG_OP = 'INSERT' THEN
     IF NEW.id IS DISTINCT FROM auth.uid() OR COALESCE(NEW.balance,0) <> 0 OR COALESCE(NEW.role,'user') <> 'user' THEN
       RAISE EXCEPTION 'Account provisioning is not authorized' USING ERRCODE='42501';
     END IF;
   ELSIF (NEW.balance IS DISTINCT FROM OLD.balance OR NEW.role IS DISTINCT FROM OLD.role) AND NOT public.vendly_is_admin() THEN
     RAISE EXCEPTION 'Account balance and role require an authorized backend operation' USING ERRCODE='42501';
   END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS vendly_guard_account ON public.users;
CREATE TRIGGER vendly_guard_account BEFORE INSERT OR UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.vendly_guard_account();

-- Guest catalog reads need public profile fields, never email/balance/account roles.
REVOKE SELECT ON public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, username, avatar_url, bio, what_i_sell, created_at, role) ON public.users TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.vendly_marketplace_action(p_action text, p_payload jsonb, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 actor uuid := auth.uid(); admin boolean; previous public.vendly_requests%ROWTYPE;
 product public.products%ROWTYPE; ord public.orders%ROWTYPE; payment numeric; delivery_fee numeric := 0;
 quantity integer := 1; method text; next_status text; result jsonb; now_time timestamptz := now();
 details jsonb; delivery jsonb; preferences jsonb; rates jsonb; route text; service text;
 weight numeric; bracket jsonb; carrier text; destination text; locked_user uuid; target_id uuid;
BEGIN
 IF actor IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users WHERE id=actor AND email_confirmed_at IS NOT NULL) THEN
   RAISE EXCEPTION 'A verified account is required' USING ERRCODE='42501';
 END IF;
 IF p_request_id IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' THEN RAISE EXCEPTION 'Invalid request'; END IF;
 admin := public.vendly_is_admin();
 INSERT INTO public.vendly_requests(actor_id,request_id,action,fingerprint)
 VALUES(actor,p_request_id,p_action,md5(p_payload::text)) ON CONFLICT DO NOTHING;
 SELECT * INTO previous FROM public.vendly_requests WHERE actor_id=actor AND request_id=p_request_id FOR UPDATE;
 IF previous.action<>p_action OR previous.fingerprint<>md5(p_payload::text) THEN RAISE EXCEPTION 'Request id already belongs to another operation'; END IF;
 IF previous.response IS NOT NULL THEN RETURN previous.response; END IF;
 SELECT to_jsonb(s) INTO preferences FROM public.platform_settings s LIMIT 1;

 IF p_action IN ('checkout','reserve','unreserve','renew') THEN
   SELECT * INTO product FROM public.products WHERE id=(p_payload->>'product_id')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Product not found'; END IF;
 ELSE
   IF p_action NOT IN ('admin_balance','admin_delta') THEN
     SELECT * INTO ord FROM public.orders WHERE id=(p_payload->>'order_id')::uuid FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
     IF actor<>ord.buyer_id AND actor<>ord.seller_id AND NOT admin THEN RAISE EXCEPTION 'Order access denied' USING ERRCODE='42501'; END IF;
   END IF;
 END IF;

 IF p_action='renew' THEN
   IF actor<>product.seller_id THEN RAISE EXCEPTION 'Only the seller can renew a listing' USING ERRCODE='42501'; END IF;
   quantity := (p_payload->>'duration')::integer;
   IF quantity NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'Invalid listing duration'; END IF;
   IF COALESCE((preferences->>'disable_listing')::boolean,false) THEN RAISE EXCEPTION 'Listing is disabled'; END IF;
   UPDATE public.products SET valid_until=GREATEST(COALESCE(product.valid_until,now_time),now_time)+quantity*interval '30 days', listing_fee=0, updated_at=now_time WHERE id=product.id RETURNING * INTO product;
   result := jsonb_build_object('success',true,'product',to_jsonb(product));
 ELSIF p_action IN ('reserve','unreserve') THEN
   IF p_action='unreserve' THEN
     IF product.reserved_by IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Reservation access denied' USING ERRCODE='42501'; END IF;
     UPDATE public.products SET is_reserved=false,reserved_by=NULL,reserved_at=NULL,updated_at=now_time WHERE id=product.id;
   ELSE
     IF COALESCE((preferences->>'disable_buying')::boolean,false) THEN RAISE EXCEPTION 'Buying is disabled'; END IF;
     IF product.seller_id=actor OR product.stock<=0 OR product.valid_until<=now_time OR COALESCE(product.status::text,'active')<>'active' THEN RAISE EXCEPTION 'Listing unavailable'; END IF;
     IF product.is_reserved THEN RAISE EXCEPTION 'Listing already reserved'; END IF;
     payment := COALESCE(product.reserve_fee,0.20);
     IF payment<0 OR payment::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid reserve fee'; END IF;
     PERFORM 1 FROM public.users WHERE id=actor FOR UPDATE;
     UPDATE public.users SET balance=balance-payment,updated_at=now_time WHERE id=actor AND balance>=payment;
     IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
     INSERT INTO public.user_transactions(user_id,amount,transaction_type,description,reference_id,created_at)
       VALUES(actor,-payment,'fee','Reserve fee',product.id,now_time);
     UPDATE public.products SET is_reserved=true,reserved_by=actor,reserved_at=now_time,updated_at=now_time WHERE id=product.id;
   END IF;
   result := jsonb_build_object('success',true);
 ELSIF p_action IN ('checkout','pay') THEN
   IF COALESCE((preferences->>'disable_buying')::boolean,false) THEN RAISE EXCEPTION 'Buying is disabled'; END IF;
   IF p_action='pay' THEN
     IF actor<>ord.buyer_id THEN RAISE EXCEPTION 'Only the buyer can pay' USING ERRCODE='42501'; END IF;
     IF ord.paid_at IS NOT NULL OR COALESCE(ord.escrow_amount,0)>0 THEN
       result:=jsonb_build_object('success',true,'order_id',ord.id);
     ELSE
       IF ord.status::text<>'pending' THEN RAISE EXCEPTION 'Order cannot be paid'; END IF;
       SELECT * INTO product FROM public.products WHERE id=ord.product_id FOR UPDATE;
       IF NOT FOUND THEN RAISE EXCEPTION 'Product not found'; END IF;
     END IF;
   END IF;
   IF result IS NULL THEN
     IF product.seller_id=actor OR product.stock<=0 OR product.valid_until<=now_time OR COALESCE(product.status::text,'active')<>'active' THEN RAISE EXCEPTION 'Listing unavailable'; END IF;
     IF product.is_reserved AND product.reserved_by IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Listing reserved by another buyer'; END IF;
     quantity:=CASE WHEN p_action='pay' THEN COALESCE(ord.quantity,1) ELSE COALESCE((p_payload->>'quantity')::integer,1) END;
     IF quantity<1 OR quantity>product.stock THEN RAISE EXCEPTION 'Invalid stock quantity'; END IF;
     IF product.price<0 OR product.price::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid product price'; END IF;
     method:=CASE WHEN p_action='pay' THEN ord.delivery_method::text ELSE p_payload->>'delivery_method' END;
     IF method IS NULL OR method NOT IN ('meetup','shipping') THEN RAISE EXCEPTION 'Invalid delivery method'; END IF;
     details:=CASE WHEN p_action='pay' THEN to_jsonb(ord) ELSE p_payload END;
     delivery:=substring(product.description from '<!--vendly-delivery:(.*?)-->')::jsonb;
     IF delivery->>'shipping_method'='locker' AND (method<>'shipping' OR details->>'shipping_service'<>'parcel_locker') THEN RAISE EXCEPTION 'Seller only offers parcel locker delivery'; END IF;
     IF delivery->>'shipping_method'='meetup' AND method<>'meetup' THEN RAISE EXCEPTION 'Seller only offers meetup'; END IF;
     IF method='meetup' THEN
       IF length(trim(COALESCE(details->>'meetup_location','')))=0 OR details->>'meetup_date' IS NULL OR (details->>'meetup_date')::timestamptz<now_time THEN RAISE EXCEPTION 'A future meetup and location are required'; END IF;
     ELSE
       IF length(trim(COALESCE(details->>'recipient_name','')))=0 OR length(trim(COALESCE(details->>'shipping_address','')))=0 THEN RAISE EXCEPTION 'Recipient and address are required'; END IF;
       carrier:=details->>'shipping_carrier'; service:=details->>'shipping_service'; destination:=COALESCE(details->>'shipping_country','LV');
       IF destination NOT IN ('LV','LT','EE') OR service NOT IN ('parcel_locker','courier') THEN RAISE EXCEPTION 'Invalid shipping selection'; END IF;
       -- Audited server-owned estimates match the existing UI rate cards. No carrier booking is claimed.
       rates:='{"omniva":{"name":"Omniva","icon":"📮","services":{"parcel_locker":{"label":"Parcel Locker (Omniva paku skapis)","est":{"LV_LV":"1-2","LV_LT":"2-3","LV_EE":"2-3"},"rates":{"LV_LV":[[2,2.49],[5,3.49],[10,4.49],[20,5.99],[31.5,7.49]],"LV_LT":[[2,3.99],[5,4.99],[10,6.49],[20,8.49],[31.5,10.49]],"LV_EE":[[2,3.99],[5,4.99],[10,6.49],[20,8.49],[31.5,10.49]]}},"courier":{"label":"Courier to door (Omniva kurjers)","est":{"LV_LV":"1-3","LV_LT":"2-4","LV_EE":"2-4"},"rates":{"LV_LV":[[2,4.49],[5,5.49],[10,6.99],[20,9.49],[31.5,12.49]],"LV_LT":[[2,6.49],[5,7.99],[10,9.99],[20,13.49],[31.5,16.49]],"LV_EE":[[2,6.49],[5,7.99],[10,9.99],[20,13.49],[31.5,16.49]]}}}},"dpd":{"name":"DPD","icon":"🚚","services":{"parcel_locker":{"label":"DPD Pickup Point / Locker","est":{"LV_LV":"1-2","LV_LT":"2-3","LV_EE":"2-3"},"rates":{"LV_LV":[[2,2.99],[5,3.79],[10,4.99],[20,6.49],[31.5,8.49]],"LV_LT":[[2,4.49],[5,5.49],[10,7.29],[20,9.49],[31.5,11.99]],"LV_EE":[[2,4.49],[5,5.49],[10,7.29],[20,9.49],[31.5,11.99]]}},"courier":{"label":"DPD Courier to address","est":{"LV_LV":"1-2","LV_LT":"2-3","LV_EE":"2-3"},"rates":{"LV_LV":[[2,4.99],[5,5.99],[10,7.99],[20,10.99],[31.5,14.49]],"LV_LT":[[2,7.49],[5,8.99],[10,11.49],[20,15.49],[31.5,19.49]],"LV_EE":[[2,7.49],[5,8.99],[10,11.49],[20,15.49],[31.5,19.49]]}}}},"latvijas_pasts":{"name":"Latvijas Pasts","icon":"✉️","services":{"parcel_locker":{"label":"Pasta paku skapis","est":{"LV_LV":"2-4","LV_LT":"3-5","LV_EE":"3-5"},"rates":{"LV_LV":[[2,1.99],[5,2.79],[10,3.89],[20,5.49],[31.5,7.49]],"LV_LT":[[2,3.49],[5,4.29],[10,5.79],[20,7.99],[31.5,10.49]],"LV_EE":[[2,3.49],[5,4.29],[10,5.79],[20,7.99],[31.5,10.49]]}},"courier":{"label":"Latvijas Pasts kurjers","est":{"LV_LV":"2-5","LV_LT":"4-7","LV_EE":"4-7"},"rates":{"LV_LV":[[2,3.99],[5,4.99],[10,6.49],[20,8.99],[31.5,11.99]],"LV_LT":[[2,5.99],[5,7.49],[10,9.99],[20,13.99],[31.5,17.99]],"LV_EE":[[2,5.99],[5,7.49],[10,9.99],[20,13.99],[31.5,17.99]]}}}},"venipak":{"name":"Venipak","icon":"📦","services":{"parcel_locker":{"label":"Venipak Pickup Point","est":{"LV_LV":"1-2","LV_LT":"1-2","LV_EE":"2-3"},"rates":{"LV_LV":[[2,2.79],[5,3.49],[10,4.79],[20,6.29],[31.5,8.29]],"LV_LT":[[2,3.29],[5,4.29],[10,5.99],[20,7.99],[31.5,10.49]],"LV_EE":[[2,3.99],[5,4.99],[10,6.79],[20,8.79],[31.5,11.49]]}},"courier":{"label":"Venipak Courier","est":{"LV_LV":"1-2","LV_LT":"1-3","LV_EE":"2-3"},"rates":{"LV_LV":[[2,4.49],[5,5.49],[10,7.49],[20,10.49],[31.5,13.49]],"LV_LT":[[2,5.99],[5,7.49],[10,9.99],[20,13.49],[31.5,16.99]],"LV_EE":[[2,6.49],[5,7.99],[10,10.49],[20,14.49],[31.5,17.99]]}}}}}'::jsonb;
       route:='LV_'||destination;
       weight:=COALESCE(NULLIF(product.weight_kg,0),1);
       IF weight::text IN ('NaN','Infinity','-Infinity') OR weight<=0 OR weight>31.5 THEN RAISE EXCEPTION 'Package weight requires a shipping quote'; END IF;
       FOR bracket IN SELECT value FROM jsonb_array_elements(rates->carrier->'services'->service->'rates'->route) LOOP
         IF weight<=(bracket->>0)::numeric THEN delivery_fee:=(bracket->>1)::numeric; EXIT; END IF;
       END LOOP;
       IF delivery_fee<=0 THEN RAISE EXCEPTION 'Shipping quote unavailable'; END IF;
     END IF;
     payment:=round(product.price*quantity+delivery_fee,2);
     PERFORM 1 FROM public.users WHERE id=actor FOR UPDATE;
     UPDATE public.users SET balance=balance-payment,updated_at=now_time WHERE id=actor AND balance>=payment;
     IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
     next_status:=CASE WHEN method='meetup' THEN 'escrow' ELSE 'paid' END;
     ord:=jsonb_populate_record(ord,details||jsonb_build_object('id',CASE WHEN p_action='pay' THEN ord.id ELSE gen_random_uuid() END,'buyer_id',actor,'seller_id',product.seller_id,'product_id',product.id,'unit_price',product.price,'quantity',quantity,'delivery_method',method,'shipping_cost',delivery_fee,'total_amount',payment,'status',next_status,'order_status',next_status,'payment_status',CASE WHEN method='meetup' THEN 'escrowed' ELSE 'paid' END,'escrow_amount',payment,'escrow_released',false,'paid_at',now_time,'created_at',now_time,'updated_at',now_time,'order_number',COALESCE(ord.order_number,'VND-'||replace(gen_random_uuid()::text,'-',''))));
     IF p_action='checkout' THEN
       INSERT INTO public.orders(id,product_id,buyer_id,seller_id,unit_price,quantity,delivery_method,status,order_status,payment_status,shipping_cost,total_amount,escrow_amount,escrow_released,paid_at,order_number,buyer_notes,meetup_location,meetup_date,shipping_carrier,shipping_service,recipient_name,recipient_phone,shipping_address,shipping_city,shipping_postal_code,shipping_country,parcel_locker_id,parcel_locker_address,created_at,updated_at)
       VALUES(ord.id,ord.product_id,actor,ord.seller_id,ord.unit_price,ord.quantity,ord.delivery_method,ord.status,ord.order_status,ord.payment_status,delivery_fee,payment,payment,false,now_time,ord.order_number,ord.buyer_notes,ord.meetup_location,ord.meetup_date,ord.shipping_carrier,ord.shipping_service,ord.recipient_name,ord.recipient_phone,ord.shipping_address,ord.shipping_city,ord.shipping_postal_code,ord.shipping_country,ord.parcel_locker_id,ord.parcel_locker_address,now_time,now_time);
     ELSE
       UPDATE public.orders SET status=ord.status,order_status=ord.order_status,payment_status=ord.payment_status,unit_price=ord.unit_price,shipping_cost=delivery_fee,total_amount=payment,escrow_amount=payment,escrow_released=false,paid_at=now_time,updated_at=now_time WHERE id=ord.id;
     END IF;
     UPDATE public.products SET stock=stock-quantity,is_reserved=false,reserved_by=NULL,reserved_at=NULL,updated_at=now_time WHERE id=product.id;
     UPDATE public.products SET status='sold',sold_at=now_time WHERE id=product.id AND stock=0;
     INSERT INTO public.user_transactions(user_id,amount,transaction_type,description,reference_id,created_at) VALUES(actor,-payment,'escrow_hold','Order payment held in escrow',ord.id,now_time);
     result:=jsonb_build_object('success',true,'order_id',ord.id,'total_amount',payment);
   END IF;
 ELSIF p_action='status' THEN
   IF actor<>ord.seller_id AND NOT admin THEN RAISE EXCEPTION 'Seller authorization required' USING ERRCODE='42501'; END IF;
   next_status:=p_payload->>'status';
   IF NOT ((next_status='processing' AND ord.status::text='paid') OR (next_status='shipped' AND ord.status::text IN ('paid','processing') AND ord.delivery_method::text='shipping') OR (next_status='ready_for_pickup' AND ord.status::text='escrow' AND ord.delivery_method::text='meetup')) THEN RAISE EXCEPTION 'Invalid order transition'; END IF;
   IF next_status='shipped' AND length(trim(COALESCE(p_payload->>'tracking_number','')))=0 THEN RAISE EXCEPTION 'Tracking number required'; END IF;
   ord:=jsonb_populate_record(ord,jsonb_build_object('status',next_status));
   UPDATE public.orders SET status=ord.status,order_status=next_status,tracking_number=COALESCE(p_payload->>'tracking_number',tracking_number),updated_at=now_time WHERE id=ord.id;
   result:=jsonb_build_object('success',true);
 ELSIF p_action='confirm' THEN
   IF actor<>ord.buyer_id AND actor<>ord.seller_id THEN RAISE EXCEPTION 'Only participants can confirm delivery' USING ERRCODE='42501'; END IF;
   IF ord.status::text='completed' AND ord.escrow_released THEN
     result:=jsonb_build_object('success',true,'completed',true);
   ELSE
     IF ord.delivery_method::text='meetup' THEN
       IF ord.status::text NOT IN ('escrow','ready_for_pickup') THEN RAISE EXCEPTION 'Meetup cannot be confirmed'; END IF;
       UPDATE public.orders SET meetup_confirmed_by_buyer=COALESCE(meetup_confirmed_by_buyer,false) OR actor=buyer_id,meetup_confirmed_by_seller=COALESCE(meetup_confirmed_by_seller,false) OR actor=seller_id,updated_at=now_time WHERE id=ord.id RETURNING * INTO ord;
     ELSE
       IF actor<>ord.buyer_id OR ord.status::text<>'shipped' THEN RAISE EXCEPTION 'Only the buyer can confirm a shipped order' USING ERRCODE='42501'; END IF;
     END IF;
     IF ord.delivery_method::text='shipping' OR (ord.meetup_confirmed_by_buyer AND ord.meetup_confirmed_by_seller) THEN
       payment:=ord.escrow_amount;
       IF ord.escrow_released OR ord.refunded_at IS NOT NULL OR payment IS NULL OR payment<0 OR payment::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Escrow unavailable'; END IF;
       PERFORM 1 FROM public.users WHERE id=ord.seller_id FOR UPDATE;
       UPDATE public.users SET balance=balance+payment,updated_at=now_time WHERE id=ord.seller_id;
       IF NOT FOUND THEN RAISE EXCEPTION 'Seller account not found'; END IF;
       INSERT INTO public.user_transactions(user_id,amount,transaction_type,description,reference_id,created_at) VALUES(ord.seller_id,payment,'escrow_release','Order completed',ord.id,now_time);
       UPDATE public.orders SET status='completed',order_status='completed',escrow_released=true,escrow_released_at=now_time,completed_at=now_time,updated_at=now_time WHERE id=ord.id;
       result:=jsonb_build_object('success',true,'completed',true);
     ELSE result:=jsonb_build_object('success',true,'completed',false); END IF;
   END IF;
 ELSIF p_action='cancel' THEN
   IF ord.status::text='cancelled' THEN result:=jsonb_build_object('success',true);
   ELSE
     IF ord.status::text NOT IN ('pending','paid','processing','escrow','ready_for_pickup') OR ord.escrow_released THEN RAISE EXCEPTION 'Order cannot be cancelled; contact support'; END IF;
     IF ord.escrow_amount::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid escrow amount'; END IF;
     IF COALESCE(ord.escrow_amount,0)>0 AND ord.refunded_at IS NULL THEN
       PERFORM 1 FROM public.products WHERE id=ord.product_id FOR UPDATE;
       PERFORM 1 FROM public.users WHERE id=ord.buyer_id FOR UPDATE;
       UPDATE public.users SET balance=balance+ord.escrow_amount,updated_at=now_time WHERE id=ord.buyer_id;
       IF NOT FOUND THEN RAISE EXCEPTION 'Buyer account not found'; END IF;
       INSERT INTO public.user_transactions(user_id,amount,transaction_type,description,reference_id,created_at) VALUES(ord.buyer_id,ord.escrow_amount,'refund','Order cancelled',ord.id,now_time);
       UPDATE public.products SET stock=stock+ord.quantity,status='active',sold_at=NULL,updated_at=now_time WHERE id=ord.product_id;
     END IF;
     UPDATE public.orders SET status='cancelled',order_status='cancelled',refunded_at=CASE WHEN COALESCE(escrow_amount,0)>0 THEN now_time ELSE NULL END,cancelled_at=now_time,buyer_notes=COALESCE(p_payload->>'reason',buyer_notes),updated_at=now_time WHERE id=ord.id;
     result:=jsonb_build_object('success',true);
   END IF;
 ELSIF p_action IN ('admin_balance','admin_delta') THEN
   IF NOT admin THEN RAISE EXCEPTION 'Administrator authorization required' USING ERRCODE='42501'; END IF;
   target_id:=(p_payload->>'user_id')::uuid;
   PERFORM 1 FROM public.users WHERE id=target_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
   IF p_action='admin_delta' THEN SELECT balance+(p_payload->>'delta')::numeric INTO payment FROM public.users WHERE id=target_id;
   ELSE payment:=(p_payload->>'balance')::numeric; END IF;
   IF payment IS NULL OR payment<0 OR payment::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid balance'; END IF;
   PERFORM 1 FROM public.users WHERE id=target_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
   INSERT INTO public.user_transactions(user_id,amount,transaction_type,description,created_at) SELECT target_id,payment-balance,CASE WHEN payment>=balance THEN 'deposit' ELSE 'withdrawal' END,COALESCE(NULLIF(p_payload->>'description',''),'Authorized administrator adjustment'),now_time FROM public.users WHERE id=target_id;
   UPDATE public.users SET balance=payment,updated_at=now_time WHERE id=target_id;
   result:=jsonb_build_object('success',true);
 ELSE RAISE EXCEPTION 'Unknown marketplace action'; END IF;
 UPDATE public.vendly_requests SET response=result WHERE actor_id=actor AND request_id=p_request_id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.vendly_marketplace_action(text,jsonb,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendly_marketplace_action(text,jsonb,uuid) TO authenticated;

-- RLS remains a database boundary even if browser handlers/local storage are bypassed.
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_order_boundary ON public.orders;
CREATE POLICY vendly_order_boundary ON public.orders AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING (auth.uid()=buyer_id OR auth.uid()=seller_id OR public.vendly_is_admin()) WITH CHECK (public.vendly_is_admin());
ALTER TABLE public.user_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_ledger_boundary ON public.user_transactions;
CREATE POLICY vendly_ledger_boundary ON public.user_transactions AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING (auth.uid()=user_id OR public.vendly_is_admin()) WITH CHECK (public.vendly_is_admin());

-- Old SECURITY DEFINER money functions must not provide an alternate unreviewed path.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT oid::regprocedure AS signature FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('rpc_topup','rpc_withdraw','rpc_charge_admin_fee','release_escrow','create_order_from_product') LOOP
   EXECUTE 'REVOKE EXECUTE ON FUNCTION '||f.signature||' FROM PUBLIC, anon, authenticated';
 END LOOP;
END $$;
DROP POLICY IF EXISTS vendly_order_read ON public.orders;
CREATE POLICY vendly_order_read ON public.orders FOR SELECT TO authenticated USING (auth.uid()=buyer_id OR auth.uid()=seller_id OR public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_ledger_read ON public.user_transactions;
CREATE POLICY vendly_ledger_read ON public.user_transactions FOR SELECT TO authenticated USING (auth.uid()=user_id OR public.vendly_is_admin());

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_product_insert ON public.products;
CREATE POLICY vendly_product_insert ON public.products AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (seller_id=auth.uid() OR public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_product_update ON public.products;
CREATE POLICY vendly_product_update ON public.products AS RESTRICTIVE FOR UPDATE TO authenticated USING (seller_id=auth.uid() OR public.vendly_is_admin()) WITH CHECK (seller_id=auth.uid() OR public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_product_delete ON public.products;
CREATE POLICY vendly_product_delete ON public.products AS RESTRICTIVE FOR DELETE TO authenticated USING (seller_id=auth.uid() OR public.vendly_is_admin());

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_conversation_boundary ON public.conversations;
CREATE POLICY vendly_conversation_boundary ON public.conversations AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING (auth.uid() IN (buyer_id,seller_id) OR public.vendly_is_admin()) WITH CHECK (auth.uid() IN (buyer_id,seller_id) AND buyer_id<>seller_id OR public.vendly_is_admin());
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_message_boundary ON public.messages;
CREATE POLICY vendly_message_boundary ON public.messages AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING (EXISTS(SELECT 1 FROM public.conversations c WHERE c.id=conversation_id AND auth.uid() IN(c.buyer_id,c.seller_id)) OR public.vendly_is_admin())
 WITH CHECK (EXISTS(SELECT 1 FROM public.conversations c WHERE c.id=conversation_id AND auth.uid() IN(c.buyer_id,c.seller_id)) OR public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_message_sender ON public.messages;
CREATE POLICY vendly_message_sender ON public.messages AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(sender_id=auth.uid() AND length(COALESCE(content,''))<=10000);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_support_boundary ON public.support_tickets;
CREATE POLICY vendly_support_boundary ON public.support_tickets AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(user_id=auth.uid() OR public.vendly_is_admin()) WITH CHECK(user_id=auth.uid() OR public.vendly_is_admin());
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_support_session_boundary ON public.chat_sessions;
CREATE POLICY vendly_support_session_boundary ON public.chat_sessions AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(user_id=auth.uid() OR public.vendly_is_admin()) WITH CHECK(user_id=auth.uid() OR public.vendly_is_admin());
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_support_message_boundary ON public.chat_messages;
CREATE POLICY vendly_support_message_boundary ON public.chat_messages AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(EXISTS(SELECT 1 FROM public.chat_sessions c WHERE c.id=session_id AND (c.user_id=auth.uid() OR public.vendly_is_admin())))
 WITH CHECK(sender_id=auth.uid() AND EXISTS(SELECT 1 FROM public.chat_sessions c WHERE c.id=session_id AND (c.user_id=auth.uid() OR public.vendly_is_admin())));

CREATE OR REPLACE FUNCTION public.vendly_guard_conversation() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF current_user IN ('anon','authenticated') AND (NEW.buyer_id IS DISTINCT FROM OLD.buyer_id OR NEW.seller_id IS DISTINCT FROM OLD.seller_id OR NEW.product_id IS DISTINCT FROM OLD.product_id) THEN RAISE EXCEPTION 'Conversation participants are immutable' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS vendly_guard_conversation ON public.conversations;
CREATE TRIGGER vendly_guard_conversation BEFORE UPDATE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.vendly_guard_conversation();
CREATE OR REPLACE FUNCTION public.vendly_guard_message() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF current_user IN ('anon','authenticated') AND (NEW.sender_id IS DISTINCT FROM OLD.sender_id OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id OR (auth.uid() IS DISTINCT FROM OLD.sender_id AND NEW.content IS DISTINCT FROM OLD.content)) THEN RAISE EXCEPTION 'Message content authorization required' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS vendly_guard_message ON public.messages;
CREATE TRIGGER vendly_guard_message BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.vendly_guard_message();

-- Review grants, remaining existing policies, storage and provider webhooks in staging before deployment.

DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.users'::regclass AND conname='vendly_balance_valid') THEN
 ALTER TABLE public.users ADD CONSTRAINT vendly_balance_valid CHECK(balance>=0 AND balance::text NOT IN ('NaN','Infinity','-Infinity')) NOT VALID;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.products'::regclass AND conname='vendly_listing_valid') THEN
 ALTER TABLE public.products ADD CONSTRAINT vendly_listing_valid CHECK(price>=0 AND price::text NOT IN ('NaN','Infinity','-Infinity') AND stock>=0 AND length(trim(name)) BETWEEN 1 AND 200 AND COALESCE(reserve_fee,0)>=0) NOT VALID;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.vendly_provision_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.users(id,email,username,balance,role,created_at,updated_at)
 VALUES(NEW.id,NEW.email,left(COALESCE(NULLIF(NEW.raw_user_meta_data->>'username',''),split_part(NEW.email,'@',1),'User'),80),0,'user',now(),now()) ON CONFLICT(id) DO NOTHING;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS vendly_provision_profile ON auth.users;
CREATE TRIGGER vendly_provision_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.vendly_provision_profile();

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_favorite_boundary ON public.favorites;
CREATE POLICY vendly_favorite_boundary ON public.favorites AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(user_id=auth.uid() OR public.vendly_is_admin()) WITH CHECK(user_id=auth.uid());
-- Stops duplicate favorites even across tabs. Existing duplicates must be reviewed before applying.
CREATE UNIQUE INDEX IF NOT EXISTS vendly_favorite_once ON public.favorites(user_id,product_id);
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_review_purchase ON public.reviews;
CREATE POLICY vendly_review_purchase ON public.reviews AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(
 buyer_id=auth.uid() AND seller_id<>auth.uid() AND rating BETWEEN 1 AND 5 AND length(COALESCE(comment,''))<=2000 AND EXISTS(
 SELECT 1 FROM public.orders o WHERE o.buyer_id=auth.uid() AND (reviews.product_id IS NULL OR o.product_id=reviews.product_id) AND o.seller_id=reviews.seller_id AND o.status::text='completed' AND o.escrow_released
 ));
CREATE UNIQUE INDEX IF NOT EXISTS vendly_review_once ON public.reviews(buyer_id,seller_id);

DROP POLICY IF EXISTS vendly_order_delete ON public.orders;
CREATE POLICY vendly_order_delete ON public.orders AS RESTRICTIVE FOR DELETE TO authenticated USING(public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_ledger_delete ON public.user_transactions;
CREATE POLICY vendly_ledger_delete ON public.user_transactions AS RESTRICTIVE FOR DELETE TO authenticated USING(public.vendly_is_admin());

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_account_update ON public.users;
CREATE POLICY vendly_account_update ON public.users AS RESTRICTIVE FOR UPDATE TO authenticated USING(id=auth.uid() OR public.vendly_is_admin()) WITH CHECK(id=auth.uid() OR public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_account_delete ON public.users;
CREATE POLICY vendly_account_delete ON public.users AS RESTRICTIVE FOR DELETE TO anon,authenticated USING(public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_account_insert ON public.users;
CREATE POLICY vendly_account_insert ON public.users AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(id=auth.uid() AND balance=0 AND role='user');

-- This view is intentionally owner-executed, with an explicit authenticated row predicate.
-- No browser-supplied user_id or role is used to decide access.
CREATE OR REPLACE VIEW public.my_account WITH (security_barrier=true) AS
 SELECT u.* FROM public.users u WHERE u.id=auth.uid() OR public.vendly_is_admin();
REVOKE ALL ON public.my_account FROM PUBLIC,anon;
GRANT SELECT ON public.my_account TO authenticated;

DROP POLICY IF EXISTS vendly_public_profile_read ON public.users;
CREATE POLICY vendly_public_profile_read ON public.users FOR SELECT TO anon,authenticated USING(true);
COMMIT;
