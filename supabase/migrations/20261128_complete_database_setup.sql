-- Vendly: complete the database setup (applied 2026-11-28)
-- Finishes what 20261029_marketplace_safety.sql left unapplied and adds the pieces the
-- frontend needs but the database did not have. Safe to re-run (idempotent).
-- Full explanation: DATABASE.md

BEGIN;

-- 0. Column the review rules need (was skipped when 20261029 was applied).
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id) ON DELETE SET NULL;

-- 1. Hide private user columns (email, balance, preferences) from other users.
--    Before this, any visitor could read every user's email and balance.
--    Your own private data is read through the my_account view (section 3).
REVOKE SELECT ON public.users FROM PUBLIC, anon, authenticated;
REVOKE SELECT (balance, email, language, notification_preferences, theme, updated_at)
  ON public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, username, avatar_url, bio, what_i_sell, created_at, role)
  ON public.users TO anon, authenticated;

-- 2. Remaining parts of 20261029_marketplace_safety.sql
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.users'::regclass AND conname='vendly_balance_valid') THEN
  ALTER TABLE public.users ADD CONSTRAINT vendly_balance_valid
    CHECK(balance>=0 AND balance::text NOT IN ('NaN','Infinity','-Infinity')) NOT VALID;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.products'::regclass AND conname='vendly_listing_valid') THEN
  ALTER TABLE public.products ADD CONSTRAINT vendly_listing_valid
    CHECK(price>=0 AND price::text NOT IN ('NaN','Infinity','-Infinity') AND stock>=0
          AND length(trim(name)) BETWEEN 1 AND 200 AND COALESCE(reserve_fee,0)>=0) NOT VALID;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.vendly_provision_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.users(id,email,username,balance,role,created_at,updated_at)
 VALUES(NEW.id,NEW.email,left(COALESCE(NULLIF(NEW.raw_user_meta_data->>'username',''),split_part(NEW.email,'@',1),'User'),80),0,'user',now(),now())
 ON CONFLICT(id) DO NOTHING;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS vendly_provision_profile ON auth.users;
CREATE TRIGGER vendly_provision_profile AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.vendly_provision_profile();

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_favorite_boundary ON public.favorites;
CREATE POLICY vendly_favorite_boundary ON public.favorites AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(user_id=auth.uid() OR public.vendly_is_admin()) WITH CHECK(user_id=auth.uid());
CREATE UNIQUE INDEX IF NOT EXISTS vendly_favorite_once ON public.favorites(user_id,product_id);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_review_purchase ON public.reviews;
CREATE POLICY vendly_review_purchase ON public.reviews AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(
 buyer_id=auth.uid() AND seller_id<>auth.uid() AND rating BETWEEN 1 AND 5 AND length(COALESCE(comment,''))<=2000 AND EXISTS(
  SELECT 1 FROM public.orders o WHERE o.buyer_id=auth.uid()
   AND (reviews.product_id IS NULL OR o.product_id=reviews.product_id)
   AND o.seller_id=reviews.seller_id AND o.status::text='completed' AND o.escrow_released));
CREATE UNIQUE INDEX IF NOT EXISTS vendly_review_once ON public.reviews(buyer_id,seller_id);

DROP POLICY IF EXISTS vendly_order_delete ON public.orders;
CREATE POLICY vendly_order_delete ON public.orders AS RESTRICTIVE FOR DELETE TO authenticated USING(public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_ledger_delete ON public.user_transactions;
CREATE POLICY vendly_ledger_delete ON public.user_transactions AS RESTRICTIVE FOR DELETE TO authenticated USING(public.vendly_is_admin());

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vendly_account_update ON public.users;
CREATE POLICY vendly_account_update ON public.users AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(id=auth.uid() OR public.vendly_is_admin()) WITH CHECK(id=auth.uid() OR public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_account_delete ON public.users;
CREATE POLICY vendly_account_delete ON public.users AS RESTRICTIVE FOR DELETE TO anon,authenticated USING(public.vendly_is_admin());
DROP POLICY IF EXISTS vendly_account_insert ON public.users;
CREATE POLICY vendly_account_insert ON public.users AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(id=auth.uid() AND balance=0 AND role='user');

-- 3. my_account: your own full row (admins see all rows). The site reads balance, email
--    and settings from here; this view was missing, which caused the 404s and the
--    "balance always €0.00" problem.
CREATE OR REPLACE VIEW public.my_account WITH (security_barrier=true) AS
 SELECT u.* FROM public.users u WHERE u.id=auth.uid() OR public.vendly_is_admin();
REVOKE ALL ON public.my_account FROM PUBLIC,anon;
GRANT SELECT ON public.my_account TO authenticated;

DROP POLICY IF EXISTS vendly_public_profile_read ON public.users;
CREATE POLICY vendly_public_profile_read ON public.users FOR SELECT TO anon,authenticated USING(true);

-- 4. Every login must have a profile row with the SAME id.
--    4a. Repair: a profile that has the login's email but a different id (old seed data;
--        user2@example.com was "Jane Doe" with id 7cdb2165...) is moved onto the login id.
--        Balance, username and everything that points at it (conversations, products,
--        transactions...) are kept.
DO $$
DECLARE pair record; fk record; tmp_email text;
BEGIN
 FOR pair IN
  SELECT a.id AS auth_id, u.id AS old_id, u.email
  FROM auth.users a JOIN public.users u ON lower(u.email)=lower(a.email) AND u.id<>a.id
  WHERE NOT EXISTS(SELECT 1 FROM public.users x WHERE x.id=a.id)
 LOOP
  tmp_email := pair.email || '.moving-' || pair.old_id;
  UPDATE public.users SET email=tmp_email WHERE id=pair.old_id;
  INSERT INTO public.users(id,email,username,role,balance,created_at,updated_at,avatar_url,bio,what_i_sell,language,theme,notification_preferences)
   SELECT pair.auth_id,pair.email,username,role,balance,created_at,now(),avatar_url,bio,what_i_sell,language,theme,notification_preferences
   FROM public.users WHERE id=pair.old_id;
  FOR fk IN
   SELECT c.conrelid::regclass AS tbl, a.attname AS col
   FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
   WHERE c.contype='f' AND c.confrelid='public.users'::regclass
  LOOP
   EXECUTE format('UPDATE %s SET %I=$1 WHERE %I=$2', fk.tbl, fk.col, fk.col) USING pair.auth_id, pair.old_id;
  END LOOP;
  UPDATE public.orders SET buyer_id=pair.auth_id WHERE buyer_id=pair.old_id;
  UPDATE public.orders SET seller_id=pair.auth_id WHERE seller_id=pair.old_id;
  DELETE FROM public.users WHERE id=pair.old_id;
 END LOOP;
END $$;

--    4b. Create a fresh profile for any login that still has none.
INSERT INTO public.users(id,email,username,balance,role,created_at,updated_at)
SELECT a.id, a.email,
       left(COALESCE(NULLIF(a.raw_user_meta_data->>'username',''),split_part(a.email,'@',1),'User'),80),
       0,'user',now(),now()
FROM auth.users a
WHERE NOT EXISTS(SELECT 1 FROM public.users u WHERE u.id=a.id)
ON CONFLICT(id) DO NOTHING;

-- 5. Foreign keys on orders. Without them the orders page cannot load buyer/seller/product
--    together, and orders could point at users or products that no longer exist.
--    NO ACTION: a user or product with orders cannot be deleted (protects escrow history).
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='orders_buyer_id_fkey') THEN
  ALTER TABLE public.orders ADD CONSTRAINT orders_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES public.users(id);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='orders_seller_id_fkey') THEN
  ALTER TABLE public.orders ADD CONSTRAINT orders_seller_id_fkey FOREIGN KEY (seller_id) REFERENCES public.users(id);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='orders_product_id_fkey') THEN
  ALTER TABLE public.orders ADD CONSTRAINT orders_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS orders_buyer_id_idx ON public.orders(buyer_id);
CREATE INDEX IF NOT EXISTS orders_seller_id_idx ON public.orders(seller_id);
CREATE INDEX IF NOT EXISTS orders_product_id_idx ON public.orders(product_id);

-- 6. Storage bucket for photos (listing images, avatars, chat attachments).
--    Paths look like products/<user id>/<random>.jpg. Anyone can view; you can only
--    upload or delete inside your own <user id> folder.
INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES('images','images',true,5242880,ARRAY['image/jpeg','image/png','image/webp','image/gif'])
ON CONFLICT(id) DO UPDATE SET public=true, file_size_limit=EXCLUDED.file_size_limit,
  allowed_mime_types=EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS vendly_images_upload_own ON storage.objects;
CREATE POLICY vendly_images_upload_own ON storage.objects FOR INSERT TO authenticated WITH CHECK(
 bucket_id='images'
 AND (storage.foldername(name))[1] IN ('products','avatars','chat')
 AND (storage.foldername(name))[2]=auth.uid()::text);
DROP POLICY IF EXISTS vendly_images_delete_own ON storage.objects;
CREATE POLICY vendly_images_delete_own ON storage.objects FOR DELETE TO authenticated USING(
 bucket_id='images' AND ((storage.foldername(name))[2]=auth.uid()::text OR public.vendly_is_admin()));

COMMIT;
