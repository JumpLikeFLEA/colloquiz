import Link from "next/link";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { NOTEBOOK_PATH } from "@/lib/notebook/href";
import { translationState } from "@/lib/notebook/vocabulary";
import type { NotebookPreview } from "@/lib/myLearning/server";
import { changedWords } from "@/lib/voice/analysis/changedWords";
import { OUTLINE_CTA_CLASS } from "../surfaceClasses";
import { MY_BLOCK_CLASS } from "./MainBlock";
import { myCopy } from "./myCopy";
import { notebookCopy } from "./notebook/notebookCopy";
import { NotebookPreviewTabs } from "./NotebookPreviewTabs";

const ROW_CLASS = "border-b-2 border-muted py-2.5 text-base leading-snug last:border-b-0";

function Hint({ text }: { text: string }) {
  return <p data-preview-empty className="py-2 text-sm text-muted-foreground">{text}</p>;
}

/**
 * The Notebook block on /my (docs/decisions/0362): a `highlight` block with a notebook page and a
 * preview of the 4 newest Vocabulary entries and the 3 newest fixes, both read on the server
 * (lib/myLearning/server.ts) and swapped by NotebookPreviewTabs. A pending translation shows the
 * Notebook's own pending text; a fix is the quote struck through, then the correction with its
 * changed words marked (`changedWords`, as the Notebook marks them). With no preview (a failed
 * read) the block shows without the tabs.
 */
export function NotebookBlock({ lang, preview }: { lang: SurfaceLang; preview: NotebookPreview | null }) {
  const m = myCopy[lang];
  const n = notebookCopy[lang];

  const vocabulary =
    preview && preview.words.length > 0 ? (
      <ul>
        {preview.words.map((w) => {
          const state = translationState(w);
          return (
            <li key={w.id} data-preview-row="word" className={`${ROW_CLASS} flex flex-wrap justify-between gap-x-3.5`}>
              <span lang="en" className="min-w-0 break-words font-bold">
                {w.phrase}
              </span>
              <span className="min-w-0 break-words text-muted-foreground">
                {w.translation ?? (state === "pending" ? n.trPending : n.trNone)}
              </span>
            </li>
          );
        })}
      </ul>
    ) : (
      <Hint text={m.emptyVocabulary} />
    );

  const fixes =
    preview && preview.fixes.length > 0 ? (
      <ul>
        {preview.fixes.map((f) => (
          <li key={f.id} data-preview-row="fix" lang="en" className={ROW_CLASS}>
            <s className="break-words text-muted-foreground">{f.quote}</s>
            <br />
            <span className="break-words font-semibold">
              {changedWords(f.quote, f.correction).map((run, i) =>
                run.changed ? (
                  <span key={i} className="border-b-[3px] border-success bg-success-subtle px-1">
                    {run.text}
                  </span>
                ) : (
                  <span key={i}>{run.text}</span>
                ),
              )}
            </span>
          </li>
        ))}
      </ul>
    ) : (
      <Hint text={m.emptyFixes} />
    );

  return (
    <section data-my="notebook" className={`${MY_BLOCK_CLASS} flex flex-col gap-4 bg-highlight p-5 text-highlight-foreground sm:p-6`}>
      <div>
        <h2 lang="en" className="font-display text-2xl font-extrabold leading-tight tracking-tight">
          Notebook
        </h2>
        <p className="mt-2 text-base">{m.notebookBlockText}</p>
      </div>
      {preview && <NotebookPreviewTabs labels={n.tabs} vocabulary={vocabulary} fixes={fixes} />}
      <Link href={NOTEBOOK_PATH} prefetch={false} className={`${OUTLINE_CTA_CLASS} mt-auto self-start shadow-offset`}>
        {m.openNotebook}
      </Link>
    </section>
  );
}
