import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * The notebook's deletes of a fix or a summary (PROG-016, docs/decisions/0241), EN/RU with the
 * saved choice. The page passes ONE language's object to the client components as a prop, so the
 * other language never ships (the notebookCopy rule, 0079 "Budget"). The confirmations are built
 * here on the server, because each names what goes.
 *
 * VOC-006 (docs/decisions/0340): the own-note form's strings and the own and said confirmations
 * went with them; Vocabulary's strings are in wordCopy.ts.
 *
 * New copy, pending owner/partner review.
 */
export type NoteFormStrings = {
  cancel: string;
  delete: string;
  deleting: string;
  confirmYes: string;
  unauthenticated: string;
  deleteFailed: string;
};

type Confirm = { title: string; body: string };

type ConfirmStrings = {
  fix: (quote: string, correction: string) => Confirm;
  summary: () => Confirm;
};

export const noteFormCopy: Record<SurfaceLang, NoteFormStrings & { confirm: ConfirmStrings }> = {
  ru: {
    cancel: "Отмена",
    delete: "Удалить",
    deleting: "Удаляем…",
    confirmYes: "Да, удалить",
    unauthenticated: "Сессия закончилась. Войдите снова.",
    deleteFailed: "Не удалось удалить. Попробуйте ещё раз.",
    confirm: {
      fix: (quote, correction) => ({
        title: "Удалить это исправление?",
        body: `«${quote}» → «${correction}». Разбор в уроке останется. Это нельзя отменить.`,
      }),
      summary: () => ({
        title: "Удалить этот разбор из блокнота?",
        body: "Здесь появится предыдущий. Запись и разбор в уроке останутся. Это нельзя отменить.",
      }),
    },
  },
  en: {
    cancel: "Cancel",
    delete: "Delete",
    deleting: "Deleting…",
    confirmYes: "Yes, delete",
    unauthenticated: "Your session has ended. Sign in again.",
    deleteFailed: "Couldn't delete. Try again.",
    confirm: {
      fix: (quote, correction) => ({
        title: "Delete this fix?",
        body: `"${quote}" → "${correction}". The feedback in the lesson stays. This can't be undone.`,
      }),
      summary: () => ({
        title: "Delete this summary from your notebook?",
        body: "The one before it shows here instead. The recording and its feedback in the lesson stay. This can't be undone.",
      }),
    },
  },
};
