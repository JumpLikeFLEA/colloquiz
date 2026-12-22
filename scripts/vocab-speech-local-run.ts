/**
 * VOC-004's local run with the real Google key (owner, 2026-12-22, docs/decisions/0350 Decision 10).
 * Everything runs against the LOCAL Supabase stack; it refuses any other URL. It spends real
 * characters at Google (three short phrases, inside the free tier).
 *
 *   LOCAL_API_URL=http://127.0.0.1:54321 LOCAL_SERVICE_KEY=... \
 *   NODE_PATH=node_modules/next/dist/compiled \
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/vocab-speech-local-run.ts
 *
 * `server-only` is not an installed package here; Next ships it under dist/compiled, and
 * `--conditions=react-server` picks its empty entry, so lib/vocabulary/speech/server.ts loads
 * outside Next. Run from PowerShell on `D:\`. GOOGLE_TTS_API_KEY comes from .env.local.
 *
 * Seeds two learners, a course and three words, then, each printed as a JSON line:
 *   A  a's lesson_text "run": claimed, voiced by Google, uploaded to shared/, and filled on every
 *      lesson_text word with that phrase (b's too)
 *   B  b's lesson_text "run": already filled by A, so skipped with NO Google call (googleCalls
 *      stays 1)
 *   C  a's typed "break the ice": voiced to a private path, that word only
 *   D  every clip is served at its public URL as audio/mpeg with the uploaded size
 *   E  the ledger holds two google rows whose characters are the two phrases' lengths
 *   F  the private clip removed through the Storage API is gone from its URL; the shared one stays
 * It deletes what it seeded at the end (rows, objects, its ledger rows).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createUsageRecorder } from "../lib/costs/ledgerServer";
import { newPrivateClipPath, sharedClipPath } from "../lib/vocabulary/speech/clipPath";
import { VOCAB_AUDIO_BUCKET, vocabClipUrl } from "../lib/vocabulary/speech/clipUrl";
import { VOCAB_VOICE } from "../lib/vocabulary/speech/mode";
import { voiceWord, type SpeechDeps } from "../lib/vocabulary/speech/pipeline";
import { createClipStorage, createSpeechStore, synthesizeWithGoogle } from "../lib/vocabulary/speech/server";

const URL = process.env.LOCAL_API_URL ?? "";
const SERVICE = process.env.LOCAL_SERVICE_KEY ?? "";
const host = (() => {
  try {
    return new globalThis.URL(URL).hostname;
  } catch {
    return "";
  }
})();
if (!["127.0.0.1", "localhost"].includes(host) || !SERVICE) {
  throw new Error("refusing to run: LOCAL_API_URL must be a loopback URL, with LOCAL_SERVICE_KEY");
}
if (!process.env.GOOGLE_TTS_API_KEY) throw new Error("GOOGLE_TTS_API_KEY must be set");

const admin: SupabaseClient = createClient(URL, SERVICE, { auth: { persistSession: false } });
const say = (o: Record<string, unknown>) => console.log(JSON.stringify(o));
const must = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

async function main() {
  const started = new Date().toISOString();
  let googleCalls = 0;
  const deps: SpeechDeps = {
    mode: "on",
    voice: VOCAB_VOICE,
    store: createSpeechStore(admin),
    storage: createClipStorage(admin),
    synthesize: async (text) => {
      googleCalls += 1;
      return synthesizeWithGoogle(text, VOCAB_VOICE);
    },
    sharedPath: sharedClipPath,
    newPrivatePath: newPrivateClipPath,
    recordUsage: createUsageRecorder(admin),
  };

  const users: string[] = [];
  for (const tag of ["a", "b"]) {
    const { data, error } = await admin.auth.admin.createUser({ email: `v004-${tag}-${Date.now()}@verify.test`, email_confirm: true });
    if (error || !data.user) throw new Error(`createUser: ${error?.message ?? "no user"}`);
    users.push(data.user.id);
  }
  const [a, b] = users;
  const course = must(
    await admin.from("courses").insert({ slug: `v004-${Date.now()}`, title: "V004", level: "A2", status: "draft", format: "self_paced", subtitle: "s", cover_image_url: "c" }).select("id").single(),
    "course",
  ) as { id: string };
  const lesson = must(
    await admin.from("lessons").insert({ course_id: course.id, ordinal: 1, title: "L1", slug: "l1", access_level: "anyone" }).select("id").single(),
    "lesson",
  ) as { id: string };
  const sentence = "I run every day.";
  const insertWord = async (user: string, phrase: string, origin: string, withLesson: boolean) =>
    (must(
      await admin
        .from("vocab_words")
        .insert({ user_id: user, phrase, origin, ...(withLesson ? { context: sentence, course_id: course.id, lesson_id: lesson.id } : {}) })
        .select("id")
        .single(),
      `word ${phrase}`,
    ) as { id: string }).id;
  const wA = await insertWord(a, "run", "lesson_text", true);
  const wB = await insertWord(b, "run", "lesson_text", true);
  const wT = await insertWord(a, "break the ice", "typed", false);

  const paths: string[] = [];
  try {
    const A = await voiceWord(wA, deps);
    say({ scenario: "A", outcome: A, googleCalls });
    const B = await voiceWord(wB, deps);
    say({ scenario: "B", outcome: B, googleCalls });
    const C = await voiceWord(wT, deps);
    say({ scenario: "C", outcome: C, googleCalls });

    const keys = must(await admin.from("vocab_words").select("id, audio_key").in("id", [wA, wB, wT]), "keys") as { id: string; audio_key: string | null }[];
    const keyOf = (id: string) => keys.find((k) => k.id === id)?.audio_key ?? null;
    say({ scenario: "C", sameSharedForBoth: keyOf(wA) !== null && keyOf(wA) === keyOf(wB), typedKey: keyOf(wT)?.slice(0, 8) });

    for (const id of [wA, wT]) {
      const key = keyOf(id);
      if (!key) continue;
      paths.push(key);
      const res = await fetch(vocabClipUrl(key, URL)!);
      const body = new Uint8Array(await res.arrayBuffer());
      say({ scenario: "D", kind: key.split("/")[0], status: res.status, type: res.headers.get("content-type"), bytes: body.length });
    }
    const audio = must(await admin.from("vocab_audio").select("bytes").eq("phrase_key", "run").eq("voice", VOCAB_VOICE), "vocab_audio") as { bytes: number }[];
    say({ scenario: "D", sharedRecordBytes: audio.map((r) => r.bytes) });

    const ledger = must(
      await admin.from("provider_usage_events").select("provider, feature, model, characters, outcome").eq("provider", "google").gte("occurred_at", started),
      "ledger",
    ) as unknown[];
    say({ scenario: "E", rows: ledger });

    const priv = keyOf(wT);
    if (priv) {
      await deps.storage.remove([priv]);
      const gone = await fetch(vocabClipUrl(priv, URL)!);
      const kept = await fetch(vocabClipUrl(keyOf(wA), URL)!);
      say({ scenario: "F", privateStatusAfterRemove: gone.status, sharedStatus: kept.status });
    }
  } finally {
    const shared = paths.filter((p) => p.startsWith("shared/"));
    if (shared.length) await admin.storage.from(VOCAB_AUDIO_BUCKET).remove(shared);
    await admin.from("vocab_audio").delete().eq("phrase_key", "run").eq("voice", VOCAB_VOICE);
    await admin.from("vocab_words").delete().in("user_id", users);
    await admin.from("vocab_ai_claims").delete().in("user_id", users);
    await admin.from("provider_usage_events").delete().eq("provider", "google").gte("occurred_at", started);
    await admin.from("lessons").delete().eq("id", lesson.id);
    await admin.from("courses").delete().eq("id", course.id);
    for (const u of users) await admin.auth.admin.deleteUser(u);
    say({ cleanup: "done" });
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
