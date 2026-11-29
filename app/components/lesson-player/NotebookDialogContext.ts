"use client";

import { createContext, useContext, type RefObject } from "react";

/**
 * docs/decisions/0265: the notebook dialog has one owner (NotebookDialogHost, docs/decisions/0254
 * Decision 4) and two doors on a signed-in lesson page: the strip's button below `xl` and the
 * sidebar rail's button from `xl` up. This is what the host hands both. It lives under the player
 * so the lazy sidebar chunk can read it without importing the (english) route files; with no
 * provider (a signed-out visitor, the preview, the demo) `useNotebookDialog` is null and the
 * sidebar shows no notebook panel.
 */
export type NotebookDialogControls = {
  /** Opens the dialog in add mode; `trigger` is where focus returns on close. */
  openAdd: (trigger: HTMLElement | null) => void;
  /** The strip button's ref: the Save chip finds the lesson scope and the strip from it. */
  stripButtonRef: RefObject<HTMLButtonElement | null>;
  /** The notebook filtered to this course. */
  notebookHref: string;
};

export const NotebookDialogContext = createContext<NotebookDialogControls | null>(null);

export function useNotebookDialog(): NotebookDialogControls | null {
  return useContext(NotebookDialogContext);
}
