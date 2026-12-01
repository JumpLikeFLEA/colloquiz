# 0278 — The secret dino game at `/dino`

Date: 2026-12-01. Ad hoc, no board card: step 7 of the talking-dino plan (docs/decisions/0277),
approved by the owner with that plan. Source: the owner's prototype
`docs/design/alina-cher/Game.dc.html`.

## Context

The landing's talking dino (0277) hides a door: three presses of the dino within 2.5 s show a
yellow "псс… секретная игра →" / "psst… secret game →" link to a runner game. The dino jumps over
hesitations and pauses and collects English phrases, which are the listed courses' signature
phrases (0277's pool). The end card offers "Подобрать курс →", which goes to the onboarding quiz
(`/start`, 0257: a recommendation, never called a level test).

## Decisions

1. **Rules in a pure, seeded engine** (`lib/dinoGame/engine.ts`, 21 tests). Every number is the
   prototype's: floor 40 px, dino box 110×66 at x 70, gravity 2600, jump 900 (apex ≈156 px, ≈0.69 s
   in the air), speed `min(820, 340 + 11 t)`, a frame capped at 33 ms, the first obstacle at 0.9 s
   and the first pickup at 1.8 s, then gaps of 1.05–2.0 s and 1.4–2.8 s, 35% of obstacles pauses
   ("…" 64, "……" 104, "………" 144 px), the rest hesitations ("ээ…", "м-м-м…", "эм…", "ну…",
   "а-а-а…", Russian in both languages, width `30 + 12 × length`), and the prototype's hit boxes.
   `Math.random()` is mulberry32 with its state in the game state, so a run is reproducible from
   its seed in a test. `step()` returns a new state and never changes its input.
2. **Pickups are chip labels of 24 characters or fewer**, distinct (`pickupLabels`), in today's
   rotation order. Width is `34 + 10 × length`: the display face is wide (the prototype's `9` was
   for Archivo). With no such label the page shows a "come back soon" card and loads no game.
3. **Drawn with the DOM, not a canvas.** REVISES the plan's step 7 ("a client chunk drawn on
   canvas"). The prototype is a DOM runner: a few positioned spans a frame, in the surface's fonts
   and tokens, with no canvas text metrics or device-pixel handling, and the text is in a DOM
   snapshot for the e2e. Items move by `transform`. Revisit if a phone drops frames.
4. **One client component** (`app/(english)/dino/DinoGame.tsx`). The running dino is the
   prototype's big path as a Server Component (`RunnerDino.tsx`, tokens: ink lines,
   `--comic-dino-big` body, `--card` eye) passed in as markup.
5. **Input on the field only.** The field is a `<button>`: pointerdown, Space, the up arrow and
   Enter jump (or start the first run), handled on it with preventDefault, so nothing scrolls and
   there is no window-wide key listener. A click with `detail === 0` (a screen reader's
   activation, which sends no pointer event) counts as a press. After a crash the field ignores
   presses and focus moves to the end card's title, so a held Space cannot restart a run the player
   hasn't seen end; "Play again" restarts and focuses the field.
6. **A hidden tab pauses the run where it was**: requestAnimationFrame does not run while hidden,
   and the clock restarts on `visibilitychange`, so the first frame back is not one long step.
7. **Best score per device**, `localStorage` `alina.dino.best.v1`, through `useSyncExternalStore`,
   written in try/catch, never sent anywhere (0277's deviation table). With storage blocked the best
   still shows for the visit. "New best!" only when the score beats the stored best.
8. **Language**: the saved EN/RU choice, no toggle, by widening `START_PAGE` in
   `lib/alliengll/surfaceLang.ts` to `/^\/(start|dino)$/` rather than adding a regex, since that
   module ships in the lesson pages (the lesson pages measured 274,391 / 303,004 B before and after).
   The Russian says "ты" (0167); the end title is "Динозавр сказал N фраз!" / "The dino said N
   phrases!" with `pluralize`. `robots: noindex`. `proxy.ts` gates only /app, /studio, /my and
   /preview, so /dino passes signed in or out.
9. **Reduced motion**: the run plays (the player starts it); the trot and the floating "+1" are off
   (`app/globals.css`), and the landing's secret link appears without its pop.
10. **Local seed**: `scripts/seed-local-fixtures.ts` seeds three phrases on future-imperfect
    (`seedCoursePhrases`), so after `db reset` + seed the landing has a pool and the game has pickups.

## Evidence

- `npx vitest run lib/dinoGame lib/alliengll/surfaceLang.test.ts`: 2 files, 80 tests passed.
- `npm run e2e -- e2e/dinoGame.spec.ts`: 10 passed (WebKit iPhone 13, Chromium Pixel 7, 360 px,
  touch). Three presses show the link (two do not) and it opens /dino; Start focuses the field, Space
  lifts the dino above 60 px, a crash shows a focused "The dino said N phrases!" that a Space does not
  dismiss, Play again restarts; a stored best of 7 shows; RU: `lang="ru"`, "Динозавр сказал N фраз…",
  "Подобрать курс →" to `/start`. `scrollWidth/innerWidth` 360/360 on the landing with the link,
  /dino ready, over, and over in RU, in both engines.
- Edge (local build, `next start`): 360/360 and 1280/1280, light and dark, EN and RU, ready, running
  and over. At 360 the end card first filled the 340 px field and overflowed it; the field is now
  360 px and the card 324 px tall inside it, centred with `m-auto` so a taller card would scroll
  from its top.
- `npm run budget:local` (Supabase `http://127.0.0.1:54321`): `/dino` 185,108 B desktop and phone
  (budget 189 KB, the figure plus ~4.5%); `/` 199,983 → 200,171 B (+188, the secret link) of 206,848,
  phone 192,906 → 193,094 of 198,656; the lesson pages unchanged (274,391, 303,004); `/runs/…f1a1`
  186,634 → 186,639 B (+5, not traced), over its 179 KB before and after. "Before" is 0277 step 6's
  printed figures, measured at the parent commit.
- Not measured: a real phone, Safari, a screen reader, a collected pickup in a browser (the engine
  test covers the score and the pop).

## Revisit if

- A phone drops frames with the DOM field (Decision 3).
- The owner wants the best score kept with the account: that is progression, out of scope (handoff).
