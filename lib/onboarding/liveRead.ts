/**
 * The quiz result's read of the live catalogue (ONB-002, docs/onboarding-quiz.md
 * "The result"; docs/decisions/0257). Fills playable.ts's `LiveState` from the
 * database the caller's own session sees, so what is "open" is what
 * `course_lesson_states` (055) says, never a column read here.
 *
 * Reads, for any result:
 *  1. one `courses` query by slug (embedding each course's lessons), over
 *     every course the result might name: its routes' courses, p1's (the
 *     fallback start) and, when the songs showcase or note applies, the song
 *     courses. Published and listed only: "live" is both.
 *  2. one `course_lesson_states` call per START CANDIDATE: a live course with
 *     a published lesson, tried in route order until one has an open lesson.
 *     A course after the first playable one is never asked.
 *  3. only when no route course is playable anywhere (not even p1): the
 *     catalogue read, `readCatalogueStart`.
 *
 * And only while in-app payments are on (PAY-012, docs/decisions/0358; the
 * caller passes `paymentsOn()`), for the course rows' price:
 *  4. one `course_offers` read over the live self-paced courses the result
 *     shows as rows, in parallel with the walk in 2;
 *  5. one `course_lesson_states` call per course with an offer, all in
 *     parallel, through the walk's memo, so no course is asked twice. A course
 *     every published lesson of which is open to the caller gets no price: the
 *     course page's `!totals.allOpen` (app/(english)/courses/[courseSlug]/page.tsx).
 * Either failing costs the price only: the offers read logs its error code
 * (getActiveOffers' way, lib/payments/checkoutServer.ts) and no row is priced;
 * a failed state call made for a price leaves that row unpriced.
 *
 * The client is a parameter so a test can count the calls (the card asks for
 * the query count of a two-route result).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { firstOpenLessonLink, publishedLessonsOnly, type LessonStateRow } from "../coursePageProgress";
import { sortOffers, type Offer } from "../payments/checkout";
import type { CatalogueStart, LiveState } from "./playable";
import { PACKAGES } from "./routes";
import type { QuizResult } from "./resolve";

interface LessonRow {
  id: string;
  slug: string;
  title: string;
  ordinal: number;
  published_version_id: string | null;
  archived_at: string | null;
}

interface CourseRow {
  id: string;
  slug: string;
  title: string;
  level: string;
  /** `courses.format` (058), `self_paced` or `cohort`; selected by readQuizLiveState only. */
  format?: string;
  lessons: LessonRow[] | null;
}

/** The course page's lesson order: ordinal, then slug (lib/coursePage.ts). */
function orderedPublished(lessons: readonly LessonRow[] | null): LessonRow[] {
  return publishedLessonsOnly(lessons ?? []).sort((a, b) => a.ordinal - b.ordinal || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/** The caller's lesson states for a course; one RPC, skipped (null) when no lesson is published. */
async function lessonStates(supabase: SupabaseClient, course: CourseRow): Promise<LessonStateRow[] | null> {
  if (orderedPublished(course.lessons).length === 0) return null;
  const { data, error } = await supabase.rpc("course_lesson_states", { p_course_id: course.id });
  if (error) throw new Error(error.message);
  return (data ?? []) as LessonStateRow[];
}

/** The first lesson open to the caller, or null. */
function firstOpenSlug(course: CourseRow, states: readonly LessonStateRow[] | null): string | null {
  if (!states) return null;
  return firstOpenLessonLink(orderedPublished(course.lessons), states)?.slug ?? null;
}

/**
 * The course page's `allOpen` (lib/coursePageProgress.ts `courseTotals`): every published
 * lesson's state for the caller is `open`; false with no published lesson. A lesson with no
 * state row counts as not open here, where the course page throws (`attachLessonStates`): the
 * result does not price a course it cannot read, so a missing row hides the price below.
 */
function everyLessonOpen(course: CourseRow, states: readonly LessonStateRow[] | null): boolean | null {
  const lessons = orderedPublished(course.lessons);
  if (lessons.length === 0) return false;
  if (!states) return null;
  const byId = new Map(states.map((s) => [s.lesson_id, s.state]));
  if (lessons.some((l) => !byId.has(l.id))) return null;
  return lessons.every((l) => byId.get(l.id) === "open");
}

/** The slugs the result draws as course rows: each route's courses, and the songs when their card shows. */
export function rowSlugs(result: QuizResult): string[] {
  const rows = new Set<string>();
  for (const route of result.routes) for (const slug of route.order) rows.add(slug);
  if (result.songs) for (const c of PACKAGES.songs.courses) rows.add(c.slug);
  return [...rows];
}

/** Active offers by course id, EUR first; an empty map when the read fails (logged, getActiveOffers' way). */
async function readOffers(supabase: SupabaseClient, courseIds: readonly string[]): Promise<Map<string, Offer[]>> {
  const byCourse = new Map<string, Offer[]>();
  if (courseIds.length === 0) return byCourse;
  const { data, error } = await supabase
    .from("course_offers")
    .select("course_id, currency, amount_minor")
    .in("course_id", courseIds)
    .eq("active", true);
  if (error) {
    console.error("course_offers read:", error.code);
    return byCourse;
  }
  for (const r of (data ?? []) as { course_id: string; currency: string; amount_minor: unknown }[]) {
    if ((r.currency !== "EUR" && r.currency !== "USD") || typeof r.amount_minor !== "number") continue;
    const list = byCourse.get(r.course_id) ?? [];
    list.push({ currency: r.currency, amountMinor: r.amount_minor });
    byCourse.set(r.course_id, list);
  }
  for (const [id, list] of byCourse) byCourse.set(id, sortOffers(list));
  return byCourse;
}

/** Slugs the result may need: every route's courses, p1's, and the songs when they show. */
export function wantedSlugs(result: QuizResult): string[] {
  const wanted = new Set<string>();
  for (const route of result.routes) for (const slug of route.order) wanted.add(slug);
  for (const c of PACKAGES.p1.courses) wanted.add(c.slug);
  if (result.songs || result.songsNoteCandidate) for (const c of PACKAGES.songs.courses) wanted.add(c.slug);
  return [...wanted];
}

export async function readQuizLiveState(
  supabase: SupabaseClient,
  result: QuizResult,
  options: { payments: boolean },
): Promise<{ live: LiveState; catalogue: CatalogueStart | null }> {
  const { data, error } = await supabase
    .from("courses")
    .select("id, slug, title, level, format, lessons(id, slug, title, ordinal, published_version_id, archived_at)")
    .in("slug", wantedSlugs(result))
    .eq("status", "published")
    .eq("listed", true);
  if (error) throw new Error(error.message);

  const courses = new Map(((data as CourseRow[] | null) ?? []).map((c) => [c.slug, c]));
  const live: Record<string, { live: boolean; title: string; level: string; firstOpenLessonSlug: string | null; offer: Offer | null }> = {};
  for (const c of courses.values()) live[c.slug] = { live: true, title: c.title, level: c.level, firstOpenLessonSlug: null, offer: null };

  // One state call per course, however many routes (or prices) ask: memoised by slug.
  const asked = new Map<string, Promise<LessonStateRow[] | null>>();
  const states = (course: CourseRow) => {
    let p = asked.get(course.slug);
    if (!p) {
      p = lessonStates(supabase, course);
      asked.set(course.slug, p);
    }
    return p;
  };
  const open = async (slug: string) => {
    const course = courses.get(slug);
    return course ? firstOpenSlug(course, await states(course)) : null;
  };

  // The prices (4 and 5 above): started now, so the offers read runs beside the walk.
  // A thrown read (not an error answer, which readOffers logs) also costs the prices only.
  const pricing = options.payments
    ? priceRows().catch((e: unknown) => console.error("quiz result prices:", e instanceof Error ? e.message : String(e)))
    : Promise.resolve();
  async function priceRows(): Promise<void> {
    const sellable = rowSlugs(result).flatMap((slug) => {
      const c = courses.get(slug);
      return c && c.format !== "cohort" ? [c] : [];
    });
    const offers = await readOffers(supabase, sellable.map((c) => c.id));
    await Promise.all(
      sellable.map(async (c) => {
        const list = offers.get(c.id);
        if (!list || list.length === 0) return;
        let allOpen: boolean | null;
        try {
          allOpen = everyLessonOpen(c, await states(c));
        } catch {
          allOpen = null; // the walk reports its own failures; this one costs the price only
        }
        if (allOpen === false) live[c.slug].offer = list[0];
      }),
    );
  }

  /** Walks `slugs` in order and stops at the first course with an open lesson. */
  const firstPlayable = async (slugs: readonly string[]): Promise<boolean> => {
    for (const slug of slugs) {
      const found = await open(slug);
      if (found) {
        live[slug].firstOpenLessonSlug = found;
        return true;
      }
    }
    return false;
  };

  const walk = async (): Promise<CatalogueStart | null> => {
    const routeResults = await Promise.all(result.routes.map((r) => firstPlayable(r.order)));
    let needsFallback = routeResults.some((ok) => !ok);
    let p1Playable = false;
    if (needsFallback) p1Playable = await firstPlayable(PACKAGES.p1.courses.map((c) => c.slug));
    needsFallback = needsFallback && !p1Playable;
    return needsFallback ? await readCatalogueStart(supabase) : null;
  };

  const [catalogue] = await Promise.all([walk(), pricing]);
  return { live, catalogue };
}

/** The first listed course, oldest first, with a lesson open to the caller: the last fallback. */
export async function readCatalogueStart(supabase: SupabaseClient): Promise<CatalogueStart | null> {
  const { data, error } = await supabase
    .from("courses")
    .select("id, slug, title, level, lessons(id, slug, title, ordinal, published_version_id, archived_at)")
    .eq("status", "published")
    .eq("listed", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  for (const course of (data ?? []) as CourseRow[]) {
    const lessonSlug = firstOpenSlug(course, await lessonStates(supabase, course));
    if (lessonSlug) return { courseSlug: course.slug, title: course.title, lessonSlug };
  }
  return null;
}
