"use client";

import Link from "next/link";
import { ArrowRight, Target } from "lucide-react";
import { voiceAnalysisCopy as copy } from "@/lib/alliengll/voiceAnalysisCopy";
import { voiceOfferCopy } from "@/lib/alliengll/voiceOfferCopy";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { AnalysisOffer } from "@/lib/voice/analysis/offer";
import type { LessonTargets } from "@/lib/voice/analysis/lessonTargets";
import { GOAL_REACHED_LABELS, statCards, type ViewAnalysis } from "@/lib/voice/analysis/view";
import { SUBMIT_BUTTON_CLASS } from "../../practice/practiceClasses";
import { MarkedTranscript } from "./MarkedTranscript";

/**
 * A finished analysis, drawn (VOICE-014, docs/decisions/0189). Everything it shows is text taken
 * from the stored result, rendered as React text children: nothing here sets HTML.
 *
 * Order, top to bottom: what worked, the count cards (with the first take's figure on a final),
 * the learner's words with the marks, the lesson's expressions, the one error to fix (and all of
 * them under a disclosure), how it sounds, then the goal (a first), or the goal verdict, the
 * then/now pairs and the next step (a final). A final also holds the first take's feedback,
 * collapsed. An interim analysis (VOICE-017, 0229) reads like a final plus "In this course": up to two
 * later lessons, each linked by its CURRENT title, and no offer or price. The counts are what was marked, not a score (0156 Decision 1): no colour judges them.
 *
 * A take the model judged off task (first-v3, docs/decisions/0262 Decision 1) gets one card instead:
 * the summary under "This recording doesn't answer the task", the words as heard, and the goal. No
 * counts, marks, errors or praise: there is nothing in it to credit or correct. Muted tokens, never
 * warning or destructive: it is a pointer back to the task, not a failure.
 */

const SECTION_HEADING = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const CARD = "rounded-xl bg-muted px-3 py-2.5";

type Props = {
  analysis: ViewAnalysis;
  transcript: string;
  /** The first take's feedback, for a final. */
  baseline: { analysis: ViewAnalysis; transcript: string } | null;
  /** The task's own list, to name what was not used. Absent on a `before` task (the list stays hidden). */
  listenFor?: readonly string[];
  /** An interim analysis: where each course link opens now, by lesson id. A lesson without one shows no link. */
  lessonTargets?: LessonTargets;
  /** The page's offer, decided in SQL by the status route; shown only beside course links (VOICE-018). */
  offer?: AnalysisOffer;
  /** The saved EN/RU choice, for the offer. */
  lang?: SurfaceLang;
  /** Drawn inside the Day 1 disclosure: no second baseline, no count deltas. */
  embedded?: boolean;
};

export function AnalysisResult({ analysis: a, transcript, baseline, listenFor, lessonTargets, offer, lang, embedded = false }: Props) {
  const cards = statCards(a, baseline?.analysis ?? null);
  const main = a.mainError !== null ? a.errors[a.mainError] : null;
  const usedExpressions = new Set(a.expressionsUsed.map((e) => e.expression));
  const unused = (listenFor ?? []).filter((x) => !usedExpressions.has(x));

  if (a.taskFit === "off_task") {
    return (
      <div className="flex flex-col gap-4" data-testid="analysis-off-task">
        <div className={CARD}>
          <p className="text-sm font-semibold text-foreground">{copy.offTaskHeading}</p>
          {a.summary && <p className="mt-1 break-words text-sm text-foreground">{a.summary}</p>}
        </div>
        <section className="flex flex-col gap-2">
          <h4 className={SECTION_HEADING}>{copy.whatWeHeard}</h4>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-foreground">{transcript}</p>
          {a.coverage.truncated && <p className="text-xs text-muted-foreground">{copy.truncated}</p>}
        </section>
        {a.goal && <GoalCard goal={a.goal} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {a.summary && (
        <section className="flex flex-col gap-1">
          <h4 className={SECTION_HEADING}>{copy.whatWorked}</h4>
          <p className="break-words text-sm text-foreground">{a.summary}</p>
        </section>
      )}

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cards.map((c) => (
          <li key={c.key} className={CARD}>
            <p className="text-xl font-semibold tabular-nums text-foreground">{c.value}</p>
            <p className="text-xs text-muted-foreground">{c.label}</p>
            {c.from !== null && !embedded && (
              <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                {copy.was} {c.from}
              </p>
            )}
          </li>
        ))}
      </ul>

      <section className="flex flex-col gap-2">
        <h4 className={SECTION_HEADING}>{copy.yourWords}</h4>
        <MarkedTranscript analysis={a} transcript={transcript} />
        {a.coverage.truncated && <p className="text-xs text-muted-foreground">{copy.truncated}</p>}
      </section>

      {(a.expressionsUsed.length > 0 || unused.length > 0) && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.expressionsHeading}</h4>
          <ul className="flex flex-col gap-1 text-sm">
            {a.expressionsUsed.map((e, i) => (
              <li key={i} className="break-words text-foreground">
                <span className="font-medium">{e.expression}</span>
                <span className="text-muted-foreground">
                  {" "}
                  — {e.exact ? copy.expressionExact : copy.expressionClose}: “{e.quote}”
                </span>
              </li>
            ))}
          </ul>
          {unused.length > 0 && (
            <p className="break-words text-sm text-muted-foreground">
              {copy.notUsedYet} {unused.join(", ")}
            </p>
          )}
        </section>
      )}

      {main && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.mainErrorHeading}</h4>
          <div className={CARD}>
            <p className="break-words text-sm text-foreground">
              {copy.youSaid}: “{main.quote}”
            </p>
            <p className="mt-1 break-words text-sm font-medium text-foreground">
              {copy.better}: “{main.correction}”
            </p>
            <p className="mt-1 break-words text-sm text-muted-foreground">{main.explanation}</p>
          </div>
        </section>
      )}

      {a.errors.length > 1 && (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer list-none py-2.5 font-medium text-brand-text outline-none focus-visible:ring-2 focus-visible:ring-brand">
            {copy.allErrors} ({a.errors.length})
          </summary>
          <ul className="flex flex-col gap-2">
            {a.errors.map((e, i) => (
              <li key={i} className={CARD}>
                <p className="break-words text-foreground">
                  “{e.quote}” <ArrowRight className="inline size-3.5" aria-label="to" /> “{e.correction}”
                </p>
                <p className="mt-1 break-words text-muted-foreground">{e.explanation}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      {a.howItSounds && (
        <section className="flex flex-col gap-1">
          <h4 className={SECTION_HEADING}>{copy.howItSounds}</h4>
          <p className="break-words text-sm text-foreground">{a.howItSounds}</p>
        </section>
      )}

      {a.goal && <GoalCard goal={a.goal} />}

      {a.goalReached && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.goalReachedHeading}</h4>
          <div className="rounded-xl bg-brand-subtle px-3 py-2.5 text-brand-text">
            <p className="text-sm font-semibold">{GOAL_REACHED_LABELS[a.goalReached.status]}</p>
            <p className="mt-1 break-words text-sm">{a.goalReached.note}</p>
          </div>
        </section>
      )}

      {a.thenNow.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.thenNowHeading}</h4>
          <ul className="flex flex-col gap-2">
            {a.thenNow.map((p, i) => (
              <li key={i} className={CARD}>
                <p className="break-words text-sm text-muted-foreground">
                  {copy.then}: “{p.then}”
                </p>
                <p className="mt-0.5 break-words text-sm font-medium text-foreground">
                  {copy.now}: “{p.now}”
                </p>
                <p className="mt-1 break-words text-sm text-muted-foreground">{p.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {a.nextStep && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.nextStepHeading}</h4>
          <div className="flex items-start gap-2 rounded-xl bg-brand-subtle px-3 py-2.5 text-brand-text">
            <Target className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="break-words text-sm font-medium">{a.nextStep}</p>
          </div>
        </section>
      )}

      {a.courseLinks.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.inThisCourse}</h4>
          <ul className="flex flex-col gap-2">
            {a.courseLinks.map((l, i) => {
              const target = lessonTargets?.[l.lessonId];
              const label = target ? `${copy.lessonWord} ${l.lesson} · ${target.title}` : `${copy.lessonWord} ${l.lesson}`;
              return (
                <li key={i} className={CARD}>
                  {target ? (
                    <Link
                      href={target.href}
                      className="break-words text-sm font-medium text-brand-text underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {label}
                    </Link>
                  ) : (
                    <p className="break-words text-sm font-medium text-foreground">{label}</p>
                  )}
                  <p className="mt-1 break-words text-sm text-muted-foreground">{l.note}</p>
                </li>
              );
            })}
          </ul>
          {offer && !embedded && (
            <div className="flex flex-col items-start gap-2 rounded-xl bg-brand-subtle px-3 py-2.5 text-brand-text" data-testid="course-offer">
              <p className="break-words text-sm font-medium">{voiceOfferCopy[lang ?? "en"].offerBody}</p>
              <a
                href={offer.howToJoinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={SUBMIT_BUTTON_CLASS}
              >
                {voiceOfferCopy[lang ?? "en"].offerCta}
              </a>
            </div>
          )}
        </section>
      )}

      {baseline && !embedded && (
        <details className="rounded-xl border border-border px-3">
          <summary className="min-h-11 cursor-pointer list-none py-2.5 text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand">
            {copy.day1}
          </summary>
          <div className="pb-3">
            <AnalysisResult analysis={baseline.analysis} transcript={baseline.transcript} baseline={null} embedded />
          </div>
        </details>
      )}
    </div>
  );
}

function GoalCard({ goal }: { goal: string }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h4 className={SECTION_HEADING}>{copy.goalHeading}</h4>
      <div className="flex items-start gap-2 rounded-xl bg-brand-subtle px-3 py-2.5 text-brand-text">
        <Target className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="break-words text-sm font-medium">{goal}</p>
      </div>
    </section>
  );
}
