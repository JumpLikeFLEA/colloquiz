import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen, Check, ClipboardList, ExternalLink, MessageSquare, Video } from "lucide-react";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { feedbackKey, type FeedbackItem } from "@/lib/learnerHome";
import { getLearnerHome, type LearnerHome } from "@/lib/learnerHomeData";
import { failSoft } from "@/lib/failSoft";
import type { MyTeacher } from "@/lib/teacherLinks";
import { getMyTeachers } from "@/lib/teacherLinksServer";
import { dueState, formatDueDate, homeworkHref, type MyHomework } from "@/lib/homework/homework";
import { getMyHomework } from "@/lib/homework/homeworkServer";
import { getCalendarFeedStatus, getCalendarPageData, type CalendarFeedStatus, type CalendarPageData } from "@/lib/calendar/calendarServer";
import { unreadTotal, type Thread } from "@/lib/messages/messages";
import { getThreads } from "@/lib/messages/messagesServer";
import { upNext, type UpNextItem } from "@/lib/upNext";
import { greetingKind } from "@/lib/myLearning/greeting";
import { mainCourseId, myCourses, pickMain } from "@/lib/myLearning/home";
import { getKeepTalkingAccess } from "@/lib/keepTalking/server";
import { getGreetingName, getNotebookPreview, type NotebookPreview } from "@/lib/myLearning/server";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { FeedbackContentView } from "@/app/components/lesson-player/blocks/FeedbackContentView";
import { CalendarView } from "@/app/components/calendar/CalendarView";
import { CalendarFeedPanel } from "@/app/components/calendar/CalendarFeedPanel";
import { TimeZoneSync } from "@/app/components/calendar/TimeZoneSync";
import { TelegramRemindersPanel } from "@/app/components/telegram/TelegramRemindersPanel";
import { telegramPanelCopy } from "@/app/components/telegram/telegramCopy";
import { getMyTelegramLinked } from "@/lib/telegram/status";
import { LocalDateTime } from "../LocalDateTime";
import { SectionHeading } from "../SectionHeading";
import { HERO_ENTER_CLASS, PAPER_CARD_CLASS, PAPER_PANEL_CLASS } from "../surfaceClasses";
import { getQuizWordTotal } from "@/lib/quizData";
import { KeepTalking } from "./KeepTalking";
import { MainBlock } from "./MainBlock";
import { MyCourses } from "./MyCourses";
import { MyHeader } from "./MyHeader";
import { myCopy } from "./myCopy";
import { NotebookBlock } from "./NotebookBlock";
import { QuizBlock } from "./QuizBlock";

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
/** docs/decisions/0362: the content column, at most 1040px. */
const MY_COLUMN_CLASS = "mx-auto w-full max-w-[1040px] px-4 sm:px-6";

/**
 * PROG-002 (docs/decisions/0120), redesigned by docs/decisions/0362 — the learner home. Every row
 * comes from lib/learnerHomeData.ts's reads under the learner's own session; this page decides no
 * access. In order:
 *   1. MyHeader (0361): the logo, All courses, the EN/RU switch, the pill and the Settings gear;
 *   2. the greeting, with the learner's first name when one is known;
 *   3. the main block (New, Continue, Start or Choose: lib/myLearning/home.ts's pickMain);
 *   4. Keep Talking, open, when the learner has a purchased course (its link to the game, 0366);
 *   5. Notebook and Quiz, side by side from ~860px;
 *   6. Keep Talking, locked, when the learner has none;
 *   7. My courses: every other listed course;
 *   8. the sections that were here before, in their order: Up next (without its Continue row, the
 *      main block's job now), Next call, Homework, Calendar, Messages, Teachers, Reminders, Feedback.
 * Course progress stays two numbers, never blended (docs/handoff.md): the lesson count and segments
 * here, the average score on the course page.
 *
 * Signed out: proxy.ts sends `/my` to /login?next=/my (its own guard, the
 * /studio precedent; 0049's revisit clause). The redirect below is the same
 * rule for a session that lapses between the proxy and the page.
 *
 * A Server Component. Its client JS is the header's LanguageToggle, the Notebook block's two tabs
 * and LocalDateTime.
 */
export default async function MyPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const { month: rawMonth } = await searchParams;
  // Every read below starts together (SHELL-037); only the learner home and the
  // teachers are strict. The rest are courtesies, left out of the page on a
  // failure (threads 079, homework 080, calendar 085, feed 086, a transient
  // error): /my renders without that section. /studio/calendar and
  // /my/messages read strictly.
  const month = typeof rawMonth === "string" ? rawMonth : undefined;
  const [home, teachers, keepTalking, threads, homework, calendar, feed, telegramLinked, quizWords, name, preview] = await Promise.all([
    getLearnerHome(new Date()),
    getMyTeachers(),
    // docs/decisions/0366: Keep Talking's access, strict, the game page's own read: a live grant or
    // run enrolment on any course. The main block keeps reading the listed courses (isPurchased).
    getKeepTalkingAccess(),
    failSoft("/my: message_threads failed", () => getThreads("student"), [] as Thread[]),
    failSoft("/my: my_homework failed", () => getMyHomework(), [] as MyHomework[]),
    failSoft("/my: my_calendar failed", () => getCalendarPageData("learner", month), null as CalendarPageData | null),
    failSoft("/my: calendar_feed_status failed", () => getCalendarFeedStatus(), null as CalendarFeedStatus | null),
    getMyTelegramLinked(),
    // VOC-007 (0341): the Quiz block's one call. A courtesy: a failure leaves the block out.
    failSoft("/my: my_vocabulary failed", () => getQuizWordTotal(), null as number | null),
    // 0362: the greeting's name and the Notebook block's preview, both courtesies.
    failSoft("/my: profiles name failed", () => getGreetingName(), null as string | null),
    failSoft("/my: notebook preview failed", () => getNotebookPreview(), null as NotebookPreview | null),
  ]);
  if (!home || !keepTalking) redirect(`/login?${new URLSearchParams({ next: "/my" }).toString()}`);

  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const m = myCopy[lang];
  const hasEnrolment = home.courses.some((c) => c.enrolments.length > 0);
  const hasTeacherTie = teachers.length > 0 || threads.length > 0 || homework.length > 0;
  const main = pickMain(home.courses);
  const others = myCourses(home.courses, mainCourseId(main));
  const purchased = keepTalking.open;
  // PROG-009 (docs/decisions/0211): ranked from the reads above, no read of its own. No courses:
  // continuing a lesson is the main block's job since 0362.
  const upNextItems = upNext({ threads, homework, courses: [], call: home.nextCall, now: new Date() });
  // 0211 Decision 7: the same call is not drawn twice, one under the other.
  const callInUpNext = upNextItems.some((i) => i.kind === "call");

  return (
    // The Alina Cher grid paper (PROG-007, docs/decisions/0191).
    <main className="grid-paper flex-1">
      <div className={`${MY_COLUMN_CLASS} flex flex-col gap-8 pb-12 pt-5 sm:pb-16 lg:pt-6`}>
        <MyHeader lang={lang} current="my" />
        <h1 className={`${HERO_ENTER_CLASS} mt-2 text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl`}>
          {m.greeting(greetingKind(home.courses.length), name)}
        </h1>

        <MainBlock lang={lang} main={main} />

        {purchased && <KeepTalking lang={lang} open />}

        <div className={`grid gap-8 ${quizWords !== null ? "min-[860px]:grid-cols-2" : ""}`}>
          <NotebookBlock lang={lang} preview={preview} />
          {quizWords !== null && <QuizBlock lang={lang} words={quizWords} cloud={main.kind === "new"} />}
        </div>

        {!purchased && <KeepTalking lang={lang} open={false} />}

        {others.length > 0 && <MyCourses lang={lang} cards={others} />}

        <div className="mt-4 flex flex-col gap-12 sm:gap-16">
          {upNextItems.length > 0 && <UpNext lang={lang} items={upNextItems} />}

          {home.nextCall && !callInUpNext && <NextCall lang={lang} call={home.nextCall} />}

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
      </div>
    </main>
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
