"use client";

import { useState, type ReactNode } from "react";

type Tab = "vocabulary" | "fixes";

/**
 * The Notebook block's two tabs on /my (docs/decisions/0362), the block's only client JS. Both lists
 * arrive rendered on the server; a tab only swaps which one shows, with no navigation. Vocabulary
 * is first and selected, so it is what shows before hydration. The tabs are `aria-pressed` buttons
 * in a group named "Notebook", on the real Notebook's names (0340).
 *
 * The unselected tabs keep their own colours (`night-cloud` for Vocabulary, `door-wrong-fill` for
 * Fixes; both theme-invariant, so their text is `highlight-foreground`); the selected one is the
 * page's `bg-card`, joined to it by a card-coloured bottom edge.
 */
export function NotebookPreviewTabs({
  labels,
  vocabulary,
  fixes,
}: {
  labels: Record<Tab, string>;
  vocabulary: ReactNode;
  fixes: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("vocabulary");
  const off: Record<Tab, string> = {
    vocabulary: "bg-night-cloud text-highlight-foreground",
    fixes: "bg-[var(--door-wrong-fill)] text-highlight-foreground",
  };
  return (
    <div className="flex flex-1 flex-col">
      <div role="group" aria-label="Notebook" className="flex gap-1.5 px-3.5">
        {(["vocabulary", "fixes"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            data-preview-tab={t}
            onClick={() => setTab(t)}
            className={`relative -mb-0.5 min-h-11 min-w-0 flex-1 cursor-pointer rounded-t-xl border-2 border-ink px-1 text-sm font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              tab === t ? "z-10 border-b-card bg-card text-foreground" : `${off[t]} z-0`
            }`}
          >
            {labels[t]}
          </button>
        ))}
      </div>
      <div className="relative flex min-h-[236px] flex-1 flex-col justify-center rounded-2xl border-2 border-ink bg-card py-3 pl-12 pr-5 text-foreground">
        <span aria-hidden="true" className="absolute bottom-5 left-4 top-5 flex flex-col justify-between">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="size-3.5 rounded-full border-2 border-ink bg-highlight" />
          ))}
        </span>
        <div data-preview-panel="vocabulary" hidden={tab !== "vocabulary"}>
          {vocabulary}
        </div>
        <div data-preview-panel="fixes" hidden={tab !== "fixes"}>
          {fixes}
        </div>
      </div>
    </div>
  );
}
