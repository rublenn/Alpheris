-- Daily count of paid Google Places requests, so the site never goes past
-- Google's free monthly allowance (see src/lib/google-reviews.ts).
create table if not exists public.google_api_calls (
  day date primary key,
  calls integer not null default 0
);
alter table public.google_api_calls enable row level security;
revoke all on public.google_api_calls from anon, authenticated;

-- Adds one call for today (India time) and returns today's total.
create or replace function public.google_call_tick() returns integer
language sql security definer set search_path = public as $$
  insert into public.google_api_calls (day, calls)
  values ((now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (day) do update set calls = google_api_calls.calls + 1
  returning calls;
$$;
revoke all on function public.google_call_tick() from public, anon, authenticated;
grant execute on function public.google_call_tick() to service_role;
