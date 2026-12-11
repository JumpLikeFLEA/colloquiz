"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertCircle, RotateCcw } from "lucide-react";
import { alliengllErrorCopy } from "@/lib/alliengll/errorCopy";
import { BOUNDARY_LANG } from "@/lib/alliengll/surfaceLang";
import { LANDING_VIEW_HREF } from "@/lib/landingView";
import { PageLang } from "./HtmlLang";

/**
 * PLAY-006: this surface's first route that can throw for a real reason (an
 * invariant break in lib/publicLesson.ts, or a failed Supabase read) rather
 * than a bad URL — the not-found.tsx sibling already covers the latter.
 * Same structure as app/(colloquiz)/(main)/error.tsx (card/border tokens,
 * client component with reset()). Its copy comes from
 * lib/alliengll/errorCopy.ts, not copy.ts: this boundary ships with every
 * page, and copy.ts would ship with it (docs/decisions/0079, "Budget").
 * Still Russian, like the rest of this surface's chrome (docs/handoff.md,
 * "Audience and language"). "Home" asks for the landing by name: a plain `/`
 * takes a signed-in learner to /my, which may be the page that just failed
 * (docs/decisions/0308).
 */
export default function EnglishError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    // flex-1 (not min-h-svh): renders inside the root layout's flex-1
    // wrapper, so this fills the space already sized for it instead of
    // forcing its own full-viewport height
    // (docs/ui-decisions.md, 2026-09-28).
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      {/* Russian chrome on whatever path threw (SHELL-018, docs/decisions/0091). */}
      <PageLang lang={BOUNDARY_LANG} />
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 flex flex-col items-center gap-5 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive-subtle">
          <AlertCircle size={22} className="text-destructive-text" />
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-lg font-semibold text-foreground">{alliengllErrorCopy.title}</h1>
          <p className="text-sm text-muted-foreground">{alliengllErrorCopy.body}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-white hover:bg-brand-hover transition-colors text-sm font-medium"
          >
            <RotateCcw size={15} />
            {alliengllErrorCopy.retry}
          </button>
          <Link
            href={LANDING_VIEW_HREF}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border text-foreground hover:bg-accent transition-colors text-sm font-medium"
          >
            {alliengllErrorCopy.backHome}
          </Link>
        </div>
      </div>
    </main>
  );
}
