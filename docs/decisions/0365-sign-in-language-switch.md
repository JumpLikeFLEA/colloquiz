# 0365 — Sign-in, sign-up and password reset in the saved language, with the EN/RU switch

Date: 2026-12-25. Factory runs `auth-language-switch`, which built it and stopped at the budget,
and `auth-language-switch-2`, which took the owner's budget decision, ran the full gate and the
reviews (docs/decisions/0356). The specs are `.factory/auth-language-switch/spec.md` and
`.factory/auth-language-switch-2/spec.md`. Run 3 of the three the owner split 0361's "later runs"
item 1 into (owner, 2026-12-25); 0363 and 0364 were runs 1 and 2. The owner merges it: it edits
`app/(colloquiz)/(auth)/**`, `next.config.ts` and `docs/handoff.md` (`scripts/factory/policy.mjs`).
No database change, no migration, no new dependency.

**Status: the owner accepted the budget figures (2026-12-25), and the head measures within them.**
See "Budget" below.

## Context

Before this run every string on `/login`, `/signup` and `/reset-password` was English and inline,
nothing read the `colloquiz_landing_lang` cookie (0135 fixed the English entry in English, "owner
choice over following the EN/RU cookie"), and the paper frame's header held only the Floyd logo.
0361 made the switch a rule for every Floyd page; sign-in was the last gap.

## Decisions

1. **The rule.** The Floyd entry is exactly what already shows the paper look: `/login` or
   `/signup` where `isEnglishSurfaceEntry(next)` is true, and `/reset-password` for everyone (it
   always draws the frame, 0222 D1). It reads the saved choice and shows the switch. Everything
   else (no `next`, or a `next` that is `/app` or under it) is the Colloquiz entry: English, no
   switch, DOM unchanged, whatever the cookie says. **0135's fixed English now covers only the
   Colloquiz entry.** With no cookie the Floyd entry is English, so a Colloquiz user resetting a
   password sees what they saw before.
2. **The switch.** `PaperAuthFrame` takes `lang` and an optional `toggle`; the header is one row,
   the logo on the left where it was, the shared `LanguageToggle` (`LANGUAGE_LABEL`, `tall`, 44px)
   on the right, at every width. The page makes the toggle (`floydAuthProps.tsx`, server only).
3. **How Russian travels (0364 D4).** The English strings moved verbatim into
   `app/(colloquiz)/(auth)/authCopy.ts`, the screens' default. The Russian twin `authCopyRu.ts` is
   imported only by `floydAuthProps.tsx` (the three pages' helper), which hands it as a prop for
   "ru" on the Floyd entry. It reuses `signupOfferCopyRu`'s consent, link nouns, consent error,
   Telegram button, divider, submit labels, "Check your email" title and generic error. The offer's
   consent line has no full stop; the auth line appends one, as its English twin has.
4. **Byte-identical English.** Lines with links or the email are `{slot}` templates, drawn by
   `authTemplate.tsx`'s `templateNodes`, which makes each text piece's leading and trailing space a
   text node of its own: the shape the hand-written JSX had. The server render puts `<!-- -->`
   between adjacent text nodes, so anything else would have changed the Colloquiz panel's HTML.
   It splits the line itself rather than through `lib/alliengll/templateParts`: importing that
   module (shared with the lesson's sign-up offer) cost `/login` 122 B (301,101 B against
   300,979 B, local stack).
5. **Errors by name.** Error state is a key (`passwordsMismatch`, `consentRequired`, `generic`,
   `confirm_expired`, `oauth`, `recovery_expired`) or Supabase's `{ code, text }`;
   `lib/authErrorText.ts` words it in the copy of the moment. Russian words seven Supabase codes;
   any other code, and every code in English, shows Supabase's text as before. `/login` passes the
   `?error=` key (own keys only: `?error=toString` used to find `Object.prototype`'s function).
   `loginNotice(notice, next, lang)` gives the Russian notices on the Floyd entry.
6. **"Back to sign in"** after "Check your email" builds its URL as the toggle does (`/login`, plus
   `?next=` when there is one), so a later switch keeps the paper look. A bare Colloquiz `/login`
   stays `/login`.
7. **`<html lang>`.** The frame puts `lang` on its root element and, while mounted, on
   `document.documentElement`, putting the old value back on unmount. The Colloquiz root layout
   (`lang="en"`) is untouched; React leaves the attribute alone on the switch's re-render because
   the layout's own value does not change.
8. **The hazard, measured: `/signup` is served by the login route.** The spec's hypothesis (Next's
   patched `replaceState` keeps the old tree, a Server Action posts to the new URL) held.
   `e2e/authLanguage.spec.ts` 8(b) written first and run without a fix: **failed on both engines**
   (WebKit iPhone and Chromium Pixel at 360px): after "Sign up" turned `/login?next=/` into
   `/signup?next=/`, a switch to RU rendered the signup segment fresh, heading «Создать аккаунт»
   but `#name` empty ("Expected: "Anna Typed" Received: """). With the fix (`signup/page.tsx`
   deleted, `next.config.ts` rewrites `/signup` to `/login?mode=register`, the query passing
   through; `login/page.tsx` reads `mode=register`): **8(b) passed on both engines**, all 30 of the
   spec's tests passing. Visible URLs, `proxy.ts` (it runs before rewrites and still sees
   `/signup`) and the `replaceState` calls are unchanged. The owner kept the rewrite and the
   deleted page (2026-12-25): never an unreachable page beside a rewrite.
9. **The rewrite against `proxy.ts` and `next.config.ts` (run 2's review focus).** Next runs
   `redirects`, then the proxy, then the rewrites (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`,
   "Execution order"; a `rewrites()` that returns an array is `afterFiles`, applied because no
   `/signup` file exists any more). So the proxy still sees `/signup`: it is in `authRoutes`
   (`proxy.ts:67`), so a signed-in visitor is still bounced (`proxy.ts:133`) and a signed-out one is
   never sent to `/login`; it is not in `publicRoutes`, as before; `x-colloquiz-pathname`
   (`proxy.ts:11`) carries `/signup`, read only by the English layout, which these routes are not
   under. No redirect in `next.config.ts` matches `/signup` (the moved `s` segment is
   `/s/:path*`, a whole segment). The two owner checks are e2e tests (spec Acceptance 17, both
   engines): signed in, `/signup?next=/my` lands on `/my` and `/signup` lands on `/my` (printed
   "signed in /signup landed on /my"); signed out with the cookie at `ru`,
   `/signup?next=/app/s/x` (the share page's link, `app/(colloquiz)/(main)/app/s/[token]/page.tsx:112`)
   is the Colloquiz entry in sign-up mode, English, no switch, `html[lang=en]`, URL kept.

## Budget (Acceptance 15)

**Owner decision (2026-12-25): the figures are accepted.** It replaces the first run's growth
limits (1,024 B on `/login`, 100 B on the free lesson). `/login` and `/login?next=/` may grow by up
to 1,700 B over the base, the signed-out free lesson by up to 200 B, and `/` stays unchanged. The
reasons (the owner was shown them): sign-in is not on the path from a social video to the first
lesson, and the lesson's 187 B is the deleted `signup/page.tsx`, whose only alternative was a dead
page beside the rewrite.

Local stack `http://127.0.0.1:54321`, seeded, `npm run budget:local` ("Supabase:
http://127.0.0.1:54321"). The base is `5affdd9` with only the new `ROUTES` entry
(`/login?next=/`) added, measured three times in the first run, identical each time. The head was
re-measured in run 2 and printed "All routes within budget.":

| route | base | head (run 2) | growth | owner's limit |
| --- | --- | --- | --- | --- |
| `/login` | 292.3 KB (299,299 B) | 293.9 KB (300,979 B) | +1,680 B | 300,999 B |
| `/login?next=/` | 292.3 KB (299,299 B) | 293.9 KB (300,979 B) | +1,680 B | 300,999 B |
| `/` | 188.7 KB (193,184 B) | 188.7 KB (193,184 B) | 0 | unchanged |
| free lesson signed out (`/courses/future-imperfect/true-or-false`) | 229.5 KB (234,980 B) | 229.7 KB (235,167 B) | +187 B | 235,180 B |

`/` printed 193,184 B, the base figure, so the environment had not changed. The new entry's
`budgetKB` is 306 (292.3 + ~4.5%, rounded up) and stays. Run 2's budget build was the one
`npm run e2e` made at the start of the run ("Reusing .next: sources and Supabase URL unchanged");
the only source edits after it began were two doc comments in `authCopy.ts` and `authCopyRu.ts`.

What the growth is, from the first run's diagnostic builds (each a full `budget:local`):

- **The free lesson's +187 B is the route deletion of Decision 8, not new code.** With
  `signup/page.tsx` put back (and everything else as at the head) the lesson measured 234,980 B,
  the base figure exactly. Without it, the lesson's two changed chunks hold the same modules (raw
  sizes 31,824 + 25,793 B at the base, 36,628 + 20,989 B at the head: 57,617 B both), regrouped
  by Turbopack between them, and compress 186 B worse. Neither the switch (a build without
  `LanguageToggle` on sign-in: lesson 235,166 B), nor `templateParts` (235,167 B), nor the frame's
  `"use client"` (235,167 B) moved it.
- **`/login`'s +1,680 B is the switch plus the copy plumbing.** Without `LanguageToggle` on sign-in
  `/login` was 300,650 B (+1,351 with `templateParts` still imported, so about +1,230 without it):
  the switch costs about 450 B. The AuthScreen module alone grew from 6,519 B to 7,330 B gzipped
  (the copy object's key names and `c.*` reads, the template helper, the frame's `lang` effect);
  `authErrorText` is about 190 B. Shorter copy keys and a reset-only module, estimated offline at
  about 250 B together, are not built (the owner's spec: no trimming beyond the accepted figures).

## Measured

Run 2 (`factory/auth-language-switch-2`, head = the first run's `e6c81bd` plus Acceptance 17 and
these docs):

- `npm run check` exit 0. `npm test`: "Test Files  368 passed (368)", "Tests  4477 passed (4477)".
- The full `npm run e2e` (local stack, WebKit iPhone and Chromium Pixel at 360px) ran to the end:
  "308 passed", "2 failed", "4 skipped" (314 tests). `e2e/authLanguage.spec.ts` passed all 32 of
  its tests in it (16 per engine, the four new Acceptance 17 runs included). The two failures:
  - WebKit, `e2e/signedInHome.spec.ts:63` (learner sign-in from the landing): the login form's
    submit did not navigate within the 30s test timeout (`page.waitForURL`, line 38; the snapshot
    shows the form still loading, buttons disabled).
  - Chromium, `e2e/myLearning.spec.ts:132`: the same in `scripts/fixtureSignIn.ts:28`, on plain
    `/login` (the Colloquiz entry, whose form panel is byte-identical to the base, Acceptance 13).
  - Both are the intermittent sign-in timeout already recorded at the base: 0363 "Measured" (two
    WebKit `myLearning.spec.ts` tests timing out at `scripts/fixtureSignIn.ts:28`) and 0364
    "Measured" (the run of `5affdd9` itself: "the buyer's login form timing out
    (`scripts/fixtureSignIn.ts:28`, the 0363 D7 intermittent)"). The submit path after a successful
    sign-in (`AuthScreen.tsx`, `signInDestDependsOnRole` then `window.location.assign` or
    `router.push`) is unchanged by this branch.
  - `npm run e2e -- e2e/signedInHome.spec.ts e2e/myLearning.spec.ts` then printed "63 passed",
    "1 failed": both tests above passed, and `myLearning.spec.ts:367` on Chromium hit the error
    boundary («Что-то пошло не так») on `/my/notebook` in RU, the intermittent 0363 records on
    `/my` in `signedInHome.spec.ts` and on the course return page, cause not established there
    either (`/my/notebook` is not touched here). Then
    `--repeat-each=4` on both engines: `signedInHome.spec.ts -g later.visit` "26 passed" and
    `myLearning.spec.ts -g Notebook` "26 passed" (setup included), every one of the three tests 4
    of 4 on each engine.
- Acceptance 5 on run 2's build: `rg -l -F` for «С возвращением» and «Ссылка устарела» under
  `.next/static` printed nothing; under `.next/server` both are found.
- `npm run viewport360` against the dev server on the local keys: the 14 runs of Acceptance 14,
  each with its state's `--expect`, every one `scrollWidth/innerWidth 360/360` and exit 0.
- Screenshots at 360 and 1280 in `.factory/auth-language-switch-2/shots/`, each printed 360/360 or
  1280/1280, `html lang=ru` on every Floyd RU screen and `lang=en` on plain `/login` with the
  cookie at `ru`.
- Acceptance 13 (byte-identical Colloquiz form panel) was measured in the first run, below, and not
  re-measured: since `e6c81bd` this branch changed only comments, the e2e spec and docs.

The first run:

- `e2e/authLanguage.spec.ts` (`npm run e2e -- e2e/authLanguage.spec.ts`, WebKit iPhone and
  Chromium Pixel at 360px): "30 passed". Header slack at 360px "Floyd + Language" and "Floyd +
  Язык": need 267 / box 360, slack 93, on `/login?next=/`, `/signup?next=/`, `/reset-password`
  signed out and as prog002, both engines alike. The switch 44px high; at 1280px logo x 144..377
  y 20, switch x 1042. Every `measure` printed `scrollWidth/innerWidth 360/360`.
- Acceptance 13: plain `/login`'s and `/signup`'s form panel `outerHTML` captured from the base
  build and the head build (production, `next start` on the local stack), 360 and 1280, no cookie
  and `ru`: 8 of 8 IDENTICAL (6,679 and 10,981 characters).
- Acceptance 5: after `next build`, `rg -l -F` for «С возвращением» and «Ссылка устарела» under
  `.next/static` printed nothing; under `.next/server` both are found.
- `npm run viewport360` against the dev server on the local keys, each with a state-specific
  `--expect`, without a cookie and with `--cookie=colloquiz_landing_lang=ru`: 14 runs, every one
  `scrollWidth/innerWidth 360/360` and exit 0 (`/login?next=/`, `/signup?next=/`,
  `/login?next=/&error=recovery_expired`, `/login?next=/&notice=account_deleted`,
  `/reset-password` signed out and `--as` prog002, plain `/login` with "Welcome back").
- `npm test`: "Test Files  368 passed (368)", "Tests  4477 passed (4477)".
- Screenshots at 360 and 1280 in `.factory/auth-language-switch/shots/`.

## Not verified

- Why the sign-in timeout and the `/my` error boundary happen intermittently in long e2e runs:
  the production server's output is not kept by `scripts/localServer.ts` (as 0363 says).
- A real phone and an in-app browser; Telegram and Google sign-in in Russian (the buttons are
  drawn, not pressed).
- Supabase codes other than `invalid_credentials` in a browser (render-tested only).

## Revisit when

- A later change pushes `/login` past 300,999 B or the signed-out free lesson past 235,180 B
  (this run's accepted figures plus the owner's allowance).
- Someone proposes giving `/signup` its own page again: re-run 8(b) first (Decision 8).
- `/auth/confirm` and `/auth/callback` send their failures to `/login` without `next=/`
  (`app/auth/confirm/route.ts:71-74`, `callback/route.ts:55`), so those land on the Colloquiz entry
  in English: proposed as its own card (failure redirects keep the Floyd entry).
