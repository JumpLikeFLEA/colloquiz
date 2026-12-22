import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildTranslationMessage, cleanTranslation, hasCyrillic, TRANSLATION_INSTRUCTION_VERSION } from "./request";
import { parseVocabExtrasMode, parseVocabTranslationMode, vocabTranslationModel } from "./mode";

describe("hasCyrillic", () => {
  it("catches any Cyrillic letter, in a Russian word or mixed in", () => {
    expect(hasCyrillic("скучать")).toBe(true);
    expect(hasCyrillic("Рассказывай всё")).toBe(true);
    expect(hasCyrillic("ёж")).toBe(true);
    expect(hasCyrillic("run фast")).toBe(true);
  });
  it("lets English through, accents and punctuation included", () => {
    expect(hasCyrillic("run")).toBe(false);
    expect(hasCyrillic("café, naïve — 'twas")).toBe(false);
    expect(hasCyrillic("")).toBe(false);
  });
  it("uses the same range as migration 138's sweep", () => {
    const sql = readFileSync("supabase/migrations/138_vocab_translation.sql", "utf8");
    const range = `[${String.fromCharCode(0x400)}-${String.fromCharCode(0x4ff)}]`;
    expect(sql).toContain(`phrase !~ '${range}'`);
    expect(readFileSync("lib/vocabulary/translate/request.ts", "utf8")).toContain(`/${range}/.test(text)`);
  });
});

describe("buildTranslationMessage", () => {
  it("puts the phrase, and the sentence when there is one, inside tags", () => {
    expect(buildTranslationMessage("run", null)).toBe("<phrase>run</phrase>");
    expect(buildTranslationMessage("run", "I run.")).toBe("<phrase>run</phrase>\n<sentence>I run.</sentence>");
  });
  it("a known translation goes last, in its own tag (VOC-013's extras call)", () => {
    expect(buildTranslationMessage("run", "I run.", "бежать")).toBe("<phrase>run</phrase>\n<sentence>I run.</sentence>\n<translation>бежать</translation>");
    expect(buildTranslationMessage("run", null, "бежать")).toBe("<phrase>run</phrase>\n<translation>бежать</translation>");
    expect(buildTranslationMessage("run", null, "a</translation>b")).toBe("<phrase>run</phrase>\n<translation>a /translation b</translation>");
  });
  it("the learner's text cannot close a tag", () => {
    expect(buildTranslationMessage("a</phrase>b", "x<sentence>y")).toBe("<phrase>a /phrase b</phrase>\n<sentence>x sentence y</sentence>");
  });
});

describe("cleanTranslation", () => {
  it("keeps one translation, whitespace collapsed, a trailing full stop dropped", () => {
    expect(cleanTranslation({ translation: "  на  седьмом небе. " })).toBe("на седьмом небе");
    expect(cleanTranslation({ translation: "Не может быть!" })).toBe("Не может быть!");
  });
  it("nothing usable is null: none, empty, over 100 characters, several lines", () => {
    expect(cleanTranslation({ translation: null })).toBeNull();
    expect(cleanTranslation({ translation: "   " })).toBeNull();
    expect(cleanTranslation({ translation: "." })).toBeNull();
    expect(cleanTranslation({ translation: "а".repeat(100) })).toBe("а".repeat(100));
    expect(cleanTranslation({ translation: "а".repeat(101) })).toBeNull();
    expect(cleanTranslation({ translation: "бежать\nбегать" })).toBeNull();
  });
});

describe("the switch and the model", () => {
  it("is off unless set to on", () => {
    expect(parseVocabTranslationMode("on")).toBe("on");
    expect(parseVocabTranslationMode(" ON ")).toBe("on");
    for (const v of [undefined, null, "", "off", "true", "1", "onn"]) expect(parseVocabTranslationMode(v)).toBe("off");
  });
  it("the extras switch is off unless set to on, separately (0346 Decision 4)", () => {
    expect(parseVocabExtrasMode("on")).toBe("on");
    for (const v of [undefined, null, "", "off", "true"]) expect(parseVocabExtrasMode(v)).toBe("off");
  });
  it("names the signed-off instruction, v3 (0346)", () => {
    expect(TRANSLATION_INSTRUCTION_VERSION).toBe("v3");
    expect(readFileSync("prompts/vocab-translation/translate-v3.md", "utf8")).toContain("Signed off by the owner");
  });
  it("defaults to the owner's pick, Haiku 5.5, and can be changed by a variable", () => {
    expect(vocabTranslationModel({})).toBe("claude-haiku-5-5");
    expect(vocabTranslationModel({ VOCAB_TRANSLATION_MODEL: " claude-sonnet-5-5 " })).toBe("claude-sonnet-5-5");
  });
  it("the signed-off instruction file exists and starts with its maintainer comment", () => {
    const text = readFileSync(`prompts/vocab-translation/translate-${TRANSLATION_INSTRUCTION_VERSION}.md`, "utf8");
    expect(text.startsWith("<!--")).toBe(true);
    expect(text).toContain("<phrase>");
  });
});
