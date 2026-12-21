"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { WordForm, type WordFormStrings } from "../../courses/[courseSlug]/[lessonSlug]/WordForm";

/**
 * VOC-006 (docs/decisions/0340) — the notebook page's "Add a phrase" saves to Vocabulary: the
 * lesson dialog's WordForm (VOC-005, 0338) with no lesson, so `vocab_add` stores a `typed` word with
 * no course, under All courses only, and its translation stays private (0332 4.4). The lesson's
 * action never refreshes (the player's answers must stay); here the page is refreshed so the word
 * shows at the top of the list.
 */
export function AddWord({ strings, added, already }: { strings: WordFormStrings; added: string; already: string }) {
  const router = useRouter();
  const [done, setDone] = useState<{ existing: boolean; n: number } | null>(null);
  const onDone = useCallback(
    (existing: boolean) => {
      setDone((d) => ({ existing, n: (d?.n ?? 0) + 1 }));
      router.refresh();
    },
    [router],
  );
  return (
    <div className="flex flex-col gap-3">
      {/* Keyed by the count, so the fields are empty for the next word. */}
      <WordForm key={done?.n ?? 0} strings={strings} lessonId="" onDone={onDone} />
      <div aria-live="polite">
        {done && (
          <p className="flex items-center gap-2 text-sm text-foreground" data-notebook="add-done">
            <CheckCircle2 className="size-4 flex-none text-success" aria-hidden="true" />
            {done.existing ? already : added}
          </p>
        )}
      </div>
    </div>
  );
}
