# 0336 — Quiz: Test gets three kinds of question, Match gets two columns

2026-12-20, backlog amendment (no code). The owner reviewed the VIS-009 mockups (#421) and
changed Test (VOC-009, #430) and Match (VOC-010, #431) as drawn in the updated mockups. Amends
0331 ruling 9. The updated mockups are the design reference for both cards.

## The owner's notes (2026-12-20, quoted)

> 1. Test (VOC-009) mixes three kinds of question instead of two.
>    - Pick the translation, both directions (as now).
>    - Fill the gap: the word's saved context sentence with the phrase replaced by one gap; the
>      learner types the English; the Russian translation shows as a hint. Checked with the slots
>      normalisation (0014, 0015), as typing is today. One gap per question.
>      A word is eligible only when its context sentence contains the phrase as saved (match on
>      the normalised phrase, word boundaries). Words with no sentence (moved own notes) or whose
>      phrase is inflected in the sentence ("got rid of") fall back to "type the English for this
>      Russian". Do not try to inflect or lemmatise.
>    - True or false: "<phrase> = <translation>". Half the statements (seeded) are false, using a
>      translation from another of the learner's words in the filter, never one that equals the
>      right translation after normalisation. Feedback names the right translation.
>    The test stays 10 questions (fewer with fewer words), deterministic for a seed (0007), score
>    not saved, never moves a box. State the mix rule in the card (my default: about a third of
>    each kind, no word twice in one test) and test it.
>
> 2. Match (VOC-010) keeps English–Russian pairs, laid out as two columns: English words on the
>    left, their Russian translations on the right, each column shuffled on its own (seeded). The
>    learner taps a word on the left, then its translation on the right. Everything else in
>    VOC-010 stays (timer, wrong tap +1 s, best per filter in browser storage, never moves a
>    box). Write the two-column rule and keyboard order (left column, then right) into the
>    acceptance.

## Gleb's picks (owner defaults)

- **About a third of each kind, no word twice in one test.**
- **Match keyboard order: the left column, then the right.**

## Made precise in this amendment (session; the owner can overrule at VOC-009/010 pickup)

1. **The mix.** n = min(10, the words VOC-007 counts: distinct translations, no long own notes,
   no missing translation). k = floor(n / 3). True or false gets k, typing (gap or its fallback)
   gets k, pick the translation gets n − 2k. So 10 is 4 / 3 / 3, 5 is 2 / 2 / 1, 4 is 2 / 1 / 1.
   The remainder goes to pick the translation because it is the kind every word can take and
   the one the learner already knows from 0331. Pick questions split the two directions as
   evenly as the count allows, seeded. The questions are shown in a seeded order, not grouped by
   kind. VOC-007's minimum of 4 still holds: pick needs three wrong options with distinct
   translations, true or false needs one.
2. **True or false count.** Of k statements, floor(k / 2) or ceil(k / 2) are false, the seed
   deciding which when k is odd; which statements are false is seeded too. "Equals after
   normalisation" means `normalizeSlotAnswer` (0014) on both translations, the same comparison
   the pick distractors use.
3. **Typing slots go to gap-eligible words first**, in seeded order; only when too few of the
   chosen words are eligible does a typing slot use the fallback.

## Gap fallback rules

A word gets a gap question only when all of these hold; otherwise its typing question is "type
the English for this Russian" (the 0331 form):

- **It has a context sentence.** Moved own notes and typed words have none (0332, `context`
  NULL).
- **The phrase is in the sentence as saved.** The sentence is folded the way `_vocab_fold` does
  (lowercase, U+2018, U+2019 and U+02BC to `'`), and the word's `phrase_key` is searched in it.
- **At word boundaries.** The character before the match and the character after it are not a
  letter, digit or apostrophe (or are the start or end). `vocab_add` checks only `strpos`
  (migration 136, `vocab_add`), so "art" saved from "start" passes the save but is not gap
  eligible.
- **Exactly once.** A phrase found twice would leave the answer showing beside the gap, and the
  owner asked for one gap per question.
- **Not inflected, not lemmatised.** A word whose phrase was edited after saving ("got rid of"
  saved, then edited to "get rid of"; `vocab_edit` keeps the context, migration 136) is no
  longer found and falls back. Nothing tries to match "get" to "got".

The gap replaces the matched span; the Russian translation shows as the hint. Typed answers are
checked against the phrase with the slots normalisation (0014, 0015).

## Match: what the two columns mean in practice (session)

- English left, Russian right, each column shuffled on its own from the one seed, so a word's
  row never tells its translation's row.
- A left tap selects; another left tap moves the selection with no penalty. A right tap with a
  word selected matches (the pair leaves play) or is wrong (+1 s, the selection clears). A right
  tap with nothing selected does nothing and costs nothing, so a learner who starts on the right
  is not penalised for the layout.
- Keyboard: Tab runs the left column top to bottom, then the right; matched tiles leave the tab
  order; Enter or Space taps.
- Measured at 360px with a 40-character phrase and a 100-character translation in the round
  (the word rule's and the translation's maximums), since two columns halve the width each
  side gets.

## Not changed

Test: 10 questions at most, deterministic for a seed (0007), score not saved, never moves a box,
Russian never typed. Match: six pairs, the timer, +1 s on a wrong tap, the best per course filter
in browser storage, never moves a box, no leaderboards.

## Revisit when

- Learners' words are mostly ineligible for a gap (most of a filter's typing questions falling
  back), which would make the third kind rare in practice (rules above).
- The mockups at 360px cannot hold two columns of long phrases without the tiles becoming
  unreadable (Match).
- The owner wants the remainder to go to a different kind (pick 1).
