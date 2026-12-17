import { describe, expect, it } from "vitest";
import { OPENS_STORAGE_KEY, parseOpens, recordAnonOpen, withOpen } from "./anonOpens";
import { anonAttemptSummary, anonLastOpenedSlug, anonStoreSnapshot, LISTENS_KEY, parseAnonSnapshot, parseListenPairs } from "./anonProgress";
import { LISTENS_STORAGE_KEY, parseListens } from "./anonListens";
import { ATTEMPT_STORAGE_KEY, type StoredAttempt } from "./attemptStore";

function attempt(version: string, block: string, earned: number, possible = 1): StoredAttempt {
  return {
    attemptId: `${version}-${block}-${earned}`,
    lessonVersionId: version,
    blockId: block,
    earned,
    possible,
    recordedAt: "2026-10-19T00:00:00.000Z",
  };
}

const lessons = [
  { slug: "a", versionId: "va", itemCount: 2, audioCount: 0 },
  { slug: "b", versionId: "vb", itemCount: 0, audioCount: 0 },
  { slug: "c", versionId: "vc", itemCount: 3, audioCount: 0 },
];

describe("anonAttemptSummary", () => {
  it("is empty for a fresh browser", () => {
    expect(anonAttemptSummary(lessons, [], [], [])).toEqual({});
  });

  it("completes a lesson when every exercise has an attempt, scoring the best per block", () => {
    const attempts = [attempt("va", "x", 0), attempt("va", "x", 1), attempt("va", "y", 0)];
    expect(anonAttemptSummary(lessons, attempts, [], []).a).toEqual({
      bestPercent: 50,
      complete: true,
      exercisesAnswered: 2,
      exercisesTotal: 2,
    });
  });

  it("reports a partly answered lesson with no score", () => {
    expect(anonAttemptSummary(lessons, [attempt("vc", "x", 1)], [], []).c).toEqual({
      bestPercent: null,
      complete: false,
      exercisesAnswered: 1,
      exercisesTotal: 3,
    });
  });

  it("counts a theory-only lesson only once it was opened here", () => {
    expect(anonAttemptSummary(lessons, [], [], []).b).toBeUndefined();
    expect(anonAttemptSummary(lessons, [], ["vb"], []).b).toEqual({
      bestPercent: null,
      complete: true,
      exercisesAnswered: 0,
      exercisesTotal: 0,
    });
  });

  it("ignores attempts on another version of the lesson", () => {
    expect(anonAttemptSummary(lessons, [attempt("old", "x", 1), attempt("old", "y", 1)], [], []).a).toBeUndefined();
  });
});

describe("anonAttemptSummary with clips (PLAY-027, 0310 Decision 4)", () => {
  const clips = [
    { slug: "mixed", versionId: "vm", itemCount: 1, audioCount: 2 },
    { slug: "audio", versionId: "vo", itemCount: 0, audioCount: 2 },
  ];
  const heard = (version: string, ...blocks: string[]) => blocks.map((blockId) => ({ lessonVersionId: version, blockId }));

  it("a mixed lesson with every exercise answered but a clip unheard is not complete and has no score", () => {
    expect(anonAttemptSummary(clips, [attempt("vm", "x", 1)], ["vm"], heard("vm", "a1")).mixed).toEqual({
      bestPercent: null,
      complete: false,
      exercisesAnswered: 1,
      exercisesTotal: 1,
    });
  });

  it("completes once every clip is heard too (positive control)", () => {
    expect(anonAttemptSummary(clips, [attempt("vm", "x", 1)], [], heard("vm", "a1", "a2")).mixed).toEqual({
      bestPercent: 100,
      complete: true,
      exercisesAnswered: 1,
      exercisesTotal: 1,
    });
  });

  it("an audio-only lesson: opening it is not enough; every clip heard is", () => {
    expect(anonAttemptSummary(clips, [], ["vo"], []).audio).toBeUndefined();
    expect(anonAttemptSummary(clips, [], [], heard("vo", "a1", "a2")).audio).toEqual({
      bestPercent: null,
      complete: true,
      exercisesAnswered: 0,
      exercisesTotal: 0,
    });
  });

  it("listens on another version, or a repeat of one clip, do not complete it", () => {
    expect(anonAttemptSummary(clips, [], [], heard("old", "a1", "a2")).audio).toBeUndefined();
    expect(anonAttemptSummary(clips, [], [], heard("vo", "a1", "a1")).audio?.complete).toBe(false);
  });
});

describe("anonAttemptSummary: a clip heard means started (PROG-027, 0330, as migration 135)", () => {
  const clips = [
    { slug: "mixed", versionId: "vm", itemCount: 2, audioCount: 1 },
    { slug: "audio", versionId: "vo", itemCount: 0, audioCount: 2 },
    { slug: "ex", versionId: "ve", itemCount: 1, audioCount: 0 },
  ];
  const heard = (version: string, ...blocks: string[]) => blocks.map((blockId) => ({ lessonVersionId: version, blockId }));
  const started = (total: number) => ({ bestPercent: null, complete: false, exercisesAnswered: 0, exercisesTotal: total });

  it("an audio-only lesson with 1 of 2 clips heard is present and not complete", () => {
    expect(anonAttemptSummary(clips, [], [], heard("vo", "a1")).audio).toEqual(started(0));
  });

  it("a mixed lesson with its clip heard and no exercise answered is present; exercises_* count exercises only", () => {
    expect(anonAttemptSummary(clips, [], [], heard("vm", "a1")).mixed).toEqual(started(2));
  });

  it("denials: nothing heard, a clip of another version, an exercise-only lesson merely opened", () => {
    expect(anonAttemptSummary(clips, [], ["vo", "ve"], [])).toEqual({});
    expect(anonAttemptSummary(clips, [], [], heard("old", "a1")).audio).toBeUndefined();
  });
});

describe("anonLastOpenedSlug", () => {
  it("finds the most recently opened lesson of this course", () => {
    expect(anonLastOpenedSlug(lessons, ["va", "other", "vc", "foreign"])).toBe("c");
  });
  it("is null when none of the course was opened", () => {
    expect(anonLastOpenedSlug(lessons, ["foreign"])).toBeNull();
    expect(anonLastOpenedSlug(lessons, [])).toBeNull();
  });
});

describe("opens store", () => {
  it("moves a reopened version to the end and caps the list", () => {
    expect(withOpen(["a", "b", "c"], "a")).toEqual(["b", "c", "a"]);
    const many = Array.from({ length: 250 }, (_, i) => `v${i}`);
    const capped = withOpen(many, "new");
    expect(capped).toHaveLength(200);
    expect(capped[capped.length - 1]).toBe("new");
  });

  it("round-trips through a backend and survives garbage", () => {
    const mem = new Map<string, string>();
    const backend = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    recordAnonOpen("v1", backend);
    recordAnonOpen("v2", backend);
    expect(parseOpens(mem.get(OPENS_STORAGE_KEY) ?? null)).toEqual(["v1", "v2"]);
    expect(parseOpens("not json")).toEqual([]);
    expect(parseOpens(JSON.stringify({ version: 9, opens: ["x"] }))).toEqual([]);
    expect(parseOpens(null)).toEqual([]);
  });

  it("never throws when storage does", () => {
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(() => recordAnonOpen("v1", throwing)).not.toThrow();
    expect(() => recordAnonOpen("v1", null)).not.toThrow();
  });
});

describe("snapshot", () => {
  it("joins and splits the three stores", () => {
    const stored = {
      [ATTEMPT_STORAGE_KEY]: JSON.stringify({ version: 1, attempts: [attempt("va", "x", 1)] }),
      [OPENS_STORAGE_KEY]: JSON.stringify({ version: 1, opens: ["vb"] }),
      [LISTENS_STORAGE_KEY]: JSON.stringify({ version: 1, listens: [{ lessonVersionId: "vb", blockId: "a1" }] }),
    } as Record<string, string>;
    const snap = anonStoreSnapshot((k) => stored[k] ?? null);
    const parsed = parseAnonSnapshot(snap);
    expect(parsed.attempts).toHaveLength(1);
    expect(parsed.opens).toEqual(["vb"]);
    expect(parsed.listens).toEqual([{ lessonVersionId: "vb", blockId: "a1" }]);
  });

  it("is empty for empty stores", () => {
    expect(parseAnonSnapshot(anonStoreSnapshot(() => null))).toEqual({ attempts: [], opens: [], listens: [] });
  });
});

describe("the copied listens parse (PLAY-027, 0312)", () => {
  it("reads anonListens' key, and agrees with parseListens on valid and broken entries", () => {
    expect(LISTENS_KEY).toBe(LISTENS_STORAGE_KEY);
    const raw = JSON.stringify({
      version: 1,
      listens: [{ lessonVersionId: "v1", blockId: "a1" }, { lessonVersionId: "v1" }, null, { lessonVersionId: "", blockId: "x" }, { lessonVersionId: "v2", blockId: "a2" }],
    });
    expect(parseListenPairs(raw)).toEqual(parseListens(raw));
    expect(parseListenPairs("nope")).toEqual([]);
    expect(parseListenPairs(JSON.stringify({ version: 2, listens: [] }))).toEqual([]);
  });
});
