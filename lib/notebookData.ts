import "server-only";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chosenCourse, notebookView, type NotebookView } from "@/lib/notebook/notebookView";
import { parseNotebook } from "@/lib/notebook/parseNotebook";
import { parseTab } from "@/lib/notebook/tabs";
import { courseParam, parseCursor, parseVocabularyPage } from "@/lib/notebook/vocabulary";
import { courseIds, toCompletion, toGate, toLessons, toTakes, type LessonRow, type TakeRow } from "@/lib/notebook/readRows";

/** Words on one Vocabulary page (0332: "the notebook pages by 50"). */
const VOCAB_PAGE = 50;

/**
 * PROG-014 (docs/decisions/0240) — `/my/notebook`'s reads, every one under the learner's own
 * session. The service role is never used here: the RLS on `lesson_versions` (`can_read_lesson`)
 * decides which lesson a recording links to. VOICE_ANALYSIS_MODE is not read: existing copies show
 * with it off (0235).
 *
 * VOC-006 (docs/decisions/0340): Vocabulary is `my_vocabulary()` (136), read a page at a time. One
 * call is always made unfiltered with `p_limit => 1`: its `total` and `courses` are the chips, the
 * counts and the record, whatever is chosen. The page shown is a second call, made on Vocabulary
 * only, for the chosen course and the `?before=` cursor.
 *
 * Every read is strict. A courtesy fallback would show a shorter notebook or a lower number as if
 * it were the learner's record.
 *
 * Filters beyond RLS, for a learner who also edits a course (the "editor read" policies return
 * more than their own): takes by `user_id`; lessons by a published version, so a draft is neither
 * named nor linked. The version embed is by `published_version_id`, so a draft version never makes
 * a recording's lesson a link.
 *
 * Null when nobody is signed in; the page redirects then.
 */
export async function getNotebookView(filters: { tab: unknown; course: unknown; before: unknown }): Promise<NotebookView | null> {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return null;

  const [notebookRes, vocabRes, gateRes, takesRes] = await Promise.all([
    supabase.rpc("my_notebook"),
    supabase.rpc("my_vocabulary", { p_limit: 1 }),
    supabase.rpc("notebook_try_gate"),
    supabase
      .from("voice_submissions")
      .select("id, course_id, lesson_id, submitted_at, enrolment_id, object_name, content_type, run_enrolments(course_runs(ends_at))")
      .eq("user_id", user.id)
      .order("submitted_at", { ascending: false }),
  ]);
  for (const r of [notebookRes, vocabRes, gateRes, takesRes]) if (r.error) throw new Error(r.error.message);

  const notebook = parseNotebook(notebookRes.data, () => console.error("/my/notebook: a my_notebook row does not read"));
  if (!notebook) throw new Error("my_notebook returned an unexpected shape");
  const vocabAll = parseVocabularyPage(vocabRes.data, () => console.error("/my/notebook: a my_vocabulary row does not read"));
  if (!vocabAll?.courses) throw new Error("my_vocabulary returned an unexpected shape");
  const { entries, summaries } = notebook;
  const gate = toGate(gateRes.data ?? []);
  const takes = toTakes((takesRes.data ?? []) as unknown as TakeRow[], entries, summaries);
  const ids = courseIds(gate, [...entries, ...summaries, ...takes]);

  const tab = parseTab(filters.tab);
  const courseId = chosenCourse(entries, vocabAll.courses, courseParam(filters.course));
  const before = parseCursor(filters.before);
  // Every course a chip or a word names, for current titles and links.
  const allIds = [...new Set([...ids, ...vocabAll.courses.map((c) => c.courseId)])];

  const [coursesRes, lessonsRes, pageRes, completion] = await Promise.all([
    supabase.from("courses").select("id, slug, title").in("id", allIds),
    supabase
      .from("lessons")
      .select("id, course_id, slug, title, ordinal, archived_at, version:lesson_versions!lessons_published_version_id_fkey(id)")
      .in("course_id", allIds)
      .not("published_version_id", "is", null),
    tab === "vocabulary"
      ? supabase.rpc("my_vocabulary", {
          p_course: courseId === null ? null : [courseId],
          p_before_created: before?.createdAt ?? null,
          p_before_id: before?.id ?? null,
          p_limit: VOCAB_PAGE,
        })
      : null,
    // The gate's courses are every started one, unpublished included; a completed lesson was
    // started (0239 "For PROG-014").
    Promise.all(
      gate.map(async ({ courseId }) => {
        const { data, error } = await supabase.rpc("get_course_attempt_summary", { p_course_id: courseId });
        if (error) throw new Error(error.message);
        return toCompletion(courseId, data ?? []);
      }),
    ),
  ]);
  for (const r of [coursesRes, lessonsRes, pageRes]) if (r?.error) throw new Error(r.error.message);
  const vocabPage = pageRes ? parseVocabularyPage(pageRes.data, () => console.error("/my/notebook: a my_vocabulary row does not read")) : null;
  if (pageRes && !vocabPage) throw new Error("my_vocabulary returned an unexpected shape");

  return notebookView({
    entries,
    summaries,
    takes,
    completion: completion.flat(),
    courses: coursesRes.data ?? [],
    lessons: toLessons((lessonsRes.data ?? []) as unknown as LessonRow[]),
    vocabAll: { total: vocabAll.total, courses: vocabAll.courses },
    vocabPage,
    laterPage: before !== null,
    tab: filters.tab,
    course: courseId,
  });
}
