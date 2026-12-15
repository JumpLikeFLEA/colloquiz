import { describe, expect, it } from "vitest";
import { linkStatement } from "@/lib/teacherLinks";
import { myCopy } from "./myCopy";

// PROG-021 (docs/decisions/0321): every string that tells a learner what a linked teacher sees, or
// stops seeing, names every kind of data the link statement's `sees` bullets list
// (privacy-policy.md section 5). Each bullet is classified here: a data bullet carries the words the
// three strings must contain (`copy`) and the words that show the bullet is about that data
// (`bullet`, its own phrasing); the others carry none. A bullet added to the statement fails the
// coverage check until it is classified, and a new kind of data then fails until the copy names it.
type DataBullet = { bullet: readonly string[]; copy: readonly string[] };
const DATA_WORDS: Record<"en" | "ru", Record<number, DataBullet>> = {
  en: {
    0: { bullet: ["the answer you gave", "your score"], copy: ["your answers", "scores"] },
    1: { bullet: ["written answers"], copy: ["written answers"] },
    2: { bullet: ["notebook"], copy: ["notebook"] },
  },
  ru: {
    0: { bullet: ["ваш ответ", "результат"], copy: ["ваши ответы", "результат"] },
    1: { bullet: ["письменные ответы"], copy: ["письменные ответы"] },
    2: { bullet: ["блокнот"], copy: ["блокнот"] },
  },
};
// 3: the conversation; 4: groups and homework. Neither is data the teacher reads about the learner's work.
const NON_DATA = [3, 4];

const OWN_NOTES = { en: "notes you write yourself", ru: "собственные заметки" } as const;

describe.each(["en", "ru"] as const)("teacher copy, %s", (lang) => {
  const sees = linkStatement[lang].sees;
  const dataIndices = Object.keys(DATA_WORDS[lang]).map(Number);
  const words = Object.values(DATA_WORDS[lang]).flatMap((d) => d.copy);

  it("classifies every statement bullet as data or not", () => {
    expect([...dataIndices, ...NON_DATA].sort((a, b) => a - b)).toEqual(sees.map((_, i) => i));
  });

  it("finds each data bullet's words in that bullet", () => {
    for (const i of dataIndices) {
      for (const w of DATA_WORDS[lang][i].bullet) expect(sees[i].toLowerCase(), `bullet ${i}`).toContain(w);
    }
  });

  it.each([
    ["teachersLead", () => myCopy[lang].teachersLead],
    ["leaveConfirm", () => myCopy[lang].leaveConfirm("Anna")],
    ["linkStatement.leave", () => linkStatement[lang].leave],
  ])("%s names every kind of data", (_name, text) => {
    for (const w of words) expect(text().toLowerCase()).toContain(w);
  });

  it("teachersLead names own notes as never shown", () => {
    expect(myCopy[lang].teachersLead).toContain(OWN_NOTES[lang]);
  });
});
