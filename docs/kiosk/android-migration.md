# Android POS Migration Architecture (Future Phase 3)

The native Android tablet application will share the **exact same Supabase PostgreSQL backend, Auth, RLS policies, and RPC functions** (`create_kiosk_order`).

- **UI:** Kotlin + Jetpack Compose + Material 3 (tablet landscape layout: catalog left, cart right).
- **Backend SDK:** `supabase-kt` (Postgrest, Auth, Functions).
- **Local Offline DB:** Android Room mirroring `products`, `events`, `members`, and a `pending_orders` queue with `idempotency_key` UUIDs.
- **Sync:** WorkManager retries queued transactions on reconnect; server rejects duplicate `idempotency_key` rows safely.
- **Offline Credit Policy:** Pay Later is disabled offline unless the member's credit state was recently synced and explicitly authorized under policy.
