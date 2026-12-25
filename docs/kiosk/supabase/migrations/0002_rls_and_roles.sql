-- Musafir Kiosk — Migration 0002: Role Helpers & Row Level Security (RLS)

create or replace function public.current_role_code()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select r.code
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = auth.uid() and p.active = true
  limit 1;
$$;

create or replace function public.is_admin_or_manager()
returns boolean
language sql
stable
security definer
as $$
  select public.current_role_code() in ('ADMIN', 'MANAGER');
$$;

-- Enable RLS on all operational tables
alter table public.roles enable row level security;
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_users enable row level security;
alter table public.categories enable row level security;
alter table public.product_units enable row level security;
alter table public.products enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.members enable row level security;
alter table public.member_consents enable row level security;
alter table public.member_credit_accounts enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.member_ledger enable row level security;
alter table public.expenses enable row level security;
alter table public.receipts enable row level security;
alter table public.audit_logs enable row level security;
alter table public.sync_records enable row level security;

-- Read access for authenticated staff
create policy "staff read roles" on public.roles for select to authenticated using (true);
create policy "staff read own profile or admin all" on public.profiles for select to authenticated
  using (id = auth.uid() or public.current_role_code() = 'ADMIN');
create policy "admin manage profiles" on public.profiles for all to authenticated
  using (public.current_role_code() = 'ADMIN') with check (public.current_role_code() = 'ADMIN');

create policy "staff read events" on public.events for select to authenticated using (true);
create policy "manager manage events" on public.events for all to authenticated
  using (public.is_admin_or_manager()) with check (public.is_admin_or_manager());

create policy "staff read categories" on public.categories for select to authenticated using (true);
create policy "manager manage categories" on public.categories for all to authenticated
  using (public.is_admin_or_manager()) with check (public.is_admin_or_manager());

create policy "staff read units" on public.product_units for select to authenticated using (true);
create policy "staff read products" on public.products for select to authenticated using (true);
create policy "manager manage products" on public.products for all to authenticated
  using (public.is_admin_or_manager()) with check (public.is_admin_or_manager());

create policy "staff read members" on public.members for select to authenticated using (true);
create policy "staff register members" on public.members for insert to authenticated
  with check (public.current_role_code() in ('ADMIN', 'MANAGER', 'CASHIER'));
create policy "manager update members" on public.members for update to authenticated
  using (public.is_admin_or_manager()) with check (public.is_admin_or_manager());

create policy "staff read consents" on public.member_consents for select to authenticated using (true);
create policy "staff insert consents" on public.member_consents for insert to authenticated
  with check (public.current_role_code() in ('ADMIN', 'MANAGER', 'CASHIER'));

create policy "staff read credit accounts" on public.member_credit_accounts for select to authenticated using (true);
create policy "manager manage credit limits" on public.member_credit_accounts for all to authenticated
  using (public.is_admin_or_manager()) with check (public.is_admin_or_manager());

create policy "staff read orders" on public.orders for select to authenticated using (true);
create policy "staff read order items" on public.order_items for select to authenticated using (true);
create policy "staff read payments" on public.payments for select to authenticated using (true);
create policy "staff read ledger" on public.member_ledger for select to authenticated using (true);
create policy "staff read receipts" on public.receipts for select to authenticated using (true);

create policy "manager read audit logs" on public.audit_logs for select to authenticated
  using (public.is_admin_or_manager());
create policy "manager manage expenses" on public.expenses for all to authenticated
  using (public.is_admin_or_manager()) with check (public.is_admin_or_manager());
create policy "staff read sync records" on public.sync_records for select to authenticated using (true);
