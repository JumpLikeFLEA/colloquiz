/**
 * The course catalogue's bilingual strings (docs/decisions/0277): the `/courses` page, its
 * filters (SHELL-041, 0275) and the course card, and the landing's courses block, which
 * links to it. Moved out of `landingCopy.ts` when the catalogue left the landing for its
 * own page; the words are unchanged. `/courses` carries the shared EN/RU toggle (0080), so
 * the page reads the saved choice like the course page does. Russian addresses the learner
 * as "ты" (0167).
 */

import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { PluralForms } from "@/lib/pluralCategory";

type CatalogueStrings = {
  languageGroupLabel: string;
  /** `<title>` of `/courses` (the layout adds "· Alina Cher"). */
  pageTitle: string;
  catalogueEyebrow: string;
  coursesHeading: string;
  catalogueSubtitle: string;
  /** The landing block's link to `/courses`: "<allCourses> <N> <courses> →". */
  allCourses: string;
  courses: PluralForms;
  lessons: PluralForms;
  minutes: string;
  /** The catalogue card's tap cue; the whole card is the link. */
  openCourse: string;
  empty: string;
  filters: {
    levelGroup: string;
    topicGroup: string;
    priceGroup: string;
    free: string;
    paid: string;
    reset: string;
    noMatch: string;
  };
};

export const catalogueCopy: Record<SurfaceLang, CatalogueStrings> = {
  ru: {
    languageGroupLabel: "Язык",
    pageTitle: "Курсы",
    catalogueEyebrow: "Каталог",
    coursesHeading: "Курсы",
    catalogueSubtitle: "Около часа на курс — его можно пройти за неделю.",
    allCourses: "Все",
    courses: { one: "курс", few: "курса", many: "курсов", other: "курса" },
    lessons: { one: "урок", few: "урока", many: "уроков", other: "урока" },
    minutes: "мин",
    openCourse: "Открыть курс",
    empty: "Курсы скоро появятся — загляни позже.",
    filters: {
      levelGroup: "Уровень",
      topicGroup: "Тема",
      priceGroup: "Цена",
      free: "Бесплатно",
      paid: "Платно",
      reset: "Сбросить фильтры",
      noMatch: "Нет курсов с такими фильтрами.",
    },
  },
  en: {
    languageGroupLabel: "Language",
    pageTitle: "Courses",
    catalogueEyebrow: "Catalogue",
    coursesHeading: "Courses",
    catalogueSubtitle: "About an hour per course — finish one in a week.",
    allCourses: "All",
    courses: { one: "course", other: "courses" },
    lessons: { one: "lesson", other: "lessons" },
    minutes: "min",
    openCourse: "Open course",
    empty: "Courses are coming soon — check back later.",
    filters: {
      levelGroup: "Level",
      topicGroup: "Topic",
      priceGroup: "Price",
      free: "Free",
      paid: "Paid",
      reset: "Reset filters",
      noMatch: "No courses match these filters.",
    },
  },
};
