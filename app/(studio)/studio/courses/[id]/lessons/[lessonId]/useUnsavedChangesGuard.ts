"use client";

import { useEffect } from "react";
import { UNSAVED_CHANGES_MESSAGE, shouldConfirmLeave } from "@/lib/unsavedChangesGuard";

/**
 * While `dirty`, leaving the page asks first (docs/decisions/0259 Decision 2):
 * - a reload or closing the tab gets the browser's own prompt (`beforeunload`);
 * - a click on an in-app link (the sidebar, the top-bar trail) gets a confirm.
 *
 * The click listener is on `document` in the CAPTURE phase, so it runs before
 * React's root listener: on Cancel, `stopPropagation` keeps Next's `Link` from
 * ever seeing the click and `preventDefault` keeps the browser from following
 * the href. Programmatic navigation (router.push after a save) is not a click
 * and is never asked about.
 */
export function useUnsavedChangesGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;

    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      // Older browsers need returnValue set to show the prompt.
      event.returnValue = "";
    }

    function onClick(event: MouseEvent) {
      const anchor = event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor) return;
      const ask = shouldConfirmLeave(
        {
          button: event.button,
          modified: event.metaKey || event.ctrlKey || event.shiftKey || event.altKey,
          href: anchor.getAttribute("href") === null ? null : anchor.href,
          target: anchor.getAttribute("target"),
          download: anchor.hasAttribute("download"),
        },
        window.location.href,
      );
      if (ask && !window.confirm(UNSAVED_CHANGES_MESSAGE)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);
}
