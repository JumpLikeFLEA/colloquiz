# 0272 — Topics schema: the choices CNT-020 left open

CNT-020 (#353), worked under `--no-approval`. Builds 0271's "topics are data" as migration
`supabase/migrations/116_topics.sql` with its full-protocol check `supabase/verify/116_topics.sql`.
This file records what the card did not settle.

## Context

The card fixed the tables, the seed, the read rules, the grant on the 102 precedent, the five
topic RPCs and the replace rule. It left the following open: how labels are constrained, whether
`position` is unique, the error for a missing course or topic, how `_apply_course_topics` names a
bad code, and how the topic RPCs sit with 083's coverage guard.

## Decisions

1. **Labels are CHECK-constrained as stored, trimmed.** `label = btrim(label)` and 1–40
   characters, on both labels. The RPCs trim before writing, so a label with outer spaces is
   accepted and stored trimmed (verify: `'  Verify A  '` is stored as `Verify A`). The code has
   the same CHECK as the RPC: `LESSON_SLUG_RE`'s pattern, 2–40 characters.
2. **`position` is not UNIQUE.** `reorder_topics` rewrites every row in one UPDATE, and a plain
   UNIQUE would reject the intermediate states. Instead, `create_topic` and `reorder_topics` take
   `LOCK TABLE topics IN SHARE ROW EXCLUSIVE MODE`, so two appends cannot pick the same `max + 1`,
   and readers order by `(position, code)`. Verify: after a reorder, positions are 1..n and
   distinct.
3. **Unknown targets get their own error.** `update_topic_labels` and `set_topic_archived` answer
   `topic_not_found`. `_apply_course_topics` (and so `set_course_topics`) answers
   `course_not_found` for a missing course: an admin passes `can_edit_course` for any id, and
   without this check the insert would fail on the foreign key instead. A non-admin with a made-up
   id gets `forbidden`, as before. Labels can be edited on a retired topic.
4. **A bad code is named.** `unknown_topic` and `retired_topic` carry `code`, the first offending
   code in code order, so the importer (AUTH-028) can print it. The card asks the importer to list
   the active codes; that read is the importer's.
5. **`reorder_topics` answers `codes_mismatch`** for a missing, extra, duplicate or NULL code.
   The card names the rule, not the error string.
6. **The guard is written out in each topic write RPC.** A first version put
   `_studio_can_write AND _can_manage_topics` behind a helper, `_topic_manager_ok`. 083's
   verify counts the functions whose body calls `_studio_can_write(`, so that a new write RPC
   without the freeze check fails it. With the helper it counted 47, not 45: the helper and
   `set_course_topics`, and none of the four topic RPCs. Written out, the guarded set is exactly
   the five write RPCs. 083's verify now expects 50 (45 + 5), with the five named in its comment,
   as 087, 096, 103 and 107 did before.
7. **`_can_manage_topics` needs an active seat, as the card says, and `topics_admin_list` checks
   only it.** That makes a lapsed seat with the switch on fail `can_manage_topics()`. An admin is
   never frozen. So AUTH-027's two lines "renders only when `can_manage_topics()` is true" and "a
   lapsed seat sees the page read-only" cannot both hold: by the first, a lapsed seat gets the
   404. Not settled here, because it is a Studio choice; it is flagged for AUTH-027's plan. The
   options are (a) drop the read-only line, so a lapsed seat simply loses the page, or (b) show
   the page to a seat holder with the switch, lapsed or not, with a separate read predicate.

## What would make us revisit

- A topic list long enough that `LOCK TABLE` on create and reorder is felt (it is held for one
  short statement).
- AUTH-027 choosing option (b) in Decision 7: then `topics_admin_list` needs a read predicate
  that admits a lapsed seat holder with the switch.
- 083's guard being replaced by a list of named functions rather than a count.
