# 0264: Collapsible chapters in the player and the Studio outline

Step 2 of three (owner, 2026-11-29; step 1 is 0263, step 3 the lesson sidebar).

## Context

A long lesson is one long scroll. Level-1 headings are chapters since 0128, but only Studio
shows them as such; the player draws a chapter heading like any other block.

## Decisions

1. **The grouping is shared.** `isChapterHeading`, `groupChapters`, `INTRO_GROUP_ID` and the
   `BlockGroup`/`HeadingBlock` types moved to `lib/lessons/chapterGroups.ts`, and
   `lib/studio/chapters.ts` re-exports them, so the editor's imports are unchanged and the player
   does not import from `lib/studio`.
2. **A chapter is a native `<details open>`** (`ChapterSection.tsx`), the 0220 table precedent: open
   on every load, nothing stored, no JS of ours for the toggle. The `<summary>` holds the existing
   heading (an `h2`), a rotating `▼` and the chapter's count. The blocks sit in an inner flex div with
   the column's own gap (`LESSON_GAP_CLASS`), not on the `<details>`: `display: flex` on a `<details>`
   is not honoured by every engine.
3. **The count is "answered", not "correct"** (0079 D6): `answered/total` over the chapter's
   exercises, counting earlier visits as the strip does (0210), or a ✓ when all are answered. A wrong
   answer counts. A chapter with no exercises shows no count. Screen-reader text names it.
4. **The intro renders flat**, and a lesson with no level-1 heading renders exactly as before (one
   group, same `groupImageRuns` pass; a test asserts no `<details>`).
5. **A link into a closed chapter opens it.** The answer review's `#exercise-…` links call
   `openChaptersAround` in `onClick`. *Hypothesis, not verified in a phone engine:* the browser's own
   fragment navigation and find-in-page also open a closed `<details>`; nothing relies on it.
6. **The summary carries `id="chapter-<block id>"`** (`chapterAnchorId`, `scroll-mt-20`) for step 3's
   contents panel.
7. **The sign-in teaser stays flat** (`TeaserBlock`); the Studio preview gets chapters automatically,
   because it is the learner's view.
8. **Studio outline:** clicking a chapter's title folds it (as the chevron does); a new pencil
   ("Edit chapter title") opens the heading's form, which the title used to open.

## Budget

`npm run budget:local`, same machine, before (stash) and after:
true-or-false 267,198 → 267,853 B (limit 268,288); applied-practice 295,811 → 296,466 B (limit
296,960). +655 B on both lesson routes; every other route within 8 B (`/login`, `/`, `/ (phone)`).
Headroom left: 435 B and 494 B. `/runs/…f1a1` is over its limit before and after (pre-existing).

## Verification

`LessonPlayer.chapters.test.tsx` (7): no chapter without a level-1 heading, grouping with the
intro flat and a level-2 heading inside its chapter, anchor ids, per-chapter counts (a wrong answer
counts; none for a chapter without exercises), the review link opening the closed chapter it points
into and not the other. `LessonContentEditor.chapters.test.tsx` gains the title/pencil test.
`npm run check` exit 0.

Not measured: 360px or any browser of the chapter rows (no seeded lesson has a later level-1
heading; a scratch course is owed before step 3 is called verified), the matching bank's
`sticky bottom-0` inside a `<details>` in a browser, WebKit/Chromium fragment behaviour.

## Revisit if

- Learners lose their place when a chapter is folded (then remember state per lesson).
- The byte headroom runs out: the chapter code is ~0.65 KB of the free lesson's first load.
