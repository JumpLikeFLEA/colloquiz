# 0317 — Checkout and return pages on the English surface (PAY-006)

2026-12-14, decided unattended under `work on PAY-006 --no-approval`. Issue #374. Plan: "lava.top
integration plan — technical (internal)", https://claude.ai/artifact/SitXA7of8fnreBNzuYfsH8,
section "Checkout UX on the English surface". Schema: 0315 (migration 131, unchanged here).
Webhook and client: 0316. Rail: 0293.

## What was built

- `/courses/[courseSlug]/buy`: the checkout page (Server Component, a plain form POST).
- `POST /api/payments/lava/checkout`: creates the order (`create_payment_order`), lava's invoice
  (`POST /api/v3/invoice`, return URLs carrying our order id), stores the invoice id
  (`attach_lava_invoice`) and answers 303 to lava's `paymentUrl`. Steps in
  `lib/payments/checkoutFlow.ts` over injected deps (`checkoutDeps.ts`); rules in
  `lib/payments/checkout.ts`.
- `/courses/[courseSlug]/purchase?order=<id>`: the return page, reading the buyer's own order row.
- Entry points, plain links: the course hero ("Buy the course · €19") and the paid-lesson card.
- `LAVA_API_ORIGIN` (server-only, `lib/payments/lava/origin.ts`) and `scripts/lavaStub.ts`, a
  local stand-in for lava that `npm run e2e` starts; `scripts/localPayments.ts` turns payments on
  for `e2e` and `budget:local`.

## Decisions

1. **The consent line is a draft, shown to every buyer.** OPS-057 closed (owner, 2026-12-14)
   saying the adviser questions are resolved, but its closing comment records no wording. The
   page carries a draft in EN and RU ("I ask for access to start now, and I understand that I
   lose the 14-day right of withdrawal once the course is opened"), marked pending in
   `checkoutCopy.ts`. The plan says "for EU buyers"; there is no reliable way to tell an EU buyer
   on a server-rendered form (no geolocation, the card's country is lava's), so the box is
   required of everyone. Real sales stay behind `PAYMENTS_MODE` and the OPS-058 pilot; the
   adviser's wording replaces the draft before then.
2. **No "cancel and pay again".** One pending order per user and course (0315 Decision 4). A
   buyer who left lava's page sees "a payment is in progress" on the buy page and a link to that
   order's return page, never a second checkout: lava's first invoice may still be paid, and a
   second would charge them twice. The order is closed by `payment.failed` (0316) or by PAY-007's
   reconcile.
3. **Self-paced courses only.** A purchase writes `course_entitlements`, which opens a cohort
   course regardless of its schedule (handoff, "Payments"); cohort seats are sold through runs and
   invites. The buy page 404s for a cohort course, the checkout route finds no such course
   (`no_offer`), and neither entry point is shown.
4. **The two pages live at the card's paths, and shadow lessons slugged `buy` or `purchase`.**
   Next's static segments win over `[lessonSlug]`, so such a lesson would be unreachable. Hosted,
   read-only, 2026-12-14: `select ... from lessons where slug in ('buy','purchase')` returned 0
   rows; control: 293 lessons, 10 of them one-word slugs. Reserving the two slugs in SQL is a
   schema change, proposed as its own card rather than done here.
5. **`LAVA_API_ORIGIN` takes https, or plain http on loopback only.** It exists so the e2e run can
   point the checkout and the webhook's read-back at the stub. Anything else, or unset, is lava's
   own origin, so a typo cannot send the API key elsewhere in plain text. lava's `paymentUrl` must
   still be https; a loopback http one is accepted only when the API origin itself is loopback
   (`parseInvoiceCreated`'s `allowLoopbackHttp`).
6. **form-action.** The 303 from our form to lava's page is checked against `form-action 'self'`
   in Chrome. The policy is report-only (`next.config.ts`), so nothing is blocked; lava's
   checkout origin is added when the first real invoice shows it (the pilot). Its acceptance line
   stays open until then.
   **Done in PAY-009 (2026-12-15).** The first real checkout through the app (owner's live test on
   production, a fresh account, Tricky Pairs) was sent to
   `https://app.lava.top/products/<product id>/<offer id>?state=…&utm_source=colloquiz.app…`, read
   from the browser's address bar and pasted by the owner in chat. `https://app.lava.top` is now in
   `form-action`. Further origins lava's page may redirect to during payment (card 3-D Secure,
   PayPal) were not seen; a form-action report after the redirect was not measured.
7. **The return page is not behind `PAYMENTS_MODE`.** It only reads the buyer's own row;
   switching payments off must not strand someone who has paid. The buy page and the checkout
   route are behind it (404).
8. **The pending return page reloads itself** every 5 seconds with a `<meta http-equiv="refresh">`
   (React 19 hoists it into the head): no client JS, so the route stays at the layout's bytes.
9. **A failed invoice or attach closes the order** as `cancelled` and sends the buyer back with
   "nothing was charged". An invoice lava made but we could not attach is never shown to the
   buyer, so it cannot be paid through us.
10. **The checkout POST must come from our origin.** The session cookie is SameSite=Lax, so a
    cross-site POST arrives signed out anyway; an Origin that is present and foreign gets 403
    before anything else. The buyer is the session's user; nothing in the form names who buys.

## Verified

- `npm test`: `lib/payments` 7 files, 86 tests (checkout rules, the flow, the origin guard, the
  loopback payment URL); `LessonUnavailable` 9 tests; `surfaceLang` with the two new paths.
- `npm run e2e` (local stack, the stub): `checkout.spec.ts` passes in WebKit and Chromium at 360:
  signed out on the paid lesson -> sign-in -> buy -> leave lava's page -> "in progress" -> pending
  return page -> cancel on lava -> failed -> try again -> pay -> paid -> the paid lesson plays and
  the course page drops its buy link -> lava refunds -> the lesson is closed and the return page
  says refunded. Every page prints 360/360.
- `npm run budget:local` before (page changes stashed) and after: the course page
  (`/courses/future-imperfect` and `/courses/play-006-smoke`) 180,967 B both times, of 182 KB; the
  free lesson `/courses/future-imperfect/true-or-false` 274,981 B both times, of 269 KB; the buy
  and return pages, new rows, 170,289 B each, of 183 KB. Supabase `http://127.0.0.1:54321`.
- `npm run viewport360`: every state in EN and RU (docs/ui-decisions.md, the PAY-006 entry).

## Not measured

- lava's own payment page in the Instagram and Telegram in-app browsers (PayPal pop-ups, Apple
  Pay): no device, and lava has no sandbox. The buy page shows the in-app notice to those user
  agents (`lib/inAppBrowser.ts`), measured at 360 with an Instagram UA. The device pass belongs to
  the OPS-058 pilot.
- Dark theme, a real phone.

## Surprises

- The local seed failed on a fresh stack with `run_enrolments insert failed: run_ended`: the
  cohort fixture run started on a fixed 2026-11-02, so its four weeks ended on 2026-11-30. It now
  starts 23 days before the first seed (what scripts/budget.ts's PROG-007 comment already said);
  the stale local row was deleted and re-seeded.
- `npm run e2e`'s `catalogueFilters` and `dinoGame` specs fail on this stack (7 listed courses
  expected, 3 shown): the seed never sets `listed` on play-006-smoke, future-imperfect or
  coh005-fixture and never seeds cal-demo, so they relied on hand-made local state that 0315's
  `db reset` removed. Not caused by this card; proposed as its own.
- The RU course page of play-006-smoke overflows at 360 (377) with and without the buy link: the
  fixture's hero, pre-existing.
- `npm run e2e` ran `playwright test` with `spawnSync`, which blocked the stub's event loop in the
  same process; it now spawns asynchronously.

## Revisit if

- The adviser's consent wording arrives, or the owner wants the box for EU buyers only (1).
- lava's checkout origin is known (6), or lava adds a sandbox (replace the stub's role in e2e).
- A course needs a lesson slugged `buy` or `purchase` (4).
- Cohort seats are to be sold in the app (3).
