# 0327 — The checkout page, redesigned (option A)

2026-12-17, VIS-008 (#416), worked under `--no-approval`. Amends 0317 (the buy page's layout,
its copy, and how buyer-facing prices are written). 0317 Decision 1 (the consent is required of
every buyer) and Decision 2 (the return page reads our order, never lava's redirect) are
unchanged; so are the closed states ("already open", "payment in progress") and the route.

## Context

The owner (2026-12-16) found the buy page plain and picked option A ("clean") from the mockup
canvas https://claude.ai/artifact/E4K3osnKY4wC3Fn9xhpva9 (artboards "A · Clean", "A · Russian",
"A · Desktop"). About 70% of buyers arrive in the Instagram or Telegram in-app browser, so the
page is designed for a phone first. The card fixes the layout and the copy; the mockup's pixel
values are not binding, the app's tokens and `surfaceClasses` are. The page stays a Server
Component with no client JS of its own and a plain form POST.

## Decision

1. **Layout.** "Back to the course" is a `PAPER_LINK_CLASS` link with a left chevron at the top;
   the `OUTLINE_CTA` back button at the foot of the form is gone. Phone: one row with the cover
   as an 8rem aspect-video thumbnail and the "Checkout" pill, the title as the `h1` and one meta
   line ("9 lessons · audio · yours to keep", the lesson count through `pluralize`, "audio" only
   when a lesson has `audioCount > 0`). From `lg` (frame `max-w-5xl`): the summary column (pill,
   `h1`, the subtitle else the description clamped to 2 lines, the cover at the column's width,
   the meta line) and the payment panel at 28rem, not sticky. One cover element, moved by
   `lg:order-*`, so the page fetches one image at either width.
2. **The panel.** The error alert, then the price of the checked currency (`font-display`,
   `.marker`) with "One payment, no subscription" under it and the currency switch beside it;
   the receipt email; the consent; the button; the trust line (chips "Card", "PayPal", "Apple
   Pay", a lock and "Secure payment by lava.top. You come back here after paying."); the
   in-app-browser notice, unchanged. Removed: the lead line (its message is under the price),
   "Card, PayPal or Apple Pay" in the rows, the Russian-cards note, the receipt-email hint.
3. **The currency switch** is the same native radios (`name="currency"`) in a fieldset with a
   visually hidden legend, drawn as two joined 44px segments "€" and "$". Each radio is a
   transparent input covering its whole segment (so a tap anywhere on it, and Playwright's
   `check()`, reach the input), and its accessible name is its full price ("€19", "$21"). With
   one offer there is no switch: a hidden `currency` input and the price.
4. **Price and button label follow the checked radio with CSS `:has()`, no client JS.** Each
   offer has its own price span and button label (`[data-offer]`); the rules live in
   `app/globals.css` under `.checkout-form`, unlayered so they beat the Tailwind utilities. They
   sit inside `@supports selector(:has(*))`: where `:has()` is missing (an old in-app WebView)
   the server's preselected offer (`[data-initial]`) shows, so the price and the label are still
   right for the radio that starts checked, and the button keeps its normal look.
5. **The button is never `disabled`.** Until the consent box is ticked it only looks inactive
   (`--muted` fill, `--muted-foreground` text, no offset shadow, no lift) and "Tick the box
   above to continue" shows under it. The browser's `required` check and the route's
   `no_consent` stay the guard, and the button stays focusable. A disabled submit would hide
   the reason from a screen reader and, where `:has()` is missing, could never be re-enabled
   without client JS.
6. **The currency starts checked from the country.** `lib/payments/preferredCurrency.ts` maps
   `x-vercel-ip-country`: the 27 EU members, Iceland, Liechtenstein, Norway and Switzerland to
   EUR; any other two-letter code to USD; no header, a malformed value, or the user-assigned
   `XX`/`ZZ` ("unknown") to no preference, which keeps today's order (EUR first), so local and
   e2e runs behave as before. `initialCurrency` checks the preference when it is offered, else
   the first offer. Decided unattended: "known country" means any `^[A-Z]{2}$` code except
   `XX` and `ZZ` (Vercel documents no list of special values; treating every well-formed code as
   a country errs towards USD, which the buyer can switch). Euro-using places outside the EU and
   EEA (Montenegro, Kosovo, Andorra) get USD: the card names EU, EEA and Switzerland only.
7. **Short prices for buyers.** `formatPrice` takes a form: `"code"` (the default, `symbol`)
   for Studio's sales, where the owner reads codes ("US$21"), and `"short"` (`narrowSymbol`)
   for every buyer-facing price: EN "€19", "$21", "$19.50"; RU "19 €", "21 $". Callers: the buy
   page, the course page's buy link and the purchase page use `"short"`; `studio/sales/page.tsx`
   and `OrderRow.tsx` keep the default.
8. **Consent, shorter, still a DRAFT** pending the adviser (OPS-057, 0317 Decision 1): EN "Open
   the course right away. I understand this ends my 14-day right to withdraw." RU "Открыть курс
   сразу. Я понимаю, что так теряю право отказаться от покупки в течение 14 дней." A separate,
   unticked, required checkbox, `name="consent"`; no link beside it until the terms have a
   withdrawal section.
9. **The cover is next/image's srcset without next/image's client JS.** `<Image>` and even
   `getImageProps` from `next/image` put its client component in the page bundle, because
   `next/dist/shared/lib/image-external.js` requires `client/image-component` at module level.
   `app/components/serverImageProps.ts` (`server-only`) calls the two modules `getImageProps`
   itself calls (`get-img-props`, `image-loader`) with the bundler's `__NEXT_IMAGE_OPTS`, and the
   page renders a plain `<img>` with that `srcset` (`/_next/image?url=…&w=…`), `sizes` "(min-width:
   1024px) 520px, 128px", eager, `fetchpriority="high"`. Internal paths: a Next upgrade that
   moves them fails `tsc` or the build. **Superseded by 0328**: `app/components/PlainImage.tsx`
   replaces this helper and every `<Image>` on the English surface.

## Evidence

- Unit (`npm test`: 312 files, 3649 tests passed): `preferredCurrency.test.ts`, the card's
  table, printed by the test names: DE, FR, NO, IS, LI, CH, "de", " PL " -> EUR; RS, GE, RU, US,
  GB, ME -> USD; XX, ZZ, "", null, undefined, "DEU", "1A" -> null; 31 EUR countries;
  `initialCurrency` with and without a preference. `checkout.test.ts`: the code form ("US$5",
  "€5") and the short form ("€5", "$5", "$19.50", "5 €", "5 $").
- e2e (`npm run e2e -- e2e/checkout.spec.ts`, WebKit and Chromium at 360): 4 passed. The spec
  taps `/^Pay/`, checks the first radio is checked with no country header (the positive
  control), that checking the `$` radio changes the shown price to one starting with "$" and the
  button's accessible name to "Pay $…", and that "Cards issued in Russia" is absent. Every page
  in the flow printed 360/360.
- Screenshots (scratch Edge, `next start` against the local stack, `play-006-smoke` as
  `pay006-buyer`; not committed): `scrollWidth/innerWidth` 360/360 at 360x740 (EN light, EN light
  ticked, RU light, EN dark, RU dark ticked with $), 390/390 at 390x844 (EN and RU dark with an
  Instagram user agent, the notice showing; EN with $ ticked), 1280/1280 at 1280x800 (EN light,
  RU dark ticked), 1440/1440 at 1440x900 (EN dark, RU light with $). The button read "Pay €19",
  "Pay $21", "Оплатить 19 €", "Оплатить 21 $" for the checked radio, 52px tall; the radios'
  names were "€19"/"$21" and "19 €"/"21 $". Looked at: the price on the marker in both themes,
  the selected segment in the brand fill, the muted button and the hint until ticked, the
  two-column layout from 1280. The "before" was the old page at 390x844 (EN), 390/390.
- Not measured: the no-cover placeholder (the schema refuses a published course without a cover,
  `courses_published_requires_catalogue_fields`, so the fixture cannot lose it); the cover image
  itself on the local stack (Next's optimiser refuses the local stack's `127.0.0.1`, "resolved
  to private ip", as on the course hero); the "audio" word in the meta line (no seeded course on
  sale has audio); a real phone; a browser without `:has()`.

## Budget

`npm run budget:local`, `Supabase: http://127.0.0.1:54321 (--local: the local stack)`:

| route | before | after | budget |
|---|---|---|---|
| `/courses/play-006-smoke/buy` | 166.6 KB (170550 B) | 166.6 KB (170550 B) | 183 KB |
| `/courses/play-006-smoke/purchase?order=…f6` | 166.6 KB (170550 B) | 166.6 KB (170550 B) | 183 KB |
| `/courses/play-006-smoke` | 177.0 KB (181228 B) | 177.0 KB (181228 B) | 182 KB |

With `<Image>` (and again with `getImageProps` from `next/image`) the buy page measured
175824 B, +5274 B: its own chunk held `ImageConfigContext` and `fetchPriority`, 6047 B gzip
(Decision 9). The run's one OVER, `/courses/future-imperfect/applied-practice` 297.0 KB against
297 KB, was there before this change (0326's table).

## Revisit if

- The adviser's consent wording arrives (replace the draft in `checkoutCopy.ts`).
- The terms gain a withdrawal section: a "Why?" link beside the consent line.
- A Next upgrade moves `get-img-props` or `image-loader`, or `next/image` stops loading its
  client component at module level (then use `getImageProps` directly).
- Buyers in a euro country outside the EU and EEA ask for euros first.
