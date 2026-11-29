# 0269 — Video block: paste the link, play a clip

Ad hoc, 2026-11-29. Owner request: the author wants to paste the full YouTube
link, and to set exact timecodes.

## Context

Studio's video form asked for a bare 11-character "YouTube video id, not a
URL" (CNT-003, docs/decisions/0020). An author copies a link from YouTube, not
an id, so every video block began with picking the id out of a URL by hand.
There was also no way to play only part of a video.

## Options

- **Timecodes.** Asked the owner: start and end; start only; or a chapter list
  under the video that jumps the player. The owner chose start and end. A
  chapter list needs the YouTube iframe API, which means client JS on every
  lesson with a video.
- **Where the link is read.** (a) Store the pasted URL and parse it at render.
  (b) Parse it in the editor and store only the id. (b) keeps CNT-003's rule
  true of the stored document ("accepts only a YouTube video id, not an
  arbitrary URL"). `lesson_teaser` (055), the importer and old blocks are then
  untouched.

## Decision

1. `VideoBlockSchema` keeps `youtubeId` (11 characters) and gains optional
   `start` and `end`, whole seconds. When both are set, `end` must be after
   `start`; the error goes on `end`. Absent means the whole video. Additive:
   every stored block still parses. The id's error now reads "Paste a YouTube
   link or video id".
2. `lib/lessons/youtubeLink.ts` (pure, tested) reads a bare id or a watch,
   youtu.be, shorts, embed, live, mobile or nocookie link. It also reads the
   link's `t=` / `start=` (`90`, `90s`, `1m30s`, `1h2m3s`) and typed timecodes
   (`65`, `1:05`, `1:02:05`).
3. Studio's form (`VideoBlockForm.tsx`) has "YouTube link", then "Start
   (optional)" and "End (optional)", then the caption. The link text lives in
   the form; only the id is stored. Unreadable text is stored as typed, so the
   schema's error shows under the field on Save. A link with `t=` fills Start
   only when Start is empty. An unreadable timecode stores nothing and shows
   "Enter a time like 1:05" once the field loses focus. The block row reads
   "<id> · 1:05–2:30".
4. The player's embed adds `&start=N&end=M` (YouTube's own parameters, no new
   JS). The sign-in teaser's link adds `&t=Ns`. YouTube's watch page has no end
   parameter, so a teaser visitor's video plays on past the end.
5. `end` stops playback, but the learner can still scrub outside the clip. It
   is a convenience, not a lock; video stays decorative (docs/handoff.md).

## Measured

`scripts/video-block-local-run.ts` (local stack, `next build` + `start`, Edge),
printed:

- Lesson, anonymous: `scrollWidth/innerWidth` 360/360 and 1280/1280, before and
  after the click. iframe src
  `…/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&start=65&end=150`.
- Editor as an admin at 360:
  - loaded: 360/360, main 360/360; link `https://youtu.be/dQw4w9WgXcQ`, start
    `1:05`, end `2:30`;
  - with Start cleared, pasting `…watch?v=9bZkp7q19f0&t=1m30s` gave start
    `1:30`;
  - End `1:00`, then Save, showed "The end must be after the start" (360/360,
    main 360/360);
  - End `2:3`, blurred, showed "Enter a time like 1:05" (360/360).
- End `2:30`, saved: 1280/1280, main 1024/1024. After a reload the row read
  `9bZkp7q19f0 · 1:30–2:30`. Stored:
  `{"id":"v1","end":150,"kind":"theory","type":"video","start":90,…,"youtubeId":"9bZkp7q19f0"}`.
- Cleanup: courses 0, versions 0, users 0 left.
- `npm run budget:local` (Supabase `http://127.0.0.1:54321`): true-or-false
  273,858 B (0268: 273,761) of 274,432; applied-practice 302,471 B (0268:
  302,374) of 303,104. `/runs/…f1a1` is over its budget, as it was before.

Not measured: the teaser's link in a browser (`buildYouTubeWatchUrl` is unit
tested), dark mode, a phone.

## Revisit if

- Authors want several labelled moments in one video (the chapter list).
- A clip must not be playable outside its range: that needs the iframe API,
  not embed parameters.
- The importer should emit `start`/`end`. Its prompt doesn't mention them yet,
  so an imported video plays whole.
