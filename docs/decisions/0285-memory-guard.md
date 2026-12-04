# 0285 — A memory guard around the commands that compile or test

Ad hoc (owner, 2026-12-04), raised during the "Fill the gaps" drag-exercise change, after the
owner's laptop stopped responding with "a huge amount of node processes" for the second time
(the first is the "avoid-next-dev-process-storm note" cited by the AUTH-028 entry in
docs/ui-decisions.md, which was never written down: docs/audits/2026-12-03-A.md, A6).

## Context

The session had run the full `vitest run`, then started `next dev` against the local stack and
requested one lesson route. The dev log (session scratchpad `dev.log`, not kept) reads
"Compiling /courses/[courseSlug]/[lessonSlug] ...", then several interleaved copies of
"Fatal process out of memory: Re-embedded builtins: set permissions" and "MemoryChunk
allocation failed during deserialization", from processes whose heap was about 5 MB. A process
that dies with a 5 MB heap did not run out of heap: Windows refused it memory at startup. That
happens when free commit (commit limit minus committed memory) reaches 0, and from then on
every new process fails the same way.

The machine, read with `Get-CimInstance` on 2026-12-04: 16 logical CPUs, 15.3 GB RAM, a 1 GB
page file, so a commit limit of 16.3 GB. Standing consumers: the Docker/WSL VM (`vmmemWSL`,
which hosts the local Supabase stack) 4.8-4.9 GB, the editor and three Claude Code processes
about 3 GB together, Defender 0.44 GB. Free commit before each measurement below was 2.2-3.5 GB.

## Measured (2026-12-04, this laptop)

Every run sampled free commit and the node process count; the probe scripts were session
scratch files, the guard runs are `scripts/memGuard.mjs`.

| What | Free before | Used at most | Processes |
|---|---|---|---|
| `next dev`, cold, one request to `/courses/play-006-smoke/gaps-lesson` (watchdog stopped it at 394 MB free) | 2,304 MB | 1,910 MB | +5 node |
| the same, completed (200 in 8,072 ms) | 2,244 MB | 1,727 MB | +6 node |
| the same, `.next/dev` removed first (200 in 9,150 ms; guard stopped it at the 500 MB floor) | 2,712 MB | 2,273 MB | 6 in tree |
| the same, `turbopackPluginRuntimeStrategy: "workerThreads"` | 2,637 MB | 2,117 MB | |
| the same, `turbopackMemoryLimit` 512 MB | 2,503 MB | 2,039 MB | |
| `vitest run`, default workers (15); guard stopped it at the 500 MB floor | 2,721 MB | over 2,260 MB | 18 in tree |
| `vitest run --maxWorkers=4`, 265 files passed, 108 s (61 s with 15 workers) | 2,694 MB | 1,562 MB | 8 in tree |
| `npm test` (guard, `maxWorkers: 4` in config), 265 files passed | | lowest free 943 MB | 6 in tree |

At the 2,273 MB compile, the next-server process held 1,318 MB and each `.next/dev/build/postcss.js`
child (Turbopack's Node evaluation of the Tailwind PostCSS plugin) about 177 MB.

## Cause

Neither command leaks or forks without limit. Each one needs about 2 GB of commit, the laptop
has 2-3.5 GB free while Docker and the editors run, and two of them back to back, or one with
a slightly larger compile, take free commit to 0. After that, every process Turbopack or vitest
starts dies at birth with the message above, and the failures are what the owner saw as a
flood of node processes. The 1 GB page file is what makes the margin so thin: Windows' default
system-managed page file would raise the commit limit by several GB.

## Options

1. A Next setting that makes a compile smaller. Measured and rejected: `workerThreads` saved
   156 MB and the memory limit 234 MB against the default run, both within the spread of the
   default's own runs (1,727-2,273 MB).
2. Cap vitest's workers. Measured: 4 workers peak at 1,562 MB against over 2,260 MB, for 47 s
   more per full run.
3. A guard in front of every npm script that compiles or tests: refuse to start below a
   free-commit minimum or beside another Next process, and kill the whole process tree when
   free commit falls under a floor or the tree passes a process cap.
4. A larger page file. Owner's machine setting; recommended, not something the repo can do.

## Decision

2 and 3, and 4 recommended to the owner.

- `vitest.config.mts`: `maxWorkers: 4`, which also covers a bare `npx vitest run`.
- `scripts/memGuard.mjs`, with its decisions in `scripts/memGuardPolicy.mjs` (tested). One
  long-lived PowerShell sampler reads free commit and the process table every 500 ms; a guard
  that started a process per sample would add to the problem. On a stop it kills the tree
  first, then prints the largest processes (listing them takes about a second, during which a
  test allocation kept growing: measured while building it). Exit codes: 3 refused, 4 stopped.
- `npm run dev`, `test`, `budget`, `budget:local` and `e2e` run under it. Start minimums:
  3,072 MB (the default; a cold compile used up to 2,273 MB) and 2,048 MB for `npm test`
  (1,562 MB with 4 workers). Floor 768 MB, process cap 40. A command given `--url=` (budget,
  e2e) measures a server that is already running, so the "another Next process" refusal is
  skipped for it.
- Off Windows (CI, Vercel) the guard only runs the command. `MEMGUARD_OFF=1` skips it, and
  `MEMGUARD_START_MIN_MB`, `MEMGUARD_FLOOR_MB`, `MEMGUARD_MAX_PROCESSES` override the limits.
- Sessions start servers and test runs only through these npm scripts, never `npx next dev`
  or `npx vitest run` directly, and never two of them at once (CLAUDE.md, verify skill).

Not measured: `next build` (inside budget and e2e) has no figure of its own; it runs under the
default start minimum and the floor. The sampler's 500 ms tick lets a fast allocation pass the
floor before the stop: the test allocation (500 MB/s) went 354 MB under it (2,312 against 2,666), which the 768 MB
floor absorbs.

## Revised the same day: orphans, the dev limits, a WSL ceiling (owner)

The owner could not start `npm run dev` under the 3,072 MB minimum and cannot close more
programs, and chose to lower the dev limits and cap the WSL VM.

**Orphans: the flood itself.** At 13:0x, with no server running, 49 `node.exe` processes held
2,198 MB: every one was `D:\Git\colloquiz\.next\dev\build\postcss.js <port>` (ports
49820-49882), all started between 12:50:39 and 12:50:41 by one parent, pid 16480, which no
longer existed. These are Turbopack's PostCSS workers, left behind when their dev server died.
`taskkill /T` follows parent links, so once a server is gone its workers are in no tree and
nothing stops them. Who started that server was not established; it was not this session's
last server, which left 0 node processes when stopped. After they were stopped, free commit
rose to 3,759 MB.

- The guard now sweeps this repo's PostCSS workers whose parent is gone, before every start
  and after every exit, and prints how many and how much (`orphanWorkers`, tested; another
  project's workers are never matched). Checked with a fake worker whose parent had exited:
  "before starting, stopped 1 PostCSS workers left by a dev server that is gone (18 MB)",
  0 left. The first version ran the sweep before a module constant it reads was initialised
  and swallowed the error; a failed sweep now prints its reason.
- `npm run dev` has its own limits: start minimum 1,800 MB, floor 400 MB (`--start-min`,
  `--floor`). An earlier run with those values compiled the lesson route and left 742 MB
  free. The floor's margin against the 354 MB overshoot is thin; if it is crossed the server
  is stopped and its workers swept, which costs a restart, not the machine.
- `C:\Users\chern\.wslconfig` (outside the repo): `[wsl2] memory=3GB`, then `wsl --shutdown`.
  `vmmemWSL` went from 4,908 MB to 3,141 MB. After the restart Docker's port forwarding to
  Kong dropped every connection (Next: `fetch failed`); `npx supabase@2.120.0 stop` and
  `start` fixed it (REST 200). `supabase_vector` (log shipping) keeps restarting because it
  cannot list containers; the app does not use it, and whether it did this before the
  ceiling is not known.
- Measured after all three: `npm run dev` started at 3,429 MB free, served the lesson, `/`
  and `/courses` (200 each), used 1,343 MB (lowest 2,086 MB free), at most 5 node processes;
  0 left after it was stopped. The `.next/dev` cache was warm; a cold one needs up to 2,273 MB.

## Measured with a browser: the worker flood (owner's run, then reproduced)

The owner's `npm run dev` (dev limits, WSL ceiling in place) stopped on "Compiling / ..." with
"51 processes in the tree (cap 40)", then "after exit, stopped 71 PostCSS workers left by a dev
server that is gone (3989 MB)", lowest free commit 898 MB. The earlier 49 orphans were the same
thing: the owner's previous attempt, stopped by the guard (owner, 2026-12-04). The measurements
above missed it because they fetched HTML only; the workers start when a browser asks for the
page's CSS. The project has one CSS file of its own (`app/globals.css`), so the count is
Turbopack's doing, not the number of files.

Reproduced with headless Edge loading `/` under the guard on port 3100 (session scratch
`browserprobe.cjs`), each from about 3.4-3.7 GB free:

| Dev server | Page | PostCSS workers at peak | Used at most |
|---|---|---|---|
| Turbopack, default | stopped: 55 processes in the tree; 59 orphans (3,315 MB) swept | 81 | 2,536 MB |
| Turbopack, `turbopackPluginRuntimeStrategy: "workerThreads"` | timed out at 240 s, log stuck at "Compiling /" | 0 (threads) | 2,819 MB |
| `next dev --webpack` | 200 in 21,168 ms | 0 | 2,287 MB (lowest 1,316 MB free) |

Webpack runs PostCSS inside its own process, so there is no pool to multiply. Production builds
are unaffected (`next build` and the budget still use Turbopack).

**Decision (owner, 2026-12-04): `npm run dev` is `next dev --webpack`**, under the same guard
and dev limits; `npm run dev:turbopack` keeps the Turbopack dev server for when a Turbopack-only
difference has to be looked at. The cost: dev and production now use different bundlers, so a
difference only Turbopack shows (CSS order, a loader) surfaces in the budget run or on Vercel,
not in local dev.

Checked after the switch, one webpack dev server, headless Edge, five routes in turn: `/`,
`/courses`, `/start`, `/login` and `/dino` all 200 (5.7-15.4 s each, cold), 0 PostCSS workers,
0 node processes left. From 2,804 MB free it used 2,398 MB, lowest 406 MB: four routes later
it was 6 MB above the dev floor. Webpack's memory grows with each route it compiles, so a longer
session on this machine will meet the floor; the guard then stops the server (a restart, not a
crash). `experimental.webpackMemoryOptimizations: true` did not help (2,812 MB on the same five
routes, from a cold cache after the config change) and was not kept. A larger page file remains
the fix that removes the squeeze.

## In-memory dev cache, and the page file (owner, 2026-12-04, later)

The owner's `npm run dev` was still stopped soon after it started. Measured in this session:

**Commit, not RAM, is what runs out.** With nothing running: 6,478 MB of physical memory free
but 4,905 MB of free commit (commit limit 17,084 MB = RAM plus a 1,390 MB system-managed page
file). After six routes in the browser pane, the webpack dev server held 4,400 MB of commit
and 1,801 MB of working set. The System log has three "low virtual memory condition" events
(Resource-Exhaustion-Detector 2004) on 2026-11-29. A system-managed page file grows only after
commit has run out; the allocations made at that moment have already failed.

**Where the webpack server's commit goes.** In a run whose disk cache was already partly
filled, commit went from 1,487 MB to 4,378 MB between two samples 2.6 s apart, about a minute
after the last compile, with the working set going from 1,273 to 1,568 MB, and stayed there.
That is webpack writing its on-disk cache (`.next/dev/cache/webpack`, gzip in dev:
`node_modules/next/dist/build/webpack-config.js` 1923-1937); with the memory cache there is no
such jump (table below). Next already gives the dev server
a heap limit of half the RAM when NODE_OPTIONS sets none (`next/dist/cli/next-dev.js`
225-230), and webpack's own memory cache is already 0 generations in dev.

Measured with a Playwright walk (session scratch `devmem.mjs`): each route once, then again,
then 75 s idle, `.next/dev/cache/webpack` removed before each run, from 4.6-4.8 GB free.

| Dev server variant | Routes | Peak server commit | Lowest free | First pass |
|---|---|---|---|---|
| disk cache (as before) | 7 | 2,825 MB | 1,628 MB | 28,038 ms |
| disk cache, `--max-old-space-size=3072` | 7 | 2,938 MB | 1,525 MB | 30,016 ms |
| disk cache without gzip | 7 | 2,078 MB | 2,088 MB | 29,126 ms |
| memory cache (`cache: { type: "memory" }`) | 7 | 1,647 MB | 2,171 MB | 26,028 ms |
| disk cache, two runs | 8 (with a lesson) | 3,288 / 3,172 MB | 1,231 / 1,086 MB | 36,832 / 43,538 ms |
| memory cache, two runs | 8 (with a lesson) | 1,860 / 1,867 MB | 1,831 / 1,766 MB | 34,742 / 34,656 ms |

The second pass took 6.2-7.0 s (7 routes) and 9.0-9.6 s (8 routes) in every variant. Every
route answered 200 and no run passed 7 node processes. The cost of the memory cache is the
restart: nothing survives it, so each page compiles once from scratch. One run each: 7 routes
took 19,912 ms from a warm disk cache and 26,028 ms with the memory cache.

**Turbopack's workers cannot be capped from outside.** Next 16.2.6's config has
`turbopackMemoryLimit` only (no help, above), and the only pool-related environment variable
in the Turbopack binary is `TOKIO_WORKER_THREADS`, Turbopack's Rust thread count. With it at 2,
`dev:turbopack` reached 72 node processes, free commit fell from 4,750 to 1,199 MB, the guard
stopped it at 50 in the tree within 15 s of the first request, and it swept 39 PostCSS workers
(2,193 MB) that `taskkill /T` had missed. A guard can only kill workers, which fails the
compile they were doing; it cannot make the pool smaller.

**Decision (owner):** stay on webpack for dev, with the compile cache in memory: a `webpack`
hook in `next.config.ts`, present only when `NODE_ENV` is development and `TURBOPACK` is unset.
Next sets `TURBOPACK` for every Turbopack run (`next/dist/lib/bundler.js` 76, 83), and Next 16
stops a Turbopack run that finds a `webpack` key and no `turbopack` key
(`next/dist/lib/turbopack-warning.js`). Checked:

- positive control, the hook without the `TURBOPACK` condition: `npm run dev:turbopack` printed
  "ERROR: This build is using Turbopack, with a `webpack` config and no `turbopack` config." and
  exited 1. With the condition: the config loaded ("globalNotFound"), no error;
- `npm run dev` with the hook, the 8-route walk: peak 1,867 MB, every route 200, no
  `.next/dev/cache/webpack` written;
- `npm run build` (Turbopack) exit 0; `npm run check` exit 0.

Not built: a Windows Job Object around the guarded tree (kill on close, so no worker outlives
the guard, and an optional commit ceiling). Offered for Turbopack; the owner chose webpack.

**The page file (owner).** Set to 16,384-32,768 MB on C: and restarted: commit limit
32,077 MB, 25,655 MB free with nothing running. The 8-route walk above then had 22,470 MB at
its lowest. The guard's limits are unchanged.

**Found on the way: webpack dev breaks `check` and `build` after it compiles `/login`.** The
webpack dev server's `NextTypesPlugin` writes a type check per compiled page under
`.next/dev/types/app/` (`webpack-config.js` 1756, not tied to the cache), and `tsconfig.json`
includes `.next/dev/types/**/*.ts`. `app/(colloquiz)/(auth)/login/page.tsx` exports
`RECOVERY_EXPIRED_MESSAGE`, which a page may not, so after the walk visited `/login`,
`npm run check` failed with TS2344 and `npm run build` with the same type error; with
`.next/dev/types/app` removed both passed. Hypothesis, not reproduced: this has held since
`npm run dev` became webpack, with or without the hook (the plugin's condition is read from
the source, not tested without the hook).

Fixed the same day (owner): the constant moved to `app/(colloquiz)/(auth)/recoveryExpiredMessage.ts`,
imported by the login page and `ResetPasswordScreen` (which had imported it from the page
module). A sweep of every `page` and `layout` file found no other value export outside Next's
list; `my-quizzes/page.tsx` exports a type, which the check does not see. Checked: a dev walk
through `/login` and `/reset-password` rewrote both pages' type checks (9 under
`.next/dev/types/app`), then `npm run check` exit 0, `npm run build` exit 0, and the auth
tests 15 of 15.

## Revisit if

- The page file is raised or the machine changes: the minimums can come down. (Raised on
  2026-12-04, commit limit 32,077 MB; the minimums are not lowered yet.)
- A dev restart's cold compile starts to cost more than the memory it saves: put the disk
  cache back.
- A run is refused or stopped while the machine was fine (the guard prints its numbers;
  compare them with the table above).
- Vitest's 108 s becomes the bottleneck: 6 workers is the next step to measure.
- Turbopack gains a real limit on its Node evaluation pool or memory.
