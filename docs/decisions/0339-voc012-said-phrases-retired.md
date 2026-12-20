# 0339 — VOC-012: said phrases retired in SQL, with the teacher statement and the policy

2026-12-20, VOC-012 (#420), run under `--no-approval` with the plan stopped for the owner (the card
asked for it, and its DELETE needs his word per file, gate item 4). Carries out 0331 rulings 2 and
3. The owner approved the plan on 2026-12-20, with the conditions recorded below.

## What was built

- **Migration 141** (`supabase/migrations/141_notebook_said_retired.sql`):
  - `_notebook_copy` re-emitted from 123's body without the said INSERT. Fixes (with their
    explanation), summaries, the off-task stamp (115) and `notebook_copied_at` are unchanged.
  - `linked_student_notebook` re-emitted from 112's body (no later migration re-emitted it) with
    `e.kind IN ('said', 'fix')` made `e.kind = 'fix'`. The 0244 scope is otherwise unchanged.
  - `DELETE FROM notebook_entries WHERE kind = 'said'`, printing before, deleted and after, and
    raising if any said row is left. On a second run it finds 0.
- **Texts in the same commit** (0331 ruling 3): the link statement's notebook bullet in
  `lib/teacherLinks.ts` (EN and RU) loses "phrases"; privacy policy 1.20 (sections 3, 4, 5 and 13);
  the Studio Guide's Learners article (`lib/studioGuide/articles.ts`, "Notebook: the fixes and AI
  summaries"); the lead of the teacher's Notebook section in `LinkedNotebook.tsx`.
- **Verify scripts.** `supabase/verify/141_notebook_said_retired.sql` is new. 112, 113, 115 and 123
  were adapted because they asserted said rows from a copy (112, 115, 123) or seeded a said row as
  the teacher's notebook control (113, now a fix). Each adapted script says so in its header.

## Decided

1. **The kind CHECK keeps `'said'`** (owner, 2026-12-20). The table is not changed. Dropping the
   value would be a schema change, and `notebook_delete_entry` (112), `parseNotebook.ts`,
   `phrases.ts` and `teacherView.ts` still branch on it. VOC-006 retires the kind from the readers.
   *Revisit:* when VOC-006 has shipped and no reader names `said`, a migration can narrow the CHECK.
2. **112's merged-phrase delete stays covered.** `notebook_delete_entry` still deletes a said phrase
   across the takes of a course. 112's verify now seeds those said rows directly (as 112's copy
   wrote them) rather than dropping the cells. Its merge branch keeps its test until VOC-006 removes
   it. *Revisit:* with VOC-006.
3. **Teacher-view said branches and learner copy go to VOC-006** (owner, 2026-12-20, no new card).
   `teacherView.ts` and `LinkedNotebook.tsx` keep their said branches, which now see nothing.
   `/my`'s notebook lead ("The phrases you said, …") and the notebook's empty body are learner
   lines, so they belong to VOC-006's notebook rewrite. That card already carries the record row
   ("phrases said" dropped, "notes saved" becoming "words saved"). A line was added to its
   acceptance, in `scripts/board/backlog.mjs` and on #427.
4. **No in-app notice for privacy policy 1.20** (0095). 1.20 only narrows what is kept and what a
   teacher sees. It adds no data, purpose, recipient or provider.
5. **Hosted backup before the DELETE** (owner's condition, 2026-12-20). At the gate, before
   applying, a read-only SELECT of every said row (id, user_id, phrase, quote, created_at) is saved
   to a file outside the repo, never committed (it is personal data). Its count must match 141's
   NOTICE. The owner deletes the file after a week.

## Erasure and export with zero said rows

`delete_my_account` (latest body 136) deletes every `notebook_entries` row of the user whatever
its kind. The account export reads `my_notebook()` (112), which returns the caller's rows whatever
their kind. Neither depends on a said row existing. 112's verify covers erasure ("erasure, before /
after"), 136's covers the latest `delete_my_account`, and `lib/accountExport.test.ts` covers the
export shape. All were re-run after 141.

## Hosted (2026-12-20, through the gate)

- Before: latest applied 140, 141 not recorded; 22 said rows, 10 fix and 10 own (the 22 match 0331's
  Phase 1 count); the old `_notebook_copy` (123/115 body) and the old `linked_student_notebook`
  (`IN ('said', 'fix')`); all 7 required helpers and `notebook_entries.explanation` present.
- Backup (the owner's condition): 22 rows, 22 distinct ids, saved outside the repo in the session
  scratchpad and not committed. The owner deletes it after a week.
- Applied with `db query --linked -f`, recorded with `migration repair --status applied 141`.
  `db query` does not print RAISE NOTICE, so 141's own count line was not visible there. The
  count is established instead by the probes, before 22 and after 0, and by the DO block, which
  raises if deleted ≠ before. The apply exited 0, so the deleted count was 22, matching the backup.
- After: 0 said rows, 10 fix and 10 own (20 entries). `_notebook_copy` is 141's body (2 INSERTs,
  no `'said'`; 115's taskFit and 123's explanation kept). `linked_student_notebook` reads
  `e.kind = 'fix'`. Grants unchanged.
- Verify 141 on hosted: the unmodified script exits 0. The raising copy (the 140 precedent)
  prints `VOC-012 PASS: 141 full protocol (13 asserted cells)`. Afterwards 0 v141 users, 0
  courses, 0 said rows and 20 entries: nothing seeded remains.
- Order: SQL before the push. This change narrows what is kept, so until the push the published
  policy and statement overstate what a teacher sees, never understate it.
