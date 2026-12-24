-- Customer reviews shown on the homepage, and the "units sold till date" dial.
-- Both are entered by hand in the admin panel.

create table if not exists public.site_reviews (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 1 and 60),
  place        text not null default '' check (char_length(place) <= 60),
  rating       smallint not null check (rating between 1 and 5),
  body         text not null check (char_length(body) between 1 and 600),
  source       text not null default '' check (char_length(source) <= 40),
  review_date  date,
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.site_reviews enable row level security;
drop policy if exists "public reads shown reviews" on public.site_reviews;
create policy "public reads shown reviews" on public.site_reviews for select using (is_active);
revoke all on public.site_reviews from anon, authenticated;
grant select on public.site_reviews to anon, authenticated;
grant all on public.site_reviews to service_role;

create table if not exists public.site_counters (
  key         text primary key check (key ~ '^[a-z0-9-]{1,40}$'),
  value       bigint not null default 0 check (value >= 0),
  label       text not null default '' check (char_length(label) <= 60),
  note        text not null default '' check (char_length(note) <= 120),
  is_active   boolean not null default false,
  updated_at  timestamptz not null default now()
);
alter table public.site_counters enable row level security;
drop policy if exists "public reads shown counters" on public.site_counters;
create policy "public reads shown counters" on public.site_counters for select using (is_active);
revoke all on public.site_counters from anon, authenticated;
grant select on public.site_counters to anon, authenticated;
grant all on public.site_counters to service_role;

insert into public.site_counters (key, value, label, note, is_active)
values ('units-sold', 0, 'Units sold till date', '', false)
on conflict (key) do nothing;
