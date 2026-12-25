import type { PluralForms } from "@/lib/pluralCategory";
import type { alliengllCopy } from "@/lib/alliengll/copy";
import type { askTeacherCopy } from "@/lib/alliengll/askTeacherCopy";
import type { contentsCopy } from "@/lib/alliengll/contentsCopy";
import type { courseCompleteCopy } from "@/lib/alliengll/courseCompleteCopy";
import type { signupOfferCopy } from "@/lib/alliengll/signupOfferCopy";
import type { notebookLinkCopy } from "@/lib/alliengll/notebookLinkCopy";
import type { voiceAnalysisCopy } from "@/lib/alliengll/voiceAnalysisCopy";
import type { voiceCopy } from "@/lib/alliengll/voiceCopy";
import type { whatsNextLinkCopy } from "@/lib/alliengll/whatsNextLinkCopy";
import type { writingCopy } from "@/lib/alliengll/writingCopy";
import type { lessonNoteCopy } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/lessonNoteCopy";
import type { savedWordCopy } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/savedWordCopy";
import type { selectionSaveCopy } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/selectionSaveCopy";

/**
 * The lesson chrome a Client Component reads through `useLessonCopy` (LessonCopyContext.tsx,
 * docs/decisions/0364): one entry per English copy module, typed from that module with every
 * string literal widened to `string`, so the Russian twin (`*Ru.ts`) has the same shape and
 * `tsc` refuses a missing or extra key. Types only: importing this costs no bytes.
 *
 * A plural is `PluralForms` rather than the English pair, since Russian has three forms.
 */
export type Widen<T> = T extends string ? string : { -readonly [K in keyof T]: Widen<T[K]> };

type WithPlurals<T, K extends keyof T> = Omit<Widen<T>, K> & { [P in K]: PluralForms };

export type LessonCopy = {
  player: WithPlurals<typeof alliengllCopy.player, "exercises" | "clips">;
  theory: Widen<typeof alliengllCopy.theory>;
  completion: Widen<typeof alliengllCopy.completion>;
  courseComplete: Widen<typeof courseCompleteCopy>;
  signupOffer: Widen<typeof signupOfferCopy>;
  contents: Widen<typeof contentsCopy>;
  notebookLink: Widen<typeof notebookLinkCopy>;
  whatsNextLink: Widen<typeof whatsNextLinkCopy>;
  voice: Widen<typeof voiceCopy>;
  voiceAnalysis: Widen<typeof voiceAnalysisCopy>;
  writing: Widen<typeof writingCopy>;
  askTeacher: Widen<typeof askTeacherCopy>;
  selectionSave: Widen<typeof selectionSaveCopy>;
  savedWord: Widen<typeof savedWordCopy>;
  lessonNote: Widen<typeof lessonNoteCopy>;
};

export type LessonCopySection = keyof LessonCopy;

/** What the server sends: the sections the page can draw, in one language. Plain JSON. */
export type LessonCopyPayload = Partial<LessonCopy>;
