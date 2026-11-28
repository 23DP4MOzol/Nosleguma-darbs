# Vendly – Database (Supabase) documentation

Supabase project: **Nosleguma_darbs** (ref `nhzukmkmfyyekyhhfyru`, region eu-west-1, Postgres 17).
This is the only project on the account and the one vendly.cc connects to.

Last full check and update: **2026-11-28**.

---

## 1. How the website talks to the database

| What the site needs | Where it comes from |
|---|---|
| Public profile of any user (name, avatar, bio, role) | table `users`, only the public columns `id, username, avatar_url, bio, what_i_sell, created_at, role` |
| **Your own** private data (balance, email, theme, language, notification settings) | view `my_account`: returns only your own row (admins see every row) |
| Money and order actions (checkout, pay, confirm, cancel, status, renew, unreserve, admin balance change) | one function: `vendly_marketplace_action(action, payload, request_id)`. Signed-in users only; it checks every rule on the server |
| Listings, chats, favourites, reviews, support | normal tables, protected by Row Level Security (RLS) |
| Photos (listing images, avatars, chat attachments) | storage bucket `images` |
| Top-up / withdraw / delete account | Supabase **Edge Functions** `create-topup-session` and `request-withdrawal` are deployed in **test mode** (section 3.7). `delete-account` is not deployed yet |

## 2. Tables (row counts on 2026-11-28)

| Table | Rows | Purpose |
|---|---|---|
| users | 4 | Profiles: one row per login, same `id` as the login |
| products | 2 | Listings |
| orders | 0 | Escrow orders (buyer, seller, product) |
| order_items, order_status_history | 0 | Order details and status log |
| user_transactions | 13 | Wallet ledger (deposits, purchases, sales, fees) |
| conversations, messages | 2 / 8 | Buyer–seller chat |
| chat_sessions, chat_messages, support_tickets | 0 | Support chat and tickets |
| favorites, product_views, reviews | 1 / 4 / 2 | Likes, view counts, seller reviews |
| parcel_lockers, shipping_rates | 72 / 17 | Delivery data |
| platform_settings | 1 | Settings the admin edits in the admin panel |
| audit_logs | 116 | Admin and security log |
| vendly_requests | 0 | Stops the same money action from running twice (internal; no browser access on purpose) |

## 3. Changes made on 2026-11-28

Migration files (in `supabase/migrations/`):
- `20261128_complete_database_setup.sql`
- `20261128b_lock_legacy_functions.sql`

Both are already applied to the live database. They are safe to run again.

### 3.1 Finished the earlier migration `20261029_marketplace_safety.sql`
Only about half of it had been applied before. Missing parts that were added:
- **`my_account` view.** It did not exist. Every page asked for it and got a 404, so the balance always showed **€0.00** and the admin Users/Products tables stayed on "Loading...". Fixed: balances now show correctly (checked live).
- Column `reviews.product_id`.
- Rules (policies):
  - `vendly_account_update/delete/insert`: you can only change your own profile; only admins can delete users; a new profile always starts with balance 0 and role "user".
  - `vendly_favorite_boundary`: only your own favourites.
  - `vendly_review_purchase`: you can only review a seller after a completed order with them.
  - `vendly_order_delete`, `vendly_ledger_delete`: only admins can delete orders or transactions.
  - `vendly_public_profile_read`: anyone can see public profiles.
- One favourite per product per user, and one review per buyer–seller pair (unique indexes).
- Checks: balance can't go negative; price and stock can't be negative; listing name 1–200 characters.
- Trigger `vendly_provision_profile`: every new signup gets a profile row automatically. The older trigger `on_auth_user_created` is still there. Both use "insert if missing", so they never create duplicates.

### 3.2 Privacy fix: emails and balances were public
Before this, anyone (even logged out) could read **every user's email and balance** through the API. Now only the public columns of `users` can be read. Your own private data comes from `my_account`.
Code updated to match: `src/theme.js`, `src/supabase.js` (profile update), `src/pages/admin.js`, `src/pages/settings.js` (email lookups now use `my_account`).

### 3.3 user2@example.com account repaired
The login for user2 (id `9519e019…`) had **no profile row**. An old seed profile "Jane Doe" with the same email had a different id (`7cdb2165…`). That profile was moved onto the real login id, keeping its username, its **€100.00** balance and its conversation. Every login now has a matching profile.

### 3.4 Orders table links (foreign keys)
`orders.buyer_id`, `orders.seller_id` and `orders.product_id` had no foreign keys, so the "My orders" page could not load the buyer, seller and product names (error 400). Added the three foreign keys plus indexes.
Effect: a user or product that has orders **cannot be deleted**. This protects escrow history; mark products as inactive instead.
`src/pages/orders.js` was also changed to load these separately, so the page works either way.

### 3.5 Storage bucket for photos
The bucket `images` did not exist, so uploading listing photos, avatars or chat images failed. Created it:
- public read;
- maximum 5 MB;
- jpg/png/webp/gif only;
- paths look like `products/<user id>/<file>`;
- you can only upload or delete inside your own folder; admins can delete anything.

### 3.6 Locked old money functions (security)
These older functions were callable by **anyone, even logged out**, straight from the internet:
- `refund_order` (refund any paid order);
- `process_order_payment` (pay with someone else's balance);
- `rpc_topup(_safe)`, `rpc_withdraw(_safe)`, `rpc_charge_admin_fee(_safe)`;
- `release_escrow`, `create_order_from_product`, `rpc_send_message(_safe)`;
- some trigger functions.

The website does not use any of them; it uses `vendly_marketplace_action`. They were **not deleted**, but can no longer be called from the browser.
All functions also got a fixed `search_path`, as the Supabase security advisor recommended.

### 3.7 Listing fees and the test wallet (migration `20261128c_listing_fees_and_test_wallet.sql`)

**Listing fees now cost real balance.**
- Price: **€0.50 per month** of publication (1 month €0.50, 2 months €1.00, 3 months €1.50). The number of months is worked out from the listing's `valid_until`.
- Trigger `vendly_charge_listing_fee` (BEFORE INSERT on `products`) takes the fee from the seller when a signed-in user publishes. If the balance is too low, publishing is refused with `INSUFFICIENT_BALANCE_LISTING_FEE` and nothing is created.
- Renewing a listing (`vendly_marketplace_action('renew', …)`) charges the same way.
- The money goes to the account in `platform_settings.fee_recipient_id`, currently **admin@example.com**. Both sides get a row in `user_transactions` (type `fee`): the seller sees "Listing fee (…)", the admin sees "Fee received from …".
- To send fees to your real admin account later:
  ```sql
  UPDATE public.platform_settings
  SET fee_recipient_id = (SELECT id FROM public.users WHERE email = 'your-real-admin@email');
  ```
- Function `vendly_collect_fee(payer, fee, description, reference)` does the actual transfer (locks both rows, so balances can't go wrong if two things happen at once).

**Add funds / Withdraw: test mode.**
- Edge Functions `create-topup-session` and `request-withdrawal` (code in `supabase/functions/`, shared logic in `_shared/wallet.ts`) check the user's login, validate the amount (more than €0, at most **€5000**, 2 decimals), and call the database function `vendly_wallet_test`.
- `vendly_wallet_test` can only be called by the Edge Functions (service role), not from the browser. It is idempotent: the same `request_id` never adds money twice.
- Top-up adds the money straight away (no real payment) and sends the user back to `balance.html?topup=success&amount=X`.
- **Before going live:** replace the top-up part with a real payment provider (e.g. Stripe Checkout + webhook) and remove `vendly_wallet_test`.
- Allowed website origins (CORS): `vendly.cc`, `www.vendly.cc`, `localhost:5173`, `localhost:4173`. Add new domains in `_shared/wallet.ts`.

**Tested live on 2026-11-28:** top-up €5 (user1), 2-month listing (user1 −€1.00, admin +€1.00), €0 account blocked from publishing, escrow purchase (buyer paid → money held → both confirmed meetup → seller paid). The test listings and order were deleted afterwards.

## 4. Still to do (cannot be done from the database)

1. **`delete-account` Edge Function is missing**, so "Delete account" in settings does not work yet. **Top-up is test mode only** (see 3.7): connect a real payment provider before real users pay.
   An admin can also change a balance in the admin panel ("Manual Admin Actions").
2. **Leaked password protection** is off. Turn it on in Supabase Dashboard → Authentication → Settings (checks passwords against known leaks).
3. **Change the test passwords.** admin/user1/user2 all use `password123`.
4. **Redeploy the website** so the code fixes from 2026-11-28 go live (listing fee import and labels, checkout, orders page, wallet messages, transaction history labels, theme/profile changes, filter pop-up). Until then the live orders page shows an error, because the old code asks for a `products.images` column that does not exist.

## 5. Security advisor notes that are expected

| Advisor message | Why it is fine |
|---|---|
| `my_account` is a SECURITY DEFINER view | Intentional. It filters to your own row (`id = auth.uid()`), or all rows for admins. Logged-out visitors can't use it. |
| `vendly_is_admin()` callable by anon/authenticated | Needed by the RLS rules. It only answers "am I an admin?" for the caller. |
| `vendly_marketplace_action` callable by authenticated | The single entry point for money actions; it checks everything inside. |
| `vendly_requests` has RLS but no policies | Intentional: only the server function uses it. |

## 6. Accounts (test data)

| Email | Role | Balance (2026-11-28) |
|---|---|---|
| admin@example.com | admin (receives listing fees) | €27.00 |
| user1@example.com (John Doe) | user | €23.00 |
| user2@example.com (Jane Doe) | user | €100.00 |
| ozola.inga@gmail.com (seaway) | user | €0.00 |
