# 0347 — Quiz Match: one tile grid that snaps together, no clock

2026-12-22, VIS-010 (#436), worked with `--no-approval`. Built to 0345 decision 2 and the owner's
canvas (https://claude.ai/artifact/U32pJpss3FqzJ6k3NhMC9g, page "Игра Match": `Match.dc.html`,
`MatchYes.dc.html`, `MatchNo.dc.html`, read 2026-12-22). Supersedes the two-column, timed Match of
VOC-010 (0344) on the same route. No schema change and no server write: the read is still
`my_vocabulary(p_quiz => true)` (136).

## What was built

- `lib/quiz/match.ts` (rewritten, tested): `buildMatch` picks six pairs with the VOC-010 pool rule
  (one word per distinct translation, `testPool`) and shuffles the twelve tiles into one grid, both
  seeded (0007). `pick` holds the canvas's rules: either side first, the same side moves the
  selection, the selected tile clears, the other side finds the pair or misses; a miss counts the
  ENGLISH tile's pair once (`missed`). `firstTryCount` and `lookAgain` feed the end card. The time
  functions are gone.
- `lib/quiz/matchBest.ts` and its tests are deleted. `lib/quiz/clearMatchBest.ts` (tested) removes
  `alliengll.quiz.matchBest.v1` once when the player mounts, guarded; nothing replaces it.
- `MatchPlayer.tsx` (rewritten): a grid of native buttons, 2 columns and 4 from 760px; a right pair
  slides together, snaps, bursts and drops into a tray of six slots under the grid; a wrong pair is
  red with a shake and ✕ for 0.9 s; the end card is the canvas's yellow panel. Keyframes are in
  `app/globals.css` ("Quiz Match motion"), all under `prefers-reduced-motion: no-preference`.
- The hub's Match card: "12 tiles, 6 pairs: tap a word, then its translation." and "No clock,
  nothing saved" in place of "6 pairs against the clock." and "Your best is kept in this browser";
  RU likewise, and the RU entry lead loses «на время».

## Token mapping (no new colour, no canvas hex)

| Canvas | Token |
|---|---|
| English tile border and lip (#8B78E6) | `--brand` |
| English tile selected (#F1EDFD) | `--brand-subtle` |
| Russian tile border and lip (#F0C93A) | `--highlight` |
| Russian tile selected (#FFF8DC) | `--highlight` at 25% (`bg-highlight/25`) |
| Wrong (#FFD9D2, #DB5140) | `--destructive-subtle`, `--destructive-text` |
| Right, tray (#C9F0D3 / #E9F8ED, #36A05F) | `--success-subtle`, `--success` |
| Sparks | `--highlight`, `--brand`, `--success`, `--brand-border` |
| End card (#FBE673, ink border) | `--highlight`, `--highlight-foreground`, `--ink`, `shadow-offset` |

## Decided unattended

1. **The join is a measured `translate`, not absolute layout.** The canvas positions every tile
   absolutely; here the grid is CSS grid (`auto-rows-fr`, so every tile has one height whatever its
   text), and on a right pair the two tiles' rectangles are measured and each gets a `translate` to
   the meeting point: English left, Russian right, at the midpoint of the two, clamped inside the
   board, borders overlapping 2px. `match-snap` animates the `scale` property, not `transform`, so
   it composes with that `translate`.
2. **Timeline: the canvas's.** Join 0.37 s, snap (green, burst, "Yes! en = ru" announced) until
   1.5 s, then the tiles fall and fade and the pair enters the tray; at 1.8 s the tiles are
   `invisible`, which keeps their grid cells (no jump under a thumb, as 0344 decision 5) and takes
   them out of the tab order. Every tile is `aria-disabled` and ignores taps until the drop.
3. **During a wrong flash only the two red tiles ignore taps** (the canvas's rule); the rest stay
   live, so a quick learner is not held for 0.9 s.
4. **Wrong uses `--destructive-text`, not `--destructive`.** They are equal in light; in dark
   `--destructive` is a deep red fill for a white label (L 0.396) and disappeared as a border on the
   dark card (seen in this card's 360px dark screenshot), while `--destructive-text` is the red made
   to read on dark.
5. **Under reduced motion nothing moves** (no slide, snap, shake, pop or sparks; transitions off)
   and the timeline is kept, so the green tiles stay in place with a ✓ badge each until they join
   the tray. With motion the ✓ sits over the seam in the burst instead.
6. **The page column is widened from 760px** (`max-w-xl min-[760px]:max-w-5xl`), the header with
   it. The lesson header column stays `max-w-xl` until `lg`, which would have left four tiles about
   127px wide between 760 and 1023px.
7. **Focus.** After a found pair drops, if focus was on one of its tiles (or lost), it moves to the
   next tile still in play in grid order; at the end it goes to the end card's heading. A wrong
   pair leaves focus where it is (the tile is still in play).
8. **Copy.** EN is the canvas's ("Pick two tiles that belong together", "Yes! en = ru", "Not a
   pair. Try another one", "Everything fits!", "K of 6 on the first try", "Look again at: …"),
   with "tap" for the canvas's "Click" (a phone audience) and "tiles" for "blocks". RU is drafted
   here: «Найдите две плитки, которые подходят друг к другу», «Да! en = ru», «Не пара. Попробуйте
   другую», «Всё сошлось!», «K из 6 с первой попытки.», «Повторите: …». The end card keeps Study and
   Back to the Quiz beside Play again; Play again is the next attempt's seed, so it reshuffles.
9. **Tile text** stays 14px at 360px, 16px from `sm` (0344 decision 4) and 18px from `lg`, centred,
   `break-words`; tiles are at least 96px tall, 112px from `sm` (the canvas's 108px).

## Measured

See docs/ui-decisions.md ("Quiz Match redesigned: one tile grid") for the 360px, 1280px, keyboard
and reduced-motion runs, and the budget figure.

## Follow-up: a quiz fixture learner (owner, 2026-12-22, same session)

The card proposed seeding six translated words for `voc002-learner` so `npm run budget:local`
measures Match and the Test on a fresh seed (first proposed in 0344, decided unattended 6). The
owner asked for it in this session, without a card.

- **Options.** (a) Add the words to `voc002-learner`: Test and Match open for it, and no seeded
  account shows the hub's disabled "Needs N words: save M more" state any more. (b) A new account
  with enough words, `voc002-learner` unchanged.
- **Decision: (b).** `voc010-quiz@example.com` (`scripts/seed-local-fixtures.ts`, `seedQuizFixture`)
  has eight words with eight distinct translations, three with a lesson sentence the Test can gap,
  and the two long cases a Match tile must hold: a 40-character phrase and a 100-character
  translation. `scripts/budget.ts` signs in as it for `/my/quiz/test` and `/my/quiz/match`; the hub,
  `/my` and Study stay on `voc002-learner`.
- **Revisit when** a check needs one account in both states, or the word minimums change past eight
  (`lib/quiz/modes.ts`).

## Revisit when

- A learner asks for the time back: 0344's store is in git history (0345, "Revisit when").
- The grid is too long on a phone when one translation is near 100 characters (`auto-rows-fr` makes
  every row as tall as the tallest); a per-row height would need the join to handle tiles of
  different heights.
