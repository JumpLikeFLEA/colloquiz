# 0316 — The lava webhook and client (PAY-005)

2026-12-14, decided unattended under `work on PAY-005 --no-approval`. Issue #373. Plan: "lava.top
integration plan — technical (internal)", https://claude.ai/artifact/SitXA7of8fnreBNzuYfsH8,
section "Webhook handling in detail". Schema: 0315 (migration 131). Rail: 0293.

## What was built

- `app/api/payments/lava/webhook/route.ts`: POST only, Node runtime, no session (`proxy.ts`'s
  matcher skips `/api`). 404 to everything unless `PAYMENTS_MODE` is `on`; 413 above 64 KB.
- `lib/payments/lava/webhook.ts`: the secret check, both payload shapes, decimal to minor units,
  the dedupe key.
- `lib/payments/lava/client.ts`: the v3 invoice request and its answer (for PAY-006), the v2
  read-back.
- `lib/payments/lava/handleDelivery.ts`: the route's rules over injected I/O;
  `lib/payments/lava/supabaseDeps.ts` wires `payment_events` and 131's functions.
- `lib/payments/mode.ts`: `PAYMENTS_MODE`, the `COURSE_IMPORT_MODE` pattern (0203 Decision 6).

## Decisions

1. **Field names come from lava's published OpenAPI document, not from OPS-056's written answers.**
   The card asks for the UNCONFIRMED fields to be "taken from OPS-056's written answers, not
   guessed". OPS-056 closed without quoting those answers (its closing comment says so) but
   names the source it relied on: `https://gate.lava.top/docs/documentation.yaml`. That file
   (title "lava.top Public API", version 1.23.8) was fetched on 2026-12-14 and read for:
   - the flat payment shape, schema `PurchaseWebhookLog`: `eventType`, `contractId`,
     `parentContractId`, `product{id,title}`, `buyer{email}`, `amount`, `currency`, `status`,
     `timestamp`, `errorMessage`, `clientUtm`;
   - the wrapped reversal shape, examples `refund_success_webhook_payload` and
     `chargeback_initiated_webhook_payload`: `event_id`, `event_type`, `created_at`,
     `data.parent_invoice_id`, `data.refund_type` (`full`/`partial`), `data.amount`,
     `data.currency`;
   - `WebhookEventType`: `payment.success`, `payment.failed`,
     `subscription.recurring.payment.success|failed`, `subscription.cancelled`,
     `refund.success`, `chargeback.initiated`;
   - webhook auth: `BasicWebhookAuth` (http basic) or `ApiKeyWebhookAuth` (`X-Api-Key`);
   - read-back: `GET /api/v2/invoices/{id}` -> `InvoiceResponseV3` (`id`, `status` in
     `NEW|IN_PROGRESS|COMPLETED|FAILED`, `receipt{amount,currency,fee}`), key in `X-Api-Key`;
   - create: `POST /api/v3/invoice` (`CreateInvoiceV3Request`: `email`, `offerId`, `currency`,
     `successful_return_url`, `failure_return_url`, `cancel_return_url`, `buyerLanguage`) ->
     `InvoicePaymentParamsResponse` (`id`, `status`, `amountTotal`, `paymentUrl`).
   The plan's "GET /api/v1/invoices/{id} (or the v2 equivalent)" is settled as v2, the one
   OPS-056's comment names.
2. **The webhook's `contractId` is the invoice id.** Both the v3 create answer's `id` and the
   v2 read-back's `id` are described as "Идентификатор контракта" (contract id), and
   `PurchaseWebhookLog.contractId` as "Идентификатор контракта на покупку". So
   `record_lava_payment` gets `contractId` as both `p_invoice_id` and `p_contract_id`, and the
   read-back is by `contractId`. ASSUMPTION from the spec's wording; the live pilot (OPS-058)
   is the first delivery that can confirm it. If it is wrong, every payment's outcome is
   `order_not_found` (or `readback_not_found`) and nothing opens: it fails closed.
3. **Fixtures are lava's published examples, not recordings.** lava has no sandbox (OPS-056 Q6),
   so "recorded fixtures" are the spec's five webhook examples, verbatim
   (`lib/payments/lava/fixtures.ts`). The spec has no example of the read-back or of the create
   answer; those two fixtures are built from the schemas and labelled as such. The first real
   deliveries are recorded in the live pilot.
4. **The amount that opens a course is the read-back's, never the webhook body's.**
   `receipt.amount` and `receipt.currency` from lava's API are passed to `record_lava_payment`,
   which compares them with the order (131). A delivery with the right secret but a forged amount
   therefore cannot open a course for less.
5. **A stored but unprocessed delivery is processed again on redelivery.** The card says "a
   duplicate delivery returns 200 and changes nothing". That holds for a delivery already
   processed (`processed_at` set). A delivery stored on an attempt that then failed (lava's API
   down, a database error) is left with `processed_at` NULL and answered 503; lava's retry
   finds the row by its dedupe key and processes it. Treating it as a duplicate would drop the
   payment until the reconcile (PAY-007). 131's functions are idempotent, so two concurrent
   attempts are safe.
6. **Which outcomes ask lava to retry.** 503 (lava retries up to 19 more times over about six
   hours, spec): lava's API unreachable, timed out or refusing our key; the read-back saying
   `NEW` or `IN_PROGRESS` after lava said `payment.success`; a database error. 200 and final:
   everything SQL decided (`amount_mismatch`, `order_not_found`, `unknown_order`, `already`), a
   read-back that is `FAILED`, missing (404/400), for another id, or unreadable, an invalid
   payload, and an ignored event. 401 for a forged delivery, 400 for an authorised body that is
   not JSON, 404 while switched off; none of these stores anything.
7. **Dedupe keys are prefixed**: `event:<event_id>`, `contract:<contractId>:<eventType>`, else
   `body:<sha256 of the raw body>`. lava's own refund example reuses a payment example's
   `contractId` as its `event_id`; without prefixes they would collide.
8. **The secret check accepts either header.** `X-Api-Key` equal to `LAVA_WEBHOOK_SECRET` (the
   option the owner chose in the cabinet, OPS-056 comment), or Basic credentials whose decoded
   `login:password` equals it. Both sides are SHA-256 hashed before `timingSafeEqual`, so length
   does not leak either. Unset or empty refuses everything.
9. **`payment.failed` is not read back.** It can only move an order from `pending` to `failed`,
   and 131 lets `failed` become `paid` when the money arrives (0315 Decision 9); it opens
   nothing. Reversals are not read back either: the spec has no refund read-back, and a
   reversal only closes access. Both still need the secret.
10. **Payments made outside our checkout** (the manual sales through lava's product page, 0293
    Decision 4) reach this route once the switch is on. They are stored, read back, and end as
    `order_not_found`, changing nothing. The manual grant flow is unaffected.
11. **Logs carry fixed outcome codes and the event type only**, never the body, headers, email,
    card mask or keys. The client's errors are reason codes; the API key is only in a request
    header.

## Verified

- `npm test -- lib/payments`: 4 files, 58 tests (`mode`, `webhook`, `client`, `handleDelivery`).
- Local stack, `handleDelivery` + `supabaseDeliveryDeps` against migration 131, lava's read-back
  stubbed, five seeded pending orders (run kept outside the repo, results in the PAY-005
  evidence comment).
- The route over HTTP on `npm run dev` pointed at the local stack, with the switch on and then
  off (same comment).

## Revisit if

- The live pilot's first delivery shows `contractId` is not the id `POST /api/v3/invoice`
  returned (Decision 2): the order lookup changes, and the reconcile (PAY-007) must cover the
  gap.
- lava's read-back `receipt.amount` turns out to be net of its fee, or in another currency than
  the offer: every payment would be `amount_mismatch` (fails closed); compare against a
  different field.
- lava publishes a webhook signature: verify it in place of, or beside, the shared secret.
- lava adds a sandbox: replace the constructed fixtures with recorded ones.
