"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { checkResultCopy, writingCopy } from "@/lib/alliengll/writingCopy";
import { fillTemplate } from "@/lib/alliengll/fillTemplate";
import { useLessonCopy, useLessonLang } from "../../LessonCopyContext";
import { writingAnchorId } from "@/lib/writing/cardAnchor";
import { normaliseWritingBody } from "@/lib/writing/answer";
import { checkSignInHref, readCheckPost } from "@/lib/writing/analysis/cardRequest";
import type { WritingCheckView } from "@/lib/writing/analysis/view";
import { SUBMIT_BUTTON_CLASS } from "../../practice/practiceClasses";
import { WritingCheckResult } from "./WritingCheckResult";
import { fetchCheckStatus, useCheckStatus, type CheckFetcher } from "./useCheckStatus";

/**
 * The AI check on a writing task, at the foot of the writing card (WRITE-010, docs/decisions/0313).
 * WritingCard draws it only while the lesson page handed it a check context, which it does only
 * while WRITING_ANALYSIS_MODE is on.
 *
 * Imported statically by WritingCard, so it rides in the writing card's own lazy chunk. Loaded
 * with next/dynamic as a chunk of its own, it split a first-load chunk of every lesson page in
 * two, writing task or not: true-or-false 274,683 -> 276,911 B, back to 274,963 B with the static
 * import (local stack, 2026-12-12, docs/ui-decisions.md WRITE-010 entry). Do not make it dynamic
 * again without measuring a lesson route.
 *
 * - A visitor (and the author's preview) gets a sign-in line that returns to this card (Decision 1).
 * - A signed-in learner gets "Check with AI", disabled while the text is empty. It is its own
 *   button, beside Send on a ticked task, and stays under the teacher's feedback (Decision 3).
 * - One check per task (Decision 2): once one exists the button is gone and the card shows it,
 *   also after a reload (the page reads the stored check). A failed check offers Try again.
 * - The daily cap names when the learner can check again; the server decides it.
 *
 * Every state carries the "AI feedback" label, and a result carries the disclaimer: feedback, not
 * a grade (Decision 5, privacy policy 1.17).
 */

const BOX = "rounded-xl border border-border bg-card p-3 sm:p-4";
const NOTICE = "rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground";
const ERROR_NOTICE = "rounded-xl bg-destructive-subtle px-3 py-2 text-sm text-destructive-text";

type Refusal = { kind: "daily_cap"; retryAt: string | null } | { kind: "off" } | { kind: "signed_out" } | { kind: "error" };

type Props = {
  blockId: string;
  /** Null for a visitor and in the preview. */
  lessonId: string | null;
  signInNext: string | null;
  /** The stored check the page read, if any. */
  initial: WritingCheckView | null;
  /** The text the button would check: the textarea's, or the sent answer once it is locked. */
  text: string;
  /** For tests. */
  fetchStatus?: CheckFetcher;
};

function Label({ text }: { text: string }) {
  return (
    <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-brand-subtle px-2.5 py-1 text-xs font-medium text-brand-text">
      <Sparkles className="size-3.5" aria-hidden="true" />
      {text}
    </p>
  );
}

function SignIn({ href }: { href: string }) {
  const copy = useLessonCopy("writing", writingCopy).check;
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl bg-brand-subtle px-3 py-2.5 text-sm text-brand-text" data-testid="writing-check-sign-in">
      <p className="break-words font-medium">{copy.signInBody}</p>
      <a href={href} className={SUBMIT_BUTTON_CLASS}>
        {copy.signInCta}
      </a>
      <p className="break-words text-xs">{copy.signInNote}</p>
    </div>
  );
}

function capTime(retryAt: string | null): string | null {
  if (!retryAt) return null;
  return new Date(retryAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function WritingCheck({ blockId, lessonId, signInNext, initial, text, fetchStatus = fetchCheckStatus }: Props) {
  const copy = useLessonCopy("writing", writingCopy).check;
  const [check, setCheck] = useState<{ id: string; initial: WritingCheckView | null } | null>(
    initial ? { id: initial.id, initial } : null,
  );
  const [requesting, setRequesting] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const signInHref = signInNext ? checkSignInHref(signInNext, writingAnchorId(blockId)) : null;

  if (!lessonId) {
    return signInHref ? (
      <div className="mt-4">
        <SignIn href={signInHref} />
      </div>
    ) : null;
  }

  async function request() {
    if (!lessonId || requesting) return;
    const body = normaliseWritingBody(text);
    if (!body) return;
    setRequesting(true);
    setRefusal(null);
    try {
      const res = await fetch("/api/writing/checks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, blockId, body }),
      });
      const outcome = readCheckPost(await res.json().catch(() => null));
      if (outcome.kind === "started") setCheck({ id: outcome.checkId, initial: { id: outcome.checkId, status: "pending", body, result: null, headline: null } });
      else if (outcome.kind === "existing") setCheck({ id: outcome.checkId, initial: null });
      else {
        setCheck(null);
        setRefusal(outcome);
      }
    } catch {
      setCheck(null);
      setRefusal({ kind: "error" });
    }
    setRequesting(false);
  }

  if (check) {
    return (
      <div className="mt-4">
        <CheckView key={check.id} checkId={check.id} initial={check.initial} page={initial} fetchStatus={fetchStatus} onRetry={request} retrying={requesting} />
      </div>
    );
  }

  const hasText = normaliseWritingBody(text).length > 0;
  let notice = null;
  if (refusal?.kind === "daily_cap") {
    const time = capTime(refusal.retryAt);
    notice = <p className={NOTICE}>{time ? fillTemplate(copy.dailyCap, { time }) : copy.dailyCapLater}</p>;
  }
  else if (refusal?.kind === "off") notice = <p className={NOTICE}>{copy.off}</p>;
  else if (refusal?.kind === "error") notice = <p className={ERROR_NOTICE}>{copy.error}</p>;

  return (
    <div className="mt-4 flex flex-col items-start gap-2" role="status" aria-live="polite" data-testid="writing-check">
      {refusal?.kind === "signed_out" && signInHref ? <SignIn href={signInHref} /> : notice}
      {refusal?.kind !== "daily_cap" && refusal?.kind !== "off" && refusal?.kind !== "signed_out" && (
        <>
          <button type="button" onClick={request} disabled={requesting || !hasText} className={`${SUBMIT_BUTTON_CLASS} inline-flex items-center gap-1.5`}>
            <Sparkles className="size-4" aria-hidden="true" />
            {requesting ? copy.checking : copy.button}
          </button>
          <p className="break-words text-xs text-muted-foreground">{copy.note}</p>
        </>
      )}
    </div>
  );
}

function CheckView({
  checkId,
  initial,
  page,
  fetchStatus,
  onRetry,
  retrying,
}: {
  checkId: string;
  initial: WritingCheckView | null;
  /** The check the latest page render carries for this block, if any (it changes on a switch). */
  page: WritingCheckView | null;
  fetchStatus: CheckFetcher;
  onRetry: () => void;
  retrying: boolean;
}) {
  const copy = useLessonCopy("writing", writingCopy).check;
  const lang = useLessonLang();
  const { view, stalled } = useCheckStatus(checkId, initial, fetchStatus);
  // Russian for a result checked at A2 (0313 Decision 17); English while there is no result.
  // At A2 the box is Russian whatever was saved; at B1/B2 it follows the page (0313 D17, 0364).
  const box = checkResultCopy(view?.status === "done" ? (view.result?.level ?? null) : null, lang);
  // The headline is worded on the server in the saved language (headlineText.ts), so it reaches the
  // card as data, and `view` keeps whatever the mount or the last poll brought. A switch re-renders
  // the page in place with the same check worded in the new language (lib/writingCheckContext.ts):
  // take that one whenever the page carries this check with a headline, so a B1/B2 headline follows
  // the choice with the rest of the box (0364). A check finished after the page was drawn is in
  // the next render's `checks` too, worded from the cookie the switch set.
  const headline = page?.id === checkId && page.headline ? page.headline : (view?.headline ?? null);

  let content;
  if (view?.status === "done" && view.result) {
    content = (
      <>
        <WritingCheckResult body={view.body} result={view.result} headline={headline} />
        <p className="mt-4 border-t border-border pt-2 text-xs text-muted-foreground">{box.disclaimer}</p>
      </>
    );
  } else if (view?.status === "failed" || view?.status === "done") {
    // A done row whose result does not read is shown as a failure, never as half a page. Only a
    // failed row frees the slot, so only it offers another try.
    content = (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">{view.status === "failed" ? copy.failed : copy.unreadable}</p>
        {view.status === "failed" && (
          <button type="button" onClick={onRetry} disabled={retrying} className={SUBMIT_BUTTON_CLASS}>
            {retrying ? copy.checking : copy.retry}
          </button>
        )}
      </div>
    );
  } else if (stalled) {
    content = <p className="text-sm text-muted-foreground">{copy.stalled}</p>;
  } else {
    content = (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="size-2 shrink-0 rounded-full bg-brand motion-safe:animate-pulse" aria-hidden="true" />
        {copy.checking}
      </p>
    );
  }

  return (
    <section className={BOX} aria-label={box.label} data-testid="writing-check-view">
      <Label text={box.label} />
      <div role="status" aria-live="polite">
        {content}
      </div>
    </section>
  );
}

