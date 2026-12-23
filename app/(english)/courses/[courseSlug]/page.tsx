import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { cohortAudience } from "@/lib/cohortCoursePage";
import { getCohortView } from "@/lib/cohortView";
import { getCourseAttemptSummary, getLastOpenedLessonSlug } from "@/lib/courseAttempts";
import { needsLastOpened, pickContinueLesson } from "@/lib/continueLesson";
import { isCourseComplete } from "@/lib/courseCompletion";
import { getNextCatalogueCourse } from "@/lib/publicCatalogue";
import { createClient } from "@/lib/supabase/server";
import { getPublicCourse } from "@/lib/coursePage";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { courseProgress, lessonRowProgress, courseTotals, firstOpenLesson } from "@/lib/coursePageProgress";
// Direct path, not the `@/app/components/lesson-player` barrel: that barrel
// also re-exports LessonPlayer + practiceRenderer (dnd-kit and every
// per-type practice renderer, PLAY-012), which this route never uses but a
// barrel import still pulled into its bundle (confirmed by npm run budget —
// see docs/decisions/0059). lesson-player-demo/page.tsx has the same latent
// barrel-import issue; out of scope to fix here since it's a Colloquiz admin
// route the OPS-006 budget guard doesn't cover.
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../AccountPill";
import { SectionHeading } from "../../SectionHeading";
import { TelegramRemindersPanel } from "@/app/components/telegram/TelegramRemindersPanel";
import { telegramPanelCopy } from "@/app/components/telegram/telegramCopy";
import { getMyTelegramLinked } from "@/lib/telegram/status";
import { AnonymousCta, AnonymousProgressProvider } from "./AnonymousProgress";
import { BeforeAfterLinks } from "./BeforeAfterLinks";
import { CohortInfo } from "./CohortInfo";
import { CohortLessonList } from "./CohortLessonList";
import { courseCopy } from "./courseCopy";
import { CourseHero } from "./CourseHero";
import { LessonListItem } from "./LessonListItem";
import { checkoutCopy } from "./checkoutCopy";
import { buyPath, formatPrice } from "@/lib/payments/checkout";
import { getActiveOffers, paymentsOn } from "@/lib/payments/checkoutServer";
import { whatsNextPath } from "@/lib/whatsNext/entry";

/**
 * SHELL-008 — the page a catalogue card opens into (SHELL-010 builds the
 * card itself; this route doesn't depend on it, both link to the same
 * `/courses/[courseSlug]` URL). Server Component, same dynamic-by-cookies
 * shape as PLAY-006's lesson page (lib/coursePage.ts reads via
 * lib/supabase/server.ts).
 *
 * ANON-005 — `attempts` is now a real map built by
 * lib/courseAttempts.ts's getCourseAttemptSummary() (empty for a signed-out
 * visitor, per that module's own header), superseding 0059's "called with an
 * empty map until ANON-002/003 land" note.
 *
 * docs/decisions/0079 — rebuilt in the landing's vocabulary: a hero
 * (`CourseHero`; a gradient band until SHELL-028, docs/decisions/0166, put the
 * page on the Alina Cher grid paper), then an optional "О курсе" section and the
 * numbered lesson list, left-aligned to the same column edge as the hero
 * text. The hero leads with the short `subtitle` (the catalogue card's
 * summary), falling back to `description`; the full `description` gets its
 * own section only when it isn't already what the hero showed, so a long
 * description never stretches the band. Still a Server Component; its only
 * client JS is the EN/RU `LanguageToggle` in the band.
 *
 * docs/decisions/0080 — the chrome follows the EN/RU choice shared with the
 * landing page, read here from the same cookie. Authored content (title,
 * descriptions, lesson titles) renders as written in either language.
 *
 * COH-004 (docs/decisions/0108) — a `cohort` course groups its lessons by
 * week, with "Opens <date>" on a `scheduled` lesson, and adds the cohort
 * block (`CohortInfo`): calls for an extended learner, the next run and the
 * tiers for a visitor, nothing for a basic learner. Every state is
 * `course_lesson_states`' (058); the page only arranges it.
 */
// SHELL-009 — og:title/og:description come from these (Next's Metadata API
// fallback), the og:image from the co-located opengraph-image.tsx, which
// does its own getPublicCourse call — cache() (lib/coursePage.ts) dedupes
// the two calls this function and the page component both make.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ courseSlug: string }>;
}): Promise<Metadata> {
  const { courseSlug } = await params;
  const course = await getPublicCourse(courseSlug);
  if (course.state === "not_found") return {};

  return {
    title: course.title,
    description: course.description ?? undefined,
  };
}

export default async function CoursePage({ params }: { params: Promise<{ courseSlug: string }> }) {
  const { courseSlug } = await params;
  // SHELL-037: the course, the account and the saved language need nothing from
  // each other. SHELL-019 (docs/decisions/0086): the account chip, in the saved
  // language. The cost: a request for a course that does not exist now also reads
  // the account before its 404.
  const [course, signedIn, cookieStore] = await Promise.all([
    getPublicCourse(courseSlug),
    getSignedInAccount(),
    cookies(),
  ]);

  if (course.state === "not_found") notFound();

  const isCohort = course.format === "cohort";
  const [attempts, cohort] = await Promise.all([
    getCourseAttemptSummary(course.id),
    isCohort ? getCohortView(course.id) : null,
  ]);
  const audience = cohort ? cohortAudience(cohort.enrolments, course.lessons) : null;
  const enrolled = audience?.kind === "extended" || audience?.kind === "basic";
  const progress = courseProgress(course.lessons, attempts);
  const totals = courseTotals(course.lessons);
  // CNT-014: the CTA, its label, the pill and the per-row badges all render
  // from course_lesson_states (docs/decisions/0102), never a column read.
  const firstOpen = firstOpenLesson(course.lessons);
  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const c = courseCopy[lang];

  const anonLessons = signedIn
    ? []
    : course.lessons.flatMap((l) =>
        l.state === "open" && course.versionIds[l.slug]
          ? [{ slug: l.slug, title: l.title, versionId: course.versionIds[l.slug], itemCount: l.itemCount, audioCount: l.audioCount }]
          : [],
      );
  const anonymous = anonLessons.length > 0;
  // PROG-010 (docs/decisions/0215): an anonymous visitor can only finish a
  // course whose lessons are ALL open to them; its finished state is reserved
  // in the HTML and shown from the local stores after hydration.
  const anonCoversCourse = anonymous && anonLessons.length === course.lessons.length;
  // PROG-008 (docs/decisions/0209): the finished state, for a signed-in
  // learner. An anonymous visitor's hero is left as it is: their progress is
  // known only after hydration, and 0179 keeps that from moving the layout.
  const signedInComplete = signedIn !== null && isCourseComplete(course.lessons, attempts);

  // SHELL-037: what is left depends on the reads above and not on each other, so
  // it starts together; each is made only for who needs it.
  // - COH-010: reminders are offered to an enrolee; null (a failed read) leaves
  //   the panel out.
  // - PROG-003 (docs/decisions/0179): "Continue". A signed-in learner's target is
  //   decided here from the server's summary; an anonymous visitor's is decided
  //   in the browser from the local stores (AnonymousProgress.tsx), which only
  //   covers lessons SQL already opened to them.
  // - The next course, for a signed-in learner who finished and for the
  //   anonymous finish row.
  // - PAY-006 (docs/decisions/0317): the price, for a self-paced course with a lesson this
  //   visitor cannot open yet, while in-app payments are on.
  // PROG-028 (docs/decisions/0354): a course the spec lists offers "What's next?" instead.
  const whatsNextHref = whatsNextPath(courseSlug);
  const [telegramLinked, lastOpened, nextCourse, offers] = await Promise.all([
    enrolled ? getMyTelegramLinked() : null,
    signedIn && needsLastOpened(course.lessons, attempts) ? getLastOpenedLessonSlug(await createClient(), course.id) : null,
    (signedInComplete || anonCoversCourse) && !whatsNextHref ? getNextCatalogueCourse(courseSlug) : null,
    !isCohort && !totals.allOpen && paymentsOn() ? getActiveOffers(course.id) : [],
  ]);
  // A signed-out visitor goes straight to the sign-in with the buy page as `next`: there is no
  // anonymous checkout, and the buy page would send them there anyway.
  const buy =
    offers.length > 0
      ? {
          href: signedIn ? buyPath(courseSlug) : `/login?${new URLSearchParams({ next: buyPath(courseSlug) }).toString()}`,
          label: `${checkoutCopy[lang].buyCourse} · ${formatPrice(offers[0].amountMinor, offers[0].currency, lang, "short")}`,
        }
      : null;
  const continueLesson = signedIn ? pickContinueLesson(course.lessons, attempts, lastOpened) : null;
  const completed = signedInComplete ? { courseSlug, nextCourse, whatsNextHref } : null;
  const anonymousFinish = anonCoversCourse ? { courseSlug, nextCourse, whatsNextHref } : null;

  const lead = course.subtitle ?? course.description;
  const about = course.description && course.description !== lead ? course.description : null;

  const main = (
    // No min-h-svh: the root layout's wrapper div already sizes itself to
    // the viewport, so main forcing its own full-viewport
    // height double-counted against the old footer and forced a scrollbar on
    // a short course (same bug as the landing page, docs/ui-decisions.md,
    // 2026-09-28).
    <main className="grid-paper flex-1">
      <CourseHero
        lang={lang}
        title={course.title}
        level={course.level}
        lead={lead}
        authorName={course.authorName}
        coverImageUrl={course.coverImageUrl}
        totals={totals}
        progress={progress}
        completed={completed}
        anonymousFinish={anonymousFinish}
        account={signedIn && <AccountPill account={signedIn} lang={lang} />}
        cta={
          continueLesson
            ? { href: `/courses/${courseSlug}/${continueLesson.slug}`, label: `${c.continuePrefix}${continueLesson.title}` }
            : firstOpen
            ? {
                href: `/courses/${courseSlug}/${firstOpen.slug}`,
                // An enrolled learner's later weeks are `scheduled`, not
                // open, so allOpen alone would call their course "first
                // free lesson" (0108 Decision 5).
                label: totals.allOpen || enrolled ? c.startCourse : c.startFirstFree,
              }
            : audience?.kind === "visitor" && course.howToJoinUrl
              ? { href: course.howToJoinUrl, label: c.howToJoin }
              : null
        }
        buy={buy}
        ctaSlot={
          anonymous && firstOpen ? (
            <AnonymousCta
              courseSlug={courseSlug}
              href={`/courses/${courseSlug}/${firstOpen.slug}`}
              label={totals.allOpen || enrolled ? c.startCourse : c.startFirstFree}
              continuePrefix={c.continuePrefix}
            />
          ) : undefined
        }
      />

      <div className={`${LESSON_HEADER_COLUMN_CLASS} flex w-full flex-col gap-12 py-12 sm:gap-16 sm:py-16`}>
        {about && (
          <section className="flex max-w-3xl flex-col gap-4">
            <SectionHeading title={c.aboutTitle} display />
            <p className="whitespace-pre-line text-base leading-relaxed text-muted-foreground">{about}</p>
          </section>
        )}

        {cohort && audience && (
          <CohortInfo
            lang={lang}
            audience={audience}
            calls={cohort.calls}
            runs={cohort.runs}
            howToJoinUrl={course.howToJoinUrl}
            now={new Date()}
          />
        )}

        {cohort && enrolled && <BeforeAfterLinks lang={lang} enrolments={cohort.enrolments} runs={cohort.runs} />}

        {cohort && enrolled && telegramLinked !== null && (
          <TelegramRemindersPanel linked={telegramLinked} lang={lang} copy={telegramPanelCopy[lang]} paper />
        )}

        <section className="flex flex-col gap-6">
          <SectionHeading eyebrow={c.lessonsEyebrow} title={c.lessonsTitle} display />
          {course.lessons.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              {c.noLessons}
            </p>
          ) : isCohort ? (
            <CohortLessonList
              lang={lang}
              courseSlug={courseSlug}
              lessons={course.lessons}
              attempts={attempts}
              showFreeBadge={(lesson) => lesson.accessLevel === "anyone" && !totals.allFree}
              anonymous={anonymous}
            />
          ) : (
            <ol className="flex flex-col gap-3">
              {course.lessons.map((lesson, i) => (
                <LessonListItem
                  key={lesson.slug}
                  lang={lang}
                  href={`/courses/${courseSlug}/${lesson.slug}`}
                  position={i + 1}
                  lesson={lesson}
                  showFreeBadge={lesson.accessLevel === "anyone" && !totals.allFree}
                  progress={lessonRowProgress(lesson.slug, attempts)}
                  anonymous={anonymous}
                />
              ))}
            </ol>
          )}
        </section>
      </div>
    </main>
  );

  return anonymous ? <AnonymousProgressProvider lessons={anonLessons} coversCourse={anonCoversCourse}>{main}</AnonymousProgressProvider> : main;
}

