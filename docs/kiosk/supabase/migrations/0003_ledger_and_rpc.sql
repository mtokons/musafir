-- Musafir Kiosk — Migration 0003: Immutable Ledger Triggers & Atomic RPCs

-- Enforce STRICT immutability on member_ledger (no UPDATE or DELETE ever)
create or replace function public.prevent_ledger_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'member_ledger is immutable; use a REVERSAL or ADJUSTMENT entry instead.';
end;
$$;

drop trigger if exists trg_member_ledger_immutable on public.member_ledger;
create trigger trg_member_ledger_immutable
before update or delete on public.member_ledger
for each row execute function public.prevent_ledger_mutation();

-- Atomic Pay-Later Checkout & Credit Verification RPC
create or replace function public.create_kiosk_order(
  p_event_id uuid,
  p_payment_method text,
  p_member_id uuid,
  p_discount_cents integer,
  p_notes text,
  p_idempotency_key text,
  p_items jsonb -- array of {product_id, quantity}
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cashier_id uuid := auth.uid();
  v_existing_order public.orders%rowtype;
  v_subtotal integer := 0;
  v_tax integer := 0;
  v_total integer := 0;
  v_order_id uuid;
  v_order_number text;
  v_member public.members%rowtype;
  v_credit public.member_credit_accounts%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_line_total integer;
  v_new_balance integer;
begin
  if v_cashier_id is null then
    raise exception 'Authentication required';
  end if;

  -- Idempotency check for offline reconnect safety
  if p_idempotency_key is not null then
    select * into v_existing_order from public.orders where idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object('order_id', v_existing_order.id, 'order_number', v_existing_order.order_number, 'duplicate', true);
    end if;
  end if;

  -- Calculate authoritative server-side totals from product table (integer cents)
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty <= 0 then raise exception 'Quantity must be positive'; end if;
    select * into v_product from public.products where id = (v_item->>'product_id')::uuid and active = true;
    if not found then raise exception 'Product not found or inactive'; end if;
    v_line_total := round((v_qty::numeric / v_product.pricing_step_qty::numeric) * v_product.selling_price_cents)::integer;
    v_subtotal := v_subtotal + v_line_total;
    v_tax := v_tax + round(v_line_total * (v_product.tax_rate_bps::numeric / 10000.0))::integer;
  end loop;

  v_total := greatest(0, v_subtotal - coalesce(p_discount_cents, 0));

  -- Strictly enforce credit eligibility for PAY_LATER
  if p_payment_method = 'PAY_LATER' then
    if p_member_id is null then
      raise exception 'Member ID is required for Pay Later';
    end if;
    select * into v_member from public.members where id = p_member_id;
    if not found or v_member.status <> 'ACTIVE' then
      raise exception 'Member is not active or eligible';
    end if;
    select * into v_credit from public.member_credit_accounts where member_id = p_member_id for update;
    if not found or v_credit.credit_enabled = false then
      raise exception 'Credit facility is not enabled for this member';
    end if;
    if (v_credit.outstanding_cents + v_total) > v_credit.credit_limit_cents then
      raise exception 'Insufficient available credit limit';
    end if;
  end if;

  v_order_number := 'MK-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.orders (
    order_number, idempotency_key, event_id, cashier_id, member_id,
    subtotal_cents, discount_cents, tax_cents, total_cents,
    payment_method, payment_status, notes
  ) values (
    v_order_number, p_idempotency_key, p_event_id, v_cashier_id, p_member_id,
    v_subtotal, coalesce(p_discount_cents, 0), v_tax, v_total,
    p_payment_method,
    case when p_payment_method = 'PAY_LATER' then 'PENDING_CREDIT' else 'PAID' end,
    coalesce(p_notes, '')
  ) returning id into v_order_id;

  -- Insert items & stock movements
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products where id = (v_item->>'product_id')::uuid;
    v_line_total := round((v_qty::numeric / v_product.pricing_step_qty::numeric) * v_product.selling_price_cents)::integer;

    insert into public.order_items (
      order_id, product_id, product_name_snapshot, unit_label_snapshot,
      quantity, pricing_step_qty, unit_price_cents, line_total_cents, tax_rate_bps
    ) values (
      v_order_id, v_product.id, v_product.name, v_product.pricing_step_qty::text,
      v_qty, v_product.pricing_step_qty, v_product.selling_price_cents, v_line_total, v_product.tax_rate_bps
    );

    insert into public.inventory_movements (product_id, event_id, delta_qty, reason, reference_order_id, created_by)
    values (v_product.id, p_event_id, -v_qty, 'SALE', v_order_id, v_cashier_id);
  end loop;

  if p_payment_method = 'PAY_LATER' then
    v_new_balance := v_credit.outstanding_cents + v_total;
    update public.member_credit_accounts set outstanding_cents = v_new_balance, updated_at = now() where id = v_credit.id;
    insert into public.member_ledger (member_id, order_id, entry_type, amount_cents, balance_after_cents, description, created_by)
    values (p_member_id, v_order_id, 'CREDIT_PURCHASE', v_total, v_new_balance, 'Credit order ' || v_order_number, v_cashier_id);
  else
    insert into public.payments (order_id, member_id, method, amount_cents, recorded_by)
    values (v_order_id, p_member_id, case when p_payment_method = 'CARD' then 'CARD_EXTERNAL' else 'CASH' end, v_total, v_cashier_id);
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (v_cashier_id, 'ORDER_CREATED', 'orders', v_order_id, jsonb_build_object('order_number', v_order_number, 'total_cents', v_total, 'method', p_payment_method));

  return jsonb_build_object('order_id', v_order_id, 'order_number', v_order_number, 'total_cents', v_total, 'duplicate', false);
end;
$$;
