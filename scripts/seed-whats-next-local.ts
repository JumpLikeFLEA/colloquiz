/**
 * PROG-028 (docs/decisions/0354): an OPT-IN local fixture for the "What's next?" page, kept out of
 * `seed:local` because it lists three more catalogue courses and the e2e specs count seven
 * (e2e/catalogueFilters.spec.ts, OPS-061). Run it after `npm run seed:local`; `--unlist` takes the
 * three courses out of the catalogue and the bundle off sale again, which restores the seven.
 *
 * Package p1 ("Start Talking") on the local stack then has four live courses: `no-way` (seed:local,
 * free), `fine-thanks-and-you` (free, one lesson with a before and an after voice task),
 * `whats-the-word` and `talking-about-nothing` (a free first lesson and a paid second, priced
 * €20/$22). The bundle `p1` holds the two paid ones (a local liberty: on hosted it holds the whole
 * package) at €30/$33 for none owned and €15/$17 for one. Learners (password `password123!`):
 *
 *   whatsnext-learner@example.com  finished fine-thanks-and-you, both takes recorded and analysed:
 *                                  the course screen with recordings, summary and the band
 *   whatsnext-owner@example.com    the same course finished, both paid courses granted:
 *                                  "Already in your package", no band, no other-direction link
 *   whatsnext-package@example.com  every p1 course finished (paid ones granted): the package screen
 *   whatsnext-topup@example.com    PROG-029: owns `whats-the-word` only, so /practice/a2's p1 card
 *                                  shows the top-up (€15 for one more course) instead of the full price
 *
 * PROG-029 also lists `your-suitcase-flew-without-you` (package p3, one free lesson), so /practice/a2
 * has two cards (p1, p3) signed out and one ("Here's what else we have at A2") for the package learner,
 * whose package screen then shows "I want more practice at A2". /practice/b1 has one card from
 * seed:local alone (p4's `tricky-pairs`).
 *
 * SAFETY: refuses anything but a local Supabase URL (docs/decisions/0052), as seed:local does.
 * Usage: npx tsx --env-file=.env.local scripts/seed-whats-next-local.ts [--unlist]
 */

import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { countPracticeBlocks } from "../lib/lessons";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.");
const host = new URL(url).hostname;
if (host !== "localhost" && host !== "127.0.0.1") {
  console.error(`Refusing to run: NEXT_PUBLIC_SUPABASE_URL's host is "${host}", not localhost (docs/decisions/0052).`);
  process.exit(1);
}
const supabase = createClient(url, key);

const PASSWORD = "password123!";
const COURSES = ["fine-thanks-and-you", "whats-the-word", "talking-about-nothing", "your-suitcase-flew-without-you"] as const;
const PAID = ["whats-the-word", "talking-about-nothing"] as const;
const USERS = {
  learner: "whatsnext-learner@example.com",
  owner: "whatsnext-owner@example.com",
  pkg: "whatsnext-package@example.com",
  topup: "whatsnext-topup@example.com",
} as const;
const TAKE_IDS = {
  before: "f0280000-0000-4000-8000-0000000000b1",
  after: "f0280000-0000-4000-8000-0000000000b2",
} as const;

const practice = {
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
};
const prose = { id: "p1", kind: "theory", type: "prose", text: [{ text: "A fixture lesson for the What's next page." }] };
const voice = (id: string, compare: "before" | "after") => ({
  id,
  kind: "task",
  type: "voice",
  prompt: [{ text: "Tell us how you are really doing." }],
  maxSeconds: 180,
  compare,
});

function check(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what} failed: ${error.message}`);
}

async function upsertUser(email: string): Promise<string> {
  const { data, error } = await supabase.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (!error) return data.user.id;
  const { data: list, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 500 });
  check(listErr, "listUsers");
  const found = list.users.find((u) => u.email === email);
  if (!found) throw new Error(`createUser failed for ${email}: ${error.message}`);
  return found.id;
}

async function upsertCourse(slug: string, title: string, editorId: string, lessons: { slug: string; access: "anyone" | "entitled"; document: unknown[] }[]) {
  const { data: course, error } = await supabase
    .from("courses")
    .upsert(
      {
        slug,
        title,
        subtitle: "A fixture course for the What's next page",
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
  check(error, `course upsert (${slug})`);
  const versions: Record<string, { lessonId: string; versionId: string }> = {};
  for (const [i, l] of lessons.entries()) {
    const { data: row, error: lessonErr } = await supabase
      .from("lessons")
      .upsert(
        {
          course_id: course!.id,
          slug: l.slug,
          title: l.slug === "first" ? "First lesson" : "Second lesson",
          description: "Fixture.",
          access_level: l.access,
          ordinal: i + 1,
          published_item_count: countPracticeBlocks(l.document as never),
        },
        { onConflict: "course_id,slug" },
      )
      .select("id, published_version_id")
      .single();
    check(lessonErr, `lesson upsert (${slug}/${l.slug})`);
    let versionId = row!.published_version_id as string | null;
    if (!versionId) {
      const { data: v, error: vErr } = await supabase
        .from("lesson_versions")
        .insert({ lesson_id: row!.id, document: l.document, source: "editor" })
        .select("id")
        .single();
      check(vErr, "lesson_versions insert");
      versionId = v!.id as string;
      check((await supabase.from("lessons").update({ published_version_id: versionId }).eq("id", row!.id)).error, "publish");
    }
    versions[l.slug] = { lessonId: row!.id as string, versionId };
  }
  return { courseId: course!.id as string, versions };
}

async function complete(userId: string, versionId: string): Promise<void> {
  const { data, error } = await supabase.from("lesson_attempts").select("id").eq("user_id", userId).eq("lesson_version_id", versionId).limit(1);
  check(error, "lesson_attempts read");
  if (data && data.length > 0) return;
  check(
    (await supabase.from("lesson_attempts").insert({ id: randomUUID(), user_id: userId, lesson_version_id: versionId, block_id: "q1", earned: 1, possible: 1 })).error,
    "lesson_attempts insert",
  );
}

async function grant(userId: string, courseId: string): Promise<void> {
  check(
    (await supabase
      .from("course_entitlements")
      .upsert({ user_id: userId, course_id: courseId, source: "grant", revoked_at: null }, { onConflict: "user_id,course_id" })).error,
    "course_entitlements upsert",
  );
}

const FIRST_TEXT = "I am fine. Um, I am fine, thanks.";
const FINAL_TEXT = "Not bad at all, actually. I've had a busy week, but a good one. And you?";

async function take(id: string, userId: string, courseId: string, lesson: { lessonId: string; versionId: string }, blockId: string, text: string, result: unknown, instruction: "first" | "final", baseline: string | null) {
  const objectName = `${courseId}/${userId}/${id}.webm`;
  const up = await supabase.storage
    .from("voice-recordings")
    .upload(objectName, new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]), { contentType: "audio/webm", upsert: true });
  check(up.error, "voice object upload");
  check(
    (await supabase.from("voice_submissions").upsert(
      {
        id,
        enrolment_id: null,
        user_id: userId,
        course_id: courseId,
        lesson_id: lesson.lessonId,
        block_id: blockId,
        lesson_version_id: lesson.versionId,
        object_name: objectName,
        content_type: "audio/webm",
        size_bytes: 8,
      },
      { onConflict: "id", ignoreDuplicates: true },
    )).error,
    "voice_submissions upsert",
  );
  const { data: done } = await supabase.from("voice_analyses").select("submission_id").eq("submission_id", id).maybeSingle();
  if (done) return;
  const { data: send, error: sendErr } = await supabase
    .from("voice_analysis_sends")
    .insert({ user_id: userId, lesson_id: lesson.lessonId, block_id: blockId, submission_id: id, slot: "self_paced" })
    .select("id")
    .single();
  check(sendErr, "voice_analysis_sends insert");
  check((await supabase.from("voice_analyses").insert({ submission_id: id, send_id: send!.id })).error, "voice_analyses insert");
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
}

function analysis(kind: "first" | "final", summary: string) {
  return {
    v: 1,
    kind,
    summary,
    howItSounds: "Friendly.",
    goal: kind === "first" ? "Answer with more than one word." : null,
    goalReached: kind === "final" ? { status: "reached", note: "You said more than “fine”." } : null,
    nextStep: kind === "final" ? "Keep asking a question back." : null,
    expressionsUsed: [],
    highlights: [],
    errors: [],
    mainError: null,
    thenNow: [],
    counts: { errors: 0, highlights: 0, hesitations: 0, expressionsUsed: 0, expressionsListed: 0, thenNow: 0 },
    coverage: { analysedSeconds: 10, truncated: false },
    dropped: { expressions: 0, highlights: 0, errors: 0, thenNow: 0 },
  };
}

async function unlist(): Promise<void> {
  check((await supabase.from("courses").update({ listed: false }).in("slug", [...COURSES])).error, "unlist");
  check((await supabase.from("course_bundles").update({ active: false }).eq("slug", "p1")).error, "bundle off");
  console.log("Unlisted:", COURSES.join(", "), "and bundle p1 inactive");
}

async function main(): Promise<void> {
  if (process.argv.includes("--unlist")) return unlist();
  const { data: editor, error: editorErr } = await supabase.from("courses").select("author_id").eq("slug", "no-way").single();
  check(editorErr, "no-way read (run `npm run seed:local` first)");
  const editorId = editor!.author_id as string;

  const fine = await upsertCourse("fine-thanks-and-you", "Fine, Thanks. And You?", editorId, [
    { slug: "first", access: "anyone", document: [prose, practice, voice("vb", "before"), voice("va", "after")] },
  ]);
  await upsertCourse("your-suitcase-flew-without-you", "Your Suitcase Flew Without You", editorId, [
    { slug: "first", access: "anyone", document: [prose, practice] },
  ]);
  const paid: Record<string, Awaited<ReturnType<typeof upsertCourse>>> = {};
  for (const [slug, title] of [
    ["whats-the-word", "What's the Word?"],
    ["talking-about-nothing", "Talking About Nothing"],
  ] as const) {
    paid[slug] = await upsertCourse(slug, title, editorId, [
      { slug: "first", access: "anyone", document: [prose, practice] },
      { slug: "second", access: "entitled", document: [prose, practice] },
    ]);
    for (const [currency, amount] of [["EUR", 2000], ["USD", 2200]] as const) {
      const { data: existing } = await supabase
        .from("course_offers")
        .select("id")
        .eq("course_id", paid[slug].courseId)
        .eq("currency", currency)
        .eq("active", true)
        .maybeSingle();
      if (!existing) {
        check(
          (await supabase.from("course_offers").insert({ course_id: paid[slug].courseId, lava_offer_id: `local-offer-wn-${slug}`, currency, amount_minor: amount })).error,
          "course_offers insert",
        );
      }
    }
  }

  const { data: bundle, error: bundleErr } = await supabase
    .from("course_bundles")
    .upsert({ slug: "p1", title_en: "Start Talking", title_ru: "Начать говорить", active: true }, { onConflict: "slug" })
    .select("id")
    .single();
  check(bundleErr, "course_bundles upsert");
  check((await supabase.from("course_bundle_items").delete().eq("bundle_id", bundle!.id)).error, "bundle items delete");
  check(
    (await supabase.from("course_bundle_items").insert(PAID.map((s, i) => ({ bundle_id: bundle!.id, course_id: paid[s].courseId, position: i })))).error,
    "bundle items insert",
  );
  for (const [owned, prices] of [[0, { EUR: 3000, USD: 3300 }], [1, { EUR: 1500, USD: 1700 }]] as const) {
    for (const currency of ["EUR", "USD"] as const) {
      const { data: existing } = await supabase
        .from("bundle_offers")
        .select("id")
        .eq("bundle_id", bundle!.id)
        .eq("owned_count", owned)
        .eq("currency", currency)
        .eq("active", true)
        .maybeSingle();
      if (existing) continue;
      check(
        (await supabase.from("bundle_offers").insert({ bundle_id: bundle!.id, owned_count: owned, lava_offer_id: `local-offer-wn-p1-${owned}`, currency, amount_minor: prices[currency] })).error,
        "bundle_offers insert",
      );
    }
  }

  const learner = await upsertUser(USERS.learner);
  await complete(learner, fine.versions.first.versionId);
  await take(TAKE_IDS.before, learner, fine.courseId, fine.versions.first, "vb", FIRST_TEXT, analysis("first", "A short, polite answer."), "first", null);
  await take(TAKE_IDS.after, learner, fine.courseId, fine.versions.first, "va", FINAL_TEXT, analysis("final", "You now say how your week went and ask a question back."), "final", TAKE_IDS.before);

  const owner = await upsertUser(USERS.owner);
  await complete(owner, fine.versions.first.versionId);
  for (const s of PAID) await grant(owner, paid[s].courseId);

  const pkg = await upsertUser(USERS.pkg);
  const { data: noWay, error: noWayErr } = await supabase
    .from("lessons")
    .select("published_version_id, courses!inner(slug)")
    .eq("courses.slug", "no-way")
    .not("published_version_id", "is", null);
  check(noWayErr, "no-way lessons read");
  for (const l of noWay ?? []) await complete(pkg, l.published_version_id as string);
  await complete(pkg, fine.versions.first.versionId);
  for (const s of PAID) {
    await grant(pkg, paid[s].courseId);
    for (const v of Object.values(paid[s].versions)) await complete(pkg, v.versionId);
  }
  const topup = await upsertUser(USERS.topup);
  await grant(topup, paid["whats-the-word"].courseId);

  console.log("What's next fixture:", { courses: COURSES, bundle: "p1", users: Object.values(USERS) });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
