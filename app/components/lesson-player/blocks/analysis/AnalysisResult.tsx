"use client";

import Link from "next/link";
import { ArrowRight, Check, CircleDashed, Pencil, Target, Trophy } from "lucide-react";
import { voiceAnalysisCopy } from "@/lib/alliengll/voiceAnalysisCopy";
import { fillTemplate } from "@/lib/alliengll/fillTemplate";
import { LessonCopyProvider, useLessonCopy } from "../../LessonCopyContext";
import type { LessonCopy } from "../../lessonCopy";
import { voiceOfferCopy } from "@/lib/alliengll/voiceOfferCopy";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { AnalysisOffer } from "@/lib/voice/analysis/offer";
import type { LessonTargets } from "@/lib/voice/analysis/lessonTargets";
import { changedWords } from "@/lib/voice/analysis/changedWords";
import { headlineKey } from "@/lib/voice/analysis/headline";
import { GOAL_REACHED_LABELS, statCards, type StatCard, type ViewAnalysis } from "@/lib/voice/analysis/view";
import { SUBMIT_BUTTON_CLASS } from "../../practice/practiceClasses";
import { MarkedTranscript } from "./MarkedTranscript";

/**
 * A finished analysis, drawn (VOICE-014, docs/decisions/0189). Everything it shows is text taken
 * from the stored result, rendered as React text children: nothing here sets HTML.
 *
 * Order, top to bottom (VOICE-023, docs/decisions/0302): a headline over what worked, the count
 * tiles (with the first take's figure on a compared take), then
 * - a first take: the one error to fix (the rest under a disclosure), the learner's words with the
 *   marks, the lesson's phrases;
 * - a compared take: the goal from the first recording, the then/now pairs, the error, the
 *   phrases, the words;
 * then how it sounds, the goal (a first) or the next step. A compared take also holds the first
 * take's feedback, collapsed. An interim analysis (VOICE-017, 0229) adds "In this course": up to
 * two later lessons, each linked by its CURRENT title. The counts are what was marked, not a score
 * (0156 Decision 1): a tile's colour names what it counts and never changes with the number.
 *
 * A take the model judged off task (first-v3, docs/decisions/0262 Decision 1) gets one card instead:
 * the summary under "This recording doesn't answer the task", the words as heard, and the goal. No
 * counts, marks, errors or praise: there is nothing in it to credit or correct. Muted tokens, never
 * warning or destructive: it is a pointer back to the task, not a failure.
 */

const SECTION_HEADING = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const CARD = "rounded-xl bg-muted px-3 py-2.5";
/** The violet card the goal and the next step sit in. */
const GOAL_CARD = "flex flex-col gap-1.5 rounded-2xl bg-brand-subtle p-3";
const DISCLOSURE_SUMMARY =
  "min-h-11 cursor-pointer list-none py-2.5 font-medium text-brand-text outline-none focus-visible:ring-2 focus-visible:ring-brand";

const TILE_CLASS: Record<StatCard["key"], string> = {
  highlights: "bg-success-subtle text-success",
  errors: "bg-warning-subtle text-warning",
  hesitations: "bg-muted text-foreground",
  expressions: "bg-brand-subtle text-brand-text",
};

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
  /** The view's labels from a page that has no lesson string context (/runs, docs/decisions/0364):
   * plain JSON from the server. A lesson page passes none; its LessonCopyProvider has them. */
  copy?: LessonCopy["voiceAnalysis"];
};

export function AnalysisResult({ copy, ...props }: Props) {
  if (!copy) return <AnalysisResultBody {...props} />;
  return (
    <LessonCopyProvider lang={props.lang ?? "en"} copy={{ voiceAnalysis: copy }}>
      <AnalysisResultBody {...props} />
    </LessonCopyProvider>
  );
}

function AnalysisResultBody({ analysis: a, transcript, baseline, listenFor, lessonTargets, offer, lang, embedded = false }: Omit<Props, "copy">) {
  const copy = useLessonCopy("voiceAnalysis", voiceAnalysisCopy);
  const cards = statCards(a, baseline?.analysis ?? null);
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
        {a.goal && <GoalCard heading={copy.goalHeading} text={a.goal} />}
      </div>
    );
  }

  const compared = a.kind !== "first";
  const words = (
    <section className="flex flex-col gap-1.5">
      <h4 className={SECTION_HEADING}>{copy.yourWords}</h4>
      <div className="flex flex-col gap-2 rounded-2xl border border-border p-3">
        <MarkedTranscript analysis={a} transcript={transcript} />
        {a.coverage.truncated && <p className="text-xs text-muted-foreground">{copy.truncated}</p>}
      </div>
    </section>
  );
  const phrases = <Phrases analysis={a} unused={unused} />;
  const fix = <Fix analysis={a} />;

  return (
    <div className="flex flex-col gap-4">
      {embedded ? (
        a.summary && <p className="break-words text-sm text-foreground">{a.summary}</p>
      ) : (
        <Headline analysis={a} />
      )}

      <ul className={`grid gap-2 ${cards.length > 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
        {cards.map((c) => (
          <li key={c.key} className={`min-w-0 rounded-2xl px-2.5 py-2.5 ${TILE_CLASS[c.key]}`}>
            <p className="text-2xl font-bold tabular-nums">
              {c.bar ? (
                <>
                  {c.bar.used}
                  <span className="text-sm">/{c.bar.listed}</span>
                </>
              ) : (
                c.value
              )}
            </p>
            <p className="break-words text-xs font-medium">{c.label}</p>
            {c.bar && (
              <div className="mt-1.5 flex gap-0.5" aria-hidden="true">
                {Array.from({ length: c.bar.listed }, (_, i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${i < c.bar!.used ? "bg-brand" : "bg-brand/20"}`} />
                ))}
              </div>
            )}
            {c.from !== null && !embedded && (
              <p className="mt-0.5 text-xs tabular-nums">
                {copy.was} {c.from}
              </p>
            )}
          </li>
        ))}
      </ul>

      {a.goalReached && (
        <section className="flex flex-col gap-1.5 rounded-2xl border border-warning-border bg-warning-subtle p-3">
          <h4 className="text-xs font-semibold text-warning">{copy.goalReachedHeading}</h4>
          <p className="w-fit rounded-full bg-card px-2.5 py-0.5 text-xs font-semibold text-foreground">
            {GOAL_REACHED_LABELS[a.goalReached.status]}
          </p>
          <p className="break-words text-sm text-foreground">{a.goalReached.note}</p>
        </section>
      )}

      {a.thenNow.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.thenNowHeading}</h4>
          <ul className="flex flex-col gap-2">
            {a.thenNow.map((p, i) => (
              <li key={i} className="rounded-2xl bg-muted p-3">
                <p className="break-words text-sm text-muted-foreground">
                  {copy.then}: <del>“{p.then}”</del>
                </p>
                <p className="mt-1 break-words text-sm font-semibold text-foreground">
                  {copy.now}: “{p.now}”
                </p>
                <p className="mt-1 break-words text-sm text-muted-foreground">{p.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {fix}
      {compared ? phrases : words}
      {compared ? words : phrases}

      {a.howItSounds && (
        <section className="flex flex-col gap-1">
          <h4 className={SECTION_HEADING}>{copy.howItSounds}</h4>
          <p className="break-words text-sm text-foreground">{a.howItSounds}</p>
        </section>
      )}

      {a.goal && <GoalCard heading={copy.goalHeading} text={a.goal} />}
      {a.nextStep && <GoalCard heading={copy.nextStepHeading} text={a.nextStep} />}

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

/** The stored summary under a fixed line chosen from stored fields; a final's is a filled panel. */
function Headline({ analysis: a }: { analysis: ViewAnalysis }) {
  const copy = useLessonCopy("voiceAnalysis", voiceAnalysisCopy);
  const key = headlineKey(a);
  const title = copy.headlines[key];

  if (a.kind === "final") {
    return (
      <div className="flex flex-col gap-1.5 rounded-2xl bg-brand p-4 text-white" data-testid="analysis-headline">
        <Trophy className="size-5" aria-hidden="true" />
        <h4 className="text-xl font-bold">{title}</h4>
        {a.summary && <p className="break-words text-sm">{a.summary}</p>}
      </div>
    );
  }

  const Icon = key === "finishTask" ? ArrowRight : a.kind === "interim" ? Trophy : Pencil;
  const tone = key === "bigStep" ? "bg-success-subtle text-success" : "bg-brand-subtle text-brand-text";
  return (
    <div className="flex items-start gap-3" data-testid="analysis-headline">
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${tone}`}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h4 className="break-words text-lg font-bold leading-snug text-foreground">{title}</h4>
        {a.summary && <p className="mt-1 break-words text-sm text-muted-foreground">{a.summary}</p>}
      </div>
    </div>
  );
}

/** "One thing to fix", with the other errors behind a disclosure. With no main error, all of them. */
function Fix({ analysis: a }: { analysis: ViewAnalysis }) {
  const copy = useLessonCopy("voiceAnalysis", voiceAnalysisCopy);
  const main = a.mainError !== null ? (a.errors[a.mainError] ?? null) : null;
  const others = main ? a.errors.filter((_, i) => i !== a.mainError) : a.errors;
  if (!main && others.length === 0) return null;

  const rest = others.length > 0 && (
    <details className="text-sm">
      <summary className={DISCLOSURE_SUMMARY}>
        {fillTemplate(main ? copy.seeMore : copy.allErrors, { n: others.length })}
      </summary>
      <ul className="flex flex-col gap-2">
        {others.map((e, i) => (
          <li key={i} className="rounded-xl bg-card px-3 py-2.5">
            <p className="break-words text-foreground">
              “{e.quote}” <ArrowRight className="inline size-3.5" aria-label="to" /> “{e.correction}”
            </p>
            <p className="mt-1 break-words text-muted-foreground">{e.explanation}</p>
          </li>
        ))}
      </ul>
    </details>
  );
  if (!main) return rest;

  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-warning-border bg-warning-subtle p-3">
      <h4 className="text-xs font-semibold text-warning">{copy.mainErrorHeading}</h4>
      <p className="break-words text-sm text-muted-foreground">
        {copy.youSaid}: <del>“{main.quote}”</del>
      </p>
      <p className="break-words text-base font-semibold leading-7 text-foreground">
        <span className="sr-only">{copy.better}: </span>
        {changedWords(main.quote, main.correction).map((run, i) =>
          run.changed ? (
            <span key={i} className="rounded bg-card px-1 py-0.5 text-brand-text">
              {run.text}
            </span>
          ) : (
            <span key={i}>{run.text}</span>
          ),
        )}
      </p>
      <p className="break-words text-sm text-foreground">{main.explanation}</p>
      {rest}
    </section>
  );
}

const CHIP = "inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-sm";

/** The lesson's phrases as chips: used, almost (with what was said), and not used yet (dashed). */
function Phrases({ analysis: a, unused }: { analysis: ViewAnalysis; unused: readonly string[] }) {
  const copy = useLessonCopy("voiceAnalysis", voiceAnalysisCopy);
  // One chip per phrase; an exact use outranks a close one.
  const used = new Map<string, ViewAnalysis["expressionsUsed"][number]>();
  for (const e of a.expressionsUsed) if (!used.get(e.expression)?.exact) used.set(e.expression, e);
  if (used.size === 0 && unused.length === 0) return null;
  const close = [...used.values()].filter((e) => !e.exact);

  return (
    <section className="flex flex-col gap-1.5">
      <h4 className={SECTION_HEADING}>{copy.expressionsHeading}</h4>
      <ul className="flex flex-wrap gap-2">
        {[...used.values()].map((e) => (
          <li
            key={e.expression}
            className={`${CHIP} ${e.exact ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning"}`}
          >
            {e.exact ? (
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <CircleDashed className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 break-words">
              {e.expression}
              <span className={e.exact ? "sr-only" : undefined}>
                {" "}
                · {e.exact ? copy.expressionExact : copy.expressionClose}
              </span>
            </span>
          </li>
        ))}
        {unused.map((x) => (
          <li key={x} className={`${CHIP} border border-dashed border-brand text-brand-text`}>
            <span className="min-w-0 break-words">
              {x}
              <span className="sr-only"> · {copy.notUsedYet}</span>
            </span>
          </li>
        ))}
      </ul>
      {close.map((e) => (
        <p key={e.expression} className="break-words text-sm text-muted-foreground">
          {e.expression}: {copy.youSaid.toLowerCase()} “{e.quote}”
        </p>
      ))}
      {unused.length > 0 && <p className="text-sm text-muted-foreground">{copy.tryDashed}</p>}
    </section>
  );
}

function GoalCard({ heading, text }: { heading: string; text: string }) {
  return (
    <section className={GOAL_CARD}>
      <h4 className="text-xs font-semibold text-brand-text">{heading}</h4>
      <div className="flex items-start gap-2">
        <Target className="mt-1 size-4 shrink-0 text-brand-text" aria-hidden="true" />
        <p className="min-w-0 break-words text-base font-semibold text-foreground">{text}</p>
      </div>
    </section>
  );
}
