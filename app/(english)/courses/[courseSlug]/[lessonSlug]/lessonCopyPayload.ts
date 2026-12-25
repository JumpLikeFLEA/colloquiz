import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { askTeacherCopyRu } from "@/lib/alliengll/askTeacherCopyRu";
import { contentsCopyRu } from "@/lib/alliengll/contentsCopyRu";
import { copyRu } from "@/lib/alliengll/copyRu";
import { courseCompleteCopyRu } from "@/lib/alliengll/courseCompleteCopyRu";
import { signupOfferCopyRu } from "@/lib/alliengll/signupOfferCopyRu";
import { notebookLinkCopyRu } from "@/lib/alliengll/notebookLinkCopyRu";
import { voiceAnalysisCopyRu } from "@/lib/alliengll/voiceAnalysisCopyRu";
import { voiceCopyRu } from "@/lib/alliengll/voiceCopyRu";
import { whatsNextLinkCopyRu } from "@/lib/alliengll/whatsNextLinkCopyRu";
import { writingCopyRu } from "@/lib/alliengll/writingCopyRu";
import type { LessonCopyPayload } from "@/app/components/lesson-player/lessonCopy";
import { lessonNoteCopyRu } from "./lessonNoteCopyRu";
import { savedWordCopyRu } from "./savedWordCopyRu";
import { selectionSaveCopyRu } from "./selectionSaveCopyRu";

/** What the page can draw, as far as the strings are concerned. */
export type LessonCopyNeeds = {
  /** A voice task in the document (the recorder and its AI feedback view). */
  voice: boolean;
  /** A writing task in the document (the card and its AI check). */
  writing: boolean;
  /** A teacher this student may ask (TCH-006): the "Ask the teacher" dialog. */
  askTeacher: boolean;
  /** A signed-in learner: the Save chip, its panel and the "Add a phrase" dialog; no sign-up offer. */
  signedIn: boolean;
  /** The course-complete card links to What's next (PROG-028). */
  whatsNext: boolean;
};

/**
 * The strings a lesson page hands its client in the saved language (docs/decisions/0364). English
 * is null: every client component already has its English. Russian is the sections the page can
 * draw and no others, as plain JSON (templates, no functions), so a lesson pays in its HTML only
 * for what it shows and none of it in its JS. Server code only: it imports every Russian module.
 */
export function lessonCopyPayload(lang: SurfaceLang, needs: LessonCopyNeeds): LessonCopyPayload | null {
  if (lang === "en") return null;
  const { player, theory, completion } = copyRu;
  return {
    player,
    theory,
    completion,
    courseComplete: courseCompleteCopyRu,
    contents: contentsCopyRu,
    ...(needs.signedIn ? {} : { signupOffer: signupOfferCopyRu }),
    ...(needs.signedIn || needs.voice ? { notebookLink: notebookLinkCopyRu } : {}),
    ...(needs.whatsNext ? { whatsNextLink: whatsNextLinkCopyRu } : {}),
    ...(needs.voice ? { voice: voiceCopyRu, voiceAnalysis: voiceAnalysisCopyRu } : {}),
    ...(needs.writing ? { writing: writingCopyRu } : {}),
    ...(needs.askTeacher ? { askTeacher: askTeacherCopyRu } : {}),
    ...(needs.signedIn ? { selectionSave: selectionSaveCopyRu, savedWord: savedWordCopyRu, lessonNote: lessonNoteCopyRu } : {}),
  };
}
