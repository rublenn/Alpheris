-- Property address on free 3D design requests. The PIN code is checked
-- against India Post when the request is sent; pin_verified records whether
-- that check succeeded (false when the India Post service was unreachable).
alter table public.design_requests
  add column if not exists address_line text,
  add column if not exists locality text,
  add column if not exists city text,
  add column if not exists state text,
  add column if not exists pincode text,
  add column if not exists pin_verified boolean;
