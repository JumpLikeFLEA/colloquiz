"use client";

import { useOptimistic, useTransition } from "react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { setSurfaceLang } from "./setSurfaceLang";

/**
 * The EN/RU switch shared by the landing page, the catalogue, the course pages
 * (docs/decisions/0080), every My learning page (MyHeader, docs/decisions/0361),
 * and /start, /dino, /practice, checkout and its return page, What's next,
 * /completed, /join, /pass and /invite (0363), and every lesson page, the lesson
 * preview and its Visitor view, and /runs (0364), and the sign-in, sign-up and reset screens'
 * paper frame on the Floyd entry (0365).
 * It sits on the page ground (the Alina Cher grid paper).
 *
 * `tall` (0361) makes the switch 44px high, like every other control in the My
 * learning header; the 0363 and 0364 pages pass it too. The landing, catalogue and course
 * headers keep their size.
 *
 * Saving goes through the `setSurfaceLang` Server Action, which re-renders
 * the current page and the root layout in the new language. `useOptimistic`
 * moves the pressed state at once, so the course page, whose strings arrive
 * with that re-render, doesn't look unresponsive in between. The landing
 * page also passes `onChange` to switch its own client-side strings
 * instantly, as it did before the toggle was shared.
 */
export function LanguageToggle({
  lang,
  label,
  onChange,
  tall = false,
}: {
  lang: SurfaceLang;
  /** Accessible name of the group ("Language" / "Язык"). */
  label: string;
  onChange?: (lang: SurfaceLang) => void;
  tall?: boolean;
}) {
  const [shown, setShown] = useOptimistic(lang);
  const [, startTransition] = useTransition();

  function choose(next: SurfaceLang) {
    if (next === shown) return;
    onChange?.(next);
    startTransition(async () => {
      setShown(next);
      await setSurfaceLang(next);
    });
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="flex gap-0.5 rounded-lg bg-card p-0.5 ring-1 ring-border"
    >
      {(["en", "ru"] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => choose(code)}
          aria-pressed={shown === code}
          lang={code}
          className={`min-w-11 ${tall ? "min-h-10 " : ""}cursor-pointer rounded-md px-2.5 py-2 text-xs font-semibold tracking-wide transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand ${
            shown === code ? "bg-brand text-white" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
