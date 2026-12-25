-- Musafir Kiosk — Migration 0001: Core Relational Schema (19 tables)
-- Rule: ALL monetary amounts are stored as INTEGER CENTS (e.g., 100 = €1.00).

create extension if not exists "pgcrypto";

-- 1. roles
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('ADMIN', 'MANAGER', 'CASHIER')),
  description text not null default '',
  created_at timestamptz not null default now()
);

-- 2. profiles (linked 1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id),
  full_name text not null,
  email text not null unique,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  status text not null default 'ACTIVE' check (status in ('DRAFT', 'ACTIVE', 'CLOSED')),
  notes text default '',
  closing_cash_cents integer check (closing_cash_cents is null or closing_cash_cents >= 0),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 4. event_users (cashier/manager assignments per event)
create table if not exists public.event_users (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  unique (event_id, profile_id)
);

-- 5. categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. product_units (piece, gram, 50g, 100g, 250g, 500g, kg, custom)
create table if not exists public.product_units (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  base_grams integer, -- null for piece-based items
  is_weight_based boolean not null default false
);

-- 7. products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id),
  unit_id uuid not null references public.product_units(id),
  sku text not null unique,
  name text not null,
  description text default '',
  image_url text,
  purchase_cost_cents integer not null default 0 check (purchase_cost_cents >= 0),
  selling_price_cents integer not null check (selling_price_cents >= 0),
  pricing_step_qty integer not null default 1 check (pricing_step_qty > 0), -- e.g. 50 for €1 per 50g
  tax_rate_bps integer not null default 0 check (tax_rate_bps >= 0 and tax_rate_bps <= 10000), -- basis points (700 = 7%)
  stock_qty integer not null default 0,
  low_stock_threshold integer not null default 5,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. inventory_movements
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  event_id uuid references public.events(id),
  delta_qty integer not null,
  reason text not null check (reason in ('RESTOCK', 'SALE', 'REFUND', 'ADJUSTMENT', 'WASTE')),
  reference_order_id uuid,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 9. members (Musafir Club)
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  member_code text not null unique, -- e.g., MC-0001
  full_name text not null,
  phone text not null,
  email text,
  status text not null default 'ACTIVE' check (status in ('PENDING', 'ACTIVE', 'SUSPENDED')),
  registered_at timestamptz not null default now(),
  created_by uuid references public.profiles(id)
);

-- 10. member_consents (GDPR privacy & communication consent)
create table if not exists public.member_consents (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  consent_type text not null check (consent_type in ('PRIVACY_POLICY', 'WHATSAPP_CONTACT', 'EMAIL_UPDATES', 'CREDIT_TERMS')),
  granted boolean not null default false,
  granted_at timestamptz not null default now(),
  recorded_by uuid references public.profiles(id)
);

-- 11. member_credit_accounts
create table if not exists public.member_credit_accounts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique references public.members(id) on delete cascade,
  credit_enabled boolean not null default false,
  credit_limit_cents integer not null default 0 check (credit_limit_cents >= 0),
  outstanding_cents integer not null default 0 check (outstanding_cents >= 0),
  approved_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

-- 12. orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique, -- e.g., MK-20261225-0001
  idempotency_key text unique,       -- prevents duplicates during offline reconnect
  event_id uuid not null references public.events(id),
  cashier_id uuid not null references public.profiles(id),
  member_id uuid references public.members(id),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  tax_cents integer not null default 0 check (tax_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  payment_method text not null check (payment_method in ('CASH', 'CARD', 'PAY_LATER')),
  payment_status text not null check (payment_status in ('PAID', 'PENDING_CREDIT', 'PARTIAL', 'REFUNDED', 'VOID')),
  notes text default '',
  created_offline boolean not null default false,
  created_at timestamptz not null default now()
);

-- 13. order_items
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  product_name_snapshot text not null,
  unit_label_snapshot text not null,
  quantity integer not null check (quantity > 0), -- pieces or grams depending on unit
  pricing_step_qty integer not null default 1 check (pricing_step_qty > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  line_total_cents integer not null check (line_total_cents >= 0),
  tax_rate_bps integer not null default 0
);

-- 14. payments
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id),
  member_id uuid references public.members(id),
  method text not null check (method in ('CASH', 'CARD_EXTERNAL', 'CREDIT_REPAYMENT_CASH', 'CREDIT_REPAYMENT_CARD', 'REFUND')),
  amount_cents integer not null check (amount_cents > 0),
  external_ref text,
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 15. member_ledger (STRICTLY APPEND-ONLY / IMMUTABLE)
create table if not exists public.member_ledger (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  order_id uuid references public.orders(id),
  payment_id uuid references public.payments(id),
  entry_type text not null check (entry_type in ('CREDIT_PURCHASE', 'REPAYMENT', 'REVERSAL', 'ADJUSTMENT')),
  amount_cents integer not null, -- positive increases debt, negative reduces debt
  balance_after_cents integer not null check (balance_after_cents >= 0),
  description text not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 16. expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id),
  category text not null,
  description text not null,
  amount_cents integer not null check (amount_cents > 0),
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 17. receipts
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  receipt_number text not null unique,
  payload jsonb not null,
  issued_at timestamptz not null default now()
);

-- 18. audit_logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 19. sync_records (offline queue deduplication & conflict tracking)
create table if not exists public.sync_records (
  id uuid primary key default gen_random_uuid(),
  client_id text not null,
  idempotency_key text not null unique,
  entity_type text not null,
  entity_id uuid,
  status text not null check (status in ('SYNCED', 'DUPLICATE_SKIPPED', 'CONFLICT', 'FAILED')),
  error_message text,
  synced_at timestamptz not null default now()
);

-- Useful indexes
create index if not exists idx_orders_event_created on public.orders(event_id, created_at desc);
create index if not exists idx_orders_member on public.orders(member_id);
create index if not exists idx_member_ledger_member_created on public.member_ledger(member_id, created_at desc);
create index if not exists idx_products_category_active on public.products(category_id, active);
