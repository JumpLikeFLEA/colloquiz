import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canEditCourse } from "@/lib/courseAccess";
import { getAuthoredLessonRef } from "@/lib/courseAuthoring";
import { readPublicCourse } from "@/lib/coursePage";
import { lessonNav } from "@/lib/coursePageProgress";
import { LESSON_ACCESS_LEVEL_LABELS } from "@/lib/lessonAccessLevels";
import { lessonPreviewHref } from "@/lib/lessonPreviewHref";
import { buyPath } from "@/lib/payments/checkout";
import { getActiveOffers, paymentsOn } from "@/lib/payments/checkoutServer";
import { readPublicLesson } from "@/lib/publicLesson";
import { createAnonClient } from "@/lib/supabase/anon";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { SUBMIT_BUTTON_CLASS } from "@/app/components/lesson-player/practice/practiceClasses";
import { LessonBand } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/LessonBand";
import { LessonUnavailable } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/LessonUnavailable";
import { BandTopBar } from "@/app/(english)/BandTopBar";
import { LanguageToggle } from "@/app/(english)/LanguageToggle";
import { LANGUAGE_LABEL } from "@/app/(english)/languageLabel";
import { VisitorBar } from "./VisitorBar";

/**
 * AUTH-029 (docs/decisions/0324) — what a visitor who isn't signed in sees on
 * this lesson, on the learner's own surface beside the preview (0276): this
 * route group's root layout (the Alina Cher violet, its fonts, grid paper;
 * no footer, as the layout has none since 2026-12-02) and the lesson page's
 * own denied screen (`LessonBand`,
 * `LessonUnavailable`). It replaces AUTH-009's Visitor view inside Studio.
 *
 * Nothing here decides the state: the lesson and its course are read through
 * the lesson page's own path (`readPublicLesson`, `readPublicCourse`, so RLS
 * and `lesson_state`, 055) with a session-less anon client. The editor's own
 * session would always read "open" (can_read_lesson's editor branch).
 *
 * Gate, as the preview's: the lesson must be readable under the caller's
 * session, then `canEditCourse` on ITS course; anything else is the surface's
 * 404. proxy.ts sends a signed-out caller to /login first. No player is
 * rendered, so no attempt, open or funnel event can be sent, and
 * EntryViewBeacon skips /preview/.
 *
 * The lesson's own screens follow the saved EN/RU choice, with the switch in
 * the band, as the lesson page does (docs/decisions/0364); with no band (the
 * lesson out of a visitor's reach) the switch sits alone in a top bar. The
 * VisitorBar and the editor's cards here are Studio's and stay English.
 */

type Params = { params: Promise<{ lessonId: string }> };

const CARD_CLASS =
  "flex flex-col items-center gap-4 rounded-2xl border-2 border-ink bg-card px-6 py-10 text-center shadow-offset";
const SECONDARY_LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-xl bg-brand-subtle px-4 py-2.5 text-sm font-medium text-brand-text outline-none transition-colors hover:bg-brand-subtle-hover focus-visible:ring-2 focus-visible:ring-brand";

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { lessonId } = await params;
  const ref = await getAuthoredLessonRef(lessonId).catch(() => null);
  return ref ? { title: `Visitor view: ${ref.title}` } : {};
}

export default async function LessonVisitorViewPage({ params }: Params) {
  const { lessonId } = await params;
  const ref = await getAuthoredLessonRef(lessonId);
  if (!ref || !(await canEditCourse(ref.courseId))) notFound();

  const anon = createAnonClient();
  const [visitor, course] = await Promise.all([
    readPublicLesson(anon, ref.courseSlug, ref.lessonSlug),
    // A failed course read only costs the band its "Lesson N of M".
    readPublicCourse(anon, ref.courseSlug).catch((err: unknown) => {
      console.error("visitor view: failed to read the course as a visitor", err);
      return { state: "not_found" as const };
    }),
  ]);
  const lessonPath = `/courses/${ref.courseSlug}/${ref.lessonSlug}`;
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const toggle = <LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />;
  const bar = <VisitorBar courseId={ref.courseId} accessLabel={LESSON_ACCESS_LEVEL_LABELS[ref.accessLevel]} />;

  if (visitor.state === "not_found") {
    return (
      <>
        {bar}
        <main className="grid-paper flex-1">
          <div className={`${LESSON_READING_FRAME_CLASS} pt-5 lg:pt-6`}>
            <BandTopBar toggle={toggle} />
          </div>
          <div className={`${LESSON_READING_FRAME_CLASS} py-10 sm:py-12`}>
            <section className={CARD_CLASS}>
              <p className="max-w-sm text-base font-medium text-foreground">
                Visitors can&rsquo;t reach this lesson yet. Publish the lesson and the course, then come back to see
                what they get.
              </p>
            </section>
          </div>
        </main>
      </>
    );
  }

  const navInfo = course.state === "ok" ? lessonNav(course.lessons, ref.lessonSlug) : null;
  const band = (
    <LessonBand
      courseSlug={ref.courseSlug}
      courseTitle={visitor.courseTitle}
      title={visitor.title}
      description={visitor.description}
      position={navInfo && { index: navInfo.position, total: navInfo.total }}
      estimatedMinutes={visitor.estimatedMinutes}
      itemCount={visitor.itemCount}
      account={null}
      lang={lang}
    />
  );

  if (visitor.state === "ok") {
    return (
      <>
        {bar}
        <main className="grid-paper flex-1">
          {band}
          <div className={`${LESSON_READING_FRAME_CLASS} py-10 sm:py-12`}>
            <section className={CARD_CLASS}>
              <p className="max-w-sm text-base font-medium text-foreground">
                A visitor who isn&rsquo;t signed in can open this lesson, so there is no screen to show.
              </p>
              <Link href={lessonPreviewHref(ref.lessonId, visitor.lessonVersionId)} className={SUBMIT_BUTTON_CLASS}>
                Preview the lesson
              </Link>
              <Link href={lessonPath} className={SECONDARY_LINK_CLASS}>
                Open the lesson page
              </Link>
            </section>
          </div>
        </main>
      </>
    );
  }

  // PAY-006 (docs/decisions/0317): the lesson page's rule, in the form a visitor who isn't signed in
  // gets it (sign in first). Active offers are readable by anyone (131), so the session doesn't matter.
  const sellable =
    visitor.access === "needs_entitlement" && course.state === "ok" && course.format === "self_paced" && paymentsOn();
  const offers = sellable ? await getActiveOffers(visitor.courseId) : [];
  const buyHref = offers.length === 0 ? null : `/login?${new URLSearchParams({ next: buyPath(ref.courseSlug) }).toString()}`;

  return (
    <>
      {bar}
      <main className="grid-paper flex-1">
        <LessonUnavailable band={band} courseSlug={ref.courseSlug} lessonPath={lessonPath} state={visitor} buyHref={buyHref} lang={lang} />
      </main>
    </>
  );
}
