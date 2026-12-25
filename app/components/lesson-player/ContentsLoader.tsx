"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { ListTree } from "lucide-react";
import type { LessonCourseContext } from "@/lib/courseCompletion";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { useLessonCopy } from "./LessonCopyContext";
import type { LessonProgress } from "./LessonPlayer";

/**
 * The lesson sidebar's two doors (docs/decisions/0265), both tiny: everything they show is the lazy
 * LessonContents chunk, fetched when a door is first needed, so the lesson's first load pays for
 * these loaders and not for the panels (docs/decisions/0079 "Budget", the AskTeacher precedent).
 *
 *  - `ContentsRail`: from `xl` (1280px) up, a column left of the reading column. The chunk loads
 *    through `matchMedia`, so a phone, a tablet and a narrow window never request it.
 *  - `ContentsSheetButton`: below `xl`, an icon in the strip that opens a panel under it; the chunk
 *    loads on the first open.
 */
const LessonContents = dynamic(() => import("./LessonContents"));

const XL = "(min-width: 1280px)";

const matchesXl = () => typeof window.matchMedia === "function" && window.matchMedia(XL).matches;

function subscribeXl(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(XL);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

type Props = { progress: LessonProgress; course?: LessonCourseContext; courseSlug: string };

export function ContentsRail(props: Props) {
  const wide = useSyncExternalStore(subscribeXl, matchesXl, () => false);
  return wide ? <LessonContents {...props} /> : null;
}

export function ContentsSheetButton(props: Props) {
  const player = useLessonCopy("player", alliengllCopy.player);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-label={player.contentsDoor}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setOpen((o) => !o);
        }}
        className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand"
      >
        <ListTree className="size-5" aria-hidden="true" />
      </button>
      {/* In <body>, not under the strip: the strip's backdrop-filter would make "fixed" mean "fixed to
          the strip". A tap outside the panel lands on the layer and closes it. */}
      {open &&
        createPortal(
          <>
            <div aria-hidden="true" onClick={() => setOpen(false)} className="fixed inset-0 z-30" />
            <div
              id={panelId}
              data-lesson-aside
              className="fixed inset-x-3 top-14 z-40 max-h-[calc(100dvh-4.5rem)] overflow-y-auto rounded-2xl border-2 border-ink bg-card p-4 shadow-offset sm:inset-x-auto sm:left-1/2 sm:w-96 sm:-translate-x-1/2"
            >
              <LessonContents {...props} onNavigate={() => setOpen(false)} />
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
