# 0300 — PROG-025: a notebook fix keeps why it was a mistake

Status: decided by the owner on the plan comment (#382, 2026-12-08); the rest decided in the work.
Issue #382.
Decision 7 is changed by 0309 (2026-12-11): from `lg` up the explanation stands open beside the fix.

## Context

Partner's notes doc, point 3: "The notebook does not keep the explanation of the mistake; better if
you could tap and open why it is a mistake, as in the feedback." A fix row stored only the quote and
the correction (112:63). The copy already required the error's `explanation` to be a string
(112:253), then dropped it. Privacy 1.13 described the copy as "what you said and a better way to
say it" (privacy-policy.md:133), so keeping more needed a legal revision.

## Decisions

1. **Privacy 1.14 is this card's** (owner). Line 133 now reads "(what you said, a better way to say
   it, and why)". Section 5 (teacher) gains "(with why each correction was needed)". The changelog
   and a maintainer note are added. The OPS-029 drafts move to privacy 1.15 (0201's new renumber line,
   the 1.11 maintainer note). Migration 123 reaches hosted only after 1.14 is published. The owner
   approves the rendered diff before it is published, as in 0237. The text is rendered from the file
   at build time, so pushing this commit publishes it.
   - **The retention row (l.377 before this card) is unchanged.** "Notebook entries copied from AI
     feedback" already covers the whole entry. The explanation is a column of that entry, and it is
     deleted with it in every case the row lists: the learner deletes it, replaces the recording,
     the author hides the feedback, or the account is closed. Nothing about it outlives the entry.
   - Section 8 (export) and the erasure lines say "your notebook", which already includes it.
2. **The linked teacher sees it** (owner, B). `linked_student_notebook` returns `to_jsonb(e)`
   (112:667), so the column reaches the teacher with no re-emit. It is NOT stripped there. Studio's
   `LinkedNotebook` shows it open, as a muted "Why: …" line under "Better", because a teacher reads
   every row and a fold would only add taps. The link statement a student reads before linking
   (`lib/teacherLinks.ts`, both languages) names it too, "corrections (with why each was needed)" /
   «исправления (с объяснением, в чём ошибка)», because section 5 promises the app says what a
   teacher will see (owner, 2026-12-08, before the push).
3. **The .txt download includes it** (owner, C) as a third line, `  Why: …` / `  Почему: …`. Its own
   line breaks are kept and indented under the bullet, like a note's.
4. **Cap 600, `left(…, 600)` in the copy** (owner, E). 600 is the analysis's own clamp
   (`TEXT_MAX_LENGTH`, lib/voice/analysis/validate.ts:37), so no stored explanation is cut in
   practice. A blank explanation is stored as NULL (`NULLIF(btrim(…), '')`), and the shape check
   refuses `''`. The fix row is still copied when the explanation is blank.
5. **Shape check.** An explanation is allowed on a fix only (NULL, or 1 to 600 characters). `said` and
   `own` must leave it NULL. There is no GRANT: only the SECURITY DEFINER copy writes it, and the
   learner's UPDATE is refused (42501, verify 123).
6. **Backfill is migration 124, separate** (owner, D). It uses 115's selection exactly: done, shown,
   not off-task, the result an object with a kind, well-formed errors renumbered from 0,
   `mainError`, and `_notebook_points`. On top of that, `e->>'quote' = n.quote AND e->>'correction' =
   n.correction`, so a row that does not match its analysis stays NULL. It never overwrites an
   explanation. It is a function (`_notebook_backfill_fix_explanation()`, no client role) so the
   verify script can exercise it on seeded rows. It prints the rows updated and the fix rows left NULL.
   **Hosted only on the owner's word** (gate item 4: an UPDATE of existing rows).
   - Owner's hypothesis, unverified until 124 runs on hosted: left NULL = 0 (AI feedback went live
     2026-10-23, so no analysis has reached the 6-month purge). Anything else nonzero is a surprise:
     stop.
7. **The page: a native `<details>`, closed on load, no client JS.** It has ExplanationDisclosure's
   look: a dotted-underline muted label, `min-h-11`, and a `bg-muted` panel. The label reads "Why?" /
   "Почему?" and changes to "Hide" / "Скрыть" while open (a named `group/why`, CSS only). The panel is
   `lang="en"` and keeps line breaks. A fix without an explanation renders as before.
8. **`viewport360 --open=<selector>`.** The script could only measure the closed state. The new
   option opens every matching `<details>` before measuring, and FAILs when it matches nothing.
   Measuring the open state is what this card's acceptance asks for.

## Notice

**None** (owner, 2026-12-08: "No notice: production still has only test accounts"), as in 0237
(0095). Revisit for any later version once production has real learners.

## Revisit if

- The analysis's error shape changes (the explanation is renamed, or more than one error is copied).
- An AI check on writing (0225 Decision 13) wants the same fold.
- 124 on hosted leaves a nonzero count of fixes without an explanation.
