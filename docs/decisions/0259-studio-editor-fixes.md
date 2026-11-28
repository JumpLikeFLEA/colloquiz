# 0259 — Studio editor: no alt text field, Preview keeps unsaved work, a trail in the top bar

Status: decided (owner, chat, 2026-11-28); ad hoc, no card. No migration, no new dependency, no
new token, no hosted write.

Supersedes docs/decisions/0020's "`alt: string` (required)" for the theory image block, and the
same requirement on a matching image element (0013's content shape).

## Context

The author reported three problems in Studio's course and lesson editors:

1. Alt text is a required field on images, and she doesn't need it.
2. When a save fails validation (her example: no alt text), Preview still opens, but it shows the
   last saved version, and the unsaved edits are lost. The Preview button was a plain link to
   `?version=<last saved id>` (`LessonContentEditor.tsx` before this change), and nothing guarded
   leaving the page with unsaved edits.
3. Inside a course, the top bar only says "Studio", and the course page has no link back to the
   course list at all.

## Decision 1: alt text is optional, and the editor has no field for it

Options: keep alt required; make it optional but keep the field; remove the field (owner's pick,
for both the theory image block and a Match pairs image card).

- `ImageBlockSchema.alt` and a matching image element's `alt` are `authoredString().optional()`.
  An empty `alt: ""` is still rejected when present.
- The image form and the matching element editor have no alt input. New blocks and elements have
  no `alt` key.
- An alt already stored in a document stays and still renders (measured below). Nothing strips it.
- Where alt was the only name of a matching image, the fallbacks are `[image]` (the teacher's view
  of answers, "Ask the teacher"), "Image" (the answer review's heading line) and "(image)"
  (the item playground). The player renders an image with no alt as decorative (`alt=""`), and
  its caption carries any meaning.
- The import prompts (`prompts/course-import/system-v2.md`, `prompts/draft-lesson.md`) still ask
  for alt. Their output still parses, and changing them would mean a new prompt version, so they
  are unchanged.

Revisit if: an accessibility review asks for alt again, or a lesson relies on an image to carry
meaning that its caption doesn't.

## Decision 2: Preview saves first; leaving with unsaved edits asks

Options:
- render the unsaved draft client-side: an invalid block cannot render;
- open the preview in a new tab: the editor survives, but the preview still shows the old
  version;
- save, then open the preview (chosen).

- Preview is a button. With no unsaved change it opens the current version. With one, it saves
  first. If the save succeeds it opens the new version. If it fails, the author stays in the
  editor with the edits and the field errors, and a toast reads "Fix the errors below to preview
  your changes." It never opens the older version.
- `useUnsavedChangesGuard` covers leaving. While the lesson is dirty, a reload or closing the tab
  gets the browser's prompt (`beforeunload`). A same-origin link click in this tab gets "You have
  unsaved changes. Leave without saving them?". The click is caught on `document` in the capture
  phase, so on Cancel Next's `Link` never sees it. Whether a click is asked about is the pure
  `lib/unsavedChangesGuard.ts`.
- Found while measuring: an unbroken lesson title pushed Preview and Save off the page (`main`
  1276/360 and 1276/1024). The title column now takes `min-w-0` and `break-words`, the same fix
  SHELL-038 made on the course editor.

Revisit if: an author loses work some other way, for example through the browser's Back button
inside the app.

## Decision 3: the trail is in the top bar, rendered on the server

Options: a trail at the top of each page; a trail in the top bar (owner's pick).

- The trail is a parallel-route slot, `app/(studio)/studio/@crumbs/`, passed by Studio's layout to
  `StudioTopbar`, so titles are in the first HTML with no flash.
- Next keeps an unmatched slot's last page on a soft navigation
  (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/parallel-routes.md`,
  "Behavior"). So the slot matches every Studio path: `page.tsx` (`/studio`), `[...catchAll]`
  (everything else) and `default.tsx` ("Studio", for a hard load it cannot match).
- The trail itself is the pure `lib/studio/crumbs.ts`. For example, "Courses › <course> › <lesson>
  › Preview / Visitor view", "Courses › <course> › Runs and calls / Stats", and "Courses ›
  Imports".
- Titles are read under the caller's RLS (`lib/studio/crumbTitles.ts`). A failed read shows
  "Course" / "Lesson".
- The in-page back arrows stay beside the trail: each goes one step up. They were first removed as
  covered by the trail, and restored the same day at the owner's request ("return the get back
  arrow which brings the author one step back"):
  - the lesson editor's and the visitor view's "Back to course";
  - the preview's "Back to editor";
  - the course-title links on runs and stats, which now truncate;
  - a new "← Courses" on the course page, which had no way back before.
- A side effect: `@next/next/no-html-link-for-pages` reads the slot's catch-all as a page under
  `/studio/` and flagged `/my`'s deliberate plain `<a href="/studio">` (0251). It has a scoped
  disable with the reason.

Revisit if: a soft navigation ever shows another page's trail. That would mean the slot stopped
matching, and the `[...catchAll]` is the first thing to check.

## Measured

Local stack, `next build` + `next start` on :3100, Edge. A scratch admin, and a scratch course and
lesson whose titles are a 67-character unbroken word plus " course" / " lesson". The lesson's
first version holds a prose block and an image with `alt: "An old alt"`. The admin, course,
lessons and versions were removed after.

- **Trail.**
  - At 1280, the course page reads "[Courses] › *course*", runs "… › *Runs and calls*", stats
    "… › *Stats*", the lesson editor "[Courses] › [course] › *lesson*", the visitor view and
    preview "… › [lesson] › *Visitor view* / *Preview*". The inbox, courses and learners read
    "*Inbox*", "*Courses*", "*Learners*".
  - At 360, the last two show.
  - The first run truncated "Courses" to "Cour…" at 1280. It is now `shrink-0`.
- **Soft navigation.** From the lesson editor, the sidebar's Learners link gives "*Learners*",
  then Courses gives "*Courses*".
- **Widths.**
  - `scrollWidth/innerWidth` is 360/360 and 1280/1280 on every page above, and the header is
    360/360 and 1024/1024.
  - Studio's `main`:
    - the lesson editor was 1276/360 and 1276/1024 before the title fix, and 360/360 and
      1024/1024 after;
    - the visitor view is 901/360 from its `h1` ("Visitor view: <title>", no break rule), as
      before this change;
    - every other page is 360/360.
- **Decision 1.** The image form shows no "Alt text" and one "Image URL". The row summary reads
  "(image)". An image added with only a URL saved with no `alt` key. The stored "An old alt"
  rendered as `img[alt="An old alt"]` in the preview.
- **Decision 2.**
  - With an empty Multiple choice added, Preview left the URL unchanged, showed the toast and kept
    the row.
  - With the lesson dirty, the trail's Courses link and the sidebar's Learners link each raised
    the confirm. On Cancel the editor stayed.
  - After the bad block was deleted and a chapter added, Preview saved and opened the new version,
    which showed the chapter.
