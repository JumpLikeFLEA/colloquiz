# 0360 — Checkout names why it refused: a deleted account, and the log's real reason

Date: 2026-12-24. Card: PAY-013 (#415). Decided unattended under `--no-approval`.

## Context

The first live checkout (2026-12-15) sent the buyer back with `error=unavailable`, and the only
production log line was `lava checkout: order_unavailable`. The cause, found by hand (the card's
goal), was `create_payment_order` (migration 131) answering `user_not_found`: its first check is
`profiles.deleted_at IS NULL` (131 line 227; 145 lines 332 and 418 for the bundle function and
the re-emitted course one). `readOrderOutcome` (lib/payments/checkout.ts) had no case for it.

## Decisions

1. **`user_not_found` is its own outcome, `account_deleted`.** A signed-in caller with no
   profiles row is not a state the app makes (`handle_new_user` makes every row), so the code is
   read as "this account was deleted". The route sends the buyer back with
   `?error=account_deleted`; nothing is created at lava (the refusal comes before the invoice
   step in lib/payments/checkoutFlow.ts).
2. **Every other unrecognised refusal is logged with its code**: `order_unavailable:<code>`.
   Malformed answers get a fixed reason (`created_unreadable`, `order_pending_no_id`,
   `other_order_pending_no_id`, `no_error`). Only `[a-z0-9_]{1,64}` passes through; anything else
   is `unreadable`, so a log line never carries a value (the route's rule: codes only).
3. **The buy page shows the message on the database's word, not the URL's.** With
   `?error=account_deleted` the page reads the caller's own `profiles.deleted_at` under their
   session (the "owner read/write" policy). Deleted, or unreadable: a closed state ("This account
   was deleted" / «Этот аккаунт удалён»), no checkout form, and a sign-out button that returns to
   the buy page (so the next step is signing in with another account). A live account ignores the
   code, so a crafted link cannot tell a buyer their account is gone. The read happens only when
   the code is present, so an ordinary buyer pays nothing.
   Options weighed: an inline error above the form (rejected: the card asks for no button that
   would fail again); reading `deleted_at` on every buy-page load (rejected for now: one more read
   for every buyer to cover a state the ban should already prevent, see below).
4. **The bundle buy page gets the same state.** The bundle function refuses with the same
   `user_not_found` through the same route, so without it the bundle page would show the form
   with an inline message. Same layout, the course page's strings (they name no course).

## Should a deleted account reach the buy page at all?

Checked against docs/adr/0002 and the latest `delete_my_account` (migration 136, line 727, the
last migration that defines it; `UPDATE profiles ... deleted_at = now()` at its body's line 135).
ADR 0002: after the RPC "sessions are revoked and sign-in is disabled"; the `auth.users` row is
banned, not deleted. `app/api/account/delete/route.ts` bans with `ban_duration: "876000h"` after
the RPC, then signs the caller out. So by design a deleted account cannot sign in and never
reaches the buy page; one that did means the ban did not hold for it.

Hypotheses for the 2026-12-15 account, **unverified** (each needs a hosted read the owner has not
allowed): (a) the ban call failed after the RPC had set `deleted_at` (the route then answers 500
"Your data was erased, but closing sign-in failed"); (b) `deleted_at` was set by hand, not by the
route, so no ban was applied; (c) an access token issued before the ban was still inside its
lifetime. Changing sign-in for deleted accounts is out of scope here; a card is proposed.

## Revisit when

- The hosted check shows deleted accounts that can still sign in: then the fix is the ban, and
  the buy page may want to read `deleted_at` on every load.
- `create_payment_order` or the bundle function gains a refusal the buyer could act on: it gets
  its own outcome instead of `order_unavailable:<code>`.
