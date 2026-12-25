-- Musafir Kiosk — Pilot Seed Data (Development Only)

insert into public.roles (code, description) values
  ('ADMIN', 'Full system administration'),
  ('MANAGER', 'Products, inventory, events, reports & approved credit management'),
  ('CASHIER', 'POS checkout, order history & member lookup')
on conflict (code) do nothing;

insert into public.product_units (code, label, base_grams, is_weight_based) values
  ('PIECE', 'Piece', null, false),
  ('GRAM', 'Gram (g)', 1, true),
  ('G50', '50 g', 50, true),
  ('G100', '100 g', 100, true),
  ('G250', '250 g', 250, true),
  ('G500', '500 g', 500, true),
  ('KG', 'Kilogram (kg)', 1000, true)
on conflict (code) do nothing;

insert into public.categories (name, sort_order) values
  ('Hot Food', 1),
  ('Snacks', 2),
  ('Drinks', 3),
  ('Retail', 4)
on conflict (name) do nothing;

-- Example weight-based product: Chola Bhuna €1.00 per 50 g
insert into public.products (
  category_id, unit_id, sku, name, description,
  purchase_cost_cents, selling_price_cents, pricing_step_qty, stock_qty
)
select
  c.id, u.id, 'MK-CHOLA-50G', 'Chola Bhuna',
  'Spiced chickpea dish sold by weight (€1.00 per 50 g).',
  45, 100, 50, 5000
from public.categories c, public.product_units u
where c.name = 'Snacks' and u.code = 'G50'
on conflict (sku) do nothing;

-- Sample active pilot event
insert into public.events (name, location, starts_at, status, notes)
values ('Hamburg Community Pilot', 'Altona Community Hall, Hamburg', now(), 'ACTIVE', 'Initial pilot popup event')
on conflict do nothing;
