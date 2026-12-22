/**
 * The public URL of a Vocabulary clip (VOC-004, docs/decisions/0350 Decision 8): the one place it
 * is built, for ▶ and for the account export alike, so a change of the Supabase host (a custom
 * domain) is one edit. The bucket is public (migration 144), so the URL needs no token.
 *
 * Safe in a client component: NEXT_PUBLIC_SUPABASE_URL is inlined at build time.
 */
export const VOCAB_AUDIO_BUCKET = "vocab-audio";

export function vocabClipUrl(audioKey: string | null | undefined, base = process.env.NEXT_PUBLIC_SUPABASE_URL): string | null {
  if (!audioKey || !base) return null;
  const path = audioKey.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${VOCAB_AUDIO_BUCKET}/${path}`;
}
