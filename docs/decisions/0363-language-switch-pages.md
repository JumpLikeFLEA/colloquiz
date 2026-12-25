# 0363 — The EN/RU switch on the pages that already speak both languages

Date: 2026-12-25. Factory run `language-switch-pages` (docs/decisions/0356). The spec is
`.factory/language-switch-pages/spec.md`. Run 1 of the three the owner split 0361's "later runs"
item 1 into (owner, 2026-12-25): this run; then lessons, the lesson preview and `/runs` with
Russian lesson chrome (run 2); then sign-in, sign-up and reset (run 3). The owner merges it: it
edits checkout, purchase, package and pass pages and `docs/handoff.md`. No database change.

## Context

0361 put the switch on every Floyd page; 0362 built My learning's share. `/start`, `/dino`,
`/practice/a2|b1`, the course and package checkout and return pages, What's next, `/completed`,
`/join` and `/pass` already rendered the saved choice but had no switch. `/invite/<token>` was
English only (0107). `pageLangForPath` matched neither `/join/<t>` nor `/pass/<t>`, so their
`<html lang>` said Russian while the page rendered the saved choice, in English by default.

## Decisions

1. **The same switch, at My learning's size.** Every listed page's `BandTopBar` gets
   `toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />}`. One new module,
   `app/(english)/languageLabel.ts` ("Language" / «Язык»), rather than a label in each page's copy
   module. The course page, catalogue, landing and My learning headers are unchanged (0362 D2).
2. **The bar's existing layouts.** Signed in: `BandTopBar`'s two-row phone bar (row 1 logo and
   pill, row 2 back link and switch; with no back link, the switch alone at the right of row 2).
   Signed out: one row, logo, switch, back link. `/completed` has no pill. From `sm` the order is
   logo, switch, back link, pill (the course page's).
3. **`backIconOnPhone`, only where a row measured under 8px.** A new `BandTopBar` prop: below
   `sm` the one-row bar's back link shows only its arrow, its label kept as `aria-label` (the rule
   the bar already applies beside the pill). Measured signed out at 360px before the prop
   (dev server on the local stack, `e2e/headerSlack.ts`): `/dino` EN slack -33, RU -34; What's
   next EN -25 (RU 25); `/start` RU -5 (EN 38). Those three pages pass it. `/practice/a2|b1`
   measured exactly 8 in EN (23 in RU) and does not. The stacked bar ignores the prop.
4. **`pageLangForPath`** returns the saved choice for `/invite/<t>`, `/join/<t>` and `/pass/<t>`
   (one `LINK_PAGE` pattern, with and without a trailing slash); `/runs`, lessons and the lesson
   preview stay "en". This fixes `/join` and `/pass`'s `<html lang>`.
5. **The invite page in Russian.** `inviteCopy` becomes `Record<SurfaceLang, InviteCopy>` with the
   spec's Russian (pending partner review); the pill, the sign-out line and `LinkStatementCard`
   get `lang`. The tab title, the link preview's title and description and the share card's
   eyebrow stay one English export, `inviteMeta`: a link preview is cached per URL, not per
   reader (0137; the `/completed` precedent).
6. **State is kept by the re-render, not by new code.** The switch's Server Action re-renders the
   page in place (0080). `/start`'s answers are in the URL and Q1's checkboxes are uncontrolled
   with unchanged keys; `DinoGame` stays mounted and its loop reads the run from `gameRef`; the
   buy form's radios and consent box are uncontrolled; `SignedAudio` keeps its first URL in
   state. Nothing on these pages is keyed by language. A pending return page's meta refresh
   reloads with the new cookie.
7. **The e2e signs the buyer in once per engine** and hands each checkout test the session's
   cookies: in the first run, one of five trips through the login form on WebKit timed out on
   the form's own 15s wait (`scripts/fixtureSignIn.ts:28`).

## Measured

Local stack `http://127.0.0.1:54321`, seeded (copied from printed output):

- `npm run e2e -- e2e/languageSwitch.spec.ts` (WebKit iPhone and Chromium Pixel at 360px): "50
  passed (4.0m)" (2 sign-in setups, 24 tests per engine). Header slack at 360px after the change, signed out, both engines alike: `/start`,
  `/dino`, What's next 84 (EN and RU); `/practice/a2|b1` 8 EN, 23 RU; `/completed`, `/join`,
  `/pass`, `/invite` 122. As prog002 (two rows): `/start` 122 EN, 89 RU; `/dino` 61 EN, 60 RU;
  `/practice` 102 EN, 117 RU; `/completed`, `/join`, `/pass`, `/invite` 122. As the buyer, all
  four checkout pages 122. The switch 44px high on every route; at 1280px its x left of the back
  link and the pill (e.g. prog002 `/dino` switch x 723, buyer course buy x 889).
- `npm run viewport360`, dev server on the local keys, `--expect=EN --expect=RU` and a
  page-specific string, with and without `--cookie=colloquiz_landing_lang=ru`: 42 runs, every one
  `scrollWidth/innerWidth 360/360` and exit 0 — signed out on the nine public routes, as prog002
  on eight (What's next sends prog002 to the course page), as the buyer on the four checkout
  routes, each EN and RU.
- `npm run budget:local` ("Supabase: http://127.0.0.1:54321"): "All routes within budget.", no
  `budgetKB` changed. `/dino` 171.8 KB (189); `/start` 167.2 (174), `/start?g=talk&l=1&talk=1`
  167.2 (184); `/invite`, `/join`, `/pass` 167.2 (183); course buy and return, package buy and
  return 167.2 (183); `/courses/no-way/next` 167.6 (183); `/practice/a2`, `/practice/b1` 167.2
  (183); `/completed/future-imperfect` 167.2 (183).
- Full `npm run e2e`: "252 passed", "3 failed", "3 skipped". The failures: two WebKit tests in
  `myLearning.spec.ts` timed out in the login form (`scripts/fixtureSignIn.ts:28`, 15s), and
  `signedInHome.spec.ts` on Chromium found the error boundary («Что-то пошло не так») on `/my`.
  None of those pages is touched here; `npm run e2e -- e2e/signedInHome.spec.ts
  e2e/myLearning.spec.ts` then printed "64 passed".
- Intermittent, cause not established: one run of the new spec (49 passed, 1 failed) showed the
  same error boundary on Chromium when reloading the course return page in RU after the switch.
  The next run passed 50 of 50, and 30 switch-and-reload cycles on that page against the dev
  server showed the boundary 0 times with no error in the server log. Hypothesis, unverified:
  the same intermittent server error as `/my` above (the production server's output is not kept
  by `scripts/localServer.ts`, so its message was not seen).

## Not verified

- What's next signed in: no local fixture has finished `no-way`, so a signed-in learner is sent
  to the course page (`lib/whatsNext/server.ts:133`); "a playing recording keeps playing" is
  reasoned from `SignedAudio`'s state, not measured.
- A pending return page's meta refresh in the new language: the seeded return-page orders are
  failed, so no pending page was driven.
- The invite's pending, claimed, used, expired and revoked states in a browser: no local fixture;
  `app/(english)/invite/[token]/page.test.tsx` renders all eight under both languages.
- A real phone and an in-app browser.

## What would make us revisit it

Run 2 or 3 changing `BandTopBar` (lessons share it), partner edits to the invite's Russian, or a
page here whose header gains a control that pushes a 360px row under 8px.
