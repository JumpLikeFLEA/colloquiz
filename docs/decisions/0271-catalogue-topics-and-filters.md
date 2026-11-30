# 0271 — Catalogue topics and filters

Owner, 2026-11-30, in chat. Cards: CNT-020 (topics as data), AUTH-027 (Studio Topics page),
AUTH-028 (tagging a course), SHELL-041 (landing filters).

## Context

The owner's category list (2026-11-30) mixed four kinds of category:

- level;
- price;
- material: Movies and TV series, Songs;
- theme or focus: Travel, Relationships, Grammar, Idioms, Phrasal verbs, Conversational English.

The landing catalogue lists every course with no way to narrow it, and the onboarding routes plan
about 27 courses.

## The owner's picks (chat, 2026-11-30)

1. Three filter groups: level, topic, price. Several picks per group; OR within a group, AND across
   groups: (A2 or B1) and (Songs or Conversational English).
2. No "+" levels. "B1+" is dropped; a learner between levels picks B1 and B2. `courses.level` stays
   A1–C2, unchanged. The onboarding quiz's route labels ("B1+" for p6, "B1–B2" for songs,
   `lib/onboarding/routes.ts`) are the partner's route names and stay as they are.
3. Topics live in a table (`topics`, plus `course_topics` linking courses to topics), not in a CHECK
   and not in code, so adding, renaming, reordering or retiring a topic needs no migration and no
   deploy.
4. A Studio "Topics" page from the start. Admins manage topics, and an admin can grant that to an
   author's seat (a switch on the seat card, like the course-import grant).
5. The catalogue stays on the landing page. No `/courses` page.
6. Phones: one sideways-scrolling row per group. Desktop: one wrapped bar with separators between
   groups (the owner's drawing).
7. The card shows every topic a course has, at the bottom above the lessons line. Level and price stay
   above the title, so titles line up across a row. No cap on how many topics a course can have.
8. Free/Paid is worked out from the lessons, not stored: Free when none of the course's published,
   non-archived lessons has `access_level = 'entitled'`, Paid when at least one does. A course with no
   published lesson has no price label and matches neither price chip. Display only; it gates nothing.

## Defaults taken in chat, open at the cards' plan checkpoints

- An unselected chip counts the courses that would match with its group's selection replaced by that
  chip alone, the other groups unchanged. A selected chip shows × instead of a count.
- An unselected chip with a count of 0 is dimmed and does nothing when tapped.
- A chip is shown only if at least one listed course carries its value; a group is shown only if it
  has two or more chips.
- The selection lives in the URL (`?level=A2,B1&topic=songs,idioms&price=free`), read on the server
  for the first render; shared links end in `#catalogue`; unknown values are ignored.
- Result order stays `created_at`.
- Topic codes are permanent lowercase-hyphen slugs, proposed from the English label and editable only
  before the first save; labels change, codes never (shared links use them).
- A retired topic leaves the filters and Studio's tagging picker; courses keep their links to it, so
  restoring brings everything back.

## Considered and not chosen

- A CHECK-constrained `topics text[]` column on `courses`: every topic change would be a migration.
- `text[]` validated by a trigger against a `topics` table: an array element cannot carry a foreign
  key, so integrity would rest on a hand-written trigger.
- The topic list in code: a deploy per change, and no database guard on typos.
- Single-choice groups.
- A `/courses` page.
- At most two topics per card.
- "+" levels in `courses.level`.
- A stored free/paid flag: migration 041 dropped `courses.access` for exactly that reason.

## What would make us revisit

- The catalogue grows past what one landing section can hold (then `/courses`, or search).
- The partner wants topics grouped (material vs theme) or sub-filters.
- PAY-002 changes what "Paid" means (bundles, subscriptions).
- Filter-usage data, once there is a card for it, shows learners don't use a group.
