"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { LessonCopy, LessonCopyPayload, LessonCopySection } from "./lessonCopy";

/**
 * How the lesson chrome reaches the browser in the saved language (docs/decisions/0364).
 *
 * English stays where it was: each Client Component imports its own English module, so a string
 * ships in the chunk that draws it (copy.ts with the player, voiceCopy with the voice block, and
 * so on, 0079 "Budget", 0111). Russian is never imported by a client module. The page reads the
 * saved choice once on the server and, for "ru", hands this provider the Russian sections it can
 * draw (`lessonCopyPayload`), which arrive with the server render as props. A component asks for
 * its section with its English as the fallback, so the author's preview inside Studio, the frozen
 * lesson-player demo and any component rendered outside a lesson page get English unchanged.
 *
 * A switch re-renders the page in place (setSurfaceLang, 0080 D2): the provider gets the other
 * language's payload and every component under it re-renders with it, mounted as it was.
 */
type Value = { lang: SurfaceLang; copy: LessonCopyPayload };

const EMPTY: LessonCopyPayload = {};
const LessonCopyContext = createContext<Value>({ lang: "en", copy: EMPTY });

export function LessonCopyProvider({
  lang,
  copy,
  children,
}: {
  lang: SurfaceLang;
  /** The Russian sections, or null/absent for English. */
  copy?: LessonCopyPayload | null;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ lang, copy: copy ?? EMPTY }), [lang, copy]);
  return <LessonCopyContext.Provider value={value}>{children}</LessonCopyContext.Provider>;
}

/** The saved choice, for plurals and number formats ("en" outside a lesson page). */
export function useLessonLang(): SurfaceLang {
  return useContext(LessonCopyContext).lang;
}

/** `section` in the page's language: the server's strings when it sent them, else `en`. */
export function useLessonCopy<K extends LessonCopySection>(section: K, en: LessonCopy[K]): LessonCopy[K] {
  return useContext(LessonCopyContext).copy[section] ?? en;
}
