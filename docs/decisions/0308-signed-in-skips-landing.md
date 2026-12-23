# 0308 — Someone signed in skips the landing

Status: built, 2026-12-11, ad hoc (owner). No migration, no new dependency, no access change.
Extends 0117: its rule (an editor's `/` is `/studio` after a sign-in) now covers learners and later
visits too. 0117 Decisions 2, 4 and 5 stand.

**Changed by 0353 (2026-12-23):** owner call 2 is reversed. A learner with no course yet stays on the
landing; `/my` is for a learner who has one.

## Context

Owner, 2026-12-11: a learner who signs in still sees the landing. Show them their personal account
instead, to save clicks and redirects; the same for someone who comes back still signed in.

## Owner's calls (2026-12-11, asked in the session)

1. An author or admin who opens `/` while signed in goes to `/studio`, as after a sign-in.
2. A learner with no courses goes to `/my` as well, and its empty box offers the onboarding quiz.

## The cases

| Case | Lands on |
|---|---|
| Learner signs in from the landing's "Log in" (password, Google, Telegram) | `/my` |
| Editor does the same | `/studio` |
| Sign-in that carries a deeper `next` (lesson, invite, join, pass) | that page |
| Still signed in, opens `/`, with or without `fbclid` / `utm_*` | `/my`, editor `/studio` |
| Only the password is saved in the browser, the session is gone | the landing: a site cannot see a saved password |
| New account confirmed by email, or created with Google or Telegram, with no deeper `next` | `/my` |
| Password reset finished | `/my`, editor `/studio` |
| Signed in, opens `/login` or `/signup` with no `next` | `/`, then as above (two redirects) |
| Signed in, opens a course or lesson link | that page |
| Signed in, taps the wordmark on an English page | `/my`, an editor too |
| "View site" in Studio; "Home" on the English error page | the landing, `/?view=landing` |
| `/?level=…`, `?topic=…`, `?price=…` | `/courses` with the picks, as before (0277) |
| Signed in in the browser, opens the bio link in an app's own browser | the landing, if that browser keeps separate cookies |

## Decisions

1. **One rule.** `postSignInDest("/", isEditor)` is `/studio` or `/my`; any other `next` wins.
   `landingRedirect` applies the same rule to a visit. Both in `lib/postSignInDest.ts`.
2. **In the page, not in `proxy.ts`.** The destination needs the editor check, a database read that
   0117 Decision 2 kept out of the proxy. The page asks before any catalogue read; a visitor with no
   session pays no network call (`lib/signedInAccount.ts`).
3. **Other parameters don't keep the landing.** A link opened in an in-app browser can carry
   `fbclid`, so "only a bare `/`" would miss the main way in. Only `view=landing` does.
4. **`/?view=landing` is the landing by name** (`lib/landingView.ts`). Studio's "View site" needs it:
   a plain `/` sends an editor back to Studio. So does the error page: on a `/my` that failed, "Home"
   to `/` would load `/my` again.
5. **The wordmark goes to `/my`, not `/studio`, for an editor.** They are looking at the learner's
   side; `/my` carries the Studio row (0251).
6. **The rule applies only to a request with a user.** `/auth/after-sign-in` and `/auth/callback`
   keep `next` when there is none, or a signed-out person would go `/my` → `/login`.

## Accepted

- `landing_view` for a returning signed-in person is recorded at `/my`, or not at all for an editor
  (Studio has no beacon), so its counts at `/` become visitors only from this release. The redirect
  drops a `utm_source`, so that person's visit is classified by referrer.
- The dino game's door (0278) is on the landing, so a signed-in learner no longer comes across it.

## Measured

Local stack (`http://127.0.0.1:54321`), `npm run e2e`, WebKit and Chromium phones at 360px: 114 passed,
2 skipped (the two 1280px tests, Chromium only). `e2e/signedInHome.spec.ts`, the same in both engines:

| Request | Learner | Editor | Signed out |
|---|---|---|---|
| `/` | `307 /my` | `307 /studio` | no redirect |
| `/?fbclid=abc&utm_source=instagram` | `307 /my` | not measured | not measured |
| `/login` | `307 /`, `307 /my` | not measured | not measured |
| `/?level=B1` | `307 /courses?level=B1` | not measured | not measured |
| `/?view=landing` | no redirect | the landing, by "View site" | not measured |

`/my` with no courses: `scrollWidth/innerWidth` 360/360, EN and RU, both engines.
`npm run budget:local` (the same stack): every route within budget; `/` 197,839 B, phone 190,762 B; `/my`
179,448 B; `true-or-false` 273,836 B of 274,432 (273,783 in 0305's entry).

Google and Telegram sign-in, the emailed confirmation link and the finished password reset were not
driven end to end: the route tests cover the first two kinds, the reset has no test. Not measured: a
real phone, an in-app browser.

**Local runs.** The suite first failed in its sign-in setup, four full runs out of four, because `/my`
never answered. The server had sent requests on new connections and got no reply. A script with no app code showed the same:
after 150 s idle, 17 of 20 parallel requests to `127.0.0.1:54321` were lost and the gateway's log held
the other 103 of 120. So it is the laptop's path to the local gateway, not the app; why it drops them is
not established. `/my` meets it first because it reads more in parallel than the landing did. The
passing runs had a ping keeping the gateway busy.

## Revisit if

- Learners ask for the landing, or the dino's door, while signed in.
- The two-redirect `/login` case shows up often enough to matter.
- iPhone learners are signed out sooner than expected. Hypothesis, not verified: a password sign-in
  writes its cookie from page script (`@supabase/ssr`'s browser client), and Safari may cap such a
  cookie at about 7 days. `/auth/after-sign-in` could re-issue it from the server.
