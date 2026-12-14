-- Proof of work: real project photos shown on the homepage ("Spaces our materials shaped").
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  title       text not null check (length(trim(title)) between 1 and 80),
  location    text not null default '' check (length(location) <= 80),
  description text not null default '' check (length(description) <= 300),
  image_url   text,
  image_path  text,
  sort_order  int  not null default 0,
  is_active   boolean not null default true
);

create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();

alter table public.projects enable row level security;
-- Visitors see only shown projects that have a photo; only the server (service role) can change them.
create policy "public reads shown projects" on public.projects for select using (is_active and image_url is not null);
revoke all on public.projects from anon, authenticated;
grant select on public.projects to anon, authenticated;
grant all on public.projects to service_role;
