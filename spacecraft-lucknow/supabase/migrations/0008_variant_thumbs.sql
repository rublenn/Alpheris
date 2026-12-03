-- Small (400px) copy of each option photo, used in grids and cards so pages load fast.
alter table public.variants add column if not exists thumb_url text, add column if not exists thumb_path text;
