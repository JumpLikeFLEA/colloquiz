"use client";

import { useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { NotebookPen } from "lucide-react";
import { NotebookDialogContext, useNotebookDialog } from "@/app/components/lesson-player/NotebookDialogContext";
import { notebookHref } from "@/lib/notebook/href";
import { SelectionSaveChip } from "./SelectionSaveChip";

/** Where a phrase added from this lesson is filed (notebook_add_note's lesson, 112). */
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
 * PROG-023 (docs/decisions/0254 Decision 4): the host is the dialog's one owner. A door opens it in
 * add mode; the Save chip under the selection (SelectionSaveChip, PROG-024, 0256) opens it in edit
 * mode for the phrase it just saved, and its idle timer waits while the dialog is open. On close
 * focus goes back to the chip's "Add a note" while the chip still shows it, else to the door that
 * opened it. The chip is portalled to <body>.
 *
 * docs/decisions/0265: the owner moved from the strip button up to this host, so the strip button
 * (below `xl`) and the sidebar rail's button (from `xl`) open the same dialog.
 */
export type NotebookDialogMode = { kind: "add" } | { kind: "edit"; id: string; phrase: string };
const NotebookStripDialog = dynamic(() => import("./NotebookStripDialog").then((m) => m.NotebookStripDialog));

export function NotebookDialogHost({ target, children }: { target: LessonNoteTarget; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<NotebookDialogMode>({ kind: "add" });
  const [loaded, setLoaded] = useState(false);
  const stripButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const addNoteRef = useRef<HTMLButtonElement>(null);

  function openDialog(next: NotebookDialogMode) {
    setMode(next);
    setLoaded(true);
    setOpen(true);
  }

  const controls = {
    openAdd: (trigger: HTMLElement | null) => {
      triggerRef.current = trigger;
      openDialog({ kind: "add" });
    },
    stripButtonRef,
    notebookHref: notebookHref("phrases", target.courseId),
  };

  return (
    <NotebookDialogContext.Provider value={controls}>
      {children}
      <SelectionSaveChip
        target={target}
        stripRef={stripButtonRef}
        dialogOpen={open}
        onAddNote={(id, phrase) => openDialog({ kind: "edit", id, phrase })}
        addNoteRef={addNoteRef}
      />
      {loaded && (
        <NotebookStripDialog
          open={open}
          onOpenChange={setOpen}
          mode={mode}
          target={target}
          // WebKit does not focus a button on a tap or click, so Radix's own
          // "focus what was focused before" would land on <body>: name it.
          returnFocus={() => {
            const addNote = addNoteRef.current;
            if (mode.kind === "edit" && addNote?.isConnected) return addNote.focus();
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
  return (
    <button
      ref={controls?.stripButtonRef}
      type="button"
      aria-label="Add a phrase"
      aria-haspopup="dialog"
      onClick={(e) => controls?.openAdd(e.currentTarget)}
      className="-mr-2 ml-auto flex size-11 flex-none cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand xl:hidden"
    >
      <NotebookPen className="size-5" aria-hidden="true" />
    </button>
  );
}
