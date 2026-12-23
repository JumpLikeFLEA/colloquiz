---
name: verify
description: How to build, run, and drive this app to verify changes end-to-end (Next.js + cloud Supabase, Windows)
---

# Verifying changes in colloquiz

## Static check first
- `npm run check` (= `tsc --noEmit && eslint .`). It exits 0 on a clean tree, so any output is something you introduced.
- Do this before starting the dev server: a lint error costs seconds to fix, a failed E2E run costs a real Supabase test user to clean up afterwards.
- `next lint` does not exist in Next.js 16 — use `npm run lint` / `npm run lint:fix`.

## Launch
- `npm run dev` (background) → http://localhost:3000. Ready when `/login` returns 200 (takes ~10-20s). It is `next dev --webpack` (docs/decisions/0285): the Turbopack dev server (`npm run dev:turbopack`) starts about 80 PostCSS worker processes once a browser asks for the CSS, which this laptop cannot hold. Production (`next build`, the budget, e2e) still uses Turbopack. The webpack dev server keeps its compile cache in memory (`next.config.ts`, 0285 "In-memory dev cache"), so after each restart every page compiles once from scratch. A check that fetches HTML only never compiles the CSS; drive a browser to see what a visitor triggers.
- Memory guard (docs/decisions/0285): `npm run dev`, `npm test`, `budget`, `budget:local` and `e2e` run under `scripts/memGuard.mjs`. It refuses to start (exit 3) below its start minimum (`npm run dev` 1,800 MB, `npm test` 2,048, the others 3,072) or beside another Next process, and kills the whole tree (exit 4) under its floor (`dev` 400 MB, the others 768) or past 40 processes, printing the largest processes. Before every start and after every exit it stops this repo's Turbopack PostCSS workers whose dev server is gone (49 of them once held 2.2 GB). Never start `npx next dev` / `npx vitest run` directly, never run a server and the test suite at the same time, and stop a dev server (`taskkill /T /F`) before the next heavy command. On a refusal or stop, report the printed numbers to the owner; do not set `MEMGUARD_OFF=1` or lower a limit on your own. To point the server at the local stack, pass the local URL and keys as env vars to `npm run dev -- -p <port>`. Killing a dev server can leave `.next/dev/types/*.ts` cut off mid-write, and `npm run check` then fails in `tsc` on those files (seen 2026-12-04): delete `.next/dev/types`, it is regenerated. The WSL VM is capped at 3 GB (`C:\Users\chern\.wslconfig`); after any `wsl --shutdown`, Docker's port forwarding can drop connections to `127.0.0.1:54321` (Next: `fetch failed`): `npx supabase@2.120.0 stop` then `start`.
- Cloud Supabase is configured in `.env.local` (project kumrlovftctxcbbbmnfy); `npm run dev` hits the real cloud project.
- A local stack also works (ANON-009, 2026-10-07): `npx supabase@2.120.0 start` (needs Docker), `npx supabase@2.120.0 db reset` (applies every migration), then `scripts/seed-local-fixtures.ts` with the local URL and keys passed as env vars — they take precedence over `.env.local`. Use it for RLS protocols and unapplied migrations.

## Budget (`npm run budget:local`, OPS-042, docs/decisions/0245)
- The one way to get a KB figure for EVERY route in `scripts/budget.ts`'s ROUTES is `npm run budget:local`. It reads the local stack's URL and keys from `npx supabase@2.120.0 status -o env` and builds and serves against them; the signed-in routes' fixture accounts and the seeded routes' data exist only on the local stack.
- Before it: `npx supabase@2.120.0 start`; `npx supabase@2.120.0 db reset` if a migration is pending locally; then seed. `npm run seed:local` alone refuses (it reads `.env.local`'s hosted URL), so pass the local values (Git Bash): `eval "$(npx supabase@2.120.0 status -o env | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"; NEXT_PUBLIC_SUPABASE_URL=$API_URL SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY npx tsx scripts/seed-local-fixtures.ts`. Never print the keys.
- Plain `npm run budget` serves against `.env.local` (hosted). Its public routes measure, but every `signInAs` route FAILs at once with the login form's answer and the fixture's email, and `/runs/…f1a0` 404s with the seed named. That is expected, not a regression.
- Every run prints `Supabase: <url>` (a hosted ref masked as `*.supabase.co`). Name it beside every figure you record: the local and hosted builds differ by about 1 KB on the same code (the URL and key are baked into the bundle).
- The build stamp records the Supabase URL and BUILD_ID; switching between `budget` and `budget:local`, or running `next build` yourself, makes the next run rebuild (several minutes). That is the guard working.

## Drive the UI (no Playwright in repo)
- Install Playwright in the session scratchpad (`npm i playwright`) and launch with `channel: 'msedge', headless: true` — uses system Edge, no browser download.
- Auth form field ids: `#name`, `#email`, `#city`, `#password`, `#confirmPassword`; submit is `button[type=submit]`.
- Routes: `/login`, `/signup` (unauthenticated); everything else redirects to `/login` via `proxy.ts` (this Next.js fork's middleware).

## 360px check (part of the default procedure)
Any change that adds or alters UI is measured at 360px before it is called verified, in every state the change introduces (signed out, signed in, empty and populated, and the saved RU choice where the page follows it).
- `npm run viewport360 -- --base=http://localhost:3000 [--as=email:password] [--cookie=colloquiz_landing_lang=ru] [--dark] --expect="<text the page must show>" /path ...` (`scripts/viewport360.ts`, system Edge via the repo's Playwright). It prints `scrollWidth/innerWidth` per path and lists elements that stick out; exit 1 on overflow, a non-2xx response, an empty page or a missing `--expect` text.
- Always pass `--expect` with text only the intended state shows. A login bounce or an empty state measures 360/360 too, and a check that passes on the wrong page is not evidence (CLAUDE.md, working agreement).
- States behind a click (an opened dialog, a `<details>`) are not reached by the script; open them in a scratch Playwright session and read `document.documentElement.scrollWidth` yourself.
- Git Bash rewrites a leading `/path` argument into a Windows path; set `MSYS_NO_PATHCONV=1`.
- Admin pages and Course access need no hand-made accounts on the local stack: the seed creates `staff-admin@example.com` (admin) and `staff-teacher@example.com` (teacher seat, edits `play-006-smoke`, linked to `staff-student-purchased@` showing "Purchased" and `staff-student-granted@` showing "given by an admin"), password `password123!`. The seed prints both learner-page paths.
- Vocabulary and Quiz fixtures, same password: `voc002-learner@example.com` has four words, two playable (the hub at `/my/quiz` shows Test and Match disabled, "Needs N words: save M more"); `voc010-quiz@example.com` has eight translated words, so every Quiz mode opens, including a 40-character phrase and a 100-character translation for Match's long tiles (docs/decisions/0347); `voc002-cap@example.com` is at the 1,000-word cap.
- Test users and fixtures follow the Admin API rules below and are deleted afterwards. Record the printed lines in the decision file or `docs/ui-decisions.md` entry ("Measured at 360px: ...").

## Test users: prefer the Admin API over the signup form
Unless the signup FLOW is what you are testing, do not drive `/signup`. Create the
user directly with the service-role key (`SUPABASE_SERVICE_ROLE_KEY` is in
`.env.local`), which sends no email and needs no confirmation round trip:

```js
const admin = createClient(URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
await admin.auth.admin.createUser({ email, password, email_confirm: true });
// ...drive the app, then:
await admin.auth.admin.deleteUser(id);
```

`email_confirm: true` marks the address confirmed on creation, so the account can
sign in at `/login` immediately. Set `profiles.role = 'admin'` with the same client
to test admin-gated routes. Delete the user (and any rows it created) when done —
this is a real shared cloud project.

## Gotchas
- Signing up through the FORM creates a REAL user and sends a REAL email. Use a plus-alias of a controlled inbox (e.g. `user+test@gmail.com`) and tell the user so they can delete the test user in the Supabase dashboard (Auth → Users).
- Supabase resend rate limit: re-submitting signup for the same email within ~60s shows "For security purposes, you can only request this after N seconds" in the form's error box. Wait 65s between signup attempts.
- There is NO restrictive project-wide email cap: the project sends through custom SMTP (Resend), not Supabase's built-in service with its ~2-4/hour limit. Confirmed 2026-07-29. Volume is still not free, so prefer the Admin API above.
- Email confirmation was found OFF in the cloud project on 2026-10-07 (a plain `signUp` returned a session with `email_confirmed_at` already set), so `/auth/confirm` is never reached by an email signup. The owner is turning it back on before launch. Re-derive it with one `signUp` before relying on either state.
- `/auth/confirm?token_hash=...&type=email` is the email-confirmation handler; invalid/missing params redirect to `/login?error=confirm_expired`. Testable with curl (`-w "%{http_code} -> %{redirect_url}"`).
- Email-link click-through CAN be automated on the local stack (ANON-014, 2026-10-07): set `enable_confirmations = true` in `supabase/config.toml`, `supabase stop && start` (data survives), sign up through the form, read the link from Mailpit (`http://127.0.0.1:54324/api/v1/search?query=to:<email>`, then `/api/v1/message/<ID>`), and `goto` it. Drive the browser on `http://localhost:<port>`, not `127.0.0.1`: `next dev` reports its origin as `localhost`, so `safeNext` rejects a `127.0.0.1` `next` as cross-origin and the chain differs from production. Revert config.toml afterwards.
- Full email-link click-through can't be automated (needs inbox access + the dashboard email template pointing at `/auth/confirm`).
