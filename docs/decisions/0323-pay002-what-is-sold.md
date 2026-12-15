# 0323 — What is sold: single courses now, bundles prepared (PAY-002)

Owner, 2026-12-15, in chat. Issue #349. Builds on 0293 (lava, EUR and USD), 0315 (schema),
0317 (checkout) and 0319 (Sales page and price editor).

## Context

PAY-002 was written on 2026-11-28, before the lava work, and asked how a learner pays, where a
price lives, which currency, what is sold, upgrade credit and reminders. The lava cards have
since answered the first three:

- **How a learner pays:** in-app checkout through lava (0293, 0317). Patreon and Tribute are out.
- **Where a price lives:** `course_offers`, one active row per course and currency, read without
  a provider call (0315); an admin edits it on `/studio/sales` (0319).
- **Currency:** EUR and USD only; no roubles (0293 Decision 2).

## Decisions

1. **Single courses are sold now, and bundles are prepared from the start.** The owner is certain
   bundles (routes of three or four courses) will come, so the schema and checkout gain a bundle
   shape now with an empty list of bundles. Nothing is sold as a bundle until an admin adds one.
   The bundle-ready work is its own card (PAY-011): a schema change, so it stops at its plan.
2. **Prices are a free parameter.** They can change at any time through the price editor
   (0319). No price is fixed by this decision, and a course without a price simply has no buy
   link (0317). Undefined prices do not block closing this card.
3. **Upgrade with credit is skipped for now.** Revisit when the first bundle is on sale.
4. **Reminders (Telegram nudges, the next-course nudge, the New Year sale) are a separate epic**,
   not part of pricing. They need consent and the bot, and take more time. No card here.
5. **The quiz result shows each recommended course's price and buy link** (PAY-012), now that
   prices live in `course_offers`. The bundle price beside the sum of its courses waits for the
   first bundle. This lifts `docs/onboarding-quiz.md`'s "No price, no buy button" for prices only;
   the result still asks for no sign-in.

## Not decided here

- The first prices and which courses go on sale first (Decision 2: set in Studio when ready).
- The two-route combo: a bundle of bundles, or simply a larger bundle. Decide with the first one.

## Revisit if

- The first bundle is added: upgrade credit (3) and the bundle price on the quiz result (5).
- A subscription is wanted: it is a different entitlement shape (a time limit), not a bundle.
