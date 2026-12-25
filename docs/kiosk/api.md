# Musafir Kiosk — Backend & RPC API Reference

## Authentication & Roles
Authenticated staff resolve their role from `profiles` joined with `roles` (`ADMIN`, `MANAGER`, `CASHIER`). All table reads/writes are enforced by PostgreSQL Row Level Security (`supabase/migrations/0002_rls_and_roles.sql`).

## Atomic RPC Functions
### `public.create_kiosk_order(...)`
Parameters:
- `p_event_id uuid`
- `p_payment_method text` (`CASH` | `CARD` | `PAY_LATER`)
- `p_member_id uuid` (required when `PAY_LATER`)
- `p_discount_cents integer`
- `p_notes text`
- `p_idempotency_key text` (prevents duplicate offline retries)
- `p_items jsonb` (`[{ "product_id": "<uuid>", "quantity": 50 }]`)

Guarantees:
1. Recomputes authoritative prices & taxes from `products` in integer cents.
2. Locks `member_credit_accounts` row (`FOR UPDATE`) before checking credit limit.
3. Inserts `orders`, `order_items`, `inventory_movements`, `payments` or immutable `member_ledger`, and `audit_logs` atomically.
