# German Compliance Preparation Checklist (Non-Legal Notes)

> **Important:** This document is an engineering checklist only, not legal or tax advice. Do **not** claim commercial compliance until independently validated by a German tax advisor (*Steuerberater*).

- **TSE (KassenSichV):** Evaluate whether your operating model requires a certified Technical Security Device (e.g., cloud TSE API) before commercial rollout.
- **GoBD:** Ensure immutable audit logs, archival retention, and no silent overwrites of financial records (already enforced on `member_ledger`).
- **DSFinV-K:** Plan standardized export formatting if electronic POS reporting becomes mandatory.
- **VAT / USt & Receipt Rules:** Tax rates are configurable per product in basis points (`tax_rate_bps`, e.g., `700` = 7%, `1900` = 19%). Verify Kleinunternehmerregelung or standard VAT applicability.
- **GDPR / DSGVO:** Data minimization on `members`, explicit consent tracking in `member_consents`, and role-restricted access via RLS.
