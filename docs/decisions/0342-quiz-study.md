# 0342 — Quiz Study: flip cards in rounds

2026-12-21, VOC-008 (#429), worked with `--no-approval`. Built to the VIS-009 design (0336) and
0331 rulings 9, 10 and 14. No schema change: reads are `my_vocabulary(p_quiz => true)` (136) and
each answer is `vocab_set_box` (136).

## What was built

- `/my/quiz/study[?course=][&again=1]`, a Server Component page and one client player. The deck is
  the learner's words under the allow-listed course (filtered in memory from one 1,000-word read,
  as the hub does) that are still being learned (`box = 0`); `again=1` plays every word.
- `lib/quiz/study.ts` is the round machine and the order, with tests. A card shows the English
  phrase, then the Russian; "Still learning" sets box 0, "Know it" sets `max(box, 1)`, so a word
  already above 1 is left as it is (0331 section 14). The last card of a round starts the next with
  the cards marked Still learning, reshuffled; the session ends when none is left.
- **Order** is a seeded order (0007): each card is keyed on a hash of `seed:id` and sorted, the seed
  being the filter plus the UTC date (`study:<course|all>:<yyyy-mm-dd>`). Keying per card, not
  shuffling the array, keeps the remaining cards in the same relative order after others leave, so
  a reload mid-round carries on in the sequence the learner was in. `lib/items/shuffle.ts` is not
  reused: its seeded shuffle depends on the array's length, and its helpers are per-item
  (presentation of options).
- **Resume** is the box, as 0331 ruling 10 says: a reload re-reads the words at box 0. The first
  answer replaces the URL with the same filter without `again` (`history.replaceState`), so a reload
  after "Study again" does not restart the whole deck.
- The end of the last round says how many words are known (every word under the filter is at box 1
  or more by then) and offers Study again, the Test (only when Test's route exists and the
  distinct-translation count reaches its minimum) and Back to the Quiz.
- Keys: Space flips (natively on the focused card; a window handler covers focus on the page body),
  1 is Still learning, 2 is Know it, once flipped. Only the shown side is in the page, and a polite
  status region announces "Russian: <translation>" when the back appears. Focus returns to the card
  after an answer and moves to the heading at the end.
- `VocabWord` gains `box` (the parser requires an integer 0 to 5, as SQL stores it).
- `QUIZ_MODE_BUILT.study` is true, so the hub's Study card becomes a link.

## Decided unattended

1. **The ▶ on the front is not drawn.** The spec puts a play button on the front, but VOC-004 (the
   voice, the bucket and the clip URL) is not built; there is no playable clip. VOC-004 adds the
   button to the front when a word has one.
2. **A reload resumes the still-learning cards only.** In a "Study again" round the cards not yet
   shown are at their old box, so a reload in the middle drops them. Resume is the stored box and
   nothing else (0331 ruling 10); a per-round store would be a second state.
3. **Answers are optimistic.** The card moves on at once and the box is written in the background; a
   failed write shows a line and does not stop the round. The write is the box the player computed
   (`max(box, 1)` for Know it), from the deck it was given, so a second tab's change can be
   overwritten; it is the learner's own word and box.
4. **Keys 1 and 2 follow the buttons' order** (Still learning left, Know it right), not the order
   of the words in the spec's sentence.
5. **"Words known" at the end is the filter's word count**, not a second read: the round only ends
   when every card is known and the rest were known before it started.

## Budget

`/my/quiz/study` 172,965 B (168.9 KB) on the local stack by `npm run budget:local`, against the hub's
174 KB (0341); the figure of `/my/quiz` is 170,556 B in the same run.

## Revisit when

- VOC-004 gives words a clip: the ▶ on the front.
- VOC-011 (Leitner) changes what "Know it" writes.
- Learners lose a half-finished "Study again" to a reload often enough to need a per-round store.
