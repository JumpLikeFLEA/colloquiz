import { describe, expect, it } from "vitest";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { copyRu } from "@/lib/alliengll/copyRu";
import { askTeacherCopy } from "@/lib/alliengll/askTeacherCopy";
import { askTeacherCopyRu } from "@/lib/alliengll/askTeacherCopyRu";
import { contentsCopy } from "@/lib/alliengll/contentsCopy";
import { contentsCopyRu } from "@/lib/alliengll/contentsCopyRu";
import { courseCompleteCopy } from "@/lib/alliengll/courseCompleteCopy";
import { courseCompleteCopyRu } from "@/lib/alliengll/courseCompleteCopyRu";
import { templateSlots } from "@/lib/alliengll/templateParts";
import { notebookLinkCopy } from "@/lib/alliengll/notebookLinkCopy";
import { notebookLinkCopyRu } from "@/lib/alliengll/notebookLinkCopyRu";
import { signupOfferCopy } from "@/lib/alliengll/signupOfferCopy";
import { signupOfferCopyRu } from "@/lib/alliengll/signupOfferCopyRu";
import { voiceAnalysisCopy } from "@/lib/alliengll/voiceAnalysisCopy";
import { voiceAnalysisCopyRu } from "@/lib/alliengll/voiceAnalysisCopyRu";
import { voiceCopy } from "@/lib/alliengll/voiceCopy";
import { voiceCopyRu } from "@/lib/alliengll/voiceCopyRu";
import { voiceOfferCopy } from "@/lib/alliengll/voiceOfferCopy";
import { whatsNextLinkCopy } from "@/lib/alliengll/whatsNextLinkCopy";
import { whatsNextLinkCopyRu } from "@/lib/alliengll/whatsNextLinkCopyRu";
import { writingCopy } from "@/lib/alliengll/writingCopy";
import { writingCopyRu } from "@/lib/alliengll/writingCopyRu";
import { finalCopy } from "../../../runs/[runId]/finalCopy";
import { lessonCopyPayload, type LessonCopyNeeds } from "./lessonCopyPayload";
import { lessonNoteCopy } from "./lessonNoteCopy";
import { lessonNoteCopyRu } from "./lessonNoteCopyRu";
import { savedWordCopy } from "./savedWordCopy";
import { savedWordCopyRu } from "./savedWordCopyRu";
import { selectionSaveCopy } from "./selectionSaveCopy";
import { selectionSaveCopyRu } from "./selectionSaveCopyRu";
import { notAvailableCopy, paidCopy, scheduledCopy, signInCopy } from "./signInCopy";

/**
 * docs/decisions/0364 — the lesson chrome's two languages stay twins: every English copy module and
 * its Russian have the same keys at every depth, a template's placeholders are the same in both,
 * and no Russian string is left equal to its English (a forgotten translation) except names that
 * stay as they are. Then what the page sends: only the sections it can draw, as plain JSON.
 */

type Tree = { readonly [key: string]: unknown };

const PAIRS: Array<[name: string, en: Tree, ru: Tree]> = [
  ["copy.player", alliengllCopy.player, copyRu.player],
  ["copy.theory", alliengllCopy.theory, copyRu.theory],
  ["copy.completion", alliengllCopy.completion, copyRu.completion],
  ["signupOfferCopy", signupOfferCopy, signupOfferCopyRu],
  ["courseCompleteCopy", courseCompleteCopy, courseCompleteCopyRu],
  ["notAvailableCopy", notAvailableCopy.en, notAvailableCopy.ru],
  ["voiceCopy", voiceCopy, voiceCopyRu],
  ["voiceAnalysisCopy", voiceAnalysisCopy, voiceAnalysisCopyRu],
  ["writingCopy", writingCopy, writingCopyRu],
  ["askTeacherCopy", askTeacherCopy, askTeacherCopyRu],
  ["contentsCopy", contentsCopy, contentsCopyRu],
  ["notebookLinkCopy", notebookLinkCopy, notebookLinkCopyRu],
  ["whatsNextLinkCopy", whatsNextLinkCopy, whatsNextLinkCopyRu],
  ["selectionSaveCopy", selectionSaveCopy, selectionSaveCopyRu],
  ["savedWordCopy", savedWordCopy, savedWordCopyRu],
  ["lessonNoteCopy", lessonNoteCopy, lessonNoteCopyRu],
  ["signInCopy", signInCopy.en, signInCopy.ru],
  ["scheduledCopy", scheduledCopy.en, scheduledCopy.ru],
  ["paidCopy", paidCopy.en, paidCopy.ru],
  ["finalCopy", finalCopy.en, finalCopy.ru],
  ["voiceOfferCopy", voiceOfferCopy.en, voiceOfferCopy.ru],
];

/** Names that are the same word in both languages (0362 D13 keeps "Notebook"). */
const SAME_IN_BOTH = new Set(["Email", "Google", "Notebook"]);
/** A template with no words of its own, such as "{n} / {max}". */
const numericOnly = (s: string) => !/\p{L}/u.test(s.replace(/\{\w+\}/g, ""));

/** A plural is a leaf: Russian has more forms than English, and both must have `other`. */
const isPlural = (v: unknown): v is Record<string, string> =>
  typeof v === "object" && v !== null && "other" in v && Object.values(v).every((x) => typeof x === "string");

type Leaf = { path: string; en: unknown; ru: unknown };

function walk(path: string, en: unknown, ru: unknown, out: Leaf[], problems: string[]) {
  if (isPlural(en)) {
    if (!isPlural(ru)) problems.push(`${path}: English is a plural, Russian is not`);
    else for (const form of ["one", "few", "many", "other"]) if (!(form in ru)) problems.push(`${path}: Russian plural has no ${form}`);
    return;
  }
  if (typeof en === "object" && en !== null) {
    if (typeof ru !== "object" || ru === null) {
      problems.push(`${path}: Russian is not an object`);
      return;
    }
    const enKeys = Object.keys(en).sort();
    const ruKeys = Object.keys(ru).sort();
    for (const k of enKeys) if (!ruKeys.includes(k)) problems.push(`${path}.${k}: missing in Russian`);
    for (const k of ruKeys) if (!enKeys.includes(k)) problems.push(`${path}.${k}: only in Russian`);
    for (const k of enKeys) if (ruKeys.includes(k)) walk(`${path}.${k}`, (en as Tree)[k], (ru as Tree)[k], out, problems);
    return;
  }
  out.push({ path, en, ru });
}

function leavesOf(): { leaves: Leaf[]; problems: string[] } {
  const leaves: Leaf[] = [];
  const problems: string[] = [];
  for (const [name, en, ru] of PAIRS) walk(name, en, ru, leaves, problems);
  return { leaves, problems };
}

describe("the lesson copy's English and Russian twins (0364)", () => {
  it("have the same keys at every depth", () => {
    const { leaves, problems } = leavesOf();
    expect(problems).toEqual([]);
    // Not a pass over nothing: every module has strings.
    expect(leaves.length).toBeGreaterThan(300);
  });

  it("hold strings only: no function, so the page can send them as JSON", () => {
    const { leaves } = leavesOf();
    const notStrings = leaves.filter((l) => typeof l.en !== "string" || typeof l.ru !== "string").map((l) => l.path);
    expect(notStrings).toEqual([]);
  });

  it("put every placeholder of an English template in its Russian twin, and add none", () => {
    const { leaves } = leavesOf();
    const templated = leaves.filter((l) => templateSlots(String(l.en)).length > 0);
    expect(templated.length).toBeGreaterThan(10);
    const wrong = leaves
      .filter((l) => templateSlots(String(l.en)).sort().join() !== templateSlots(String(l.ru)).sort().join())
      .map((l) => `${l.path}: ${String(l.en)} / ${String(l.ru)}`);
    expect(wrong).toEqual([]);
  });

  it("translate every string, apart from names and number-only templates", () => {
    const { leaves } = leavesOf();
    const same = leaves.filter((l) => l.en === l.ru);
    const unexplained = same.filter((l) => !SAME_IN_BOTH.has(String(l.en)) && !numericOnly(String(l.en))).map((l) => l.path);
    expect(unexplained).toEqual([]);
    // The allow-list is used, so the check above is not passing by matching nothing.
    expect(same.map((l) => l.path)).toEqual(
      expect.arrayContaining(["signupOfferCopy.emailLabel", "contentsCopy.notebook", "writingCopy.counter"]),
    );
  });

  it("the Russian is Russian: every string that is not on the allow-list has Cyrillic in it", () => {
    const { leaves } = leavesOf();
    const latinOnly = leaves
      .map((l) => String(l.ru))
      .filter((s) => !SAME_IN_BOTH.has(s) && !numericOnly(s) && !/[а-яё]/i.test(s));
    expect(latinOnly).toEqual([]);
  });
});

const NONE: LessonCopyNeeds = { voice: false, writing: false, askTeacher: false, signedIn: false, whatsNext: false };
const ALL: LessonCopyNeeds = { voice: true, writing: true, askTeacher: true, signedIn: true, whatsNext: true };

describe("lessonCopyPayload: what the lesson page sends (0364)", () => {
  it("sends nothing for English: every client component has its English already", () => {
    expect(lessonCopyPayload("en", NONE)).toBeNull();
    expect(lessonCopyPayload("en", ALL)).toBeNull();
  });

  it("a signed-out lesson with no voice task, writing task or teacher gets no voice, writing, ask-the-teacher or Save-chip strings", () => {
    const payload = lessonCopyPayload("ru", NONE)!;
    expect(Object.keys(payload).sort()).toEqual(["completion", "contents", "courseComplete", "player", "signupOffer", "theory"]);
    for (const absent of ["voice", "voiceAnalysis", "writing", "askTeacher", "selectionSave", "savedWord", "lessonNote", "notebookLink", "whatsNextLink"]) {
      expect(payload, absent).not.toHaveProperty(absent);
    }
    expect(payload.player?.submit).toBe("Проверить");
  });

  it("each section travels when the page can draw it, and the sign-up offer only to a visitor", () => {
    expect(Object.keys(lessonCopyPayload("ru", ALL)!).sort()).toEqual([
      "askTeacher",
      "completion",
      "contents",
      "courseComplete",
      "lessonNote",
      "notebookLink",
      "player",
      "savedWord",
      "selectionSave",
      "theory",
      "voice",
      "voiceAnalysis",
      "whatsNextLink",
      "writing",
    ]);
    expect(Object.keys(lessonCopyPayload("ru", { ...NONE, voice: true })!)).toEqual(expect.arrayContaining(["voice", "voiceAnalysis", "notebookLink"]));
    expect(Object.keys(lessonCopyPayload("ru", { ...NONE, writing: true })!)).toContain("writing");
    expect(Object.keys(lessonCopyPayload("ru", { ...NONE, askTeacher: true })!)).toContain("askTeacher");
    expect(Object.keys(lessonCopyPayload("ru", { ...NONE, whatsNext: true })!)).toContain("whatsNextLink");
    expect(lessonCopyPayload("ru", { ...NONE, signedIn: true })).not.toHaveProperty("signupOffer");
  });

  it("is plain JSON: it survives a round trip unchanged", () => {
    const payload = lessonCopyPayload("ru", ALL);
    expect(JSON.parse(JSON.stringify(payload))).toEqual(payload);
  });
});
