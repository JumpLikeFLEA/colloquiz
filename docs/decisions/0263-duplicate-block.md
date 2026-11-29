# 0263: Duplicate a block in the lesson editor

Step 1 of three (lesson sidebar, collapsible chapters, duplicate block; owner, 2026-11-29).
Steps 2 and 3 get their own files.

## Context

Authors rebuild near-identical exercises by hand. The editor has copy for whole lessons and courses
(0214) but not for one block.

## Decisions

1. **A block row gets a "Duplicate block" icon** (`Copy`) before Delete. The copy lands directly
   under the original, in the same chapter, and opens expanded. Level-1 headings are chapter headers,
   not rows, so a chapter has no duplicate in v1.
2. **What is renewed** (`lib/studio/duplicateBlock.ts`): the block id (a repeat fails
   `parseLessonDocument`, and attempts, submissions and notebook anchors are keyed by it); for a
   practice block `item.id`; for a selection, `explanationRef` and its `explanations` key when the
   ref is the item's own id (the template convention; the coverage check rejects a key no ref
   points at). Option, row, pair and gap ids stay: they only need to be unique within an item.
3. **A voice task loses `compare`.** Before, interim and after may appear once per lesson and course
   (`lib/lessons/voiceCompare.ts`). `singleCheck` and `listenFor` are kept. A toast says the copy is
   a weekly task.
4. **Bug fixed: shared images.** `save()` deleted every queued replaced-image path. A duplicated image
   block (or a matching item with image content) shares its URL, so replacing the image in one copy
   deleted the other's file. `unreferencedPaths(queued, blocks)` now filters the queue against the URLs
   (`extractLessonImageUrls`, so audio and matching images included) of the document being saved.
   Not changed: the existing behaviour that a queued path a published version still uses is deleted
   (see the 0217 note in `LessonContentEditor`).

## Verification

`lib/studio/duplicateBlock.test.ts` (22 tests): every block kind, original and copy parse together,
a copy with the old id is rejected (negative control), the fixture itself parses (positive control),
explanation re-keying, `compare` dropped, `unreferencedPaths` over image, matching image and none.
RTL test in `LessonContentEditor.chapters.test.tsx`. `npm run check` exit 0; 230 tests in Studio and
`lib/studio`, `lib/studioGuide` pass. No English route changes, so no `npm run budget` figure applies.
Not measured: storage-level check that replacing an image in a copy keeps the original's file, and
360px of the new button (one icon in the existing row).

## Revisit if

- Authors ask to duplicate a whole chapter.
- A new block field must be unique per block (a new `listenFor`-like key); add it to `duplicateBlock`.
