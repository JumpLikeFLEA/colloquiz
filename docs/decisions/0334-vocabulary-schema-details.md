# 0334 — Vocabulary schema: what VOC-002 settled beyond 0332

2026-12-18, VOC-002 (#419), migration 136. The owner approved the plan with five answers (scope,
the cache key, the hosted step); the shared-and-private mechanism is recorded in 0332 section
4.4. This file holds the smaller choices made while building it, each with what would reopen it.

## Scope (owner, 2026-12-18)

136 creates all four tables of 0332 section 1 (`vocab_ai_claims` too, so erasure covers it from
the first day). `vocab_claim` waits for VOC-003; `vocab_fill_translation` and `vocab_fill_audio`
wait for VOC-004 (0332's function table gave `vocab_fill_translation` to VOC-003). The cron
sweep of claims older than 48 hours is VOC-003's.

## Choices made while building

1. **`needs_translation` / `needs_audio` on an existing word.** `vocab_add` answers an existing
   word with the same flags as a new one (`fits_rule` and no translation / no clip), so saving an
   imported note's phrase again is what lets the server translate it, as policy 1.19 section 5
   says ("until you edit the word or save it again"). `vocab_edit` answers the same way.
   Revisit if VOC-003 needs "existing" to mean "never call a provider".
2. **A changed phrase** is a changed `phrase_key`, not a changed spelling: capitalising a word
   keeps its box, clip and translation; any other change resets the box to 0, clears the clip,
   and clears an `ai` or `author` translation even when the form sends the old text back
   (an edit form sends every field). A learner's own translation is kept.
3. **Signed in is not enough to write.** Every learner RPC also requires a profile that is not
   deleted (`not_allowed` otherwise), as `request_writing_check` does (129): a deleted account's
   session cannot add words after `delete_my_account`.
4. **Paging order** is `(created_at DESC, id DESC)` with an index in the same order (0332 wrote
   `id` ascending), because a keyset comparison `(created_at, id) < (cursor)` needs both columns
   in one direction.
5. **The chips** (`courses` on the first page) are counted under `p_quiz` but not `p_course`, so
   the Quiz hub's chips count the words the Quiz can use, and picking a chip does not hide the
   others.
6. **`my_vocabulary` also returns `origin`**, so VOC-006 can say a word came from the learner's
   notes without a second read.
7. **An imported word keeps its note's `created_at`**, so the list's order is still the order
   the learner wrote them in.
8. **The export** (format 20) carries every word in one `my_vocabulary(p_limit => 1000)` call;
   the cap and the clamp are both 1,000, and a reply with a next page fails the export rather
   than shortening it (0250's "a partial export is worse than none"). The clip's storage key is
   left out; where a translation came from is kept.
9. **The 1,000-word seed** writes missing ids only: the cap trigger fires before a conflict is
   detected, so re-inserting 1,000 existing rows would be refused at the cap.

## Revisit when

- VOC-003 or VOC-004 needs a different answer from `vocab_add` for an existing word (1).
- A learner reports losing a translation after an edit that only fixed a typo (2).
