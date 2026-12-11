/**
 * The lesson sidebar's strings (docs/decisions/0265): fixed English lesson chrome, like the rest of
 * the lesson page (docs/decisions/0080 Decision 5). Its own module, loaded only by the sidebar's
 * lazy chunk, so none of it ships in the lesson's first load (the lib/alliengll/copy.ts rule, 0079).
 */
export const contentsCopy = {
  title: "Lesson contents",
  inLesson: "In this lesson",
  course: "Course",
  notebook: "Notebook",
  /** PLAY-027 (docs/decisions/0310 Decision 6): a count of steps, exercises and clips. */
  answered: "done",
  done: "Done",
  signIn: "Sign in to open",
  paid: "Paid",
  scheduled: "Not open yet",
  addPhrase: "Add a phrase",
  /** The notebook heading row's link text; `openNotebook` is its accessible name (0268). */
  open: "Open",
  openNotebook: "Open your notebook",
  /** Read after "Lesson N of M" in the folded course row's name (0268). */
  courseToggle: ", list of lessons",
} as const;
