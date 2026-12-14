# 0315 — The payments schema: offers, orders, webhook events (PAY-004)

Owner, 2026-12-14. Issue #372. Migration `supabase/migrations/131_lava_payments.sql`,
verify script `supabase/verify/131_lava_payments.sql`. Plan: "lava.top integration plan —
technical (internal)", https://claude.ai/artifact/SitXA7of8fnreBNzuYfsH8, sections "Data model
and migration" and "Verification protocol". Rail: 0293.

## Context

In-app checkout (PAY-005..007) needs somewhere to keep a price, an order and each webhook
delivery, and a way to turn a confirmed payment into access. Access is decided in one place:
`_lesson_access_at` (latest in 125) reads `course_entitlements` and requires
`revoked_at IS NULL` (058). Its `source` CHECK already allowed `'purchase'` (041).

## Decision

1. **Three tables.** `course_offers` (one active price per course and currency, EUR and USD
   only per 0293; anyone reads the active rows), `payment_orders` (the buyer reads their own
   rows; amount and currency copied from the offer and frozen), `payment_events` (one row per
   delivery, unique dedupe key; no app grants, as payloads carry the buyer's email). Amounts
   are integer minor units; converting lava's decimals is PAY-005's parser.
2. **Five SECURITY DEFINER functions, EXECUTE for `service_role` only:**
   `create_payment_order`, `attach_lava_invoice`, `record_lava_payment`,
   `record_lava_reversal`, and `close_payment_order`. The plan named four; the fifth was added
   while writing the migration, because nothing else could move an order to `failed` or
   `cancelled` (PAY-005's "payment.failed marks the order failed", and the way out of a
   `pending` order a buyer abandoned, see 4).
3. **Course entitlement stays the only thing access reads.** A payment upserts
   `course_entitlements` with `source = 'purchase'`, `source_ref` = the order id,
   `revoked_at = NULL`. An existing grant row (a teacher's or an admin's) becomes the purchase,
   so a teacher's "Close access" (087 revokes only `teacher:%` grants) cannot take away what
   was bought. A payment whose amount or currency differs from the order changes nothing.
4. **One pending order per user and course (owner, 2026-12-14).** A second checkout while one
   is `pending` at lava is refused with `order_pending` and the pending order's id, and a
   partial unique index backs it. An order still `created` (no invoice, never reached lava) is
   cancelled by the next `create_payment_order` instead of blocking. Consequence: an abandoned
   lava checkout blocks a new one until `close_payment_order` runs on it, which PAY-005 (a
   `payment.failed`) or PAY-007's reconcile (an expired invoice) must do.
5. **Free-access pass holders may buy (owner, 2026-12-14).** A pass (125) is not an
   entitlement; only an unrevoked `course_entitlements` row refuses a new order
   (`has_access`).
6. **Refund and chargeback (D5, owner, 2026-12-14).** A full refund and a chargeback set
   `revoked_at` on the entitlement that order created, and only that one (`source =
   'purchase'`, `source_ref` = the order id): a newer purchase of the same course, or a grant on
   another course, is untouched. A partial refund keeps access (status `partially_refunded`).
   lava's `chargeback.initiated` fires when the dispute **starts**, so access closes then, not
   when the bank decides; a chargeback the seller wins is restored by hand.
7. **Out-of-order reversals are held on the order (owner, 2026-12-14).** A reversal that
   reaches an order not yet paid is stored in `held_reversal_kind/amount/at`;
   `record_lava_payment` applies it in the same transaction as the payment and clears it. The
   rule stays in SQL, where the verify script tests it.
8. **Which order a reversal finds (owner, 2026-12-14).** The route passes lava's
   `data.parent_invoice_id`; it is matched against `lava_invoice_id`, then `lava_contract_id`.
   No match returns `unknown_order` and changes nothing.
9. **Status transitions are a trigger, not only the functions.** created → pending / failed /
   cancelled; pending → paid / failed / cancelled; failed / cancelled → paid (lava may still
   take money on an invoice we closed, and the money decides); paid → refunded /
   partially_refunded / charged_back; partially_refunded → refunded / charged_back. The same
   trigger freezes course, offer, amount, currency and creation time, and lets `user_id` change
   only to NULL. A service-role UPDATE outside the functions cannot skip a step.
10. **Deletion.** `delete_my_account` (re-emitted from 129) nulls `payment_orders.user_id` and
    `receipt_email` and keeps amount, currency, status and dates. It also replaces the payload
    of every delivery tied to those orders with `{"redacted": "account_deleted"}`, because the
    payload carries the buyer's email. A delivery never tied to an order (an unknown reference)
    is not found by this and keeps its payload. The export (`lib/accountExport.ts`) gains
    `payment_orders`.

## Unchanged, noted

- `teacher_grant_course` (087) returns `not_grantable` on a refunded purchase row: a refunded
  buyer cannot be given the course by a teacher. Existing behaviour, left alone.
- `payment_orders.course_id` is `ON DELETE RESTRICT`. `course_delete_blockers` (109) already
  blocks a course with any entitlement, but not one with only an unpaid order: deleting such a
  course fails on the foreign key (23503) instead of with a named blocker. Proposed as its own
  card, not changed here.

## Migration 131 on hosted (2026-12-14)

Through the hosted-apply gate, every item:
1. Local: the local stack's history read 079 (see 7), so it was rebuilt by `db reset`
   (131 rows, max 131), then 131 re-applied, psql exit 0. `PASS-131: 79 cells`. The 30 earlier
   verify scripts that touch `delete_my_account` or `course_entitlements` (068 to 129, 119
   included) each print their PASS line with 0 ERROR or FAIL lines. `npm run check` exit 0;
   `npm test` 298 files, 3,417 tests passed.
2. Print rule: latest migration before 131 is 130_writing_checks_editor_read.sql; latest
   `delete_my_account` body 129_writing_checks.sql.
3. Hosted, read-only before: history 001-130 applied, 131 pending; `course_entitlements` with
   `revoked_at` and `source_ref`, `access_passes`, `writing_checks`, `lesson_listens` and
   `teacher_revoke_course_grant` present; the three new tables and seven new functions absent;
   hosted `delete_my_account` md5 `21791cfac401c248ac108af047ec06ac`, equal to 129's body
   computed locally in a rolled-back transaction.
4. Not destructive: every DELETE and UPDATE is inside a function body; the `ALTER TABLE`s enable
   RLS on the three new tables.
5. `db query --linked -f supabase/migrations/131_lava_payments.sql` exit 0, then
   `migration repair --status applied 131 --linked` ("[131] => applied").
6. After: the three tables and seven functions present; `delete_my_account` md5
   `7c606fdb91184422de3dafb289dd277a`, equal to local 131's, and it names `payment_orders`;
   latest history version 131. A one-line DO block raising "PASS-131 FAIL: probe" exits 1 with
   that message; then `db query --linked -f supabase/verify/131_lava_payments.sql` exits 0.
   Counts before and after are identical: offers 0, orders 0, events 0, `v131-%` courses 0,
   `@verify.test` users 0, entitlements 0, passes 4.
7. Surprises: none on hosted. Locally, the stack's history read 079 and it lacked the 125, 126
   and 129 tables (it had 112's `notebook_entries`, so files had been applied by hand without
   being recorded). 131 still applied there, because plpgsql resolves tables only when a
   function runs; the verify script stopped on the missing `access_passes`.

## Revisit if

- lava's refund or chargeback payload turns out to carry no `parent_invoice_id` (decision 8).
- The owner wants a won chargeback to restore access automatically (decision 6).
- Partial refunds should close access, or several partial refunds that add up to the price
  should count as a full one (decision 6: they stay `partially_refunded`).
- RUB offers are turned on (0293 Decision 2): the currency CHECKs change in a new migration.
