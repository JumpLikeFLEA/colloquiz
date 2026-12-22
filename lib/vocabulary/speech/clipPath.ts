import { createHash, randomUUID } from "node:crypto";

/**
 * Where a clip lives in the `vocab-audio` bucket (0332 section 4.4, docs/decisions/0350,
 * migration 144). Server only (node:crypto).
 *
 * - A word highlighted in lesson text (`lesson_text`) shares one clip per phrase and voice, at
 *   `shared/<sha256(phrase_key:voice)>.mp3`: 144's `_vocab_shared_audio_path`, which
 *   `vocab_fill_audio` checks, so the two must agree (the path cases in clipPath.test.ts are
 *   asserted in supabase/verify/144_vocab_speech.sql too).
 * - Any other word gets its own clip at `private/<random uuid>.mp3`, referenced by that word only.
 */
export function sharedClipPath(phraseKey: string, voice: string): string {
  return `shared/${createHash("sha256").update(`${phraseKey}:${voice}`, "utf8").digest("hex")}.mp3`;
}

export function newPrivateClipPath(): string {
  return `private/${randomUUID()}.mp3`;
}

const PRIVATE = /^private\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp3$/;

/** Only a private clip is ever removed with its word or account; a shared one is kept. */
export function isPrivateClipPath(path: string | null | undefined): path is string {
  return typeof path === "string" && PRIVATE.test(path);
}

/** Whether a word of this origin uses the shared store. */
export function usesSharedClip(origin: string): boolean {
  return origin === "lesson_text";
}
