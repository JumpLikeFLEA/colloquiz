import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { NOTEBOOK_PATH } from "@/lib/notebook/href";
import { translationState } from "@/lib/notebook/vocabulary";
import { getNotebookView } from "@/lib/notebookData";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { failSoft } from "@/lib/failSoft";
import type { Thread } from "@/lib/messages/messages";
import { getThreads } from "@/lib/messages/messagesServer";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../AccountPill";
import { BandTopBar } from "../../BandTopBar";
import { MyTabs } from "../MyTabs";
import { HERO_ENTER_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../../surfaceClasses";
import { AddNote, EmptyNotebook, ListSection, RecordingsSection, RecordRow, SummarySection } from "./NotebookSections";
import { notebookCopy } from "./notebookCopy";
import { PendingTranslations } from "./PendingTranslations";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: notebookCopy[lang].metaTitle, robots: { index: false } };
}

/**
 * PROG-014 (docs/decisions/0235, 0240) — the learner notebook. Since VOC-006 (0340) two parts,
 * Fixes and Vocabulary. `?tab=`, `?course=` and Vocabulary's `?before=` page cursor are
 * allow-listed in lib/notebook, so the filters and the paging cost no client JS.
 *
 * Signed out: proxy.ts sends `/my/*` to /login?next=...; the redirect below is the same rule for a
 * session that lapses between the proxy and the page.
 */
export default async function NotebookPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tab, course, before } = await searchParams;
  // SHELL-039 (0251): the thread read only decides the Messages tab; a failure hides it.
  const [view, signedIn, cookieStore, threads] = await Promise.all([
    getNotebookView({ tab, course, before }),
    getSignedInAccount(),
    cookies(),
    failSoft("/my/notebook: message_threads failed", () => getThreads("student"), [] as Thread[]),
  ]);
  if (!view || !signedIn) redirect(`/login?${new URLSearchParams({ next: NOTEBOOK_PATH }).toString()}`);

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const m = notebookCopy[lang];
  // An empty notebook can still have completed lessons, so the record stays above the invitation
  // unless every number is zero (0239 Decision 4).
  const hasRecord = Object.values(view.record).some((n) => n > 0);

  return (
    <main className="grid-paper flex-1">
      <section>
        <div className={`${LESSON_HEADER_COLUMN_CLASS} relative flex flex-col gap-8 pb-6 pt-5 lg:pt-6`}>
          <BandTopBar
            action={
              // PROG-019 (0243): the whole notebook as a text file, built on the server.
              <a
                href="/api/notebook/download"
                aria-label={m.downloadNotebook}
                title={m.downloadNotebook}
                data-download="notebook"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Download className="size-5" aria-hidden="true" />
              </a>
            }
            account={<AccountPill account={signedIn} lang={lang} />}
          />
          <MyTabs current="notebook" lang={lang} messages={{ show: threads.length > 0, unread: signedIn.unreadMessages }} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.eyebrow}</span>
            <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
              {m.title}
            </h1>
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg">{m.lead}</p>
          </div>
        </div>
      </section>

      <div className={`${LESSON_HEADER_COLUMN_CLASS} flex w-full flex-col gap-6 pb-12 pt-4 sm:pb-16`}>
        {view.summary && <SummarySection lang={lang} view={view} card={view.summary} />}
        {(view.empty !== "notebook" || hasRecord) && <RecordRow lang={lang} view={view} />}
        {/* PROG-016 (0241): a phrase can be added from an empty notebook too (to Vocabulary, VOC-006). */}
        <AddNote lang={lang} />
        {/* Keyed by the list shown: another tab, course or page is a new list, not new words. */}
        <PendingTranslations
          key={[view.tab, view.courseId, before].join("|")}
          ids={view.words.filter((w) => translationState(w) === "pending").map((w) => w.id)}
        />
        {view.empty === "notebook" ? <EmptyNotebook lang={lang} /> : <ListSection lang={lang} view={view} />}
        <RecordingsSection lang={lang} view={view} now={new Date()} />
      </div>
    </main>
  );
}
