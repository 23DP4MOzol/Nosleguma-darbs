-- Home page counters in one round trip (aggregate numbers only, no personal data).
create or replace function public.vendly_public_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'products', (select count(*) from products where valid_until is null or valid_until > now()),
    'sellers',  (select count(distinct seller_id) from products where valid_until is null or valid_until > now()),
    'users',    (select count(*) from users)
  );
$$;
revoke all on function public.vendly_public_stats() from public;
grant execute on function public.vendly_public_stats() to anon, authenticated;

-- The home page now loads listings in pages of 12; these keep each page query fast.
create index if not exists products_created_at_idx on public.products (created_at desc);
create index if not exists products_category_created_idx on public.products (category, created_at desc);
create index if not exists products_price_idx on public.products (price);
