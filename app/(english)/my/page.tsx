import type { Metadata } from "next";
import { PlainImage } from "@/app/components/PlainImage";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen, Check, ClipboardList, ExternalLink, MessageSquare, NotebookPen, PenTool, Video } from "lucide-react";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { feedbackKey, type FeedbackItem } from "@/lib/learnerHome";
import { getLearnerHome, type HomeCourseCard, type LearnerHome } from "@/lib/learnerHomeData";
import { failSoft } from "@/lib/failSoft";
import { getSignedInAccount } from "@/lib/signedInAccount";
import type { MyTeacher } from "@/lib/teacherLinks";
import { getMyTeachers } from "@/lib/teacherLinksServer";
import { dueState, formatDueDate, homeworkHref, type MyHomework } from "@/lib/homework/homework";
import { getMyHomework } from "@/lib/homework/homeworkServer";
import { getCalendarFeedStatus, getCalendarPageData, type CalendarFeedStatus, type CalendarPageData } from "@/lib/calendar/calendarServer";
import { unreadTotal, type Thread } from "@/lib/messages/messages";
import { getThreads } from "@/lib/messages/messagesServer";
import { upNext, type UpNextItem } from "@/lib/upNext";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { FeedbackContentView } from "@/app/components/lesson-player/blocks/FeedbackContentView";
import { CalendarView } from "@/app/components/calendar/CalendarView";
import { CalendarFeedPanel } from "@/app/components/calendar/CalendarFeedPanel";
import { TimeZoneSync } from "@/app/components/calendar/TimeZoneSync";
import { TelegramRemindersPanel } from "@/app/components/telegram/TelegramRemindersPanel";
import { telegramPanelCopy } from "@/app/components/telegram/telegramCopy";
import { getMyTelegramLinked } from "@/lib/telegram/status";
import { NOTEBOOK_PATH } from "@/lib/notebook/href";
import { START_PATH } from "@/lib/onboarding/nav";
import { AccountPill } from "../AccountPill";
import { BandTopBar } from "../BandTopBar";
import { MyTabs } from "./MyTabs";
import { LocalDateTime } from "../LocalDateTime";
import { SectionHeading } from "../SectionHeading";
import { HERO_ENTER_CLASS, OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS, PAPER_CARD_CLASS, PAPER_EMPTY_BOX_CLASS, PAPER_PANEL_CLASS, PAPER_PILL_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../surfaceClasses";
import { QUIZ_MODES } from "@/lib/quiz/modes";
import { QUIZ_PATH } from "@/lib/quiz/href";
import { getQuizWordTotal } from "@/lib/quizData";
import { myCopy } from "./myCopy";
import { quizCopy } from "./quiz/quizCopy";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: myCopy[lang].metaTitle, robots: { index: false } };
}

// CohortInfo's call row and Join button, so a call reads the same here as on
// the course page.
const LINK_BUTTON_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-subtle px-4 py-2.5 text-sm font-medium text-brand-text outline-none transition-colors hover:bg-brand-subtle-hover focus-visible:ring-2 focus-visible:ring-brand";
// SHELL-028's frame and numeral tile (docs/decisions/0166), on the grid paper since PROG-007.
const ROW_CARD_CLASS = `${PAPER_PANEL_CLASS} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5`;
const ICON_TILE_CLASS =
  "flex size-10 flex-none items-center justify-center rounded-xl border-2 border-ink bg-highlight text-highlight-foreground";
const EMPTY_BOX_CLASS = "rounded-2xl border-2 border-dashed border-ink/40 p-6 text-center";
const SMALL_PILL_CLASS = "inline-flex w-fit items-center rounded-full bg-brand-subtle px-2 py-0.5 text-xs font-medium text-brand-text";
const MUTED_PILL_CLASS = "inline-flex w-fit items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground";

/**
 * PROG-002 (docs/decisions/0120) — the learner home. A signed-in learner's
 * courses (attempted, enrolled through a run, or granted), each with the two
 * progress numbers, never blended (docs/handoff.md, "Scoring and
 * progress"); the next call for an extended enrolee; and the feedback they
 * have received. Every row comes from lib/learnerHomeData.ts's reads under
 * the learner's own session; this page decides no access.
 *
 * Signed out: proxy.ts sends `/my` to /login?next=/my (its own guard, the
 * /studio precedent; 0049's revisit clause). The redirect below is the same
 * rule for a session that lapses between the proxy and the page.
 *
 * The chrome follows the saved EN/RU choice with no toggle of its own
 * (owner, 2026-10-11). A Server Component; its only client JS is
 * LocalDateTime, already shipped by the cohort course page.
 */
export default async function MyPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const { month: rawMonth } = await searchParams;
  // Every read below starts together (SHELL-037); only the learner home and the
  // teachers are strict. The rest are courtesies, left out of the page on a
  // failure (threads 079, homework 080, calendar 085, feed 086, a transient
  // error): /my renders without that section. /studio/calendar and
  // /my/messages read strictly.
  const month = typeof rawMonth === "string" ? rawMonth : undefined;
  const [home, teachers, threads, homework, calendar, feed, telegramLinked, signedIn, quizWords] = await Promise.all([
    getLearnerHome(new Date()),
    getMyTeachers(),
    failSoft("/my: message_threads failed", () => getThreads("student"), [] as Thread[]),
    failSoft("/my: my_homework failed", () => getMyHomework(), [] as MyHomework[]),
    failSoft("/my: my_calendar failed", () => getCalendarPageData("learner", month), null as CalendarPageData | null),
    failSoft("/my: calendar_feed_status failed", () => getCalendarFeedStatus(), null as CalendarFeedStatus | null),
    getMyTelegramLinked(),
    getSignedInAccount(),
    // VOC-007 (0341): the Quiz entry's one call. A courtesy: a failure leaves the entry out.
    failSoft("/my: my_vocabulary failed", () => getQuizWordTotal(), null as number | null),
  ]);
  if (!home) redirect(`/login?${new URLSearchParams({ next: "/my" }).toString()}`);

  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const m = myCopy[lang];
  const hasEnrolment = home.courses.some((c) => c.enrolments.length > 0);
  const hasTeacherTie = teachers.length > 0 || threads.length > 0 || homework.length > 0;
  // PROG-009 (docs/decisions/0211): ranked from the reads above, no read of its own.
  const upNextItems = upNext({
    threads,
    homework,
    courses: home.courses.map((c) => ({
      courseSlug: c.course.slug,
      courseTitle: c.course.title,
      continueLesson: c.continueLesson,
      completed: c.progress.attempted,
      total: c.progress.total,
    })),
    call: home.nextCall,
    now: new Date(),
  });
  // 0211 Decision 7: the same call is not drawn twice, one under the other.
  const callInUpNext = upNextItems.some((i) => i.kind === "call");

  return (
    // The Alina Cher grid paper (PROG-007, docs/decisions/0191), as the course
    // page and the lesson page have had since SHELL-028 (0166).
    <main className="grid-paper flex-1">
      <section>
        <div className={`${LESSON_HEADER_COLUMN_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
          <BandTopBar
           
            back={{ href: "/courses", label: m.backToCatalogue }}
            // Sign-out from here returns to `/`: `/my` itself would only
            // bounce a signed-out visitor to the sign-in page.
            account={signedIn && <AccountPill account={signedIn} lang={lang} current />}
          />
          {/* SHELL-039 (0251): the area's tabs, from the thread read above. */}
          <MyTabs current="overview" lang={lang} messages={{ show: threads.length > 0, unread: signedIn?.unreadMessages ?? 0 }} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.eyebrow}</span>
            <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">{m.title}</h1>
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg">{m.lead}</p>
          </div>
        </div>
      </section>

      <div className={`${LESSON_HEADER_COLUMN_CLASS} flex w-full flex-col gap-12 pb-12 pt-4 sm:gap-16 sm:pb-16`}>
        {/* PROG-015 (docs/decisions/0242): the notebook, first and outside Up next, which is
            capped at three ranked rows (0211). It replaced the AI feedback list (0236 section 7). */}
        <Link href={NOTEBOOK_PATH} className={`${PAPER_CARD_CLASS} flex items-center gap-3 p-4 sm:p-5`} data-my="notebook">
          <span className={ICON_TILE_CLASS}>
            <NotebookPen className="size-4" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="break-words text-sm font-semibold text-foreground sm:text-base">{m.notebookTitle}</p>
            <p className="break-words text-xs text-muted-foreground sm:text-sm">{m.notebookLead}</p>
          </div>
          <ArrowRight className="size-3.5 flex-none text-brand-text" aria-hidden="true" />
        </Link>

        {/* SHELL-039 (0251): an editor's way into Studio, after the notebook. A plain <a>:
            Studio is another root layout (0109), so the navigation is a full load anyway. */}
        {signedIn?.isEditor && (
          // The rule reads Studio's @crumbs slot catch-all (0259) as a page of this app; the
          // plain <a> is deliberate, see above.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a href="/studio" className={`${PAPER_CARD_CLASS} flex items-center gap-3 p-4 sm:p-5`} data-my="studio">
            <span className={ICON_TILE_CLASS}>
              <PenTool className="size-4" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="break-words text-sm font-semibold text-foreground sm:text-base">{m.studioTitle}</p>
              <p className="break-words text-xs text-muted-foreground sm:text-sm">{m.studioLead}</p>
            </div>
            <ArrowRight className="size-3.5 flex-none text-brand-text" aria-hidden="true" />
          </a>
        )}

        {upNextItems.length > 0 && <UpNext lang={lang} items={upNextItems} />}

        {home.nextCall && !callInUpNext && <NextCall lang={lang} call={home.nextCall} />}

        <section className="flex flex-col gap-6" data-my="courses">
          <SectionHeading display title={m.coursesTitle} />
          {home.courses.length === 0 ? (
            <div className={`${EMPTY_BOX_CLASS} flex flex-col items-center gap-4`}>
              <p className="text-sm text-muted-foreground">{m.coursesEmpty}</p>
              {/* 0308: a new account lands here, not on the landing, so the onboarding quiz
                  (0257) is offered here too. The landing's primary and outline pair. */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link href={START_PATH} prefetch={false} className={OFFSET_CTA_CLASS}>
                  {m.startQuiz}
                </Link>
                <Link href="/courses" className={OUTLINE_CTA_CLASS}>
                  {m.browseCourses}
                </Link>
              </div>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {home.courses.map((card) => (
                // min-w-0: without it the grid item took the Continue label's full
                // width and the label never truncated (PROG-027, docs/decisions/0330).
                <li key={card.course.id} className="min-w-0">
                  <CourseRow lang={lang} card={card} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {quizWords !== null && <QuizEntry lang={lang} words={quizWords} />}

        {homework.length > 0 && (
          <section className="flex flex-col gap-6" data-my="homework">
            <SectionHeading display title={m.homeworkTitle} />
            <p className="-mt-3 text-sm text-muted-foreground">{m.homeworkLead}</p>
            <ul className="flex flex-col gap-3">
              {homework.map((h) => (
                <li key={h.id}>
                  <HomeworkRow lang={lang} homework={h} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {calendar && calendar.items.length > 0 && (
          <section id="calendar" className="flex scroll-mt-6 flex-col gap-6" data-my="calendar">
            <TimeZoneSync />
            <SectionHeading display title={m.calendarTitle} />
            <p className="-mt-3 text-sm text-muted-foreground">{m.calendarLead}</p>
            <CalendarView {...calendar} lang={lang} basePath="/my" paper />
            {feed && (
              <CalendarFeedPanel
                hasToken={feed.hasToken}
                createdLabel={feed.createdAt ? formatFeedDate(feed.createdAt, lang) : null}
                lang={lang}
                paper
              />
            )}
          </section>
        )}

        {threads.length > 0 && (
          <section className="flex flex-col gap-6" data-my="messages">
            <SectionHeading display title={m.messagesTitle} />
            <Link href="/my/messages" className={`${PAPER_CARD_CLASS} flex items-center gap-3 p-4 sm:p-5`}>
              <span className={ICON_TILE_CLASS}>
                <MessageSquare className="size-4" aria-hidden="true" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <p className="min-w-0 flex-1 text-sm font-semibold text-foreground sm:text-base">{m.messagesOpen}</p>
                {unreadTotal(threads) > 0 ? (
                  <span className="inline-flex w-fit items-center rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-white">
                    {m.messagesNew(unreadTotal(threads))}
                  </span>
                ) : (
                  <span className={MUTED_PILL_CLASS}>{m.messagesNone}</span>
                )}
              </div>
              <ArrowRight className="size-3.5 flex-none text-brand-text" aria-hidden="true" />
            </Link>
          </section>
        )}

        {teachers.length > 0 && (
          <section className="flex flex-col gap-6" data-my="teachers">
            <SectionHeading display title={m.teachersTitle} />
            <p className="-mt-3 text-sm text-muted-foreground">{m.teachersLead}</p>
            <ul className="flex flex-col gap-3">
              {teachers.map((teacher) => (
                <li key={teacher.linkId}>
                  <TeacherRow lang={lang} teacher={teacher} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* COH-010 / TCH-014: reminders are for an enrolee or a learner tied to a teacher (a
            link, a conversation or homework); a failed read leaves the panel out. An enrolee
            keeps the course text; anyone else gets the teacher-only lead. */}
        {(hasEnrolment || hasTeacherTie) && telegramLinked !== null && (
          <section data-my="reminders">
            <TelegramRemindersPanel
              linked={telegramLinked}
              lang={lang}
              copy={hasEnrolment ? telegramPanelCopy[lang] : { ...telegramPanelCopy[lang], leadOff: telegramPanelCopy[lang].leadOffStudent ?? telegramPanelCopy[lang].leadOff }}
              paper
            />
          </section>
        )}

        {(hasEnrolment || home.feedback.length > 0) && (
          <section className="flex flex-col gap-6" data-my="feedback">
            <SectionHeading display title={m.feedbackTitle} />
            {home.feedback.length === 0 ? (
              <p className={`${EMPTY_BOX_CLASS} text-sm text-muted-foreground`}>
                {m.feedbackEmpty}
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {home.feedback.map((item) => (
                  <li key={feedbackKey(item)}>
                    <FeedbackCard lang={lang} item={item} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

// VOC-007 (docs/decisions/0341, design VIS-009): a card under the courses, beside the notebook link
// and not a third notebook tab. With no playable words there is no Quiz, only an invitation to
// highlight words; with words it opens the hub.
function QuizEntry({ lang, words }: { lang: SurfaceLang; words: number }) {
  const q = quizCopy[lang];
  if (words === 0) {
    return (
      <section data-my="quiz" data-quiz-entry="empty" className={`${PAPER_EMPTY_BOX_CLASS} flex flex-col gap-2 p-4 sm:p-5`}>
        <h2 className="text-base font-bold text-foreground">{q.emptyTitle}</h2>
        <p className="text-sm text-muted-foreground">{q.emptyBody}</p>
      </section>
    );
  }
  return (
    <section data-my="quiz" data-quiz-entry="words" className={`${PAPER_PANEL_CLASS} flex flex-col gap-3 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="font-display text-xl font-extrabold text-foreground">{q.title}</h2>
        <span className="text-sm font-semibold text-muted-foreground">{q.wordsCount(words)}</span>
      </div>
      <p className="text-sm text-foreground">{q.entryLead}</p>
      <ul className="flex flex-wrap gap-1.5">
        {QUIZ_MODES.map((mode) => (
          <li key={mode} className={PAPER_PILL_CLASS}>
            {q.modes[mode].title}
          </li>
        ))}
      </ul>
      <Link href={QUIZ_PATH} prefetch={false} className={`${OFFSET_CTA_CLASS} self-start`}>
        {q.openQuiz}
      </Link>
    </section>
  );
}

function formatFeedDate(iso: string, lang: SurfaceLang): string {
  return new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

function localeFor(lang: SurfaceLang): "ru-RU" | "en-GB" {
  return lang === "ru" ? "ru-RU" : "en-GB";
}

// Leave is a native <details> with a confirm button inside, so the step is
// confirmed with no client JS (the former account menu's <details> precedent,
// docs/decisions/0086). The button posts a plain form to
// /api/teacher-links/leave.
function TeacherRow({ lang, teacher }: { lang: SurfaceLang; teacher: MyTeacher }) {
  const m = myCopy[lang];
  return (
    <div className={`${PAPER_PANEL_CLASS} flex flex-col gap-3 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="break-words text-sm font-semibold text-foreground sm:text-base">{teacher.teacherName}</p>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {m.linkedSince} <time dateTime={teacher.linkedAt}>
              {new Date(teacher.linkedAt).toLocaleDateString(localeFor(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
            </time>
          </p>
        </div>
        <details className="group">
          <summary
            className={`${LINK_BUTTON_CLASS} cursor-pointer list-none group-open:hidden [&::-webkit-details-marker]:hidden`}
          >
            {m.leave}
          </summary>
          <form action="/api/teacher-links/leave" method="post" className="flex flex-col gap-3">
            <input type="hidden" name="linkId" value={teacher.linkId} />
            <p className="max-w-sm text-sm text-muted-foreground">{m.leaveConfirm(teacher.teacherName)}</p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={LINK_BUTTON_CLASS}>
                {m.leaveConfirmYes}
              </button>
            </div>
          </form>
        </details>
      </div>
    </div>
  );
}

// One assignment (TCH-005, docs/decisions/0152). The whole row is a link to the
// lesson or course; the access state of a lesson the learner cannot open yet is
// _lesson_access_at's, read in SQL, shown as a muted pill. The due date reads
// "Due 20 Oct", and once past "Was due 20 Oct" in the same muted tokens: never
// a destructive colour, and nothing locks (docs/handoff.md, "Scoring and
// progress").
function HomeworkRow({ lang, homework: h }: { lang: SurfaceLang; homework: MyHomework }) {
  const m = myCopy[lang];
  const today = new Date();
  const locale = localeFor(lang);
  const past = dueState(h.dueOn, today) === "past";
  const access =
    h.access === "needs_sign_in"
      ? m.homeworkNeedsSignIn
      : h.access === "needs_entitlement"
        ? m.homeworkNeedsEntitlement
        : h.access === "scheduled" && h.opensAt
          ? m.homeworkOpensOn(new Date(h.opensAt).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" }))
          : null;
  return (
    <Link href={homeworkHref(h)} className={`${PAPER_CARD_CLASS} flex gap-3 p-4 sm:p-5`} data-homework-done={h.done}>
      <span className={ICON_TILE_CLASS}>
        {h.done ? <Check className="size-4" aria-hidden="true" /> : <ClipboardList className="size-4" aria-hidden="true" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="break-words text-sm font-semibold text-foreground sm:text-base">
          {h.lessonTitle ?? h.courseTitle}
          {!h.lessonTitle && <span className="font-normal text-muted-foreground"> · {m.homeworkWholeCourse}</span>}
        </p>
        <p className="break-words text-xs text-muted-foreground sm:text-sm">
          {h.lessonTitle && <>{h.courseTitle} · </>}
          {m.homeworkFrom(h.teacherName)}
        </p>
        {h.note && <p className="whitespace-pre-line break-words text-sm text-foreground">{h.note}</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          {h.done && <span className={SMALL_PILL_CLASS}>{m.homeworkDone}</span>}
          {!h.done && !h.lessonId && h.totalLessons > 1 && (
            <span className={MUTED_PILL_CLASS}>{m.homeworkProgress(h.doneLessons, h.totalLessons)}</span>
          )}
          {h.dueOn && (
            <span className={MUTED_PILL_CLASS}>
              {(past ? m.homeworkWasDue : m.homeworkDue)(formatDueDate(h.dueOn, locale, today))}
            </span>
          )}
          {access && !h.done && <span className={MUTED_PILL_CLASS}>{access}</span>}
        </div>
      </div>
      <ArrowRight className="size-3.5 flex-none self-center text-brand-text" aria-hidden="true" />
    </Link>
  );
}

// PROG-009 (docs/decisions/0211): the few things to do now, at most three rows,
// each a link in the Homework row's frame. A call opens its meeting link in a new
// tab, as the Next call section's Join does.
function UpNext({ lang, items }: { lang: SurfaceLang; items: readonly UpNextItem[] }) {
  const m = myCopy[lang];
  const locale = localeFor(lang);
  const today = new Date();
  return (
    <section className="flex flex-col gap-6" data-my="up-next">
      <SectionHeading display title={m.upNextTitle} />
      <ul className="flex flex-col gap-3">
        {items.map((item) => {
          let icon: React.ReactNode;
          let title: React.ReactNode;
          let detail: React.ReactNode;
          switch (item.kind) {
            case "message":
              icon = <MessageSquare className="size-4" aria-hidden="true" />;
              title = item.teacherName ? m.upNextReplyFrom(item.teacherName) : m.upNextReplies;
              detail = m.messagesNew(item.count);
              break;
            case "homework":
              icon = <ClipboardList className="size-4" aria-hidden="true" />;
              title = item.title;
              detail = (
                <>
                  {item.courseTitle && <>{item.courseTitle} · </>}
                  {m.upNextHomework(item.teacherName)}
                  {item.dueOn && (
                    <> · {(dueState(item.dueOn, today) === "past" ? m.homeworkWasDue : m.homeworkDue)(formatDueDate(item.dueOn, locale, today))}</>
                  )}
                </>
              );
              break;
            case "continue":
              icon = <BookOpen className="size-4" aria-hidden="true" />;
              title = (
                <>
                  {m.continuePrefix}
                  {item.lessonTitle}
                </>
              );
              detail = item.courseTitle;
              break;
            case "call":
              icon = <Video className="size-4" aria-hidden="true" />;
              title = (
                <>
                  {m.upNextCall} · <LocalDateTime iso={item.startsAt} locale={locale} />
                </>
              );
              detail = (
                <>
                  {item.courseTitle}
                  {item.title && <> · {item.title}</>}
                </>
              );
              break;
          }
          const body = (
            <>
              <span className={ICON_TILE_CLASS}>{icon}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="break-words text-sm font-semibold text-foreground sm:text-base">{title}</p>
                <p className="break-words text-xs text-muted-foreground sm:text-sm">{detail}</p>
              </div>
            </>
          );
          const rowClass = `${PAPER_CARD_CLASS} flex items-center gap-3 p-4 sm:p-5`;
          return (
            <li key={item.kind} data-up-next={item.kind}>
              {item.kind === "call" ? (
                <a href={item.href} target="_blank" rel="noopener noreferrer" className={rowClass}>
                  {body}
                  <ExternalLink className="size-3.5 flex-none text-brand-text" aria-hidden="true" />
                </a>
              ) : (
                <Link href={item.href} className={rowClass}>
                  {body}
                  <ArrowRight className="size-3.5 flex-none text-brand-text" aria-hidden="true" />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function NextCall({ lang, call }: { lang: SurfaceLang; call: NonNullable<LearnerHome["nextCall"]> }) {
  const m = myCopy[lang];
  return (
    <section className="flex flex-col gap-6" data-my="next-call">
      <SectionHeading display title={m.nextCallTitle} />
      <div className={ROW_CARD_CLASS}>
        <div className="flex min-w-0 items-start gap-3">
          <span className={ICON_TILE_CLASS}>
            <Video className="size-4" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-sm font-semibold text-foreground sm:text-base">
              <LocalDateTime iso={call.startsAt} locale={localeFor(lang)} />
            </p>
            <p className="text-xs text-muted-foreground sm:text-sm">
              <Link href={`/courses/${call.courseSlug}`} className="underline-offset-4 hover:underline">
                {call.courseTitle}
              </Link>
              {call.title && <> · {call.title}</>}
            </p>
          </div>
        </div>
        <a href={call.meetUrl} target="_blank" rel="noopener noreferrer" className={`${LINK_BUTTON_CLASS} self-start sm:self-auto`}>
          {m.join}
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

function CourseRow({ lang, card }: { lang: SurfaceLang; card: HomeCourseCard }) {
  const m = myCopy[lang];
  const { course, progress } = card;
  const latest = card.enrolments[0];
  // PROG-003 (docs/decisions/0179): the card is a stretched link (the title's
  // ::after covers it) so the Continue action can be a second, real link above
  // it; two <a> cannot nest.
  return (
    <div
      className={`${PAPER_CARD_CLASS} relative flex h-full flex-col gap-3 p-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand sm:p-5`}
    >
      <div className="flex gap-3">
        <div className="relative size-16 flex-none overflow-hidden rounded-xl border-2 border-ink bg-muted">
          {course.coverImageUrl ? (
            <PlainImage src={course.coverImageUrl} alt="" fill className="object-cover" sizes="64px" />
          ) : (
            // CourseCard's grid-paper level tile (0165), not a gradient.
            <div className="grid-paper relative flex h-full items-center justify-center overflow-hidden bg-brand-subtle">
              <span className="relative font-display text-base font-extrabold tracking-tight text-brand-text">{course.level}</span>
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{course.level}</span>
            {latest && (
              <span className={MUTED_PILL_CLASS}>
                {latest.tier === "extended" ? m.tierExtended : m.tierBasic}
                {latest.runTitle && <> · {latest.runTitle}</>}
              </span>
            )}
          </div>
          <h3 className="text-sm font-semibold text-foreground sm:text-base">
            <Link href={`/courses/${course.slug}`} className="outline-none after:absolute after:inset-0 after:content-['']">
              {course.title}
            </Link>
          </h3>
          {/* Two numbers, never blended (docs/handoff.md). The average is over
              attempted lessons only, so it is absent until one is attempted. */}
          <dl className="mt-auto flex flex-wrap gap-x-5 gap-y-1 pt-1">
            <div className="flex flex-col-reverse">
              <dt className="text-xs text-muted-foreground">{m.attempted}</dt>
              <dd className="font-display text-base font-extrabold text-foreground">
                {progress.attempted} {m.of} {progress.total}
              </dd>
            </div>
            {progress.averagePercent !== null && (
              <div className="flex flex-col-reverse">
                <dt className="text-xs text-muted-foreground">{m.average}</dt>
                <dd className="font-display text-base font-extrabold text-foreground">{progress.averagePercent}%</dd>
              </div>
            )}
          </dl>
        </div>
      </div>
      {card.continueLesson && (
        <Link
          href={`/courses/${course.slug}/${card.continueLesson.slug}`}
          className={`${LINK_BUTTON_CLASS} relative z-10 max-w-full self-start`}
        >
          <span className="truncate">
            {m.continuePrefix}
            {card.continueLesson.title}
          </span>
          <ArrowRight className="size-3.5 flex-none" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function FeedbackCard({ lang, item }: { lang: SurfaceLang; item: FeedbackItem }) {
  const m = myCopy[lang];
  const link =
    item.kind !== "final"
      ? item.courseSlug && item.lessonSlug
        ? { href: `/courses/${item.courseSlug}/${item.lessonSlug}`, label: m.openLesson }
        : null
      : { href: `/runs/${item.runId}`, label: m.openBeforeAfter };
  const where = [item.courseTitle, item.kind !== "final" ? item.lessonTitle : null].filter(Boolean).join(" · ");

  return (
    <article
      className={`${PAPER_PANEL_CLASS} flex flex-col gap-3 p-4 sm:p-5`}
      data-feedback-kind={item.kind}
    >
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-semibold text-foreground sm:text-base">
          {item.kind === "voice" ? m.voiceFeedback : item.kind === "writing" ? m.writingFeedback : m.finalComment}
        </p>
        <p className="text-xs text-muted-foreground sm:text-sm">
          {where && <>{where} · </>}
          <LocalDateTime iso={item.publishedAt} locale={localeFor(lang)} />
        </p>
      </div>
      <div className="rounded-xl bg-brand-subtle px-4 py-3 text-sm text-foreground">
        <FeedbackContentView content={item.body} />
      </div>
      {link && (
        <Link href={link.href} className={`${LINK_BUTTON_CLASS} self-start`}>
          {link.label}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      )}
    </article>
  );
}
