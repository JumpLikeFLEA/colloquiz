import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CEFR_LEVELS } from "./courseLevels";

describe("CEFR_LEVELS", () => {
  it("is the six CEFR levels plus B1+ (0294), in ascending order", () => {
    expect(CEFR_LEVELS).toEqual(["A1", "A2", "B1", "B1+", "B2", "C1", "C2"]);
  });

  it("matches the latest courses_level_check CHECK constraint verbatim", () => {
    // Re-derived from the source file rather than re-typed, so this test
    // actually catches drift between the two instead of restating the same
    // literal twice. The latest migration that defines the constraint wins.
    const dir = path.resolve(__dirname, "..", "supabase", "migrations");
    const latest = readdirSync(dir)
      .filter((f) => /^\d{3}_.*\.sql$/.test(f))
      .sort()
      .filter((f) => /ADD CONSTRAINT courses_level_check/.test(readFileSync(path.join(dir, f), "utf-8")))
      .pop();
    expect(latest).toBe("122_level_b1_plus.sql");
    const migration = readFileSync(path.join(dir, latest!), "utf-8");
    const match = migration.match(/CHECK \(level IN \(([^)]+)\)\)/);
    expect(match).not.toBeNull();
    const levelsInMigration = match![1].split(",").map((s) => s.trim().replace(/'/g, ""));
    expect(levelsInMigration).toEqual([...CEFR_LEVELS]);
  });
});
