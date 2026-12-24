import "server-only";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseVocabularyPage, type VocabCourse } from "@/lib/notebook/vocabulary";
import { parseCourse } from "@/lib/notebook/courseChips";
import { usableWordCount, type QuizWord } from "@/lib/quiz/modes";
import type { StudyWord } from "@/lib/quiz/study";
import { studySentence, studySource } from "@/lib/quiz/studyFront";

/**
 * VOC-007 (docs/decisions/0341) — the Quiz's reads, every one `my_vocabulary(p_quiz => true)`
 * under the learner's own session (136): the words the Quiz can play, never the author's list.
 * The service role is not used.
 */

/** /my's entry: how many words the Quiz can play, in one call (`p_limit => 1`, so `total` is the count). */
export async function getQuizWordTotal(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_vocabulary", { p_quiz: true, p_limit: 1 });
  if (error) throw new Error(error.message);
  const page = parseVocabularyPage(data, () => console.error("/my: a my_vocabulary row does not read"));
  if (!page) throw new Error("my_vocabulary returned an unexpected shape");
  return page.total;
}

export type QuizHub = {
  /** The words the Quiz can play, all courses (up to the 1,000-word cap, one call). */
  total: number;
  chips: VocabCourse[];
  /** The chosen course, allow-listed against `chips`; null is All courses. */
  courseId: string | null;
  /** Words under the filter, counted by distinct translation (lib/quiz/modes). */
  count: number;
};

/** /my/quiz's read. Null when nobody is signed in; the page redirects then. */
export async function getQuizHub(rawCourse: unknown): Promise<QuizHub | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;

  // p_limit is clamped to 1,000 and so is the cap: the page is the learner's whole Quiz set, so the
  // distinct-translation count under a chip is exact, never a page's worth.
  const { data, error } = await supabase.rpc("my_vocabulary", { p_quiz: true, p_limit: 1000 });
  if (error) throw new Error(error.message);
  const page = parseVocabularyPage(data, () => console.error("/my/quiz: a my_vocabulary row does not read"));
  if (!page?.courses) throw new Error("my_vocabulary returned an unexpected shape");
  if (page.next) throw new Error("my_vocabulary returned more than the 1,000-word cap");

  const courseId = parseCourse(rawCourse, page.courses);
  const words: QuizWord[] = page.words.map((w) => ({ translation: w.translation, fitsRule: w.fitsRule, courseId: w.courseId }));
  return { total: page.total, chips: page.courses, courseId, count: usableWordCount(words, courseId) };
}

export type StudyData = {
  courseId: string | null;
  /** The learner's words under the filter, with their boxes and the card's front and back, newest first. */
  words: StudyWord[];
  /** Words under the filter (the "N of N known" the end screen states). */
  total: number;
  /** Distinct translations under the filter, for the Test link's minimum. */
  distinct: number;
};

/**
 * VOC-008 (docs/decisions/0342) — Study's read: the same `my_vocabulary(p_quiz => true)` call as the
 * hub, the whole set in one page (the cap and the clamp are 1,000), filtered here by the
 * allow-listed `?course=`. Null when nobody is signed in. VIS-011 (0348): each word carries its
 * marked lesson sentence, the source pill, and VOC-013's meaning and example.
 */
export async function getStudyData(rawCourse: unknown): Promise<StudyData | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;
  const { data, error } = await supabase.rpc("my_vocabulary", { p_quiz: true, p_limit: 1000 });
  if (error) throw new Error(error.message);
  const page = parseVocabularyPage(data, () => console.error("/my/quiz/study: a my_vocabulary row does not read"));
  if (!page?.courses) throw new Error("my_vocabulary returned an unexpected shape");
  if (page.next) throw new Error("my_vocabulary returned more than the 1,000-word cap");
  const courseId = parseCourse(rawCourse, page.courses);
  const words = page.words.filter((w) => courseId === null || w.courseId === courseId);
  const quizWords: QuizWord[] = words.map((w) => ({ translation: w.translation, fitsRule: w.fitsRule, courseId: w.courseId }));
  return {
    courseId,
    words: words.map((w) => ({
      id: w.id,
      phrase: w.phrase,
      translation: w.translation,
      box: w.box,
      sentence: studySentence(w.context, w.phrase),
      source: studySource(w),
      meaning: w.meaning,
      example: w.example,
      audioKey: w.audioKey,
    })),
    total: words.length,
    distinct: usableWordCount(quizWords, null),
  };
}

export type TestData = {
  courseId: string | null;
  /** The words the Test and Match draw from, under the filter: a translation, in the rule, newest first. */
  words: { id: string; phrase: string; translation: string; context: string | null }[];
  /** Distinct translations under the filter, for the mode's minimum. */
  distinct: number;
};

/** Match reads what the Test reads: the same words under the same filter (VOC-010, docs/decisions/0344). */
export type MatchData = TestData;

/** Dino Doors reads what Match reads (docs/decisions/0357). */
export type DoorsData = TestData;

/**
 * The Test's and Match's read (VOC-009, VOC-010; docs/decisions/0343, 0344): `my_vocabulary(p_quiz
 * => true)` under the learner's session, the same call as Study, filtered here by the allow-listed
 * `?course=`. Null when nobody is signed in. Nothing either mode does is written back.
 */
async function getPlayableWords(route: string, rawCourse: unknown): Promise<TestData | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;
  const { data, error } = await supabase.rpc("my_vocabulary", { p_quiz: true, p_limit: 1000 });
  if (error) throw new Error(error.message);
  const page = parseVocabularyPage(data, () => console.error(`${route}: a my_vocabulary row does not read`));
  if (!page?.courses) throw new Error("my_vocabulary returned an unexpected shape");
  if (page.next) throw new Error("my_vocabulary returned more than the 1,000-word cap");
  const courseId = parseCourse(rawCourse, page.courses);
  const words = page.words.filter((w) => w.fitsRule && (courseId === null || w.courseId === courseId));
  const quizWords: QuizWord[] = words.map((w) => ({ translation: w.translation, fitsRule: w.fitsRule, courseId: w.courseId }));
  return {
    courseId,
    words: words.flatMap((w) => (w.translation === null ? [] : [{ id: w.id, phrase: w.phrase, translation: w.translation, context: w.context }])),
    distinct: usableWordCount(quizWords, null),
  };
}

export const getTestData = (rawCourse: unknown): Promise<TestData | null> => getPlayableWords("/my/quiz/test", rawCourse);
export const getMatchData = (rawCourse: unknown): Promise<MatchData | null> => getPlayableWords("/my/quiz/match", rawCourse);
export const getDoorsData = (rawCourse: unknown): Promise<DoorsData | null> => getPlayableWords("/my/quiz/doors", rawCourse);
