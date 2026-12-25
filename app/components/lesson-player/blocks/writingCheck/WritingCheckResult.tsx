"use client";

import { ArrowRight, Check, Pencil, Target } from "lucide-react";
import { checkResultCopy, type CheckResultCopy } from "@/lib/alliengll/writingCopy";
import { useLessonLang } from "../../LessonCopyContext";
import { changedWords } from "@/lib/voice/analysis/changedWords";
import { markRuns } from "@/lib/writing/analysis/marks";
import type { StoredWritingCheck } from "@/lib/writing/analysis/schema";
import type { HeadlineParts } from "@/lib/writing/analysis/view";

/**
 * A finished AI check on a writing task (WRITE-010, docs/decisions/0313 Decision 8), in the voice
 * feedback's look (AnalysisResult, VOICE-023 / 0302) so the two read as one feature: a headline
 * over the summary, "One thing to fix" (the rest behind a disclosure), the learner's text with the
 * errors and strengths marked, what worked, the text corrected at their level (what replaces the
 * model answer, Decision 4), the upgrades (check-v2, B1 and B2 only: options, drawn in violet and
 * never struck through or marked in the text, so they never read as errors), the lesson phrases
 * used, and the goal. At A2 the headings are Russian, as the model's text is (Decision 17).
 *
 * Feedback, never a grade (Decision 5): no score, no count tiles, nothing coloured by how good it
 * is. Every string is a React text child; nothing here sets HTML. An off-task text gets one muted
 * card instead, as an off-task voice take does (0262 Decision 1): no marks, strengths or fixes.
 *
 * The headline (WRITE-012, check-v3) is chosen from the stored fields and the check id, worded and
 * split on the server (lib/writing/analysis/headlineText.ts); this view only draws the parts it is
 * handed, so the thirty lines never ship to the browser. On-task and partly: the first sentence
 * large and bold, the rest smaller on the next line, one h4. Off task: one muted line.
 */

const SECTION_HEADING = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const CARD = "rounded-xl bg-muted px-3 py-2.5";
const DISCLOSURE_SUMMARY =
  "min-h-11 cursor-pointer list-none py-2.5 font-medium text-brand-text outline-none focus-visible:ring-2 focus-visible:ring-brand";
const MARK_CLASS = {
  error: "rounded bg-warning-subtle px-0.5 py-0.5 text-warning underline decoration-wavy decoration-1 underline-offset-4",
  strength: "rounded bg-success-subtle px-0.5 py-0.5 text-success underline decoration-solid decoration-2 underline-offset-4",
} as const;

export function WritingCheckResult({ body, result: r, headline: h }: { body: string; result: StoredWritingCheck; headline: HeadlineParts | null }) {
  const lang = useLessonLang();
  const copy = checkResultCopy(r.level, lang);
  if (r.taskFit === "off_task") {
    return (
      <div className="flex flex-col gap-4" data-testid="writing-check-off-task">
        <div className={CARD}>
          {h && (
            <p className="text-sm font-semibold text-foreground">
              {h.lead} {h.rest}
            </p>
          )}
          {r.summary && <p className="mt-1 break-words text-sm text-foreground">{r.summary}</p>}
        </div>
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.yourText}</h4>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-foreground">{body}</p>
        </section>
        {r.goal && <Goal text={r.goal} heading={copy.goalHeading} />}
      </div>
    );
  }

  const runs = markRuns(body, r);
  const marked = new Set(runs.map((x) => x.mark).filter((m) => m !== null));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3" data-testid="writing-check-headline">
        <span
          className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
            r.taskFit === "partly" ? "bg-brand-subtle text-brand-text" : "bg-success-subtle text-success"
          }`}
        >
          {r.taskFit === "partly" ? <ArrowRight className="size-5" aria-hidden="true" /> : <Pencil className="size-5" aria-hidden="true" />}
        </span>
        <div className="min-w-0">
          {h && (
            <h4 className="break-words leading-snug text-foreground">
              <span className="block text-lg font-bold">{h.lead}</span>{" "}
              <span className="block text-base font-medium">{h.rest}</span>
            </h4>
          )}
          {r.summary && <p className="mt-1 break-words text-sm text-muted-foreground">{r.summary}</p>}
        </div>
      </div>

      <Fix result={r} copy={copy} />

      <section className="flex flex-col gap-1.5">
        <h4 className={SECTION_HEADING}>{copy.yourText}</h4>
        <div className="flex flex-col gap-2 rounded-2xl border border-border p-3">
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-foreground">
            {runs.map((run, i) =>
              run.mark ? (
                <mark key={i} className={MARK_CLASS[run.mark]}>
                  {run.text}
                </mark>
              ) : (
                <span key={i}>{run.text}</span>
              ),
            )}
          </p>
          {marked.size > 0 && (
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label={copy.legend}>
              {(["error", "strength"] as const)
                .filter((k) => marked.has(k))
                .map((k) => (
                  <li key={k} className="inline-flex items-center gap-1.5">
                    <span className={MARK_CLASS[k]} aria-hidden="true">
                      abc
                    </span>
                    {k === "error" ? copy.keyError : copy.keyStrength}
                  </li>
                ))}
            </ul>
          )}
        </div>
      </section>

      {r.strengths.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.strengthsHeading}</h4>
          <ul className="flex flex-col gap-2">
            {r.strengths.map((s, i) => (
              <li key={i} className="rounded-xl bg-success-subtle px-3 py-2.5 text-sm">
                <p className="break-words font-medium text-success">“{s.quote}”</p>
                <p className="mt-1 break-words text-foreground">{s.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.improved && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.improvedHeading}</h4>
          <p className="whitespace-pre-wrap break-words rounded-2xl bg-muted p-3 text-sm leading-7 text-foreground">{r.improved}</p>
        </section>
      )}

      {r.upgrades.length > 0 && (
        <section className="flex flex-col gap-1.5" data-testid="writing-check-upgrades">
          <h4 className={SECTION_HEADING}>{copy.upgradesHeading}</h4>
          <ul className="flex flex-col gap-2">
            {r.upgrades.map((u, i) => (
              <li key={i} className="rounded-xl bg-brand-subtle px-3 py-2.5 text-sm">
                <p className="break-words text-foreground">
                  “{u.quote}” <ArrowRight className="inline size-3.5" aria-label={copy.to} />{" "}
                  <span className="font-semibold text-brand-text">“{u.better}”</span>
                </p>
                <p className="mt-1 break-words text-foreground">{u.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.expressions.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h4 className={SECTION_HEADING}>{copy.phrasesHeading}</h4>
          <ul className="flex flex-wrap gap-2">
            {[...new Set(r.expressions.map((e) => e.expression))].map((e) => (
              <li key={e} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-success-subtle px-3 py-1 text-sm text-success">
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{e}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.goal && <Goal text={r.goal} heading={copy.goalHeading} />}
    </div>
  );
}

/** "One thing to fix", with the other errors behind a disclosure; with no main error, all of them. */
function Fix({ result: r, copy }: { result: StoredWritingCheck; copy: CheckResultCopy }) {
  const main = r.mainError !== null ? (r.errors[r.mainError] ?? null) : null;
  const others = main ? r.errors.filter((_, i) => i !== r.mainError) : r.errors;
  if (!main && others.length === 0) return null;

  const rest = others.length > 0 && (
    <details className="text-sm">
      <summary className={DISCLOSURE_SUMMARY}>{main ? copy.seeMore(others.length) : copy.allErrors(others.length)}</summary>
      <ul className="flex flex-col gap-2">
        {others.map((e, i) => (
          <li key={i} className="rounded-xl bg-card px-3 py-2.5">
            <p className="break-words text-foreground">
              “{e.quote}” <ArrowRight className="inline size-3.5" aria-label={copy.to} /> “{e.correction}”
            </p>
            {e.explanation && <p className="mt-1 break-words text-muted-foreground">{e.explanation}</p>}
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
        {copy.youWrote}: <del>“{main.quote}”</del>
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
      {main.explanation && <p className="break-words text-sm text-foreground">{main.explanation}</p>}
      {rest}
    </section>
  );
}

function Goal({ text, heading }: { text: string; heading: string }) {
  return (
    <section className="flex flex-col gap-1.5 rounded-2xl bg-brand-subtle p-3">
      <h4 className="text-xs font-semibold text-brand-text">{heading}</h4>
      <div className="flex items-start gap-2">
        <Target className="mt-1 size-4 shrink-0 text-brand-text" aria-hidden="true" />
        <p className="min-w-0 break-words text-base font-semibold text-foreground">{text}</p>
      </div>
    </section>
  );
}
