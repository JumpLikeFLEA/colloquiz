# 0345 — Quiz: Study and Match redesigned, three cards

2026-12-22, backlog amendment (no code). Gleb redesigned Study and Match on his canvas
(https://claude.ai/artifact/U32pJpss3FqzJ6k3NhMC9g, pages "В стиле Floyd" and "Игра Match", read
2026-12-22). VOC-008 (0342) and VOC-010 (0344) stay closed; the redesign is new cards that
supersede their UI. Amends 0336 (Match) and 0331 input 9.

## What the canvas draws (read from its source, 2026-12-22)

- **Study:** a card with the phrase and its lesson sentence (phrase marked) on the front, the
  translation, a short English meaning and a second example on the back; a lesson-title pill, a ▶
  button, a stack of two cards behind, round label, dots and "N of M"; keys Space, 1, 2.
- **Match:** one grid of 12 shuffled tiles, English violet and Russian yellow, 4 columns from 760px
  and 2 below; a right pair joins, snaps, bursts and drops into a tray of six slots; a wrong pair
  turns red, shakes and shows ✕; the end card says "Everything fits!", "K of 6 on the first try"
  and "Look again at: …". No timer, no personal best.

## Decisions (Gleb, 2026-12-22)

1. **Study shows the lesson sentence and, on the back, a meaning and a second example** (VIS-011).
2. **Match is one tile grid with no timer and no personal best** (VIS-010). The best-time store, its
   tests and its hub copy are removed, and the stored key is cleared once on load.
3. **The meaning and the second example are generated, per word**, as nullable fields written by the
   VOC-003 call (meaning at most 60 characters, example at most 120), with a source, a 30-phrase
   benchmark the owner signs off, a capped idempotent backfill counted in provider_usage_events
   (the 0319 pattern), and optional columns in the course word list (VOC-013).

## Cards added

| Card | Rank | Depends on |
|---|---|---|
| VOC-013 meaning and second example | 4651 | VOC-003, CNT-022, AUTH-031 |
| VIS-010 Match redesign | 4652 | none |
| VIS-011 Study redesign | 4653 | VOC-013 |

Ranks sit after VOC-010 (4650) and before VOC-004 (4655); keys and ranks re-derived from
scripts/board/backlog.mjs at write time (last VIS key was VIS-009, last VOC key VOC-012).

## Found while writing the cards

- **The success token already exists.** app/globals.css defines `--success`, `--success-subtle` and
  the related set in `:root` (line 78) and a dark value in `.dark` (line 203). The brief asked for a
  new pair; VIS-011 reuses the existing one and adds no token. Yellow for the Russian tiles maps to
  the existing `--highlight`; the canvas hexes are not copied.
- **The text version of the design was not available.** The file named in the brief,
  /mnt/project-files/vocabulary/study-match-redesign.prompts.md, does not exist on this machine, so
  the cards are written from the canvas source. Copy not drawn on the canvas (RU strings, empty
  states) is for the build session to draft from `studyCopy.ts` and `matchCopy.ts`.
- **"No English word on the back" is read as: the phrase itself is not repeated there.** The
  canvas back does carry English, in the meaning and the second example, so the brief's wording
  cannot mean no English at all. Gleb can overrule at VIS-011 pickup.

## Not decided here

- The model for the meaning and example call (VOC-013's benchmark decides, the owner picks).
- Whether VOC-004's ▶ ships before VIS-011: the button is hidden until a clip exists.

## Revisit when

- The benchmark shows the meaning or the example is wrong often enough that the back should show
  the translation alone (VIS-011 already draws a missing field with no empty box).
- A learner asks for the Match time back: the card removed it on purpose, and 0344's store is in
  git history.
