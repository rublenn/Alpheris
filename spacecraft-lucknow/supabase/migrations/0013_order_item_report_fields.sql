-- Sales reports: each order line keeps the product, category, subcategory and
-- brand it was sold under, so reports stay correct after a product is renamed,
-- moved or deleted. Filled automatically when an order line is saved.

alter table public.order_items
  add column if not exists product_id uuid,
  add column if not exists category_name text,
  add column if not exists subcategory_name text,
  add column if not exists brand_name text;

create or replace function public.order_item_report_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.variant_id is not null and new.category_name is null then
    select p.id, c.name, s.name, b.name
      into new.product_id, new.category_name, new.subcategory_name, new.brand_name
    from variants v
    join products p on p.id = v.product_id
    join categories c on c.id = p.category_id
    left join subcategories s on s.id = p.subcategory_id
    left join brands b on b.id = p.brand_id
    where v.id = new.variant_id;
  end if;
  return new;
end;
$$;

revoke all on function public.order_item_report_fields() from public, anon, authenticated;

drop trigger if exists order_items_report_fields on public.order_items;
create trigger order_items_report_fields
  before insert on public.order_items
  for each row execute function public.order_item_report_fields();

-- Existing order lines.
update public.order_items oi
set product_id = p.id, category_name = c.name, subcategory_name = s.name, brand_name = b.name
from variants v
join products p on p.id = v.product_id
join categories c on c.id = p.category_id
left join subcategories s on s.id = p.subcategory_id
left join brands b on b.id = p.brand_id
where v.id = oi.variant_id and oi.category_name is null;

create index if not exists orders_status_created_idx on public.orders (status, created_at);
