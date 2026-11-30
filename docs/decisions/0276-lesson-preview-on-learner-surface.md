# 0276 — The lesson preview moves to the learner's surface

Ad hoc, owner request (2026-11-30): "the author can't really see the real picture after saving, because
preview happens on the Studio styled page, not on the student's view one. Make the course's Preview the
closest as possible to the actual student UX."

## Context

AUTH-005's preview (`/studio/courses/<id>/lessons/<lessonId>/preview?version=`) drew the bare
`LessonPlayer` inside Studio's root layout and shell. Measured against the lesson page a learner gets
(`app/(english)/courses/[courseSlug]/[lessonSlug]/page.tsx`), it was missing:
- the Alina Cher violet: `surface-alina` is set on the English `<html>` only
  (`app/(english)/layout.tsx`), and Studio is indigo;
- Unbounded and Caveat (`app/displayFonts.ts`), which load only on the English and sign-in layouts;
- the grid paper, `LessonBand`, the sticky `LessonProgressStrip`, the contents rail and sheet
  (0265/0268/0270), the course-aware completion card (0209) and the footer;
- a working recorder: a voice task showed its disabled placeholder (0100).

It also sat inside Studio's sidebar and scroll container, so widths and stickiness differed.

## Options

A. **Restyle inside Studio.** Wrap the player in `surface-alina`, grid paper, band and strip. It is
   cheaper, but it can never match: Studio's root has no display fonts or English theme script, its
   `main` scrolls on its own, and the sidebar takes width. Every learner-page change would need a
   second copy.
B. **An editor-only route on the English surface**, drawing the lesson page's own components under
   the English root layout. Chosen by the owner.

Viewer (owner's choice): **a visitor who isn't signed in.** The other options were a signed-in learner
(the notebook and its button drawn but inert) or a toggle between the two.

## Decision

1. **Route:** `app/(english)/preview/lessons/[lessonId]/page.tsx?version=<id>`.
   - proxy.ts adds `/preview` to the gated namespaces, so a signed-out author goes to `/login?next=`.
   - The page reads the lesson under the caller's session, then calls `canEditCourse` on that
     lesson's course. Anything else is the surface's 404, so the page is not advertised. RLS on
     `lesson_versions` (041) stays the boundary.
   - `pageLangForPath` treats it as English lesson chrome (0080 Decision 5).
   - `lessonPreviewHref` (lib/lessonPreviewHref.ts) is the one URL builder. Studio's old URL
     `redirect()`s there, and `PreviewClient.tsx` is deleted.
2. **What it draws** is the lesson page's signed-out tree: `LessonBand` (`account={null}`),
   `LessonPageClient`, the strip, the rail and the completion card, for the stored version.
   - The band's title, description and minutes come from the lesson row, read under the author's
     session, so a draft lesson and a draft course still have them.
   - The exercise count is the previewed document's (`countPracticeBlocks`), not
     `published_item_count`.
   - The course around the lesson is read as a session-less visitor: `readPublicCourse` with the anon
     client, split out of `getPublicCourse` as `readPublicLesson` was (the AUTH-009 precedent). The
     rail's lessons and states are therefore a visitor's.
   - A lesson not yet in the visitor's list (a draft) is placed by ordinal, then slug
     (`previewNav`, lib/lessonPreviewNav.ts). A draft course gives no position and no course context,
     so the rail lists only the chapters.
3. **The content always shows**, whatever the access level. A preview of a "sign-in required" or paid
   lesson shows what someone who can open it gets, in a visitor's chrome. What a visitor who can't
   open it sees stays Studio's "Visitor view" (AUTH-009).
4. **Nothing is saved:**
   - `lessonVersionId=""`, so no attempt and no open are recorded, locally or on the server;
   - a new `preview` flag on `LessonPlayer`, so no funnel event is sent (the old preview sent
     `lesson_start` and `lesson_complete` with an empty path);
   - the same flag draws the completion card's registration offer as a visitor sees it, but `inert`,
     so a signed-in author can't start a sign-up or an OAuth link from it;
   - `lessonPath=""`, so a writing task keeps no draft (WRITE-001);
   - voice tasks get the context a visitor gets (`mode: "practice"`, with VOICE-018's sign-in
     invitation while the analysis is on): the real recorder, on the device only.
5. **The Studio part is one bar above the band** (`PreviewBar.tsx`). It holds "Preview: what a visitor
   sees" and "Nothing you do here is saved.", then Back to editor and "Publish this version" for
   exactly this version.
   - Publishing keeps the 045 staleness check, shown as an inline notice with a link back to the
     editor.
   - It reads "Published" when this version is already live.
   - A lapsed seat (TCH-008) gets the button disabled with the reason.
   - It is not sticky, so the lesson's own strip behaves as a learner's does. The English layout has
     no Toaster, so outcomes are lines in the bar, and nothing from Studio (WriteArea, sonner) is
     imported.
6. **Links inside the lesson** (Back to course, Next lesson, the rail) are the real public links, as
   a learner has them. On a draft course they reach the 404. The bar's Back to editor is the way
   back.

## Revisit if

- An author needs to check the signed-in learner's chrome (the notebook button, the account pill), or
  asks for a toggle between the two viewers.
- The "Visitor view" should move the same way (proposed as its own card).
- A learner-page change needs data the preview can't give for a draft (for example a cohort week).

## Measured

The full figures are in the 2026-11-30 "Lesson preview on the learner's surface" entry in
docs/ui-decisions.md (`scripts/lesson-preview-local-run.ts`, local stack, Edge). In short:
- 360/360 and 1280/1280 in every state, with the violet tokens, Unbounded, the strip, the rail or
  sheet, and the footer;
- no `lesson_attempts`, `lesson_opens` or `funnel_events` written;
- publish and stale behave as in AUTH-005;
- access: signed out goes to /login, a non-editor gets 404.

**Surprise:** the first run wrote one `landing_view` with the preview's path. The English layout's
`EntryViewBeacon` counts the first English page a tab opens, and an author arriving from Studio opens
it fresh. It now skips `/preview/` (`EntryViewBeacon.test.tsx`, with a course page as the positive
control); the second run wrote none.

**Budget** (`npm run budget:local`):
- +25 B on every English route;
- true-or-false 274,089 → 274,166 B of 274,432;
- applied-practice 302,700 → 302,779 of 303,104.
