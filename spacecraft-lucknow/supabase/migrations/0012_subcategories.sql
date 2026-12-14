-- Subcategories: an optional second level inside a category (e.g. Hardware → Padlocks, Hinges).
create table public.subcategories (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 80),
  slug        text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order  int  not null default 0,
  unique (category_id, slug)
);
create index subcategories_category_idx on public.subcategories (category_id, sort_order);

alter table public.products add column subcategory_id uuid references public.subcategories(id) on delete set null;
create index products_subcategory_idx on public.products (subcategory_id);

alter table public.subcategories enable row level security;
create policy "public reads subcategories" on public.subcategories for select using (true);
revoke all on public.subcategories from anon, authenticated;
grant select on public.subcategories to anon, authenticated;
grant all on public.subcategories to service_role;
