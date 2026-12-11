import type { BlockGroup } from "../lessons/chapterGroups";
import type { LessonBlock, LessonDocument } from "../lessons/parseLessonDocument";
import type { ChapterOutline } from "./contents";

/**
 * PLAY-027 (docs/decisions/0310 Decisions 2 and 6) — a lesson's steps beyond
 * its exercises: its audio clips. Its own module, used by the player only, so
 * the modules the lesson page shares with the Studio preview stay as they
 * were (changing `contents.ts` split the lesson's entry chunk, 0312).
 */

/** An audio clip: a top-level theory block of type "audio", the same reading
 * as `_audio_block_ids` (migration 126), so the player counts the clips
 * `lesson_completion()` and `published_audio_count` count. */
export function isAudioBlock(block: LessonBlock): boolean {
  return block.kind === "theory" && block.type === "audio";
}

/** How many of the lesson's clips are in `heard`, out of how many it has.
 * An id in `heard` that is not a clip of this document is not counted. */
export function clipProgress(document: LessonDocument, heard: ReadonlySet<string>): { answered: number; total: number } {
  const clips = document.filter(isAudioBlock);
  return { answered: clips.filter((b) => heard.has(b.id)).length, total: clips.length };
}

/** `chapterOutline`'s rows with each chapter's clips added as steps: `total`
 * gains its clips, `answered` the heard ones. */
export function withChapterClips(
  rows: readonly ChapterOutline[],
  groups: readonly BlockGroup[],
  heard: ReadonlySet<string>,
): ChapterOutline[] {
  return rows.map((row) => {
    const group = groups.find((g) => g.heading?.id === row.id);
    const clips = group ? clipProgress(group.blocks, heard) : { answered: 0, total: 0 };
    return { ...row, answered: row.answered + clips.answered, total: row.total + clips.total };
  });
}
