/**
 * The package band's count line ("Ещё три курса", "Three more courses"), as
 * the spec words it: a number word up to five, digits after that.
 */
import { pluralize } from "../pluralCategory";

const RU_WORDS = ["", "один курс", "два курса", "три курса", "четыре курса", "пять курсов"];
const EN_WORDS = ["", "One more course", "Two more courses", "Three more courses", "Four more courses", "Five more courses"];

export function moreCoursesLabel(n: number, lang: "ru" | "en"): string {
  if (lang === "ru") {
    if (n >= 1 && n < RU_WORDS.length) return `Ещё ${RU_WORDS[n]}`;
    return `Ещё ${n} ${pluralize(n, "ru", { one: "курс", few: "курса", other: "курсов" })}`;
  }
  if (n >= 1 && n < EN_WORDS.length) return EN_WORDS[n];
  return `${n} more ${pluralize(n, "en", { one: "course", other: "courses" })}`;
}
