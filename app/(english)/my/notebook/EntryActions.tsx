"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { deleteNotebookItem, type NoteActionState } from "./actions";
import type { NoteFormStrings } from "./noteFormCopy";

/**
 * PROG-016 (docs/decisions/0241) — a fix's or a summary's Delete. It opens a confirmation in place
 * that names what goes; "Yes, delete" calls `notebook_delete_entry` or `notebook_delete_summary`.
 * Nothing is removed on the first tap. Copied text is never editable; the own notes' Edit went with
 * them (VOC-006, 0340: a word is edited through WordActions).
 */
const INITIAL: NoteActionState = { error: null, done: 0 };
const ACTION_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand";
const CONFIRM_YES_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-ink bg-destructive px-4 py-2 text-sm font-semibold text-white outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60";
const CONFIRM_NO_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";

type Mode = "idle" | "confirm";

export function EntryActions({
  strings,
  kind,
  id,
  confirm,
  label,
  lead,
}: {
  strings: NoteFormStrings;
  kind: "entry" | "summary";
  id: string;
  confirm: { title: string; body: string };
  /** What the buttons act on, for their accessible names. */
  label: string;
  /** What shares the buttons' line, on its left (0309). It takes its own line when under 10rem is left. */
  lead?: ReactNode;
}) {
  const [mode, setMode] = useState<Mode>("idle");
  const [state, action, pending] = useActionState(deleteNotebookItem, INITIAL);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (mode === "confirm") yes.current?.focus();
  }, [mode]);

  return (
    <div className="flex flex-col gap-2" data-notebook-actions={kind}>
      {/* The last row's 44px target already leaves air under its text, so a closed row gives 8px back. */}
      <div className={`flex flex-wrap items-center justify-end gap-x-2 ${lead && mode === "idle" ? "-mb-2" : ""}`}>
        {lead && <div className="min-w-0 flex-[1_1_10rem]">{lead}</div>}
        <div className="flex flex-none gap-1">
          <button
            type="button"
            aria-expanded={mode === "confirm"}
            aria-label={`${strings.delete}: ${label}`}
            onClick={() => setMode(mode === "confirm" ? "idle" : "confirm")}
            className={ACTION_CLASS}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {strings.delete}
          </button>
        </div>
      </div>
      {mode === "confirm" && (
        <form
          action={action}
          role="alertdialog"
          aria-labelledby={`confirm-${id}`}
          className="flex flex-col gap-3 rounded-xl border-2 border-destructive-border bg-destructive-subtle p-3 sm:p-4"
          data-notebook="confirm"
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="kind" value={kind} />
          <p id={`confirm-${id}`} className="break-words text-sm font-semibold text-foreground">
            {confirm.title}
          </p>
          <p className="break-words text-sm text-muted-foreground">{confirm.body}</p>
          {state.error && !pending && (
            <p className="text-sm text-destructive-text" aria-live="polite">
              {state.error === "unauthenticated" ? strings.unauthenticated : strings.deleteFailed}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button ref={yes} type="submit" disabled={pending} className={CONFIRM_YES_CLASS}>
              {pending ? strings.deleting : strings.confirmYes}
            </button>
            <button type="button" onClick={() => setMode("idle")} className={CONFIRM_NO_CLASS}>
              {strings.cancel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
