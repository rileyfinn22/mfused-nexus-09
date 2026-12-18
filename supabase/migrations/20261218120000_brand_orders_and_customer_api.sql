-- Brand-first orders + a read-only customer API (first user: Nutrastrips).
--
-- 1. orders.brand_id: every order belongs to one brand. Only companies whose
--    portal_features has brand_first_orders = true are held to it; everyone else
--    behaves exactly as before.
-- 2. company_api_keys: hashed keys, one company each, created/revoked by staff only.
-- 3. api_* functions: the only data the customer-api edge function can return.
--    Customer art + VibePKG proofs, and the customer production sheet columns minus
--    invoices. Never costs, vendors, vendor PO numbers, or internal notes.
--    Executable by service_role only.

-- ---------------------------------------------------------------------------
-- 1. Brand on orders
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists brand_id uuid references public.product_brands(id) on delete set null;
create index if not exists orders_brand_id_idx on public.orders(brand_id);

create or replace function public.company_brand_first_orders(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce((select (portal_features->>'brand_first_orders')::boolean
                   from public.companies where id = p_company_id), false);
$$;

-- An order's brand must belong to the order's company. Moving an order to another
-- company drops a brand that no longer fits instead of blocking the move.
create or replace function public.orders_check_brand()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if tg_op = 'UPDATE'
     and new.company_id is distinct from old.company_id
     and new.brand_id is not distinct from old.brand_id then
    new.brand_id := null;
  end if;
  if new.brand_id is not null and not exists (
    select 1 from public.product_brands b
    where b.id = new.brand_id and b.company_id = new.company_id
  ) then
    raise exception 'That brand does not belong to this company';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_check_brand on public.orders;
create trigger trg_orders_check_brand
  before insert or update of brand_id, company_id on public.orders
  for each row execute function public.orders_check_brand();

-- For brand-first companies: a branded product can only go on an order of the same
-- brand. An order with no brand yet takes the brand of its first branded product
-- (covers the customer submit RPC, drafts and any other insert path). Orders that
-- already mix brands from before this rule are left alone.
create or replace function public.order_items_enforce_brand()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_product_brand uuid;
  v_order_brand uuid;
  v_company uuid;
begin
  if new.product_id is null or new.order_id is null then
    return new;
  end if;

  select brand_id into v_product_brand from public.products where id = new.product_id;
  if v_product_brand is null then
    return new;
  end if;

  select brand_id, company_id into v_order_brand, v_company
  from public.orders where id = new.order_id
  for update;

  if not public.company_brand_first_orders(v_company) then
    return new;
  end if;

  if v_order_brand is null then
    if not exists (
      select 1
      from public.order_items oi
      join public.products p on p.id = oi.product_id
      where oi.order_id = new.order_id
        and oi.id is distinct from new.id
        and p.brand_id is not null
        and p.brand_id <> v_product_brand
    ) then
      update public.orders set brand_id = v_product_brand where id = new.order_id;
    end if;
    return new;
  end if;

  if v_order_brand <> v_product_brand then
    raise exception 'This order is for %, but % is a % product. Start a separate order for that brand.',
      (select name from public.product_brands where id = v_order_brand),
      coalesce((select name from public.products where id = new.product_id), 'this item'),
      (select name from public.product_brands where id = v_product_brand);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_order_items_enforce_brand on public.order_items;
create trigger trg_order_items_enforce_brand
  before insert on public.order_items
  for each row execute function public.order_items_enforce_brand();

drop trigger if exists trg_order_items_enforce_brand_upd on public.order_items;
create trigger trg_order_items_enforce_brand_upd
  before update of product_id on public.order_items
  for each row
  when (old.product_id is distinct from new.product_id)
  execute function public.order_items_enforce_brand();

-- Turn it on for Nutrastrips.
update public.companies
set portal_features = coalesce(portal_features, '{}'::jsonb) || '{"brand_first_orders": true}'::jsonb
where id = '21d368c7-dda4-49ee-be87-3d0e553e2ca4';

-- Backfill: brand-first companies' existing orders whose branded products are all
-- one brand. Mixed orders stay null (and so stay out of every brand's API feed).
-- updated_at is left as it was: this is a classification, not an edit.
alter table public.orders disable trigger update_orders_updated_at;
update public.orders o
set brand_id = x.brand_id
from (
  select oi.order_id, (array_agg(distinct p.brand_id))[1] as brand_id
  from public.order_items oi
  join public.products p on p.id = oi.product_id
  where p.brand_id is not null
  group by oi.order_id
  having count(distinct p.brand_id) = 1
) x
where x.order_id = o.id
  and o.brand_id is null
  and public.company_brand_first_orders(o.company_id);
alter table public.orders enable trigger update_orders_updated_at;

-- ---------------------------------------------------------------------------
-- 2. API keys
-- ---------------------------------------------------------------------------

create table if not exists public.company_api_keys (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  label text not null,
  key_prefix text not null,
  key_hash text not null unique,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists company_api_keys_company_idx on public.company_api_keys(company_id);

alter table public.company_api_keys enable row level security;
drop policy if exists "Staff read API keys" on public.company_api_keys;
create policy "Staff read API keys" on public.company_api_keys
  for select to authenticated
  using (public.has_role(auth.uid(), 'vibe_admin'));
-- No insert/update/delete policies: keys change only through the RPCs below.

-- Returns the full key exactly once; only its SHA-256 is stored.
create or replace function public.create_company_api_key(p_company_id uuid, p_label text)
returns text
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_key text;
begin
  if not public.has_role(auth.uid(), 'vibe_admin') then
    raise exception 'staff only';
  end if;
  if nullif(btrim(p_label), '') is null then
    raise exception 'Give the key a label';
  end if;
  if not exists (select 1 from public.companies where id = p_company_id) then
    raise exception 'Unknown company';
  end if;
  v_key := 'vpk_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.company_api_keys (company_id, label, key_prefix, key_hash)
  values (p_company_id, btrim(p_label), left(v_key, 12),
          encode(extensions.digest(v_key, 'sha256'), 'hex'));
  return v_key;
end;
$$;

create or replace function public.revoke_company_api_key(p_key_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.has_role(auth.uid(), 'vibe_admin') then
    raise exception 'staff only';
  end if;
  update public.company_api_keys set revoked_at = now()
  where id = p_key_id and revoked_at is null;
end;
$$;

revoke all on function public.create_company_api_key(uuid, text) from public, anon;
revoke all on function public.revoke_company_api_key(uuid) from public, anon;
grant execute on function public.create_company_api_key(uuid, text) to authenticated;
grant execute on function public.revoke_company_api_key(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. What the API can return (service_role only)
-- ---------------------------------------------------------------------------

create or replace function public.api_company_brands(p_company_id uuid)
returns table (id uuid, name text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select b.id, b.name
  from public.product_brands b
  where b.company_id = p_company_id
  order by b.sort_order, b.name;
$$;

-- Customer art + VibePKG proofs whose SKU belongs to a product of that brand.
-- Files whose SKU matches no branded product are never returned.
create or replace function public.api_company_artwork(p_company_id uuid, p_brand_id uuid)
returns table (
  id uuid, brand_id uuid, brand text, sku text, product_name text, kind text,
  filename text, file_url text, preview_url text, approved boolean,
  approved_at timestamptz, uploaded_at timestamptz
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select a.id, pr.brand_id, b.name, a.sku, pr.name,
         case a.artwork_type when 'customer' then 'customer_art' else 'vibe_proof' end,
         a.filename, a.artwork_url, a.preview_url, coalesce(a.is_approved, false),
         a.approved_at, a.created_at
  from public.artwork_files a
  cross join lateral (
    select p.name, p.brand_id
    from public.products p
    where p.company_id = a.company_id and p.item_id = a.sku and p.brand_id is not null
    order by p.created_at
    limit 1
  ) pr
  join public.product_brands b on b.id = pr.brand_id
  where a.company_id = p_company_id
    and a.artwork_type in ('customer', 'vibe_proof')
    and (p_brand_id is null or pr.brand_id = p_brand_id)
  order by b.name, a.sku, a.created_at desc;
$$;

-- The customer production sheet (same rows and visibility rule as
-- customer_production_sheet) minus invoice numbers/links, limited to orders of that brand.
create or replace function public.api_company_production(p_company_id uuid, p_brand_id uuid)
returns table (
  id uuid, brand_id uuid, brand text, po_number text, description text,
  complete_date text, delivery_date text, status_notes text,
  tracking_carrier text, tracking_number text, tracking_url text,
  ship_to_name text, ship_to_street text, ship_to_city text, ship_to_state text, ship_to_zip text,
  completed_at timestamptz
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    p.id, o.brand_id, b.name,
    coalesce(
      nullif(btrim(o.po_number), ''),
      (select max(i.customer_po_number) from public.invoices i
       where i.order_id = o.id and i.deleted_at is null
         and nullif(btrim(i.customer_po_number), '') is not null)
    ),
    coalesce(nullif(btrim(p.sheet_description), ''), nullif(btrim(p.description), ''), o.description),
    p.completion_date, p.delivery_date, p.notes,
    p.tracking_carrier, p.tracking_number, p.tracking_url,
    p.ship_to_name, p.ship_to_street, p.ship_to_city, p.ship_to_state, p.ship_to_zip,
    p.sheet_completed_at
  from public.vendor_pos p
  join public.orders o on o.id = p.order_id
  join public.product_brands b on b.id = o.brand_id
  where public.vendor_po_visible_to_customer(p.show_on_customer_sheet, p.po_type)
    and o.company_id = p_company_id
    and o.deleted_at is null
    and (p_brand_id is null or o.brand_id = p_brand_id)
  order by p.sheet_completed_at nulls first, p.order_date desc;
$$;

revoke all on function public.api_company_brands(uuid) from public, anon, authenticated;
revoke all on function public.api_company_artwork(uuid, uuid) from public, anon, authenticated;
revoke all on function public.api_company_production(uuid, uuid) from public, anon, authenticated;
grant execute on function public.api_company_brands(uuid) to service_role;
grant execute on function public.api_company_artwork(uuid, uuid) to service_role;
grant execute on function public.api_company_production(uuid, uuid) to service_role;
