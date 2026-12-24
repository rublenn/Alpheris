-- 1. Thickness per product option (e.g. "18 mm", "0.8 mm").
alter table public.variants add column thickness text check (thickness is null or length(thickness) <= 40);

-- 2. Services, editable in admin (were fixed in code).
create table public.services (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null check (length(trim(name)) between 1 and 80),
  summary     text not null default '' check (length(summary) <= 400),
  includes    text[] not null default '{}',
  image_url   text,
  image_path  text,
  swatch      jsonb,
  sort_order  int not null default 0,
  is_active   boolean not null default true
);
create trigger services_touch before update on public.services for each row execute function public.touch_updated_at();
alter table public.services enable row level security;
create policy "public reads active services" on public.services for select using (is_active);
revoke all on public.services from anon, authenticated;
grant select on public.services to anon, authenticated;
grant all on public.services to service_role;

-- 3. Downloadable catalogues (PDFs in the public "catalogues" bucket).
create table public.catalogues (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  title       text not null check (length(trim(title)) between 1 and 100),
  description text not null default '' check (length(description) <= 300),
  file_url    text,
  file_path   text,
  file_size   int,
  cover_url   text,
  cover_path  text,
  sort_order  int not null default 0,
  is_active   boolean not null default true
);
create trigger catalogues_touch before update on public.catalogues for each row execute function public.touch_updated_at();
alter table public.catalogues enable row level security;
create policy "public reads shown catalogues" on public.catalogues for select using (is_active and file_url is not null);
revoke all on public.catalogues from anon, authenticated;
grant select on public.catalogues to anon, authenticated;
grant all on public.catalogues to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalogues', 'catalogues', true, 52428800, array['application/pdf'])
on conflict (id) do nothing;

-- 4. Order of the homepage "Star products" (products.is_featured).
alter table public.products add column star_order int not null default 0;

-- 5. Photos for fixed spots on the site (e.g. the four "Why Space Craft" blocks: why-1 … why-4).
create table public.site_images (
  key         text primary key check (key ~ '^[a-z0-9-]{1,40}$'),
  image_url   text not null,
  image_path  text not null,
  updated_at  timestamptz not null default now()
);
alter table public.site_images enable row level security;
create policy "public reads site images" on public.site_images for select using (true);
revoke all on public.site_images from anon, authenticated;
grant select on public.site_images to anon, authenticated;
grant all on public.site_images to service_role;
