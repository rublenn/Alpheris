-- Customers can write a review on the website. It is saved by the server
-- (never directly from the browser), with simple spam limits.

alter table public.site_reviews
  add column if not exists from_customer boolean not null default false,
  add column if not exists ip_hash text;

-- The public may read only the display columns (not ip_hash).
revoke select on public.site_reviews from anon, authenticated;
grant select (id, name, place, rating, body, source, review_date, sort_order, is_active, created_at)
  on public.site_reviews to anon, authenticated;

create index if not exists site_reviews_ip_recent_idx on public.site_reviews (ip_hash, created_at);

-- Small on/off settings for the admin panel.
create table if not exists public.site_settings (
  key         text primary key check (key ~ '^[a-z0-9-]{1,40}$'),
  value       text not null default '',
  updated_at  timestamptz not null default now()
);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant all on public.site_settings to service_role;

insert into public.site_settings (key, value) values ('reviews-auto-publish', 'on')
on conflict (key) do nothing;
