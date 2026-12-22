# 0349 — zod's translations out of the lesson pages' bundle

Status: decided 2026-12-22 (owner). Ad hoc, no board card; built from the owner's brief "stop
shipping zod's translations to lesson pages" and its patch (60 one-line import changes plus
`lib/zod.ts`), written against 0a3d306 and applied on 714d412.

## Context

After WRITE-012 (0313 Decision 22), `npm run budget:local` left 0 B on
`/courses/future-imperfect/applied-practice`: 304,128 B of 304,128.

The lesson player parses the lesson in the browser with zod, and every file took it as
`import { z } from "zod"`. That `z` object carries `z.locales`, zod's error messages in every
language it supports. The brief measured the effect in a cloud container (`next build` at 0a3d306,
zod 4.4.3, gzip level 6 of the entry chunks in the lesson page's client-reference manifest; not
`npm run budget`, which counts wire bytes and more chunks): entry chunks 98,731 -> 58,178 B, the zod
chunk 63,956 -> 23,394 B. This repo's own figures are below.

## Decisions

1. **`lib/zod.ts` is the one place app/ and lib/ take zod from.** It sets the English messages
   itself (`config(en())` from `zod/v4/locales`) and re-exports zod (`export * from "zod"`). Every
   value import becomes `import * as z from` that file: `@/lib/zod` in app/, a relative path in lib/
   (the unit test project has no `@` alias). `import type { z } from "zod"` stays: it ships nothing.
2. **Not a plain `import * as z from "zod"`.** By the brief's build (not re-run here), that saves
   the same bytes but also drops zod's English messages, on the server too: every "Invalid input:
   expected string, received number" becomes "Invalid input". Studio's lesson editor shows those
   messages as field errors and the course import's repair step reads them. No test would fail:
   Vitest removes no unused code, so only a build shows it. The mechanism, as an assumption from
   the package metadata and not traced in the bundler: zod's `package.json` says `"sideEffects":
   false`, so a namespace import that uses no locale lets the build drop the module that installs
   the English messages; this repo's package has no `sideEffects` flag, so the bundler keeps
   `lib/zod.ts`'s own `config(en())` call. What this repo did measure is that, with `lib/zod.ts`,
   the English messages are still there (Evidence).
3. **ESLint keeps it fixed** (`eslint.config.mjs`): `no-restricted-imports` forbids a value import
   of `z` or `default` from "zod", which also reports `import * as z from "zod"`, in app/ and lib/,
   except `lib/zod.ts` and tests; type-only imports are allowed (`allowTypeImports`). A later
   block's `no-restricted-imports` replaces an earlier one's for the same file, so the English
   surface's block lists its four packages (Recharts, KaTeX, Framer Motion, `@supabase/ssr`) plus
   zod, and a third block gives its tests the four without zod.
4. **The budget guard knows the signature** (`scripts/budget.ts`): "Неверный ввод" is in zod's
   Russian messages only (`zod/v4/locales/ru.js`), so it stands for all of `z.locales` on every
   signature-guarded route.
5. **The four CLI scripts under `scripts/`** that import `{ z }` from "zod" (voice-bench-claude,
   import-authored-questions, vocab-bench-translation, vocab-bench-meaning) stay as they are: they
   run in Node and are never bundled, and the rule covers app/ and lib/ only (owner).
6. **The three lesson limits come down** (owner), to the measured figure plus about 4.5%, rounded
   up to a whole KB (PLAY-012's precedent, 0057), so the space does not fill up unnoticed:
   true-or-false 269 -> 239 KB, true-or-false signed in 345 -> 319 KB, applied-practice
   297 -> 269 KB. No other route moved.

## Evidence (local stack, Supabase http://127.0.0.1:54321, `npm run budget:local`)

| Route | Before (B) | After (B) | Change (B) | Limit before -> after |
|---|---|---|---|---|
| /courses/future-imperfect/true-or-false | 275,302 | 234,128 | -41,174 | 269 -> 239 KB (228.64 KB x 1.045 = 238.93) |
| the same, signed in (prog002-learner) | 352,965 | 311,791 | -41,174 | 345 -> 319 KB (304.48 x 1.045 = 318.19) |
| /courses/future-imperfect/applied-practice | 304,128 | 262,954 | -41,174 | 297 -> 269 KB (256.79 x 1.045 = 268.35) |

Every other route in the guard, phone rows included, measured the same bytes before and after
(/login 295,463; / 193,198; /courses 178,820; /dino 175,366; /start 170,556; the course page
176,153; /my 174,504; /my/settings 204,639; and the rest at their before figures). The after
figures come from two runs of the same tree: in the first `/purchase` returned 500, in the second
the signed-in fixture's sign-in timed out; each of those two rows is taken from the run where it
loaded, and the 28 routes measured in both runs agree to the byte.

- **Strings in the build** (`grep -rl` over `.next`): before, "Неверный ввод" in 1 static chunk and
  5 server files; after, in 0 and 0. "Invalid input: expected " after: 1 static chunk and 6 server
  files, so the English messages stayed on both sides.
- **The guard, with a positive control**: the 60 import lines reversed (`lib/zod.ts`, the ESLint
  rule and the new signature kept) and rebuilt measured exactly the before figures, and the guard
  failed with `0yue2uhb_392-.js contains "Неверный ввод"` on true-or-false and applied-practice.
  The lines were re-applied, and the working tree's diff hash matched the one taken before.
- **Studio, on a built server, both builds**: staff-admin (play006-editor has no seat, so Studio is
  read-only for it) opened the true-or-false lesson's editor and saved with the prose block's
  `text` rewritten to a number: 422, and the editor drew "Invalid input: expected array, received
  number" on both builds; the lesson's versions stayed 1, so nothing was saved.
- **Scoring, signed out, both builds**: the true-or-false grid with row 1 wrong and the other seven
  right scored 88%, 7 of 8.
- **ESLint**, probed through stdin (no file written), each with a control: flagged in app/ and
  lib/: `import { z }`, `import * as z` and `import z` from "zod"; allowed: `import type { z }`,
  `import { ZodError }`, `import * as z from "./zod"`, tests and `lib/zod.ts`; Recharts, KaTeX,
  Framer Motion and `@supabase/ssr` still flagged on the English surface and its tests, Recharts
  not flagged on a Colloquiz route. (A first probe with ESLint 9's removed `unix` formatter
  passed everything on an error message; it was redone.)
- `npm run check` exit 0; `npm test` 328 files, 4,004 tests passed.
- Under the new limits, a fresh `npm run budget:local` (rebuilt) exited 0 with every route loaded:
  234,128 B of 239 KB, 311,791 B of 319 KB, 262,954 B of 269 KB.

## Open, not caused by this change

**`/courses/play-006-smoke/purchase?order=…` sometimes returns 500 in `budget:local`**: 2 of about 9
local runs on 2026-12-22 (one before this change, on the WRITE-012 tree; one after), each time
loading at 170,556 B on the next run. The budget log holds no error behind it, and it was not
investigated. Sign-in timeouts in local scripts (`waitForURL`) came and went the same day.

## Revisit when

- A lesson route needs more room: re-derive from `npm run budget:local`, never raise to match.
- zod changes how locales are bundled, or the English messages are set elsewhere: `lib/zod.ts` and
  this rule may become unnecessary.
- The lesson is parsed on the server, so the browser needs no zod at all (out of scope here; the
  brief estimated up to about 23 KB more).
- The `/purchase` 500 repeats often enough to block a budget run.
