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
  answered: "answered",
  allAnswered: "all answered",
  done: "Done",
  signIn: "Sign in to open",
  paid: "Paid",
  scheduled: "Not open yet",
  addPhrase: "Add a phrase",
  openNotebook: "Open your notebook",
  notebookLead: "Save phrases from this lesson.",
} as const;
