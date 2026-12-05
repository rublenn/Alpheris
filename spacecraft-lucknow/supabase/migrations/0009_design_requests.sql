-- Free 3D interior design requests from the homepage offer.
--   * Visitors cannot read or write this table directly: the website's server
--     inserts rows with the secret key, and only admins see them.
--   * Floor plans go to a PRIVATE bucket; admins open them with short-lived links.

create table if not exists public.design_requests (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  name             text not null check (char_length(name) between 2 and 80),
  phone            text not null check (phone ~ '^[6-9][0-9]{9}$'),
  carpet_area_sqft int check (carpet_area_sqft is null or carpet_area_sqft between 50 and 100000),
  property_type    text check (property_type is null or char_length(property_type) <= 40),
  notes            text not null default '' check (char_length(notes) <= 1000),
  floor_plan_path  text,
  floor_plan_name  text,
  status           text not null default 'new' check (status in ('new', 'contacted', 'design_sent', 'closed')),
  admin_notes      text not null default ''
);
create index if not exists design_requests_created_idx on public.design_requests (created_at desc);

alter table public.design_requests enable row level security;
revoke all on public.design_requests from anon, authenticated;
grant all on public.design_requests to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('floor-plans', 'floor-plans', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
