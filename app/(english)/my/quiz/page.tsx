import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { QUIZ_MODES, modeState, type QuizMode } from "@/lib/quiz/modes";
import { QUIZ_PATH, quizHref, quizModeHref } from "@/lib/quiz/href";
import { getQuizHub } from "@/lib/quizData";
import { getSignedInAccount } from "@/lib/signedInAccount";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../AccountPill";
import { BandTopBar } from "../../BandTopBar";
import { HERO_ENTER_CLASS, OFFSET_CTA_CLASS, PAPER_EMPTY_BOX_CLASS, PAPER_PANEL_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../../surfaceClasses";
import { quizCopy } from "./quizCopy";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: quizCopy[lang].metaTitle, robots: { index: false } };
}

const CHIP_CLASS =
  "inline-flex min-h-11 max-w-full items-center rounded-full border-2 border-ink px-4 py-1.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper";
const CHIP_ON_CLASS = "bg-highlight text-highlight-foreground";
const CHIP_OFF_CLASS = "bg-card text-foreground hover:bg-muted";
const MODE_MARK: Record<QuizMode, string> = { study: "S", test: "T", match: "M", doors: "D" };

/**
 * VOC-007 (docs/decisions/0341) — the Quiz hub. Course chips pick which of the learner's words the
 * modes use (`?course=`, allow-listed against the chips, so it costs no client JS); four cards start
 * Study, Test, Match and Dino Doors. The only source is the learner's own Vocabulary (0331 ruling 8).
 * Each mode states its minimum, counted on distinct translations, and is off below it with the reason.
 *
 * Signed out: proxy.ts sends `/my/*` to /login?next=...; the redirect below is the same rule for a
 * session that lapses between the proxy and the page. With no playable words there is no Quiz, only
 * the invitation `/my` shows, so a visit here goes back to /my.
 */
export default async function QuizPage({ searchParams }: { searchParams: Promise<{ course?: string | string[] }> }) {
  const { course } = await searchParams;
  const [hub, signedIn, cookieStore] = await Promise.all([getQuizHub(course), getSignedInAccount(), cookies()]);
  if (!hub || !signedIn) redirect(`/login?${new URLSearchParams({ next: QUIZ_PATH }).toString()}`);
  if (hub.total === 0) redirect("/my");

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const m = quizCopy[lang];
  const chosen = hub.chips.find((c) => c.courseId === hub.courseId) ?? null;
  const chips = [{ courseId: null, title: m.allCourses as string | null, on: hub.courseId === null }, ...hub.chips.map((c) => ({ courseId: c.courseId as string | null, title: c.title, on: c.courseId === hub.courseId }))];
  const lead = chosen ? m.hubLeadCourse(chosen.count, chosen.title ?? m.untitledCourse) : m.hubLead(hub.total);

  return (
    <main className="grid-paper flex-1">
      <section>
        <div className={`${LESSON_HEADER_COLUMN_CLASS} relative flex flex-col gap-8 pb-6 pt-5 lg:pt-6`}>
          <BandTopBar back={{ href: "/my", label: m.backToMy }} account={<AccountPill account={signedIn} lang={lang} />} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.backToMy}</span>
            <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">{m.title}</h1>
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg">{lead}</p>
          </div>
        </div>
      </section>

      <div className={`${LESSON_HEADER_COLUMN_CLASS} flex w-full flex-col gap-6 pb-12 pt-4 sm:pb-16`}>
        {hub.chips.length > 0 && (
          <nav aria-label={m.coursesLabel} className="flex flex-wrap gap-2" data-quiz="chips">
            {chips.map((c) => (
              <Link
                key={c.courseId ?? "all"}
                href={quizHref(c.courseId)}
                scroll={false}
                prefetch={false}
                aria-current={c.on ? "true" : undefined}
                className={`${CHIP_CLASS} ${c.on ? CHIP_ON_CLASS : CHIP_OFF_CLASS}`}
              >
                <span className="min-w-0 break-words">{c.title ?? m.untitledCourse}</span>
              </Link>
            ))}
          </nav>
        )}

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-quiz="modes">
          {QUIZ_MODES.map((mode) => {
            const state = modeState(mode, hub.count);
            const s = m.modes[mode];
            const meta =
              state.enabled || state.reason === "not_built"
                ? mode === "study"
                  ? m.studyMeta(hub.count)
                  : mode === "test"
                    ? m.testMeta
                    : mode === "match"
                      ? m.matchMeta
                      : m.doorsMeta
                : m.needsWords(state.need, state.missing);
            return (
              <li
                key={mode}
                data-mode={mode}
                data-enabled={state.enabled}
                className={`flex flex-col gap-2 p-4 ${state.enabled ? PAPER_PANEL_CLASS : `${PAPER_EMPTY_BOX_CLASS}`}`}
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={`flex size-10 flex-none items-center justify-center rounded-xl font-display text-base font-bold ${state.enabled ? "bg-brand-subtle text-brand-text" : "bg-muted text-muted-foreground"}`}
                  >
                    {MODE_MARK[mode]}
                  </span>
                  <h2 className="min-w-0 break-words text-lg font-bold text-foreground">{s.title}</h2>
                </div>
                <p className="break-words text-sm text-foreground">{s.body}</p>
                {/* The meta line and Start are an enabled card's foot: `mt-auto` pins them to the card's
                    bottom, so a row's Start buttons share one edge (the catalogue card's foot does the
                    same, CourseCard.tsx). A dashed card keeps its reason under the description. */}
                <p className={`break-words text-sm font-semibold ${state.enabled ? "mt-auto text-muted-foreground" : "text-foreground"}`}>
                  {state.enabled || state.reason !== "not_built" ? meta : `${meta} · ${m.comingSoon}`}
                </p>
                {state.enabled && (
                  <Link href={quizModeHref(mode, hub.courseId)} prefetch={false} className={`${OFFSET_CTA_CLASS} mt-1 self-start`}>
                    {m.start}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
