# 0323 — AUTH-029: the Visitor view moves to the learner's surface

Status: **decided unattended** (AUTH-029 ran `--no-approval`). Follows docs/decisions/0276.

## Context

0276 moved the lesson preview to an editor-only page on the English surface and listed "the Visitor
view should move the same way" under "Revisit if". The Visitor view (AUTH-009, docs/decisions/0103,
`/studio/courses/<id>/lessons/<lessonId>/visitor`) still drew `LessonBand` and `LessonUnavailable`
inside Studio's shell, in a bordered frame, in Studio's indigo, without the display fonts, the grid
paper or the footer. AUTH-029 asks for it to sit beside the preview, so the author sees the sign-in
and paid screens exactly as a visitor who isn't signed in does.

## Decision

1. **Route:** `app/(english)/preview/lessons/[lessonId]/visitor/page.tsx`, no `version` (a visitor
   gets the published version, or nothing).
   - Gate as the preview: the lesson under the caller's session (`getAuthoredLessonRef`, which also
     gives the access level for the bar), then `canEditCourse` on ITS course; anything else is the
     surface's 404. proxy.ts already sends a signed-out caller under `/preview/` to `/login?next=`.
   - `pageLangForPath`'s `PREVIEW_PAGE` now also matches `/preview/lessons/<id>/visitor`, so it gets
     English lesson chrome; anything else under `/preview` stays the 404's Russian
     (`surfaceLang.test.ts`).
   - `lessonVisitorViewHref` (lib/lessonPreviewHref.ts) is the one builder. Studio's old URL
     `redirect()`s there, and the course editor's eye links use it.
2. **What it reads:** `readPublicLesson` and `readPublicCourse` (0276's split) with the session-less
   anon client, side by side. The state is `lesson_state`'s, never a TypeScript level-to-state map
   (0103 Decision 1). "Lesson N of M" comes from the visitor's course read (`lessonNav`), as on the
   lesson page since PROG-008; a failed course read gives no position rather than an error.
3. **What it draws**, full page in `<main className="grid-paper flex-1">` under the English root
   layout. The card asked for "the footer"; the English layout has had none since 2026-12-02
   (`app/(english)/layout.tsx`, the comment at "There is no footer"), so neither the lesson page nor
   this page draws one, and the measurement printed `footer false` for both kinds of page alike.
   - `not_available`: the lesson page's own `LessonBand` (`account={null}`) and
     `LessonUnavailable`. The buy link follows the lesson page's rule (PAY-006, 0317: a paid lesson
     of a self-paced course with an active offer, payments on) and is the visitor's form,
     `/login?next=<buy path>`. Active offers are readable by anyone (131, "course_offers: read
     active"), so the editor's session reads the same rows.
   - `ok`: the band, then one card in the paid card's frame: "A visitor who isn't signed in can open
     this lesson, so there is no screen to show." with "Preview the lesson" (the published version,
     through `lessonPreviewHref`) and "Open the lesson page".
   - `not_found`: one card, no band (the public path returned nothing to draw one from): "Visitors
     can't reach this lesson yet. Publish the lesson and the course, then come back."
4. **The Studio part is one bar above the band** (`VisitorBar.tsx`), PreviewBar's frame without its
   button: "Visitor view: what a visitor who isn't signed in sees", the lesson's access level, and
   "Back to course in Studio". A Server Component; no Studio imports. The sign-in screen's buttons
   stay real links, as on the lesson page (a signed-in author following one is sent on to its `next` by
   proxy.ts's `user && isAuthRoute` branch).
5. **Nothing is recorded:** the page renders no player, so no attempt, open or funnel event can be
   sent; `EntryViewBeacon` already skips `/preview/` (0276), so no `landing_view` either.

## Not possible: the scheduled screen as a visitor

The card asked for the scheduled state to be measured. A visitor who isn't signed in can never get
it: `_lesson_access_at` (migration 125, the `unlock_at` subquery and the `CASE`) derives `unlock_at`
only from the caller's own `run_enrolments`, so with no user it is NULL and a cohort's entitled
lesson reads `needs_entitlement` (the paid card with the course's "How to join" link). The Visitor
view therefore shows that, which is the truth for a visitor. The scheduled screen belongs to an
enrolled learner's view, which the card puts out of scope ("a signed-in learner's view of a gated
lesson"). It was measured on a cohort lesson instead.

## Revisit if

- An author needs an enrolled learner's or a signed-in non-buyer's screen (the scheduled card, the
  account pill): that is 0276's viewer toggle, not this page.
- The lesson page's denied state gains data a visitor read can't give.

## Budget: +9 B on every English route, accepted

The card asked that no learner route grow. `npm run budget:local` (Supabase
`http://127.0.0.1:54321`, the local stack) printed +9 B on every English route, all within budget:
`/` 197,854 → 197,863 B (202 KB); true-or-false 274,981 → 274,990 B (269 KB); applied-practice
303,738 → 303,747 B (297 KB); `/my/settings` 204,270 → 204,279 B (208 KB). The cause, found in the
built chunks: `HtmlLang.tsx` (a Client Component in the English layout) imports `pageLangForPath`,
and the shared chunk now carries `PREVIEW_PAGE=/^\/preview\/lessons\/[^/]+(\/visitor)?$/`. Without
that change the page's `<html lang>` would be the 404's Russian while its chrome is English, which
the card's own route line rules out. Accepted, as 0276 accepted its +25 B for the same reason.

Revisit if a route's figure comes within a few bytes of its budget: `pageLangForPath` could match
`/preview/` by prefix and leave the 404s under it in English.
