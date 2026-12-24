import { describe, expect, it } from "vitest";
import { fix, own, summary, word } from "./fixtures";
import { notebookFileName, notebookTextFile } from "./textFile";

const now = new Date("2026-11-25T08:00:00Z");

describe("notebookTextFile", () => {
  it("writes every part in 0236's format, oldest course first; own notes are not listed", () => {
    const text = notebookTextFile({
      lang: "en",
      now,
      summaries: [
        summary({ submissionId: "t1", courseTitle: "Future Imperfect", lessonTitle: "Vocabulary", kind: "first", summary: "A clear story.", goal: "Use two linkers.", takenAt: "2026-11-12T10:00:00Z" }),
        summary({ submissionId: "t2", courseTitle: "Future Imperfect", lessonTitle: "Review", kind: "final", summary: "Smoother now.", nextStep: "Try the past perfect.", takenAt: "2026-11-20T10:00:00Z" }),
      ],
      entries: [
        own("an own note", { courseId: "c1", courseTitle: "Future Imperfect", createdAt: "2026-11-13T10:00:00Z" }),
        fix({ courseId: "c1", courseTitle: "Future Imperfect", quote: "I have went", correction: "I went" }),
      ],
      words: [
        word("be about to", { courseId: "c2", courseTitle: "Small Talk", translation: "собираться", context: "I'm about to go.", createdAt: "2026-11-15T10:00:00Z" }),
        word("on second thought", {
          courseId: "c1",
          courseTitle: "Future Imperfect",
          translation: "если подумать",
          note: "Use it to change my mind.\nAlso: on reflection",
          createdAt: "2026-11-13T10:00:00Z",
        }),
        word("declutter", { courseId: "c1", courseTitle: "Future Imperfect", createdAt: "2026-11-12T10:00:00Z" }),
        word("the thing my teacher said about putting things off", {
          courseId: null,
          courseTitle: null,
          origin: "import",
          fitsRule: false,
          createdAt: "2026-11-01T10:00:00Z",
        }),
      ],
    });
    expect(text).toBe(
      [
        "﻿FLOYD · NOTEBOOK",
        "2026-11-25",
        "",
        "== SUMMARIES ==",
        "Future Imperfect · Review · 20 Nov 2026",
        "Smoother now.",
        "Next step: Try the past perfect.",
        "AI feedback can be wrong. It is not a grade.",
        "",
        "Future Imperfect · Vocabulary · 12 Nov 2026",
        "A clear story.",
        "Goal: Use two linkers.",
        "AI feedback can be wrong. It is not a grade.",
        "",
        "== VOCABULARY ==",
        "Future Imperfect",
        "- declutter",
        "- on second thought — если подумать",
        "  Note: Use it to change my mind.",
        "  Also: on reflection",
        "",
        "Small Talk",
        "- be about to — собираться",
        '  "I\'m about to go."',
        "",
        "Not from a course",
        "- the thing my teacher said about putting things off (not in the Quiz: over 5 words)",
        "",
        "== FIXES ==",
        "Future Imperfect",
        '- You said: "I have went"',
        '  Better: "I went"',
        "",
      ].join("\n"),
    );
    expect(text).not.toContain("an own note");
  });

  it("PROG-025: a fix with an explanation gets a Why line, its own line breaks kept; one without, none", () => {
    const entries = [
      fix({ id: "f1", courseId: "c1", courseTitle: "C", quote: "I have went", correction: "I went", explanation: "Past simple.\nA finished time.", createdAt: "2026-11-01T10:00:00Z" }),
      fix({ id: "f2", courseId: "c1", courseTitle: "C", quote: "He go", correction: "He goes", createdAt: "2026-11-02T10:00:00Z" }),
    ];
    const en = notebookTextFile({ lang: "en", now, summaries: [], entries, words: [] });
    expect(en).toContain(['- You said: "I have went"', '  Better: "I went"', "  Why: Past simple.", "  A finished time.", '- You said: "He go"', '  Better: "He goes"', ""].join("\n"));
    const ru = notebookTextFile({ lang: "ru", now, summaries: [], entries: [entries[0]], words: [] });
    expect(ru).toContain("  Почему: Past simple.\n  A finished time.\n");
  });

  it("keeps Cyrillic intact and uses Russian headings", () => {
    const text = notebookTextFile({
      lang: "ru",
      now,
      summaries: [summary({ courseTitle: "Будущее", lessonTitle: "Словарь", summary: "Вы рассказали историю.", goal: null, takenAt: "2026-11-12T10:00:00Z" })],
      entries: [],
      words: [
        word("just in case", { courseTitle: "Будущее", translation: "на всякий случай", note: "запомнить" }),
        word("a long imported note over the word rule", { courseTitle: "Будущее", fitsRule: false, origin: "import", createdAt: "2026-11-02T10:00:00Z" }),
      ],
    });
    expect(text.startsWith("﻿FLOYD · БЛОКНОТ\n2026-11-25\n")).toBe(true);
    expect(text).toContain("== РАЗБОРЫ ==\nБудущее · Словарь · 12 нояб. 2026 г.\nВы рассказали историю.\nИИ-разбор может ошибаться и не является оценкой.\n");
    expect(text).toContain(
      "== СЛОВАРЬ ==\nБудущее\n- just in case — на всякий случай\n  Заметка: запомнить\n- a long imported note over the word rule (не в квизе: больше 5 слов)\n",
    );
    expect(text).not.toContain("== ИСПРАВЛЕНИЯ ==");
    // Encodes to UTF-8 with the BOM's three bytes first, and round-trips unchanged.
    const bytes = new TextEncoder().encode(text);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)).toBe(text);
  });

  it("VOC-014: a word with a meaning and an example lists both after the sentence and before the note, in EN and RU", () => {
    const words = [
      word("be about to", {
        courseTitle: "Small Talk",
        translation: "собираться",
        context: "I'm about to go.",
        meaning: "to be going to do something very soon",
        example: "The film is about to start.",
        note: "запомнить",
        createdAt: "2026-11-02T10:00:00Z",
      }),
      word("declutter", { courseTitle: "Small Talk", translation: "разобрать хлам", createdAt: "2026-11-03T10:00:00Z" }),
    ];
    const en = notebookTextFile({ lang: "en", now, summaries: [], entries: [], words });
    expect(en).toContain(
      [
        "== VOCABULARY ==",
        "Small Talk",
        "- be about to — собираться",
        '  "I\'m about to go."',
        "  Meaning: to be going to do something very soon",
        '  Example: "The film is about to start."',
        "  Note: запомнить",
        "- declutter — разобрать хлам",
        "",
      ].join("\n"),
    );
    const ru = notebookTextFile({ lang: "ru", now, summaries: [], entries: [], words });
    expect(ru).toContain(
      [
        "- be about to — собираться",
        '  "I\'m about to go."',
        "  Значение: to be going to do something very soon",
        '  Пример: "The film is about to start."',
        "  Заметка: запомнить",
        "- declutter — разобрать хлам",
        "",
      ].join("\n"),
    );
  });

  it("VOC-014: a word with neither a meaning nor an example prints neither line", () => {
    const words = [word("declutter", { courseTitle: "Small Talk", translation: "разобрать хлам", context: "Time to declutter." })];
    for (const lang of ["en", "ru"] as const) {
      const text = notebookTextFile({ lang, now, summaries: [], entries: [], words });
      expect(text).toMatch(/- declutter — разобрать хлам\n {2}"Time to declutter\."\n$/);
      expect(text).not.toMatch(/Meaning|Example|Значение|Пример/);
    }
  });

  it("leaves out empty sections, own notes and a summary with nothing to draw", () => {
    const text = notebookTextFile({ lang: "en", now, entries: [own("not listed")], words: [], summaries: [summary({ summary: " ", goal: null })] });
    expect(text).toBe("﻿FLOYD · NOTEBOOK\n2026-11-25\n");
  });
});

describe("notebookFileName", () => {
  it("names the file by the UTC date", () => {
    expect(notebookFileName(new Date("2026-11-25T23:30:00Z"))).toBe("alina-cher-notebook-2026-11-25.txt");
  });
});
