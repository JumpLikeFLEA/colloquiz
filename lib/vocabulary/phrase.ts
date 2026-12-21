import { collapseAndTrimPhrase } from "../notebook/selectionPhrase";
import { trimNote } from "../notebook/noteForm";

/**
 * VOC-002 (docs/decisions/0332 section 3): the Vocabulary word rule, mirrored from migration 136's
 * `vocab_phrase_error`. SQL decides; this lets the chip and the forms refuse early and say why.
 * The two are held to one list of cases, a marked block in supabase/verify/136_vocabulary.sql
 * that both the verify script and phrase.test.ts assert.
 */
export const VOCAB_PHRASE_MAX_CHARS = 40;
export const VOCAB_PHRASE_MAX_WORDS = 5;
export const VOCAB_NOTE_MAX = 500;
export const VOCAB_CONTEXT_MAX = 400;
export const VOCAB_TRANSLATION_MAX = 100;
/** `vocab_word_limit()` (136): words per learner. */
export const VOCAB_WORD_CAP = 1000;

export type VocabPhraseError = "empty" | "too_long" | "too_many_words";

/** The separators between words: `_notebook_trim`'s seven characters (112). */
const SEPARATORS = /[ \t\n\v\f\r ]+/u;

/** A token made only of these is not a word (0332 section 3; the same string is in 136). */
export const NOT_A_WORD = "-–—―‒•·▪◦‣*\"'«»“”„‘’‚‹›`()[]{}<>.,;:!?…/&+";
const NOT_A_WORD_SET = new Set([...NOT_A_WORD]);

/**
 * Every write path passes the text through this first: `selectionPhrase`'s whitespace collapse
 * and edge trimming (0254), without its extension to whole words or its 200-character limit.
 */
export function vocabPhrase(text: string): string {
  return collapseAndTrimPhrase(text);
}

function countsAsWord(token: string): boolean {
  for (const ch of token) if (!NOT_A_WORD_SET.has(ch)) return true;
  return false;
}

/** How many words the rule counts in this text (VOC-006: the edit form's counter). */
export function phraseWordCount(phrase: string): number {
  return trimNote(phrase).split(SEPARATORS).filter((t) => t !== "" && countsAsWord(t)).length;
}

/** The error `vocab_phrase_error` returns for this text, or null when it is a word. */
export function phraseError(phrase: string): VocabPhraseError | null {
  const s = trimNote(phrase);
  const words = phraseWordCount(s);
  if (words === 0) return "empty";
  if ([...s].length > VOCAB_PHRASE_MAX_CHARS) return "too_long";
  if (words > VOCAB_PHRASE_MAX_WORDS) return "too_many_words";
  return null;
}

/**
 * JavaScript's `\s`, spelled out, so `_vocab_space` in 136 can list the same characters: the
 * stored context sentence and the cache's `sentence_hash` are taken after this.
 */
const JS_SPACE = "\t\n\v\f\r    -     　﻿";
const SPACE_RUN = new RegExp(`[${JS_SPACE}]+`, "gu");

/** The lesson sentence as stored: whitespace runs to one space, both ends trimmed. */
export function vocabContext(text: string): string {
  return text.replace(SPACE_RUN, " ").replace(/^ | $/g, "");
}
