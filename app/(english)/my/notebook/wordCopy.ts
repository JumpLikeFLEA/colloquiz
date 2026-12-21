import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { WordError } from "@/lib/vocabulary/wordForm";

/**
 * VOC-006 (docs/decisions/0340) — the strings of the Vocabulary part's client components (edit,
 * shorten, delete, a typed translation, "+" and highlighting on a fix, "Add a phrase"), EN/RU with
 * the saved choice. The page passes ONE language's object as a prop, so the other language never
 * ships (the notebookCopy rule, 0079 "Budget"). Starting copy from the VIS-009 canvas.
 *
 * New copy, pending owner/partner review.
 */
export type WordStrings = {
  edit: string;
  shorten: string;
  delete: string;
  deleting: string;
  confirmTitle: string;
  confirmBody: string;
  confirmYes: string;
  cancel: string;
  save: string;
  saving: string;
  phraseLabel: string;
  /** "{words}" and "{chars}" are filled in. */
  phraseCounter: string;
  translationLabel: string;
  translationHint: string;
  noteLabel: string;
  yourNote: string;
  shortenHelp: string;
  typeTranslation: string;
  addFromFix: string;
  saveSelection: string;
  added: string;
  already: string;
  openVocabulary: string;
  addTitle: string;
  addLead: string;
  addPhraseHint: string;
  addNoteHint: string;
  errors: Partial<Record<WordError, string>> & { failed: string };
};

export const wordCopy: Record<SurfaceLang, WordStrings> = {
  ru: {
    edit: "Изменить",
    shorten: "Сократить",
    delete: "Удалить",
    deleting: "Удаляем…",
    confirmTitle: "Удалить «{phrase}» из Словаря?",
    confirmBody: "Слово, его перевод и заметка удалятся. Это нельзя отменить.",
    confirmYes: "Да, удалить",
    cancel: "Отмена",
    save: "Сохранить",
    saving: "Сохраняем…",
    phraseLabel: "Слово или фраза",
    phraseCounter: "{words} из 5 слов · {chars} / 40",
    translationLabel: "Перевод",
    translationHint: "Сотрите перевод, чтобы получить его заново.",
    noteLabel: "Заметка (необязательно)",
    yourNote: "Ваша заметка, сохранённая до Словаря",
    shortenHelp: "Оставьте до 5 слов, чтобы фраза попала в квиз. Остальное можно сохранить в заметке.",
    typeTranslation: "Или впишите свой перевод",
    addFromFix: "В словарь",
    saveSelection: "В словарь: «{phrase}»",
    added: "Добавлено в Словарь",
    already: "Уже есть в Словаре",
    openVocabulary: "Открыть Словарь",
    addTitle: "Добавить фразу",
    addLead: "Слово или короткая фраза, которую хотите запомнить. Ваш Словарь видите только вы.",
    addPhraseHint: "До 5 слов и 40 символов.",
    addNoteHint: "До 500 символов. В Словаре может быть до 1000 слов.",
    errors: {
      empty: "Напишите слово или фразу.",
      too_long: "Фраза длиннее 40 символов.",
      too_many_words: "Выберите до 5 слов.",
      note_too_long: "Заметка длиннее 500 символов.",
      translation_too_long: "Перевод длиннее 100 символов.",
      word_cap: "Словарь заполнен: в нём 1000 слов. Удалите какие-нибудь, чтобы сохранить новые.",
      duplicate: "Эта фраза уже есть в вашем Словаре.",
      not_found: "Этого больше нет в блокноте.",
      phrase_not_in_fix: "Выделите слова из строки «Лучше».",
      unauthenticated: "Сессия закончилась. Войдите снова.",
      not_allowed: "Аккаунт удалён.",
      failed: "Не удалось сохранить. Попробуйте ещё раз.",
    },
  },
  en: {
    edit: "Edit",
    shorten: "Shorten it",
    delete: "Delete",
    deleting: "Deleting…",
    confirmTitle: "Delete “{phrase}” from Vocabulary?",
    confirmBody: "The word, its translation and its note go. This can’t be undone.",
    confirmYes: "Yes, delete",
    cancel: "Cancel",
    save: "Save",
    saving: "Saving…",
    phraseLabel: "Word or phrase",
    phraseCounter: "{words} words of 5 · {chars} / 40",
    translationLabel: "Translation",
    translationHint: "Clear it to get a new one.",
    noteLabel: "Note (optional)",
    yourNote: "Your note, saved before Vocabulary",
    shortenHelp: "Keep up to 5 words to bring it into the Quiz. The rest can stay as the note.",
    typeTranslation: "Or type your own translation",
    addFromFix: "Vocabulary",
    saveSelection: "Save “{phrase}” to Vocabulary",
    added: "Added to Vocabulary",
    already: "Already in your Vocabulary",
    openVocabulary: "Open Vocabulary",
    addTitle: "Add a phrase",
    addLead: "A word or a short phrase you want to keep. Only you see your Vocabulary.",
    addPhraseHint: "Up to 5 words and 40 characters.",
    addNoteHint: "Up to 500 characters. Your Vocabulary holds up to 1,000 words.",
    errors: {
      empty: "Write a word or a phrase.",
      too_long: "The phrase is longer than 40 characters.",
      too_many_words: "Pick up to 5 words.",
      note_too_long: "The note is longer than 500 characters.",
      translation_too_long: "The translation is longer than 100 characters.",
      word_cap: "Your Vocabulary is full. It holds 1,000 words. Delete some to save new ones.",
      duplicate: "This phrase is already in your Vocabulary.",
      not_found: "This is no longer in your notebook.",
      phrase_not_in_fix: "Highlight words from the Better line.",
      unauthenticated: "Your session has ended. Sign in again.",
      not_allowed: "This account was deleted.",
      failed: "Couldn’t save. Try again.",
    },
  },
};
