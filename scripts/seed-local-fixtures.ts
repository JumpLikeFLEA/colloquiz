/**
 * PLAY-006's local verification fixtures, as a committed, idempotent script
 * rather than the throwaway psql/GoTrue-admin-API calls the card was
 * originally verified with (docs/decisions/0056). Creates one published
 * course (`play-006-smoke`) with a free, paid, draft, archived and sign-in lesson
 * plus an invalid-stored-document lesson, three real GoTrue users
 * (signed-in / entitled / editor — anon needs none), one course_entitlements
 * row and one course_editors grant.
 *
 * Also seeds a SECOND, separate course — the real `future-imperfect`
 * (slug and all, read straight from `authored/courses/future-imperfect.json`,
 * never hand-copied) with its first lesson, `true-or-false`, and its
 * drag-heavy lesson, `applied-practice` (matching + ordering + selection, 25
 * blocks), both published and in the free sample. This exists purely so
 * `scripts/budget.ts` measures realistic lessons instead of the synthetic
 * `play-006-smoke` fixture's minimal one — PLAY-012's review note: "budget
 * against realistic content, not a worst case" (docs/decisions/0057). If
 * that course is ever actually imported and published for real (OPS-010),
 * this fixture's slugs already match it, so budget.ts's routes need no
 * further change at that point.
 *
 * `scripts/budget.ts`'s `/courses/future-imperfect/true-or-false` and
 * `/courses/future-imperfect/applied-practice` route entries require this
 * seed to exist before those measurements resolve to anything but a 404 —
 * run this script first against a local stack.
 *
 * ANON-003/005/006 (attempt recording) are expected to reuse this same
 * fixture set rather than each growing their own throwaway seed — see
 * docs/decisions/0056, "What would make us revisit it".
 *
 * SAFETY: refuses to run against anything but a local Supabase URL. This
 * script uses the service-role key and would otherwise be a live-data
 * script running against the hosted project — exactly the class of mistake
 * docs/decisions/0052 exists to prevent.
 *
 * Usage: npx tsx --env-file=.env.local scripts/seed-local-fixtures.ts
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { deflateSync } from "zlib";
import { join } from "path";
import { countPracticeBlocks, parseLessonDocument } from "../lib/lessons";
import { PLAYGROUND_EXAMPLES } from "../lib/items/__fixtures__/playgroundExamples";
import { LOCAL_LAVA } from "./localPayments";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

if (!url || !key) die("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.");

let host: string;
try {
  host = new URL(url).hostname;
} catch {
  die(`NEXT_PUBLIC_SUPABASE_URL is not a valid URL: ${url}`);
}
if (host !== "localhost" && host !== "127.0.0.1") {
  die(
    `Refusing to run: NEXT_PUBLIC_SUPABASE_URL's host is "${host}", not localhost/127.0.0.1. ` +
      "This script creates real auth users and writes course/lesson rows with the service-role " +
      "key — it must only ever run against a local `supabase start` stack (docs/decisions/0052).",
  );
}

const supabase: SupabaseClient = createClient(url!, key!);

const COURSE_SLUG = "play-006-smoke";
const PASSWORD = "password123!";
const USERS = {
  signedIn: "play006-signedin@example.com",
  entitled: "play006-entitled@example.com",
  editor: "play006-editor@example.com",
  // PROG-002 (docs/decisions/0120): the learner home's fixture learner.
  learnerHome: "prog002-learner@example.com",
  // PROG-007 (docs/decisions/0191): the before/after screen fixture learner.
  finalScreen: "prog007-learner@example.com",
  // PAY-006 (docs/decisions/0317): the buyer the checkout e2e signs in as.
  buyer: "pay006-buyer@example.com",
  // VOC-002 (docs/decisions/0332): a learner with Vocabulary across two courses, and one at the
  // 1,000-word cap.
  vocabLearner: "voc002-learner@example.com",
  vocabCap: "voc002-cap@example.com",
  // VIS-010 (docs/decisions/0347): a learner with eight translated words, enough for every Quiz mode,
  // so /my/quiz/test and /my/quiz/match render on a fresh seed. voc002-learner keeps two playable
  // words: it is the fixture for the hub's "Needs N words" state.
  quizLearner: "voc010-quiz@example.com",
  // Staff fixture (PAY-010, docs/decisions/0329): an admin for the admin pages, and a teacher
  // with two linked students for Course access ("Purchased" and "given by an admin").
  admin: "staff-admin@example.com",
  teacher: "staff-teacher@example.com",
  purchasedStudent: "staff-student-purchased@example.com",
  grantedStudent: "staff-student-granted@example.com",
  // docs/decisions/0353: a learner with no course, kept that way (no spec plays a lesson as it), so
  // their `/` stays the landing. e2e/signedInHome.spec.ts signs in as it.
  newLearner: "onb-new-learner@example.com",
  // docs/decisions/0362: the My learning page's states. A free lesson only (Continue, Keep Talking
  // locked); a purchased course not started (Start); every course finished (Choose); and three
  // courses at once, in progress, not started and finished (Continue and My courses).
  mylFree: "myl-free@example.com",
  mylStart: "myl-start@example.com",
  mylDone: "myl-done@example.com",
  mylThree: "myl-three@example.com",
  // docs/decisions/0366: Keep Talking. A live grant on Small Talk (A2) opened last, with three
  // English Vocabulary phrases and one Cyrillic one (the bonus words); and a learner whose only
  // grant is revoked (the locked page and block).
  ktPlayer: "kt-player@example.com",
  ktRevoked: "kt-revoked@example.com",
} as const;

const VALID_DOCUMENT = [
  { id: "p1", kind: "theory", type: "prose", text: [{ text: "Cats are animals." }] },
  {
    id: "q1",
    kind: "practice",
    type: "selection",
    payload: {
      prompt: 'Pick the correct translation of the word "cat"',
      multi: false,
      options: [
        { id: "a", text: "Cat" },
        { id: "b", text: "Dog" },
      ],
      correctOptionIds: ["a"],
      explanationRef: "r1",
      explanations: { r1: '"Cat" means "cat".' },
    },
  },
];

// CNT-012's teaser fixture (docs/decisions/0094 Decision 3): three
// whitelisted theory blocks, then a self_check (the cut: it carries a
// modelAnswer), then more theory and a practice block that must never reach
// lesson_teaser's caller either.
const SIGNIN_DOCUMENT = [
  { id: "h1", kind: "theory", type: "heading", level: 1, text: [{ text: "Teaser heading" }] },
  { id: "p1", kind: "theory", type: "prose", text: [{ text: "Teaser prose." }] },
  { id: "c1", kind: "theory", type: "callout", variant: "tip", text: [{ text: "Teaser callout." }] },
  {
    id: "s1",
    kind: "theory",
    type: "self_check",
    prompt: [{ text: "Say it aloud." }],
    response: "none",
    modelAnswer: [{ text: "SECRET-MODEL-ANSWER" }],
  },
  { id: "p2", kind: "theory", type: "prose", text: [{ text: "After the cut." }] },
  VALID_DOCUMENT[1],
];

// Deliberately not a valid lesson document (PLAY-006's "invalid stored
// document renders a visible author error, not a crash" acceptance line) —
// an unrecognized block kind, so lib/lessons/parseLessonDocument.ts rejects
// it and LessonPlayerError renders instead of LessonPlayer crashing.
const INVALID_DOCUMENT = [{ id: "bad", kind: "not-a-real-kind" }];

async function upsertUser(email: string): Promise<string> {
  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (!createErr) return created.user.id;

  // Already exists — idempotent re-run. supabase-js has no getUserByEmail;
  // list and find, same as any other admin-API-only lookup.
  const { data: list, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 200 });
  if (listErr) throw new Error(`listUsers failed while resolving existing user ${email}: ${listErr.message}`);
  const existing = list.users.find((u) => u.email === email);
  if (!existing) throw new Error(`createUser failed for ${email} (${createErr.message}) and no existing user found`);
  return existing.id;
}

type LessonFixture = {
  slug: string;
  title: string;
  description: string;
  accessLevel: "anyone" | "signed_in" | "entitled";
  ordinal: number;
  document: unknown[] | null;
  archived: boolean;
  /** A cohort course's week (058); absent for a self-paced lesson. */
  week?: number;
};

async function upsertLessons(courseId: string, lessons: LessonFixture[]): Promise<void> {
  for (const lesson of lessons) {
    const { data: row, error: lessonErr } = await supabase
      .from("lessons")
      .upsert(
        {
          course_id: courseId,
          slug: lesson.slug,
          title: lesson.title,
          description: lesson.description,
          access_level: lesson.accessLevel,
          ordinal: lesson.ordinal,
          ...(lesson.week !== undefined ? { week: lesson.week } : {}),
          published_item_count: lesson.document ? countPracticeBlocks(lesson.document as never) : 0,
        },
        { onConflict: "course_id,slug" },
      )
      .select("id, published_version_id")
      .single();
    if (lessonErr) throw new Error(`lesson upsert failed (${lesson.slug}): ${lessonErr.message}`);

    const lessonId = row.id as string;

    // Append-only lesson_versions: only create one if this lesson has never
    // been published, so re-running this script doesn't grow the version
    // history or generate a new published_version_id on every run.
    if (lesson.document && !row.published_version_id) {
      const { data: version, error: versionErr } = await supabase
        .from("lesson_versions")
        .insert({ lesson_id: lessonId, document: lesson.document, source: "editor" })
        .select("id")
        .single();
      if (versionErr) throw new Error(`lesson_versions insert failed (${lesson.slug}): ${versionErr.message}`);

      const { error: publishErr } = await supabase
        .from("lessons")
        .update({ published_version_id: version.id, archived_at: lesson.archived ? new Date().toISOString() : null })
        .eq("id", lessonId);
      if (publishErr) throw new Error(`lesson publish update failed (${lesson.slug}): ${publishErr.message}`);
    }

    console.log(`Lesson: ${lesson.slug} -> ${lessonId}`);
  }
}

// OPS-037: the cover URLs below pointed at an object this script never uploaded, so the
// storage API answered 404 with a JSON body and Satori (share cards) could not decode it
// ("Unsupported image type: unknown"). A real, tiny PNG is uploaded under that name.
function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
// Three horizontal bands (violet, yellow, white), so a drawn cover is distinguishable from the
// share card's own gradient fallback.
function bandedPng(w: number, h: number): Buffer {
  const bands: [number, number, number][] = [
    [91, 63, 217],
    [255, 214, 10],
    [255, 255, 255],
  ];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour RGB
  const raw = Buffer.concat(
    Array.from({ length: h }, (_, y) => {
      const [r, g, b] = bands[Math.floor((y * bands.length) / h)];
      return Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
    }),
  );
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function uploadFixtureCover() {
  const up = await supabase.storage
    .from("lesson-images")
    .upload("fixture-cover.png", bandedPng(160, 90), { contentType: "image/png", upsert: true });
  if (up.error) throw new Error(`fixture cover upload failed: ${up.error.message}`);
  console.log("Cover: lesson-images/fixture-cover.png (160x90 PNG)");
}

async function main() {
  console.log(`Seeding PLAY-006 fixtures against ${url} ...`);
  await uploadFixtureCover();

  const signedInId = await upsertUser(USERS.signedIn);
  const entitledId = await upsertUser(USERS.entitled);
  const editorId = await upsertUser(USERS.editor);
  const newLearnerId = await upsertUser(USERS.newLearner);
  console.log("Users:", { signedInId, entitledId, editorId, newLearnerId });

  const { data: course, error: courseErr } = await supabase
    .from("courses")
    .upsert(
      {
        slug: COURSE_SLUG,
        title: "PLAY-006 smoke course",
        subtitle: "A fixture course for PLAY-006 verification",
        description: "Seeded for the PLAY-006 local full-protocol run, not real content.",
        subject: "english",
        status: "published",
        level: "A2",
        // SHELL-008: must be a URL next/image's remotePatterns actually
        // allows (the same host this script writes to), not a fake
        // "https://example.com" placeholder — a course page that tries to
        // render that 500s instead of rendering. The object itself need not
        // exist; next/image only validates the URL shape server-side, the
        // browser's own image fetch is a separate request.
        cover_image_url: `${url}/storage/v1/object/public/lesson-images/fixture-cover.png`,
        author_id: editorId,
      },
      { onConflict: "slug" },
    )
    .select("id")
    .single();
  if (courseErr) throw new Error(`course upsert failed: ${courseErr.message}`);
  const courseId = course.id as string;
  console.log("Course:", courseId);

  const { error: editorErr } = await supabase
    .from("course_editors")
    .upsert({ course_id: courseId, user_id: editorId }, { onConflict: "course_id,user_id" });
  if (editorErr) throw new Error(`course_editors upsert failed: ${editorErr.message}`);

  const { error: entitlementErr } = await supabase
    .from("course_entitlements")
    .upsert({ user_id: entitledId, course_id: courseId, source: "grant" }, { onConflict: "user_id,course_id" });
  if (entitlementErr) throw new Error(`course_entitlements upsert failed: ${entitlementErr.message}`);

  const lessons: LessonFixture[] = [
    {
      slug: "free-lesson",
      title: "Free lesson",
      description: "The free-sample lesson.",
      accessLevel: "anyone",
      ordinal: 1,
      document: VALID_DOCUMENT,
      archived: false,
    },
    {
      slug: "paid-lesson",
      title: "Paid lesson",
      description: "A paid, not-entitled-by-default lesson.",
      accessLevel: "entitled",
      ordinal: 2,
      document: VALID_DOCUMENT,
      archived: false,
    },
    {
      slug: "draft-lesson",
      title: "Draft lesson",
      description: "Never published.",
      accessLevel: "entitled",
      ordinal: 3,
      document: null,
      archived: false,
    },
    {
      slug: "archived-lesson",
      title: "Archived lesson",
      description: "Published once, now archived.",
      accessLevel: "entitled",
      ordinal: 4,
      document: VALID_DOCUMENT,
      archived: true,
    },
    {
      slug: "broken-lesson",
      title: "Broken lesson",
      description: "Invalid stored document.",
      accessLevel: "anyone",
      ordinal: 5,
      document: INVALID_DOCUMENT,
      archived: false,
    },
    {
      slug: "signin-lesson",
      title: "Sign-in lesson",
      description: "Open to any signed-in account.",
      accessLevel: "signed_in",
      ordinal: 6,
      document: SIGNIN_DOCUMENT,
      archived: false,
    },
    {
      // WRITE-001 (docs/decisions/0225): one ticked and one unticked writing
      // task, for the practice-mode measurements.
      slug: "writing-lesson",
      title: "Writing lesson",
      description: "A ticked and an unticked writing task.",
      accessLevel: "anyone",
      ordinal: 7,
      document: [
        VALID_DOCUMENT[0],
        {
          id: "w-sent",
          kind: "task",
          type: "writing",
          prompt: [{ text: "Situation 1. Describe your last holiday.\nSituation 2. Describe your home town." }],
          sendToTeacher: true,
        },
        {
          id: "w-practice",
          kind: "task",
          type: "writing",
          prompt: [{ text: "Tell a short story." }],
          sendToTeacher: false,
        },
      ],
      archived: false,
    },
    {
      // PROG-022 (docs/decisions/0248): text only, no exercise and no task, for
      // the strip's notebook button on a lesson with nothing to count.
      slug: "theory-lesson",
      title: "Theory lesson",
      description: "Text only, with no exercises.",
      accessLevel: "anyone",
      ordinal: 8,
      document: [
        VALID_DOCUMENT[0],
        { id: "p2", kind: "theory", type: "prose", text: [{ text: "Keep the phrase on second thought for later." }] },
      ],
      archived: false,
    },
    {
      // PROG-022: one typed gap, so a spec can show typed text survives a save from the dialog.
      slug: "gaps-lesson",
      title: "Gaps lesson",
      description: "One exercise with typed gaps.",
      accessLevel: "anyone",
      ordinal: 9,
      document: [
        VALID_DOCUMENT[0],
        {
          id: "g1",
          kind: "practice",
          type: "slots",
          payload: {
            prompt: "Fill in the gaps: I ___ (go) to the cinema ___ Friday evenings.",
            input: "typed",
            gaps: [
              { id: "gap-1", acceptedAnswers: ["go"], explanationRef: "gap-1-exp" },
              { id: "gap-2", acceptedAnswers: ["on"], explanationRef: "gap-2-exp" },
            ],
            explanations: {
              "gap-1-exp": 'A habitual action uses the simple present: "I go."',
              "gap-2-exp": 'Days of the week take the preposition "on": "on Friday evenings."',
            },
          },
        },
      ],
      archived: false,
    },
    {
      // PROG-023 (docs/decisions/0254): the Save bar's selection spec (e2e/selectionSave.spec.ts):
      // an English sentence, a Russian line and a paragraph over 200 characters. Its own lesson,
      // because this script publishes a lesson's document only the first time.
      slug: "selection-lesson",
      title: "Selection lesson",
      description: "Text to select and save.",
      accessLevel: "anyone",
      ordinal: 10,
      document: [
        VALID_DOCUMENT[0],
        { id: "p2", kind: "theory", type: "prose", text: [{ text: "Keep the phrase on second thought for later." }] },
        { id: "p3", kind: "theory", type: "prose", text: [{ text: "Другими словами, не торопись." }] },
        {
          id: "p4",
          kind: "theory",
          type: "prose",
          text: [
            {
              text:
                "This paragraph is deliberately long so that selecting all of it gives more than two hundred characters, " +
                "which is more than a notebook phrase may hold, and the Save bar asks the learner for a shorter selection instead of saving it.",
            },
          ],
        },
      ],
      archived: false,
    },
    {
      // PLAY-025 (docs/decisions/0298): one exercise of every item type and input, so
      // e2e/lessonRestore.spec.ts can answer them all, leave, come back and retake.
      slug: "restore-lesson",
      title: "Restore lesson",
      description: "One exercise of every type.",
      accessLevel: "anyone",
      ordinal: 11,
      document: [VALID_DOCUMENT[0], ...restoreLessonExercises()],
      archived: false,
    },
  ];

  await upsertLessons(courseId, lessons);

  await seedRealLessonFixture(editorId);
  await seedCohortRunFixture(editorId);
  await seedLearnerHomeFixture(await upsertUser(USERS.learnerHome));
  const finalScreenId = await upsertUser(USERS.finalScreen);
  await seedFinalScreenFixture(finalScreenId);
  await seedNotebookFixture(finalScreenId, editorId);
  await seedVocabularyFixture(courseId, await upsertUser(USERS.vocabLearner), await upsertUser(USERS.vocabCap));
  await seedQuizFixture(courseId, await upsertUser(USERS.quizLearner));
  await seedOnboardingFixture(editorId);
  await seedCatalogueListing(editorId);
  await seedCatalogueTopics();
  await seedCoursePhrases();
  await seedPaymentsFixture(courseId, await upsertUser(USERS.buyer));
  await seedStaffFixture(courseId);
  await seedBundleFixture(courseId, await upsertUser(USERS.buyer));
  await seedMyLearningFixture(editorId);

  console.log("Done.");
}

// PLAY-012's review note: measure the budget against realistic authored
// content, not the synthetic single-item fixture above. Reads straight from
// the authored file rather than copying its content inline, so this fixture
// can never drift from what CNT-004's importer would actually write.
//
// PLAY-012 (docs/decisions/0057): also seeds `applied-practice`, the same
// file's drag-heavy lesson (matching + ordering + selection, 25 blocks) —
// `scripts/budget.ts`'s second, drag-heavy regression route. Marked in the
// free sample here too, purely so the anonymous budget crawl can read it;
// this is a local fixture, not a statement about the real course's
// entitlement once it's actually published (OPS-010).
async function seedRealLessonFixture(editorId: string): Promise<void> {
  const filePath = join(process.cwd(), "authored", "courses", "future-imperfect.json");
  const file = JSON.parse(readFileSync(filePath, "utf8")) as {
    slug: string;
    title: string;
    subtitle: string;
    description: string;
    level: string;
    lessons: Array<{ slug: string; title: string; description?: string; document: unknown[] }>;
  };
  const firstLesson = file.lessons[0];
  const dragHeavyLesson = file.lessons.find((l) => l.slug === "applied-practice");
  if (!dragHeavyLesson) {
    throw new Error(
      `authored/courses/future-imperfect.json no longer has an "applied-practice" lesson — ` +
        "scripts/budget.ts's drag-heavy route depends on this fixture.",
    );
  }

  for (const lesson of [firstLesson, dragHeavyLesson]) {
    const parsed = parseLessonDocument(lesson.document);
    if (!parsed.ok) {
      throw new Error(
        `authored/courses/future-imperfect.json's lesson ("${lesson.slug}") no longer validates: ` +
          parsed.errors.map((e) => `${e.field}: ${e.message}`).join("; "),
      );
    }
  }

  const { data: course, error: courseErr } = await supabase
    .from("courses")
    .upsert(
      {
        slug: file.slug,
        title: file.title,
        subtitle: file.subtitle,
        description: file.description,
        subject: "english",
        status: "published",
        level: file.level,
        cover_image_url: `${url}/storage/v1/object/public/lesson-images/fixture-cover.png`,
        author_id: editorId,
      },
      { onConflict: "slug" },
    )
    .select("id")
    .single();
  if (courseErr) throw new Error(`real-course upsert failed: ${courseErr.message}`);
  const courseId = course.id as string;
  console.log("Real course:", file.slug, "->", courseId);

  await upsertLessons(courseId, [
    {
      slug: firstLesson.slug,
      title: firstLesson.title,
      description: firstLesson.description ?? "",
      accessLevel: "anyone",
      ordinal: 1,
      document: firstLesson.document,
      archived: false,
    },
    {
      slug: dragHeavyLesson.slug,
      title: dragHeavyLesson.title,
      description: dragHeavyLesson.description ?? "",
      accessLevel: "anyone",
      ordinal: 2,
      document: dragHeavyLesson.document,
      archived: false,
    },
  ]);
}

// COH-005 (docs/decisions/0115): a cohort course with one run at a FIXED id,
// so `scripts/budget.ts` can measure `/runs/<id>` — the before/after screen,
// which a visitor reaches signed out (its sign-in card). A third course, not
// a conversion of the PLAY-006 one: 058's format guard locks a course's
// format once it has a run. The run is inserted once and never updated: 058
// derives its end from the lessons' weeks, and refuses to move a started
// run's start.
const COHORT_FIXTURE_RUN_ID = "c0050000-0000-4000-8000-00000000f1a0";

async function seedCohortRunFixture(editorId: string): Promise<void> {
  const { data: course, error: courseErr } = await supabase
    .from("courses")
    .upsert(
      {
        slug: "coh005-fixture",
        title: "COH-005 cohort fixture",
        subtitle: "A fixture cohort course for the before/after screen",
        subject: "english",
        status: "published",
        format: "cohort",
        level: "B1",
        cover_image_url: `${url}/storage/v1/object/public/lesson-images/fixture-cover.png`,
        author_id: editorId,
      },
      { onConflict: "slug" },
    )
    .select("id")
    .single();
  if (courseErr) throw new Error(`cohort-course upsert failed: ${courseErr.message}`);
  const courseId = course.id as string;

  const voice = (id: string, compare: "before" | "after") => ({
    id,
    kind: "task",
    type: "voice",
    prompt: [{ text: "Tell us about your favourite place." }],
    maxSeconds: 180,
    compare,
  });
  await upsertLessons(courseId, [
    {
      slug: "week-one",
      title: "Week one",
      description: "Holds the before recording.",
      accessLevel: "entitled",
      ordinal: 1,
      document: [VALID_DOCUMENT[0], voice("vb", "before")],
      archived: false,
      week: 1,
    },
    {
      slug: "week-four",
      title: "Week four",
      description: "Holds the after recording.",
      accessLevel: "entitled",
      ordinal: 2,
      document: [VALID_DOCUMENT[0], voice("va", "after")],
      archived: false,
      week: 4,
    },
  ]);

  const { error: runErr } = await supabase
    .from("course_runs")
    .upsert(
      // 23 days before the first seed (PROG-007, scripts/budget.ts): weeks one and four are open
      // and the run is still on, so enrolling works. A fixed date (2026-11-02) ended the run on
      // 2026-11-30, after which a fresh stack's seed failed with `run_ended` (0317 "Surprises").
      // ignoreDuplicates keeps an existing row's start, which a begun run may not change (0093).
      { id: COHORT_FIXTURE_RUN_ID, course_id: courseId, title: "Fixture run", starts_at: new Date(Date.now() - 23 * 86_400_000).toISOString() },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (runErr) throw new Error(`cohort run insert failed: ${runErr.message}`);
  console.log("Cohort course:", courseId, "run:", COHORT_FIXTURE_RUN_ID);
}

// PROG-002 (docs/decisions/0120): a learner whose /my shows every section,
// so `scripts/budget.ts` can measure the page signed in and a browser run can
// see it: an attempt on the PLAY-006 course's free lesson, an extended
// enrolment in the COH-005 run with a call, and a published feedback on a
// voice take. The take is stored already purged (object_name NULL), so no
// storage object is needed. Fixed ids; every write is idempotent.
const LEARNER_HOME_IDS = {
  attempt: "f0020000-0000-4000-8000-0000000000a1",
  call: "f0020000-0000-4000-8000-0000000000c1",
  submission: "f0020000-0000-4000-8000-0000000000d1",
} as const;

async function publishedVersionId(courseSlug: string, lessonSlug: string): Promise<{ courseId: string; lessonId: string; versionId: string }> {
  const { data, error } = await supabase
    .from("lessons")
    .select("id, published_version_id, courses!inner(id, slug)")
    .eq("slug", lessonSlug)
    .eq("courses.slug", courseSlug)
    .single();
  if (error) throw new Error(`lesson lookup failed (${courseSlug}/${lessonSlug}): ${error.message}`);
  const course = data.courses as unknown as { id: string };
  return { courseId: course.id, lessonId: data.id as string, versionId: data.published_version_id as string };
}

async function seedLearnerHomeFixture(learnerId: string): Promise<void> {
  const free = await publishedVersionId(COURSE_SLUG, "free-lesson");
  const { error: attemptErr } = await supabase.from("lesson_attempts").upsert(
    { id: LEARNER_HOME_IDS.attempt, user_id: learnerId, lesson_version_id: free.versionId, block_id: "q1", earned: 1, possible: 1 },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (attemptErr) throw new Error(`lesson_attempts upsert failed: ${attemptErr.message}`);

  const { data: existing, error: enrolReadErr } = await supabase
    .from("run_enrolments")
    .select("id")
    .eq("run_id", COHORT_FIXTURE_RUN_ID)
    .eq("user_id", learnerId)
    .is("revoked_at", null)
    .maybeSingle();
  if (enrolReadErr) throw new Error(`run_enrolments read failed: ${enrolReadErr.message}`);
  let enrolmentId = existing?.id as string | undefined;
  if (!enrolmentId) {
    const { data: created, error: enrolErr } = await supabase
      .from("run_enrolments")
      .insert({ run_id: COHORT_FIXTURE_RUN_ID, user_id: learnerId, tier: "extended", source_ref: "seed:prog002" })
      .select("id")
      .single();
    if (enrolErr) throw new Error(`run_enrolments insert failed: ${enrolErr.message}`);
    enrolmentId = created.id as string;
  }

  const { error: callErr } = await supabase.from("run_calls").upsert(
    {
      id: LEARNER_HOME_IDS.call,
      run_id: COHORT_FIXTURE_RUN_ID,
      starts_at: "2026-11-09T18:00:00Z",
      meet_url: "https://meet.google.com/abc-defg-hij",
      title: "Week 2 speaking club",
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (callErr) throw new Error(`run_calls upsert failed: ${callErr.message}`);

  const weekOne = await publishedVersionId("coh005-fixture", "week-one");
  const { error: subErr } = await supabase.from("voice_submissions").upsert(
    {
      id: LEARNER_HOME_IDS.submission,
      enrolment_id: enrolmentId,
      user_id: learnerId,
      course_id: weekOne.courseId,
      lesson_id: weekOne.lessonId,
      block_id: "vb",
      lesson_version_id: weekOne.versionId,
      object_name: null,
      content_type: "audio/webm",
      purged_at: new Date().toISOString(),
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (subErr) throw new Error(`voice_submissions upsert failed: ${subErr.message}`);

  const { error: fbErr } = await supabase.from("voice_feedback").upsert(
    {
      submission_id: LEARNER_HOME_IDS.submission,
      body: { paragraphs: [{ runs: [{ text: "Great start! " }, { text: "Watch the past tense.", bold: true }] }] },
      published_at: new Date().toISOString(),
    },
    { onConflict: "submission_id", ignoreDuplicates: true },
  );
  if (fbErr) throw new Error(`voice_feedback upsert failed: ${fbErr.message}`);
  console.log("Learner home fixture:", USERS.learnerHome, "enrolment:", enrolmentId);
}

// PROG-007 (docs/decisions/0191): a learner whose before/after screen shows everything: a second
// run of the COH-005 course that STARTED 23 days ago (so week four is open and the "After" slot
// is readable; the first run starts in the future and stays as 0115 left it), both takes
// recorded and analysed (a first, then a final compared with it) and a published final comment.
// `scripts/budget.ts` measures `/runs/<id>` signed in as this learner with VOICE_ANALYSIS_MODE=on;
// with the mode `off` the AI feedback is not drawn and the page reads as before. Fixed ids and
// every write idempotent: nothing is written for a take whose analysis row already exists. No
// provider is called; results go in through voice_analysis_finish (097), as VOICE-014's run does.
const FINAL_SCREEN_RUN_ID = "c0050000-0000-4000-8000-00000000f1a1";
const FINAL_SCREEN_IDS = {
  before: "f0070000-0000-4000-8000-0000000000b1",
  after: "f0070000-0000-4000-8000-0000000000b2",
} as const;
const FIRST_FIXTURE_TEXT = "Yesterday I go to my favourite place with my friend. Um, I made my mind to stay there. I had a great time.";
const FINAL_FIXTURE_TEXT = "Yesterday I went to my favourite place with my friend. I made up my mind quickly and I had a great time.";

function spanOf(text: string, quote: string): { start: number; end: number } {
  const start = text.indexOf(quote);
  if (start < 0) throw new Error(`fixture: "${quote}" not in the text`);
  return { start, end: start + quote.length };
}

async function seedFinalScreenFixture(learnerId: string): Promise<void> {
  const weekOne = await publishedVersionId("coh005-fixture", "week-one");
  const weekFour = await publishedVersionId("coh005-fixture", "week-four");

  // 23 days ago: week four (day 21) is open and the run has not ended, which an enrolment insert
  // needs (058: run_ended). Taken once, on the first seed; the row is never updated afterwards, and
  // an existing enrolment stays valid once the run has ended.
  const runStart = new Date(Date.now() - 23 * 86_400_000).toISOString();
  const { error: runErr } = await supabase
    .from("course_runs")
    .upsert(
      { id: FINAL_SCREEN_RUN_ID, course_id: weekOne.courseId, title: "Fixture run (started)", starts_at: runStart },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (runErr) throw new Error(`final-screen run insert failed: ${runErr.message}`);

  const { data: existing, error: enrolReadErr } = await supabase
    .from("run_enrolments")
    .select("id")
    .eq("run_id", FINAL_SCREEN_RUN_ID)
    .eq("user_id", learnerId)
    .is("revoked_at", null)
    .maybeSingle();
  if (enrolReadErr) throw new Error(`final-screen enrolment read failed: ${enrolReadErr.message}`);
  let enrolmentId = existing?.id as string | undefined;
  if (!enrolmentId) {
    const { data: created, error: enrolErr } = await supabase
      .from("run_enrolments")
      .insert({ run_id: FINAL_SCREEN_RUN_ID, user_id: learnerId, tier: "basic", source_ref: "seed:prog007" })
      .select("id")
      .single();
    if (enrolErr) throw new Error(`final-screen enrolment insert failed: ${enrolErr.message}`);
    enrolmentId = created.id as string;
  }

  const take = async (id: string, lesson: typeof weekOne, blockId: string, text: string, result: unknown, instruction: "first" | "final", baseline: string | null) => {
    const objectName = `${lesson.courseId}/${learnerId}/${id}.webm`;
    const up = await supabase.storage
      .from("voice-recordings")
      .upload(objectName, new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]), { contentType: "audio/webm", upsert: true });
    if (up.error) throw new Error(`voice object upload failed: ${up.error.message}`);
    const { error: subErr } = await supabase.from("voice_submissions").upsert(
      {
        id,
        enrolment_id: enrolmentId,
        user_id: learnerId,
        course_id: lesson.courseId,
        lesson_id: lesson.lessonId,
        block_id: blockId,
        lesson_version_id: lesson.versionId,
        object_name: objectName,
        content_type: "audio/webm",
        size_bytes: 8,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (subErr) throw new Error(`voice_submissions upsert failed (${blockId}): ${subErr.message}`);

    const { data: done, error: readErr } = await supabase.from("voice_analyses").select("submission_id").eq("submission_id", id).maybeSingle();
    if (readErr) throw new Error(`voice_analyses read failed: ${readErr.message}`);
    if (done) return;
    const { data: send, error: sendErr } = await supabase
      .from("voice_analysis_sends")
      .insert({ user_id: learnerId, lesson_id: lesson.lessonId, block_id: blockId, submission_id: id, slot: "enrolment" })
      .select("id")
      .single();
    if (sendErr) throw new Error(`voice_analysis_sends insert failed: ${sendErr.message}`);
    const { error: rowErr } = await supabase.from("voice_analyses").insert({ submission_id: id, send_id: send.id });
    if (rowErr) throw new Error(`voice_analyses insert failed: ${rowErr.message}`);
    const fin = await supabase.rpc("voice_analysis_finish", {
      p_submission_id: id,
      p_transcript: text,
      p_result: result,
      p_instruction: instruction,
      p_prompt_version: `${instruction}-v1`,
      p_model: "claude-sonnet-5-5",
      p_usage: {},
      p_baseline: baseline,
    });
    if (fin.error || fin.data !== true) throw new Error(`voice_analysis_finish failed: ${fin.error?.message ?? fin.data}`);
  };

  const first = {
    v: 1,
    kind: "first",
    summary: "You told a clear story about a place you like.",
    howItSounds: "Friendly, with one small pause.",
    goal: "Use the past simple two times in your next recording.",
    goalReached: null,
    nextStep: null,
    expressionsUsed: [{ expression: "make up my mind", quote: "made my mind", exact: false, span: spanOf(FIRST_FIXTURE_TEXT, "made my mind") }],
    highlights: [
      { quote: "Um,", kind: "hesitation", note: "A short pause before the idea.", span: spanOf(FIRST_FIXTURE_TEXT, "Um,") },
      { quote: "I had a great time", kind: "strength", note: "A natural phrase.", span: spanOf(FIRST_FIXTURE_TEXT, "I had a great time") },
    ],
    errors: [{ quote: "I go", category: "grammar", correction: "I went", explanation: "It happened yesterday, so use the past.", span: spanOf(FIRST_FIXTURE_TEXT, "I go") }],
    mainError: 0,
    thenNow: [],
    counts: { errors: 1, highlights: 2, hesitations: 1, expressionsUsed: 1, expressionsListed: 1, thenNow: 0 },
    coverage: { analysedSeconds: 20, truncated: false },
    dropped: { expressions: 0, highlights: 0, errors: 0, thenNow: 0 },
  };
  const final = {
    v: 1,
    kind: "final",
    summary: "Your story is clearer and your verbs are in the past.",
    howItSounds: "Smoother than the first time.",
    goal: null,
    goalReached: { status: "reached", note: "You said “went” and “had”: two past forms." },
    nextStep: "Keep telling short stories about yesterday.",
    expressionsUsed: [{ expression: "make up my mind", quote: "made up my mind", exact: true, span: spanOf(FINAL_FIXTURE_TEXT, "made up my mind") }],
    highlights: [{ quote: "I had a great time", kind: "strength", note: "The same good phrase, now with the past.", span: spanOf(FINAL_FIXTURE_TEXT, "I had a great time") }],
    errors: [],
    mainError: null,
    thenNow: [
      {
        then: "I go to my favourite place",
        now: "I went to my favourite place",
        note: "Now in the past.",
        thenSpan: spanOf(FIRST_FIXTURE_TEXT, "I go to my favourite place"),
        nowSpan: spanOf(FINAL_FIXTURE_TEXT, "I went to my favourite place"),
      },
    ],
    counts: { errors: 0, highlights: 1, hesitations: 0, expressionsUsed: 1, expressionsListed: 1, thenNow: 1 },
    coverage: { analysedSeconds: 18, truncated: false },
    dropped: { expressions: 0, highlights: 0, errors: 0, thenNow: 0 },
  };
  await take(FINAL_SCREEN_IDS.before, weekOne, "vb", FIRST_FIXTURE_TEXT, first, "first", null);
  await take(FINAL_SCREEN_IDS.after, weekFour, "va", FINAL_FIXTURE_TEXT, final, "final", FINAL_SCREEN_IDS.before);

  const { error: commentErr } = await supabase.from("run_final_comments").upsert(
    {
      enrolment_id: enrolmentId,
      user_id: learnerId,
      course_id: weekOne.courseId,
      run_id: FINAL_SCREEN_RUN_ID,
      body: { paragraphs: [{ runs: [{ text: "A big step: " }, { text: "your past tense is solid now.", bold: true }] }] },
      published_at: new Date().toISOString(),
    },
    { onConflict: "enrolment_id", ignoreDuplicates: true },
  );
  if (commentErr) throw new Error(`run_final_comments upsert failed: ${commentErr.message}`);
  console.log("Final-screen fixture:", USERS.finalScreen, "run:", FINAL_SCREEN_RUN_ID);
}

// PROG-014 (docs/decisions/0240): the same learner's notebook, with a row in every tab. Phrases and
// Fixes come from the two analyses above (112 copies them); this adds an own note and, for To try, a
// self-paced course the learner has opened, with one lesson they can open and one paid lesson they
// cannot: the paid lesson's phrase must never appear on their page.
const NOTEBOOK_NOTE_ID = "f0140000-0000-4000-8000-0000000000a1";

async function seedNotebookFixture(learnerId: string, editorId: string): Promise<void> {
  const { data: course, error: courseErr } = await supabase
    .from("courses")
    .upsert(
      {
        slug: "prog014-fixture",
        title: "PROG-014 notebook fixture",
        subtitle: "A fixture course for the notebook's To try tab",
        subject: "english",
        status: "published",
        level: "B1",
        cover_image_url: `${url}/storage/v1/object/public/lesson-images/fixture-cover.png`,
        author_id: editorId,
      },
      { onConflict: "slug" },
    )
    .select("id")
    .single();
  if (courseErr) throw new Error(`notebook course upsert failed: ${courseErr.message}`);
  const courseId = course.id as string;
  const voice = (id: string, listenFor: string[]) => ({
    id,
    kind: "task",
    type: "voice",
    prompt: [{ text: "Tell us about your plans." }],
    maxSeconds: 60,
    listenFor,
  });
  await upsertLessons(courseId, [
    {
      slug: "open-list",
      title: "An open list",
      description: "A voice task anyone can open.",
      accessLevel: "anyone",
      ordinal: 1,
      document: [VALID_DOCUMENT[0], voice("vo", ["on second thought", "be about to"])],
      archived: false,
    },
    {
      slug: "paid-list",
      title: "A paid list",
      description: "A voice task behind the paywall.",
      accessLevel: "entitled",
      ordinal: 2,
      document: [VALID_DOCUMENT[0], voice("vp", ["unreadable paid phrase"])],
      archived: false,
    },
  ]);
  const open = await publishedVersionId("prog014-fixture", "open-list");
  const { error: openErr } = await supabase
    .from("lesson_opens")
    .upsert({ user_id: learnerId, lesson_id: open.lessonId }, { onConflict: "user_id,lesson_id", ignoreDuplicates: true });
  if (openErr) throw new Error(`lesson_opens upsert failed: ${openErr.message}`);
  const { error: noteErr } = await supabase.from("notebook_entries").upsert(
    {
      id: NOTEBOOK_NOTE_ID,
      user_id: learnerId,
      kind: "own",
      course_id: courseId,
      lesson_id: open.lessonId,
      course_title: "PROG-014 notebook fixture",
      lesson_title: "An open list",
      phrase: "in the long run",
      note: "Says when something pays off later.",
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (noteErr) throw new Error(`notebook note upsert failed: ${noteErr.message}`);
  console.log("Notebook fixture:", USERS.finalScreen, "course:", courseId);
}

// VOC-002 (docs/decisions/0332): Vocabulary on the local stack. The learner has words in two
// courses (the PROG-014 fixture's open lesson and the PLAY-006 course): one highlighted in a
// lesson sentence with a translation, one typed with none, one with a long note, and an imported
// own note over the word rule (marked, never in the Quiz). A second learner sits at the cap, so
// the chip's "list is full" state can be reached. Rows are written with the service role,
// skipping ids that exist: the cap trigger fires before a conflict is detected, so a plain
// re-insert of the 1,000 would be refused (136 section 3).
const vocabId = (n: number) => `c0020000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

async function insertMissingWords(userId: string, rows: ({ id: string } & Record<string, unknown>)[]): Promise<void> {
  const { data: have, error: readErr } = await supabase.from("vocab_words").select("id").eq("user_id", userId).range(0, 1999);
  if (readErr) throw new Error(`vocab_words read failed: ${readErr.message}`);
  const existing = new Set((have ?? []).map((r) => r.id as string));
  const missing = rows.filter((r) => !existing.has(r.id));
  if (missing.length === 0) return;
  const { error } = await supabase.from("vocab_words").insert(missing, { defaultToNull: false });
  if (error) throw new Error(`vocab_words insert failed: ${error.message}`);
}

async function seedVocabularyFixture(playCourseId: string, learnerId: string, capId: string): Promise<void> {
  const open = await publishedVersionId("prog014-fixture", "open-list");
  const prog = { course_id: open.courseId, course_title: "PROG-014 notebook fixture", lesson_id: open.lessonId, lesson_title: "An open list" };
  const play = { course_id: playCourseId, course_title: "PLAY-006 smoke course", lesson_id: null, lesson_title: null };
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
  await insertMissingWords(learnerId, [
    { id: vocabId(1), user_id: learnerId, ...prog, phrase: "on second thought", origin: "lesson_text",
      context: "On second thought, I will stay at home.", translation: "если подумать", translation_source: "ai",
      box: 1, box_changed_at: at(30), created_at: at(60) },
    { id: vocabId(2), user_id: learnerId, ...prog, phrase: "be about to", origin: "typed", created_at: at(50) },
    { id: vocabId(3), user_id: learnerId, ...play, phrase: "in the long run", origin: "typed",
      translation: "в долгосрочной перспективе", translation_source: "learner",
      note: "Says when something pays off later. ".repeat(13).trim(), created_at: at(40) },
    { id: vocabId(4), user_id: learnerId, ...play, phrase: "Phrases I keep forgetting when I talk about my plans for the weekend",
      origin: "import", source_entry_id: vocabId(9001), note: "Imported from my notes.", created_at: at(20) },
  ]);
  await insertMissingWords(
    capId,
    Array.from({ length: 1000 }, (_, i) => ({
      id: vocabId(10_000 + i), user_id: capId, ...play, phrase: `word ${i + 1}`, origin: "typed", created_at: at(1000 - i),
    })),
  );
  const { count, error } = await supabase.from("vocab_words").select("id", { count: "exact", head: true }).eq("user_id", capId);
  if (error) throw new Error(`vocab_words count failed: ${error.message}`);
  console.log("Vocabulary fixture:", USERS.vocabLearner, "4 words;", USERS.vocabCap, `${count} words`);
}

// VIS-010 (docs/decisions/0347): eight words with eight distinct translations, so every Quiz mode is
// open (Match needs 6, the Test 4; lib/quiz/modes.ts). Three carry a lesson sentence the phrase
// appears in once, so the Test can draw "fill the gap". Two are the long cases a Match tile must
// hold: a 40-character phrase (the word rule's limit) and a 100-character translation (the column's
// limit). A round of six leaves two words out, so a seed can miss both (1 pair of the 28); find a
// `?t=` that shows them before measuring the long tiles. Ids in vocabId's range, 20 to 27.
// VIS-011 (docs/decisions/0348): four carry VOC-013's meaning and second example (migration 143), so
// Study's back is measured with both, with one, and with neither; the 40-character phrase and the
// 100-character translation are its longest front and back.
const QUIZ_WORDS: { phrase: string; translation: string; context?: string; meaning?: string; example?: string }[] = [
  { phrase: "extraordinarily uncomfortable situations", translation: "крайне неудобные ситуации",
    meaning: "Moments that feel very awkward.", example: "We laughed later about those extraordinarily uncomfortable situations." },
  { phrase: "to look forward to", translation: "с нетерпением ждать чего-то приятного, что обязательно случится в ближайшем будущем, и радоваться ей",
    meaning: "To feel happy about something that is going to happen.",
    example: "It is so nice to look forward to a long summer holiday by the sea with all of my friends and family." },
  { phrase: "a shame", translation: "жаль", context: "It is a shame that you missed the party.",
    meaning: "Something sad, but not a big problem.", example: "It's a shame the café is closed today." },
  { phrase: "check in", translation: "заселиться", context: "We can check in after two o'clock.", meaning: "To arrive at a hotel and get your key." },
  { phrase: "No way!", translation: "Да ладно!" },
  { phrase: "towel", translation: "полотенце", context: "Could I have a clean towel, please?" },
  { phrase: "different", translation: "другой" },
  { phrase: "went", translation: "поехал" },
];

async function seedQuizFixture(playCourseId: string, learnerId: string): Promise<void> {
  const play = { course_id: playCourseId, course_title: "PLAY-006 smoke course", lesson_id: null, lesson_title: null };
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
  await insertMissingWords(
    learnerId,
    QUIZ_WORDS.map((w, i) => ({
      id: vocabId(20 + i), user_id: learnerId, ...play, phrase: w.phrase, origin: w.context ? "lesson_text" : "typed",
      context: w.context ?? null, translation: w.translation, translation_source: "learner", created_at: at(80 - i),
    })),
  );
  // Set on every run, not only on insert, so a stack seeded before VIS-011 gets them too.
  for (const [i, w] of QUIZ_WORDS.entries()) {
    const { error } = await supabase
      .from("vocab_words")
      .update({
        meaning: w.meaning ?? null, meaning_source: w.meaning ? "ai" : null,
        example: w.example ?? null, example_source: w.example ? "ai" : null,
      })
      .eq("id", vocabId(20 + i));
    if (error) throw new Error(`vocab_words meaning/example update failed: ${error.message}`);
  }
  console.log("Quiz fixture:", USERS.quizLearner, `${QUIZ_WORDS.length} words`);
}

// ONB-002 (docs/decisions/0257): three of the onboarding quiz's route-table courses, LISTED, so the
// result's live states can be reached on the local stack. `no-way` (p1) is live with a lesson open
// to anyone: the playable start. `tricky-pairs` (p4) is live with no lesson: a route with nothing
// playable, which falls back to No way!. `songs-enjoy-the-silence` is live at B1 with no lesson: the
// songs showcase's one live course. Every other slug in the table stays absent: Coming soon.
async function seedOnboardingFixture(editorId: string): Promise<void> {
  const courses = [
    { slug: "no-way", title: "No way!", level: "A2", lesson: true },
    { slug: "tricky-pairs", title: "Tricky Pairs", level: "A2", lesson: false },
    { slug: "songs-enjoy-the-silence", title: "Learn English With Songs: Depeche Mode “Enjoy the Silence”", level: "B1", lesson: false },
  ];
  for (const c of courses) {
    const { data, error } = await supabase
      .from("courses")
      .upsert(
        {
          slug: c.slug,
          title: c.title,
          subtitle: "A fixture course for the onboarding quiz",
          subject: "english",
          status: "published",
          listed: true,
          level: c.level,
          cover_image_url: `${url}/storage/v1/object/public/lesson-images/fixture-cover.png`,
          author_id: editorId,
        },
        { onConflict: "slug" },
      )
      .select("id")
      .single();
    if (error) throw new Error(`onboarding course upsert failed (${c.slug}): ${error.message}`);
    if (c.lesson) {
      await upsertLessons(data.id as string, [
        {
          slug: "first-steps",
          title: "First steps",
          description: "The lesson the quiz's Start for free opens.",
          accessLevel: "anyone",
          ordinal: 1,
          document: VALID_DOCUMENT,
          archived: false,
        },
      ]);
    }
  }
  console.log("Onboarding fixture:", courses.map((c) => c.slug).join(", "));
}

// OPS-061 (#398): the catalogue the e2e specs read (e2e/catalogueFilters.spec.ts's header): seven
// listed courses, A2 4 and B1 3. The onboarding fixture lists three of them itself; the other seeds
// make play-006-smoke, future-imperfect and coh005-fixture but never listed them, and nothing made
// cal-demo. 088 had listed every course that existed when it first ran, so a stack migrated before
// these seeds matched the specs and a `db reset` one did not (0277 "Evidence", 0317 "Surprises").
// cal-demo is what 0277 made by hand: an A2 course whose one published lesson needs a purchase
// (paid in the price filter) and no topic. prog014-fixture stays unlisted: the count is seven.
const CATALOGUE_LISTED = ["play-006-smoke", "future-imperfect", "coh005-fixture"];

async function seedCatalogueListing(editorId: string): Promise<void> {
  const { data: cal, error: calErr } = await supabase
    .from("courses")
    .upsert(
      {
        slug: "cal-demo",
        title: "Calendar demo course",
        subtitle: "A paid A2 fixture course for the catalogue filters",
        description: "Seeded for the local catalogue filters, not real content.",
        subject: "english",
        status: "published",
        listed: true,
        level: "A2",
        cover_image_url: `${url}/storage/v1/object/public/lesson-images/fixture-cover.png`,
        author_id: editorId,
      },
      { onConflict: "slug" },
    )
    .select("id")
    .single();
  if (calErr) throw new Error(`cal-demo upsert failed: ${calErr.message}`);
  await upsertLessons(cal.id as string, [
    {
      slug: "paid-lesson",
      title: "Paid lesson",
      description: "Opens on purchase.",
      accessLevel: "entitled",
      ordinal: 1,
      document: VALID_DOCUMENT,
      archived: false,
    },
  ]);

  const { data: listed, error: listErr } = await supabase
    .from("courses")
    .update({ listed: true })
    .in("slug", CATALOGUE_LISTED)
    .select("slug");
  if (listErr) throw new Error(`catalogue listing failed: ${listErr.message}`);
  const missing = CATALOGUE_LISTED.filter((slug) => !(listed ?? []).some((r) => r.slug === slug));
  if (missing.length > 0) throw new Error(`catalogue listing: not seeded before this step: ${missing.join(", ")}`);
  console.log("Catalogue listed:", ["cal-demo", ...CATALOGUE_LISTED].join(", "));
}

// SHELL-041 (docs/decisions/0275): tag the listed fixture courses so that every filter group
// shows and a combination gives 0 for a chip. With the other seeds: levels A2 and B1; price free
// (future-imperfect, no-way), paid (play-006-smoke, coh005-fixture, cal-demo) and none (the two
// courses with no lesson); topics grammar, conversational, idioms, songs, phrasal-verbs, travel.
// "B1" picked leaves `travel` at 0 (its only course is A2): the inert zero chip. `movies` and
// `relationships` are carried by nobody, so their chips are hidden. The links go through the
// service role: course_topics has no write grant for an app role.
const CATALOGUE_TOPIC_TAGS: Record<string, string[]> = {
  "future-imperfect": ["grammar"],
  "no-way": ["conversational", "idioms"],
  "songs-enjoy-the-silence": ["songs"],
  "tricky-pairs": ["grammar", "phrasal-verbs"],
  "play-006-smoke": ["travel"],
  "coh005-fixture": ["conversational"],
};

async function seedCatalogueTopics(): Promise<void> {
  for (const [slug, codes] of Object.entries(CATALOGUE_TOPIC_TAGS)) {
    const { data: course, error } = await supabase.from("courses").select("id").eq("slug", slug).maybeSingle();
    if (error) throw new Error(`catalogue topics: course read failed (${slug}): ${error.message}`);
    if (!course) continue; // that fixture is not seeded in this run
    const { error: linkErr } = await supabase
      .from("course_topics")
      .upsert(codes.map((topic_code) => ({ course_id: course.id, topic_code })), { onConflict: "course_id,topic_code", ignoreDuplicates: true });
    if (linkErr) throw new Error(`catalogue topics: link failed (${slug}): ${linkErr.message}`);
  }
  console.log("Catalogue topics:", Object.keys(CATALOGUE_TOPIC_TAGS).join(", "));
}

// docs/decisions/0277 / 0278 / 0279: signature phrases for the landing's talking dino and the
// secret game's pickups. Only on a course this script seeds itself (future-imperfect), so a fresh
// `db reset` + seed has a pool and e2e/dinoGame.spec.ts finds pickups whose labels it knows.
// Written through replace_course_phrases (118, the import's own write): re-running keeps exactly
// these five.
const DINO_PHRASES: Record<string, { text: string; chip: string }[]> = {
  "future-imperfect": [
    { text: "This time next week I'll be on a beach.", chip: "This time next week" },
    { text: "Will you be using the car tonight?", chip: "Using the car?" },
    { text: "By then I'll have finished.", chip: "By then" },
    { text: "I'm going to start tomorrow.", chip: "Going to start" },
    { text: "I'll probably be working late.", chip: "Probably working late" },
  ],
};

async function seedCoursePhrases(): Promise<void> {
  for (const [slug, phrases] of Object.entries(DINO_PHRASES)) {
    const { data: course, error } = await supabase.from("courses").select("id").eq("slug", slug).maybeSingle();
    if (error) throw new Error(`course phrases: course read failed (${slug}): ${error.message}`);
    if (!course) continue; // that fixture is not seeded in this run
    const { data: put, error: putErr } = await supabase.rpc("replace_course_phrases", {
      p_course_id: course.id,
      p_phrases: phrases,
    });
    const result = put as { ok?: boolean; error?: string } | null;
    if (putErr || !result?.ok) {
      throw new Error(`course phrases: write failed (${slug}): ${putErr?.message ?? result?.error}`);
    }
  }
  console.log("Course phrases:", Object.keys(DINO_PHRASES).join(", "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/** PLAY-025: the playground's five examples plus the two variants they lack (a sort and a drag
 * slots item), as practice blocks with fixed ids. */
function restoreLessonExercises(): unknown[] {
  const raw = (type: string) => {
    const example = PLAYGROUND_EXAMPLES.find((e) => (e.raw as { type: string }).type === type);
    if (!example) throw new Error(`no playground example of type ${type}`);
    return example.raw as { payload: Record<string, unknown> };
  };
  const block = (id: string, type: string, payload: Record<string, unknown>) => ({ id, kind: "practice", type, payload });
  return [
    block("r-selection", "selection", raw("selection").payload),
    block("r-grid", "selection_grid", raw("selection_grid").payload),
    block("r-ordering", "ordering", raw("ordering").payload),
    block("r-matching", "matching", raw("matching").payload),
    block("r-sort", "matching", {
      prompt: "Sort the words.",
      presentation: "sort",
      left: [
        { id: "s1", content: { kind: "text", text: "cat" } },
        { id: "s2", content: { kind: "text", text: "oak" } },
      ],
      right: [
        { id: "animal", content: { kind: "text", text: "Animals" } },
        { id: "tree", content: { kind: "text", text: "Trees" } },
      ],
      pairs: [
        { id: "p1", left: "s1", right: "animal", explanationRef: "e" },
        { id: "p2", left: "s2", right: "tree", explanationRef: "e" },
      ],
      explanations: { e: "A cat is an animal; an oak is a tree." },
    }),
    block("r-typed", "slots", raw("slots").payload),
    block("r-drag", "slots", { ...raw("slots").payload, input: "drag" }),
  ];
}

// PAY-006 (docs/decisions/0317): the paid course on sale in both currencies, for the checkout
// e2e (scripts/lavaStub.ts knows the same offer id) and the buy page's budget row. Idempotent:
// an active offer is left as it is. The buyer's open orders are closed, so a run that stopped
// midway does not leave an `order_pending` that blocks the next one (131, 0315 Decision 4).
async function seedPaymentsFixture(courseId: string, buyerId: string): Promise<void> {
  for (const currency of ["EUR", "USD"] as const) {
    const { data: existing, error } = await supabase
      .from("course_offers")
      .select("id")
      .eq("course_id", courseId)
      .eq("currency", currency)
      .eq("active", true)
      .maybeSingle();
    if (error) throw new Error(`course_offers read failed: ${error.message}`);
    if (existing) continue;
    const ins = await supabase.from("course_offers").insert({
      course_id: courseId,
      lava_offer_id: LOCAL_LAVA.offerId,
      currency,
      amount_minor: LOCAL_LAVA.offers[currency],
    });
    if (ins.error) throw new Error(`course_offers insert failed: ${ins.error.message}`);
  }
  const { data: open, error: openErr } = await supabase
    .from("payment_orders")
    .select("id")
    .eq("user_id", buyerId)
    .in("status", ["created", "pending"]);
  if (openErr) throw new Error(`payment_orders read failed: ${openErr.message}`);
  for (const o of open ?? []) {
    const { error: closeErr } = await supabase.rpc("close_payment_order", { p_order: o.id, p_status: "cancelled" });
    if (closeErr) throw new Error(`close_payment_order failed: ${closeErr.message}`);
  }
  // The return page's budget row (scripts/budget.ts) reads this one: a failed EUR order at a
  // fixed id. Inserted as the service role straight into its end state; 131's guard checks
  // transitions on UPDATE, and this row is never updated.
  const { data: eur, error: eurErr } = await supabase
    .from("course_offers")
    .select("id, amount_minor")
    .eq("course_id", courseId)
    .eq("currency", "EUR")
    .eq("active", true)
    .single();
  if (eurErr) throw new Error(`course_offers read failed: ${eurErr.message}`);
  const order = await supabase.from("payment_orders").upsert(
    {
      id: LOCAL_LAVA.budgetOrderId,
      user_id: buyerId,
      course_id: courseId,
      offer_id: eur.id,
      currency: "EUR",
      amount_minor: eur.amount_minor,
      receipt_email: USERS.buyer,
      status: "failed",
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (order.error) throw new Error(`payment_orders insert failed: ${order.error.message}`);
  console.log("Payments fixture:", { courseId, buyerId, closedOrders: (open ?? []).length });
}

// PAY-011 (docs/decisions/0355, migration 145): one active bundle of the paid course and
// future-imperfect, priced for owned count 0 and 1 in both currencies (lava offer ids the stub
// knows, scripts/localPayments.ts), so the bundle buy page, its return page and /studio/sales's
// bundle editor have something to show at 360. Written as the service role straight into the
// tables (admin_save_bundle needs an admin session). Idempotent: upsert by slug, items replaced,
// an active offer with the same amount left as it is. The buyer's open bundle orders were closed
// with the others by seedPaymentsFixture.
async function seedBundleFixture(paidCourseId: string, buyerId: string): Promise<void> {
  const { data: fi, error: fiErr } = await supabase.from("courses").select("id").eq("slug", "future-imperfect").single();
  if (fiErr) throw new Error(`future-imperfect read failed: ${fiErr.message}`);
  const b = LOCAL_LAVA.bundle;
  const { data: bundle, error } = await supabase
    .from("course_bundles")
    .upsert({ slug: b.slug, title_en: b.titleEn, title_ru: b.titleRu, active: true }, { onConflict: "slug" })
    .select("id")
    .single();
  if (error) throw new Error(`course_bundles upsert failed: ${error.message}`);
  const del = await supabase.from("course_bundle_items").delete().eq("bundle_id", bundle.id);
  if (del.error) throw new Error(`course_bundle_items delete failed: ${del.error.message}`);
  const items = await supabase.from("course_bundle_items").insert([
    { bundle_id: bundle.id, course_id: paidCourseId, position: 0 },
    { bundle_id: bundle.id, course_id: fi.id, position: 1 },
  ]);
  if (items.error) throw new Error(`course_bundle_items insert failed: ${items.error.message}`);
  for (const [owned, prices] of Object.entries(b.offers)) {
    for (const currency of ["EUR", "USD"] as const) {
      const { data: existing, error: readErr } = await supabase
        .from("bundle_offers")
        .select("id, amount_minor")
        .eq("bundle_id", bundle.id)
        .eq("owned_count", Number(owned))
        .eq("currency", currency)
        .eq("active", true)
        .maybeSingle();
      if (readErr) throw new Error(`bundle_offers read failed: ${readErr.message}`);
      if (existing?.amount_minor === prices[currency]) continue;
      if (existing) {
        const off = await supabase.from("bundle_offers").update({ active: false }).eq("id", existing.id);
        if (off.error) throw new Error(`bundle_offers retire failed: ${off.error.message}`);
      }
      const ins = await supabase.from("bundle_offers").insert({
        bundle_id: bundle.id,
        owned_count: Number(owned),
        lava_offer_id: `${b.offerIdPrefix}${owned}`,
        currency,
        amount_minor: prices[currency],
      });
      if (ins.error) throw new Error(`bundle_offers insert failed: ${ins.error.message}`);
    }
  }
  // The bundle return page's budget row (scripts/budget.ts): a failed EUR order at a fixed id,
  // inserted straight into its end state as seedPaymentsFixture does for a course.
  const { data: eur, error: eurErr } = await supabase
    .from("bundle_offers")
    .select("id, amount_minor")
    .eq("bundle_id", bundle.id)
    .eq("owned_count", 0)
    .eq("currency", "EUR")
    .eq("active", true)
    .single();
  if (eurErr) throw new Error(`bundle_offers read failed: ${eurErr.message}`);
  const order = await supabase.from("payment_orders").upsert(
    {
      id: b.budgetOrderId,
      user_id: buyerId,
      bundle_id: bundle.id,
      bundle_offer_id: eur.id,
      currency: "EUR",
      amount_minor: eur.amount_minor,
      receipt_email: USERS.buyer,
      status: "failed",
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (order.error) throw new Error(`payment_orders insert failed: ${order.error.message}`);
  const listed = await supabase.from("payment_order_courses").upsert(
    [
      { order_id: b.budgetOrderId, course_id: paidCourseId },
      { order_id: b.budgetOrderId, course_id: fi.id },
    ],
    { onConflict: "order_id,course_id", ignoreDuplicates: true },
  );
  if (listed.error) throw new Error(`payment_order_courses insert failed: ${listed.error.message}`);
  console.log("Bundle fixture:", { slug: b.slug, bundleId: bundle.id });
}

// Staff fixture (PAY-010, docs/decisions/0329), so admin pages and Course access measure without
// hand-written SQL:
//   - staff-admin: profiles.role = 'admin' (/studio/sales, /studio/access, /studio/authors, ...).
//   - staff-teacher: a teacher seat, an editor of play-006-smoke, linked to two students:
//     staff-student-purchased holds a purchase of play-006-smoke (a paid order of its own), so
//     /studio/learners/<id> shows "Purchased"; staff-student-granted holds an admin's grant, so it
//     shows "given by an admin".
// The paid order is dated 2026-01-15, outside the reconcile's 7-day read-back of paid orders
// (lib/payments/reconcileDeps.ts), so the reconcile e2e never sees it. Idempotent: fixed order id,
// upserts, and a link inserted only when none is live.
const STAFF_PAID_ORDER_ID = "a0100000-0000-4000-8000-0000000000a1";

async function seedStaffFixture(courseId: string): Promise<void> {
  const adminId = await upsertUser(USERS.admin);
  const teacherId = await upsertUser(USERS.teacher);
  const purchasedId = await upsertUser(USERS.purchasedStudent);
  const grantedId = await upsertUser(USERS.grantedStudent);

  const names: [string, string, string | null][] = [
    [adminId, "Staff Admin", "admin"],
    [teacherId, "Staff Teacher", null],
    [purchasedId, "Student Purchased", null],
    [grantedId, "Student Granted", null],
  ];
  for (const [id, display_name, role] of names) {
    const { error } = await supabase
      .from("profiles")
      .update(role ? { display_name, role } : { display_name })
      .eq("id", id);
    if (error) throw new Error(`profiles update failed (${display_name}): ${error.message}`);
  }

  const seat = await supabase
    .from("author_seats")
    .upsert({ user_id: teacherId, kind: "teacher", public_name: "Staff Teacher" }, { onConflict: "user_id", ignoreDuplicates: true });
  if (seat.error) throw new Error(`author_seats upsert failed: ${seat.error.message}`);
  const editor = await supabase
    .from("course_editors")
    .upsert({ course_id: courseId, user_id: teacherId, granted_by: adminId }, { onConflict: "course_id,user_id", ignoreDuplicates: true });
  if (editor.error) throw new Error(`course_editors upsert failed: ${editor.error.message}`);

  for (const studentId of [purchasedId, grantedId]) {
    const { data: live, error } = await supabase
      .from("teacher_student_links")
      .select("id")
      .eq("teacher_id", teacherId)
      .eq("student_id", studentId)
      .is("ended_at", null)
      .maybeSingle();
    if (error) throw new Error(`teacher_student_links read failed: ${error.message}`);
    if (live) continue;
    const ins = await supabase.from("teacher_student_links").insert({ teacher_id: teacherId, student_id: studentId, source: "join_link" });
    if (ins.error) throw new Error(`teacher_student_links insert failed: ${ins.error.message}`);
  }

  const { data: eur, error: eurErr } = await supabase
    .from("course_offers")
    .select("id, amount_minor")
    .eq("course_id", courseId)
    .eq("currency", "EUR")
    .eq("active", true)
    .single();
  if (eurErr) throw new Error(`course_offers read failed: ${eurErr.message}`);
  const order = await supabase.from("payment_orders").upsert(
    {
      id: STAFF_PAID_ORDER_ID,
      user_id: purchasedId,
      course_id: courseId,
      offer_id: eur.id,
      currency: "EUR",
      amount_minor: eur.amount_minor,
      receipt_email: USERS.purchasedStudent,
      status: "paid",
      created_at: "2026-01-15T10:00:00Z",
      paid_at: "2026-01-15T10:01:00Z",
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (order.error) throw new Error(`payment_orders insert failed: ${order.error.message}`);

  const ents = await supabase.from("course_entitlements").upsert(
    [
      { user_id: purchasedId, course_id: courseId, source: "purchase", source_ref: STAFF_PAID_ORDER_ID, revoked_at: null },
      { user_id: grantedId, course_id: courseId, source: "grant", source_ref: null, revoked_at: null },
    ],
    { onConflict: "user_id,course_id" },
  );
  if (ents.error) throw new Error(`course_entitlements upsert failed: ${ents.error.message}`);

  console.log("Staff fixture:", {
    admin: USERS.admin,
    teacher: USERS.teacher,
    purchasedLearnerPage: `/studio/learners/${purchasedId}`,
    grantedLearnerPage: `/studio/learners/${grantedId}`,
  });
}

// docs/decisions/0362: three published, UNLISTED courses (so the catalogue's counts and the landing
// are unchanged) and four learners, one per state of /my's main block. Every lesson is one selection
// exercise (VALID_DOCUMENT), so one attempt on q1 completes it (0143). Attempts carry fixed ids and
// `lesson_opens` fixed times, so a re-run changes nothing and the "opened last" order is stable.
const MYL_COURSES = [
  { slug: "myl-small-talk", title: "Small Talk Basics", level: "A2", lessons: 4 },
  { slug: "myl-travel", title: "Travel Phrases", level: "B1", lessons: 3 },
  { slug: "myl-phrasal", title: "Phrasal Verbs in a Week", level: "B1", lessons: 2 },
] as const;

const MYL_HOMEWORK_ID = "f0362000-0000-4000-8000-0000000000f1";

async function seedMyLearningFixture(editorId: string): Promise<void> {
  for (const c of MYL_COURSES) {
    const { data, error } = await supabase
      .from("courses")
      .upsert(
        {
          slug: c.slug,
          title: c.title,
          subtitle: "A fixture course for the My learning page",
          subject: "english",
          status: "published",
          listed: false,
          level: c.level,
          cover_image_url: `${url}/storage/v1/object/public/lesson-images/fixture-cover.png`,
          author_id: editorId,
        },
        { onConflict: "slug" },
      )
      .select("id")
      .single();
    if (error) throw new Error(`my learning course upsert failed (${c.slug}): ${error.message}`);
    await upsertLessons(
      data.id as string,
      Array.from({ length: c.lessons }, (_, i) => ({
        slug: `lesson-${i + 1}`,
        title: `Lesson ${i + 1}`,
        description: "A one-question fixture lesson.",
        accessLevel: "anyone" as const,
        ordinal: i + 1,
        document: VALID_DOCUMENT,
        archived: false,
      })),
    );
  }

  let n = 0;
  const complete = async (userId: string, courseSlug: string, lessonSlug: string) => {
    n += 1;
    const v = await publishedVersionId(courseSlug, lessonSlug);
    const id = `f0362000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
    const { error } = await supabase
      .from("lesson_attempts")
      .upsert({ id, user_id: userId, lesson_version_id: v.versionId, block_id: "q1", earned: 1, possible: 1 }, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error(`my learning attempt failed (${courseSlug}/${lessonSlug}): ${error.message}`);
  };
  const opened = async (userId: string, courseSlug: string, lessonSlug: string, at: string) => {
    const v = await publishedVersionId(courseSlug, lessonSlug);
    const { error } = await supabase.from("lesson_opens").upsert({ user_id: userId, lesson_id: v.lessonId, first_opened_at: at, last_opened_at: at }, { onConflict: "user_id,lesson_id" });
    if (error) throw new Error(`my learning lesson_opens failed (${courseSlug}/${lessonSlug}): ${error.message}`);
  };
  const grant = async (userId: string, courseSlug: string) => {
    const { data, error } = await supabase.from("courses").select("id").eq("slug", courseSlug).single();
    if (error) throw new Error(`course lookup failed (${courseSlug}): ${error.message}`);
    const res = await supabase
      .from("course_entitlements")
      .upsert({ user_id: userId, course_id: data.id, source: "grant", revoked_at: null }, { onConflict: "user_id,course_id" });
    if (res.error) throw new Error(`my learning grant failed (${courseSlug}): ${res.error.message}`);
  };

  // A free lesson only: the first lesson of the PLAY-006 course, nothing purchased.
  const free = await upsertUser(USERS.mylFree);
  await complete(free, COURSE_SLUG, "free-lesson");
  await opened(free, COURSE_SLUG, "free-lesson", "2026-12-20T10:00:00Z");

  // A purchased course, not started.
  const start = await upsertUser(USERS.mylStart);
  await grant(start, "myl-travel");

  // Every course finished (and purchased, so Keep Talking is the open block).
  const done = await upsertUser(USERS.mylDone);
  await grant(done, "myl-phrasal");
  await complete(done, "myl-phrasal", "lesson-1");
  await complete(done, "myl-phrasal", "lesson-2");
  await opened(done, "myl-phrasal", "lesson-2", "2026-12-21T10:00:00Z");

  // Three states at once: Small Talk in progress and opened last (the main block), the PLAY-006
  // course in progress and opened earlier, Travel purchased and not started, Phrasal finished.
  const three = await upsertUser(USERS.mylThree);
  await complete(three, "myl-small-talk", "lesson-1");
  await complete(three, "myl-small-talk", "lesson-2");
  await opened(three, "myl-small-talk", "lesson-2", "2026-12-22T10:00:00Z");
  await complete(three, COURSE_SLUG, "free-lesson");
  await opened(three, COURSE_SLUG, "free-lesson", "2026-12-10T10:00:00Z");
  await grant(three, "myl-travel");
  await complete(three, "myl-phrasal", "lesson-1");
  await complete(three, "myl-phrasal", "lesson-2");
  await opened(three, "myl-phrasal", "lesson-2", "2026-12-23T10:00:00Z");
  // Linked to the staff teacher, with one homework on the PLAY-006 course: /my then draws Homework
  // and Messages, which must come after My courses (e2e/myLearning.spec.ts).
  const teacherId = await upsertUser(USERS.teacher);
  const link = await supabase.from("teacher_student_links").select("id").eq("teacher_id", teacherId).eq("student_id", three).is("ended_at", null).maybeSingle();
  if (link.error) throw new Error(`my learning link read failed: ${link.error.message}`);
  if (!link.data) {
    const ins = await supabase.from("teacher_student_links").insert({ teacher_id: teacherId, student_id: three, source: "join_link" });
    if (ins.error) throw new Error(`my learning link insert failed: ${ins.error.message}`);
  }
  const smoke = await supabase.from("courses").select("id").eq("slug", COURSE_SLUG).single();
  if (smoke.error) throw new Error(`course lookup failed (${COURSE_SLUG}): ${smoke.error.message}`);
  const hw = await supabase
    .from("homework_assignments")
    .upsert({ id: MYL_HOMEWORK_ID, teacher_id: teacherId, course_id: smoke.data.id, note: "Finish the course this week." }, { onConflict: "id", ignoreDuplicates: true });
  if (hw.error) throw new Error(`my learning homework failed: ${hw.error.message}`);
  const target = await supabase.from("homework_targets").select("id").eq("assignment_id", MYL_HOMEWORK_ID).eq("student_id", three).maybeSingle();
  if (target.error) throw new Error(`my learning homework target read failed: ${target.error.message}`);
  if (!target.data) {
    const ins = await supabase.from("homework_targets").insert({ assignment_id: MYL_HOMEWORK_ID, teacher_id: teacherId, student_id: three });
    if (ins.error) throw new Error(`my learning homework target failed: ${ins.error.message}`);
  }

  console.log("My learning fixture:", [USERS.mylFree, USERS.mylStart, USERS.mylDone, USERS.mylThree].join(", "));

  // docs/decisions/0366: Keep Talking's two learners. kt-player: a live grant on Small Talk (A2)
  // and a lesson_opens row on it, so A2 is preselected; three English phrases and one Cyrillic
  // phrase (inside the word rule, so only the Cyrillic filter keeps it out of the bonus words).
  const player = await upsertUser(USERS.ktPlayer);
  await grant(player, "myl-small-talk");
  await opened(player, "myl-small-talk", "lesson-1", "2026-12-24T10:00:00Z");
  const smallTalk = await publishedVersionId("myl-small-talk", "lesson-1");
  const st = { course_id: smallTalk.courseId, course_title: "Small Talk Basics", lesson_id: null, lesson_title: null };
  const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  await insertMissingWords(
    player,
    [
      { phrase: "get lost", translation: "заблудиться" },
      { phrase: "on purpose", translation: "нарочно" },
      { phrase: "a shame", translation: "жаль" },
      { phrase: "привет", translation: "hello" },
    ].map((w, i) => ({
      id: vocabId(40 + i), user_id: player, ...st, phrase: w.phrase, origin: "typed",
      translation: w.translation, translation_source: "learner", created_at: minutesAgo(60 - i),
    })),
  );
  // kt-revoked: its only grant is revoked, so Keep Talking stays locked.
  const revoked = await upsertUser(USERS.ktRevoked);
  const travel = await supabase.from("courses").select("id").eq("slug", "myl-travel").single();
  if (travel.error) throw new Error(`course lookup failed (myl-travel): ${travel.error.message}`);
  const rev = await supabase
    .from("course_entitlements")
    .upsert({ user_id: revoked, course_id: travel.data.id, source: "grant", revoked_at: "2026-12-20T10:00:00Z" }, { onConflict: "user_id,course_id" });
  if (rev.error) throw new Error(`keep talking revoked grant failed: ${rev.error.message}`);
  console.log("Keep Talking fixture:", [USERS.ktPlayer, USERS.ktRevoked].join(", "));
}
