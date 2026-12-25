"use client";

import { useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { NotebookPen } from "lucide-react";
import { NotebookDialogContext, useNotebookDialog } from "@/app/components/lesson-player/NotebookDialogContext";
import { notebookHref } from "@/lib/notebook/href";
import { SelectionSaveChip } from "./SelectionSaveChip";
import { selectionSaveCopy } from "./selectionSaveCopy";
import { useLessonCopy } from "@/app/components/lesson-player/LessonCopyContext";

/** Where a phrase added from this lesson is filed (vocab_add's lesson, 136). */
export type LessonNoteTarget = {
  lessonId: string;
  courseId: string;
  courseTitle: string;
  lessonTitle: string;
  lessonPath: string;
};

/**
 * PROG-022 (docs/decisions/0246 + 0248) — "Add a phrase", for a signed-in learner only: only
 * SignedInLessonPageClient renders any of this, so a signed-out visitor downloads none of it. The
 * dialog behind it is a separate chunk, fetched on the first tap (the AskTeacher precedent,
 * docs/decisions/0153), and stays mounted after that so it can close with its animation and hand
 * focus back to whatever opened it.
 *
 * PROG-023 (docs/decisions/0254 Decision 4): the host is the dialog's one owner, and the Save
 * chip's idle timer waits while the dialog is open. On close focus goes back to the door that
 * opened it. The chip is portalled to <body>.
 *
 * VOC-005 (docs/decisions/0338): the dialog's edit mode is gone. "Add a note" on the chip opens
 * the note in the chip itself, as the VIS-009 canvas draws it; the dialog is the typed form only,
 * saving to Vocabulary.
 *
 * docs/decisions/0265: the owner moved from the strip button up to this host, so the strip button
 * (below `xl`) and the sidebar rail's button (from `xl`) open the same dialog.
 */
const NotebookStripDialog = dynamic(() => import("./NotebookStripDialog").then((m) => m.NotebookStripDialog));

export function NotebookDialogHost({ target, children }: { target: LessonNoteTarget; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const stripButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const controls = {
    openAdd: (trigger: HTMLElement | null) => {
      triggerRef.current = trigger;
      setLoaded(true);
      setOpen(true);
    },
    stripButtonRef,
    notebookHref: notebookHref("vocabulary", target.courseId),
  };

  return (
    <NotebookDialogContext.Provider value={controls}>
      {children}
      <SelectionSaveChip target={target} stripRef={stripButtonRef} dialogOpen={open} />
      {loaded && (
        <NotebookStripDialog
          open={open}
          onOpenChange={setOpen}
          target={target}
          // WebKit does not focus a button on a tap or click, so Radix's own
          // "focus what was focused before" would land on <body>: name it.
          returnFocus={() => {
            // A door that is hidden now (the strip's, after a resize to `xl`) cannot take focus.
            const door = triggerRef.current;
            if (door?.isConnected && door.getClientRects().length > 0) door.focus();
            else stripButtonRef.current?.focus();
          }}
        />
      )}
    </NotebookDialogContext.Provider>
  );
}

/** The strip's door: below `xl` only, since the sidebar rail carries the same button from `xl` up. */
export function NotebookStripButton() {
  const controls = useNotebookDialog();
  const t = useLessonCopy("selectionSave", selectionSaveCopy);
  return (
    <button
      ref={controls?.stripButtonRef}
      type="button"
      aria-label={t.addPhrase}
      aria-haspopup="dialog"
      onClick={(e) => controls?.openAdd(e.currentTarget)}
      className="-mr-2 ml-auto flex size-11 flex-none cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand xl:hidden"
    >
      <NotebookPen className="size-5" aria-hidden="true" />
    </button>
  );
}
