# 0365 — Sign-in, sign-up and password reset in the saved language, with the EN/RU switch

Date: 2026-12-25. Factory run `auth-language-switch` (docs/decisions/0356). The spec is
`.factory/auth-language-switch/spec.md`. Run 3 of the three the owner split 0361's "later runs"
item 1 into (owner, 2026-12-25); 0363 and 0364 were runs 1 and 2. The owner merges it: it edits
`app/(colloquiz)/(auth)/**`, `next.config.ts` and `docs/handoff.md` (`scripts/factory/policy.mjs`).
No database change, no migration, no new dependency.

**Status: the budget check (spec Acceptance 15) fails, so the run stopped there and reported.**
See "Budget" below. Everything else the spec lists was built and measured.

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
   `/signup`) and the `replaceState` calls are unchanged.

## Budget (Acceptance 15: fails, reported)

Local stack `http://127.0.0.1:54321`, seeded, `npm run budget:local` ("Supabase:
http://127.0.0.1:54321"). The base commit `5affdd9` with only the new `ROUTES` entry
(`/login?next=/`) added, and the head. Both runs print "All routes within budget." (the
`budgetKB` limits hold); the spec's growth limits do not:

| route | base | head | growth | spec limit |
| --- | --- | --- | --- | --- |
| `/login` | 292.3 KB (299,299 B) | 293.9 KB (300,979 B) | +1,680 B | 1,024 B: **over** |
| `/login?next=/` | 292.3 KB (299,299 B) | 293.9 KB (300,979 B) | +1,680 B | 1,024 B: **over** |
| `/` | 188.7 KB (193,184 B) | 188.7 KB (193,184 B) | 0 | 100 B |
| free lesson signed out (`/courses/future-imperfect/true-or-false`) | 229.5 KB (234,980 B) | 229.7 KB (235,167 B) | +187 B | 100 B: **over** |

The base figures were measured three times, identical each time. The new entry's `budgetKB` is
306 (292.3 + ~4.5%, rounded up).

What the overruns are, from diagnostic builds (each a full `budget:local`):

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
  `authErrorText` is about 190 B. Estimated offline from the built chunk, shorter copy keys would
  save about 160 B and moving the reset strings out of the login chunk about 85 B: not enough to
  reach 1,024.

Options for the owner (not taken, the spec says stop and report):

- accept the figures (raise the growth allowance for this run to the measured +1,680 / +187);
- keep a dead `signup/page.tsx` beside a `beforeFiles` rewrite, which would keep the lesson's
  chunking as it was (diagnostic above) at the cost of an unreachable page;
- shrink the copy plumbing (short keys, a reset-only module): about 250 B, still over.

## Measured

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

- The full `npm run e2e`: not run, because the run stopped at the budget. Only
  `e2e/authLanguage.spec.ts` was run (with the setup project).
- A real phone and an in-app browser; Telegram and Google sign-in in Russian (the buttons are
  drawn, not pressed).
- Supabase codes other than `invalid_credentials` in a browser (render-tested only).

## Revisit when

- The owner decides the budget question above.
- `/auth/confirm` and `/auth/callback` send their failures to `/login` without `next=/`
  (`app/auth/confirm/route.ts:71-74`, `callback/route.ts:55`), so those land on the Colloquiz entry
  in English: proposed as its own card (failure redirects keep the Floyd entry).
