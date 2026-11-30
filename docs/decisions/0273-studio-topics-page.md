# 0273 — Studio Topics page

AUTH-027 (#354), worked under `--no-approval`. Builds the page and the seat switch on top of 116
(CNT-020, 0272). This file records what the card left open.

## Decisions

1. **The nav entry sits in "Content", after Reviews**, not in "Admin". The Admin group renders for
   admins only (`StudioSidebar.tsx`, `{isAdmin && <NavSection label="Admin" …/>}`), and a seat an
   admin granted the switch is not an admin. The entry is shown from `can_manage_topics()` alone,
   read once in the Studio layout (`lib/topics/adminServer.ts`); a failed read hides it.
2. **A lapsed seat loses the page (owner, 2026-11-30, on 0272 Decision 7, option (a)).** The page
   and the nav entry both follow `can_manage_topics()` alone, which needs an active seat, so a lapsed
   seat with the switch on gets Studio's 404, as `/studio/imports` does with `can_import_course()`.
   No new read predicate and no migration. **The acceptance line "A lapsed seat sees the page
   read-only" is dropped by the owner and is not met.** Measured: a seat with the switch on and
   expired gets "Page not found", no nav entry, and a direct `create` answers 403
   (`scripts/topics-page-local-run.ts`).
3. **One JSON route, `/api/studio/topics`**, with four actions (create, labels, reorder, archive),
   relayed through `relayRpc`; the RPCs are the gate, the route validates shape only.
4. **Move up and down swap with the active neighbour** and send every code, retired ones included
   (`reorder_topics` refuses anything else). A retired topic keeps its place in the list.
5. **The code proposal returns "" when there is nothing to slug** (blank or symbols only).
   `slugifyLessonTitle` falls back to `"lesson"`, which is a slug, not a proposal. Cyrillic
   transliterates (`Песни` gives `pesni`), so the card's "Cyrillic-only input gives an empty
   proposal" is not what happens: the shared slugifier transliterates it, and the author can edit the
   result before saving. Recorded as a deviation from the card's wording; the empty case is a
   blank or symbol-only label.
6. **The Guide gets a fourth audience, `topics`** (`can_manage_topics()`), so the "Manage topics"
   article reaches a granted non-admin and is hidden from a plain author. `GuideReader.canManageTopics`
   is optional so existing readers type-check.

## What would make us revisit

- A topic count large enough that move-by-one is tedious (then drag, or move to top).
- Owners wanting a lapsed seat to still see the list (then 0272 option (b) and a read predicate).
