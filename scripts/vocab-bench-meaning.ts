/**
 * VOC-013 (#435, docs/decisions/0345 Decision 3): the meaning and second-example fields measured on
 * the model VOC-003 chose, Claude Haiku 5.5 (0335), with instruction v2. Owner approved the spend,
 * 2026-12-22.
 *
 *   npx tsx --env-file=.env.local scripts/vocab-bench-meaning.ts --out=<dir> [--prompt=v2]
 *
 * The rows are a 30-row slice (IDS below) of authored/bench/vocab-translation-set.json, the 0335
 * set (gitignored: it quotes the partner's courses). Each row runs twice:
 *   free   phrase + sentence, as a learner's save sends it
 *   known  phrase + sentence + <translation>, as the backfill sends it for a word whose
 *          translation came from the course list or an earlier call; the translation is the
 *          row's `expect` up to its first " / " or " (" (written by hand in 0335, never a model's)
 *
 * The stored-value rules are applied here, as lib/vocabulary will apply them: meaning 1..60
 * characters on one line; example 1..120 characters on one line, containing the phrase at word
 * boundaries (case and apostrophe folded), and not the saved sentence. A value that fails is
 * dropped, never truncated, and the reason is recorded.
 *
 * Cost is computed from the reported usage at the prices scripts/vocab-bench-translation.ts uses
 * (Haiku 5.5 cache rates are an assumption there, carried over).
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { vocabPhrase } from "../lib/vocabulary/phrase";

type Row = { id: number; cat: string; phrase: string; sentence: string | null; expect: string };

const IDS = [
  1, 3, 7, 10, 15, 18, 19, // idioms
  21, 22, 23, 29, 30, 34, 36, // phrasal verbs
  40, 41, 42, 43, 57, 59, // several meanings (two pairs)
  66, 73, 77, 78, // plain
  88, 90, // typed, no sentence
  92, 93, // typos
  98, 100, // rude
];
const MODEL = "claude-haiku-5-5";
const PRICE = { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 };
const CAP_USD = 0.5;
const MEANING_MAX = 60;
const EXAMPLE_MAX = 120;

const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const out = flag("out") ?? "";
const promptVersion = flag("prompt") ?? "v2";
const all = JSON.parse(readFileSync("authored/bench/vocab-translation-set.json", "utf8")) as Row[];
const rows = IDS.map((id) => {
  const r = all.find((x) => x.id === id);
  if (!r) throw new Error(`row ${id} missing`);
  return r;
});

const system = readFileSync(`prompts/vocab-translation/translate-${promptVersion}.md`, "utf8").replace(/^<!--[\s\S]*?-->\s*/, "");
const Answer = z.object({ translation: z.string().nullable(), meaning: z.string().nullable(), example: z.string().nullable() });

const known = (r: Row) => r.expect.split(/ \/ | \(/)[0].trim();
function userMessage(r: Row, mode: "free" | "known"): string {
  let m = `<phrase>${vocabPhrase(r.phrase)}</phrase>`;
  if (r.sentence) m += `\n<sentence>${r.sentence}</sentence>`;
  if (mode === "known") m += `\n<translation>${known(r)}</translation>`;
  return m;
}

const fold = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const chars = (s: string) => [...s].length;

function checkMeaning(v: string | null): string | null {
  if (v === null) return "null";
  if (/[\r\n]/.test(v)) return "newline";
  const t = v.replace(/\s+/g, " ").trim();
  if (!t) return "empty";
  if (chars(t) > MEANING_MAX) return `too_long(${chars(t)})`;
  if (/[Ѐ-ӿ]/.test(t)) return "cyrillic";
  return null;
}
function checkExample(v: string | null, phrase: string, sentence: string | null): string | null {
  if (v === null) return "null";
  if (/[\r\n]/.test(v)) return "newline";
  const t = v.replace(/\s+/g, " ").trim();
  if (!t) return "empty";
  if (chars(t) > EXAMPLE_MAX) return `too_long(${chars(t)})`;
  const re = new RegExp(`(^|[^\\p{L}\\p{N}'])${escapeRe(fold(phrase))}($|[^\\p{L}\\p{N}'])`, "u");
  if (!re.test(fold(t))) return "phrase_missing";
  if (sentence && fold(t) === fold(sentence)) return "same_sentence";
  return null;
}

async function main() {
  if (!out) throw new Error("--out=<dir> is required");
  mkdirSync(out, { recursive: true });
  const client = new Anthropic();
  let spent = 0;
  const lines: string[] = [];
  const table: string[] = [];
  const summary: Record<string, unknown>[] = [];
  const esc = (s: string | null) => (s ?? "∅").replace(/\|/g, "\\|");

  for (const mode of ["free", "known"] as const) {
    let cost = 0, input = 0, output = 0, cacheRead = 0, cacheWrite = 0, failed = 0;
    let meaningDropped = 0, exampleDropped = 0;
    const ms: number[] = [];
    for (const r of rows) {
      if (spent > CAP_USD) throw new Error(`cost cap reached: $${spent.toFixed(4)}`);
      const phrase = vocabPhrase(r.phrase);
      const t0 = performance.now();
      let rec: Record<string, unknown>;
      try {
        const res = await client.beta.messages.parse({
          model: MODEL,
          max_tokens: 384,
          thinking: { type: "disabled" } as Anthropic.Beta.Messages.BetaThinkingConfigParam,
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: userMessage(r, mode) }],
          output_config: { effort: "low", format: betaZodOutputFormat(Answer) },
        });
        const u = res.usage;
        const cw = u.cache_creation_input_tokens ?? 0;
        const cr = u.cache_read_input_tokens ?? 0;
        const c = (u.input_tokens * PRICE.input + u.output_tokens * PRICE.output + cw * PRICE.cacheWrite + cr * PRICE.cacheRead) / 1e6;
        spent += c;
        cost += c;
        input += u.input_tokens;
        output += u.output_tokens;
        cacheRead += cr;
        cacheWrite += cw;
        const a = res.parsed_output ?? { translation: null, meaning: null, example: null };
        const mErr = checkMeaning(a.meaning);
        const eErr = checkExample(a.example, phrase, r.sentence);
        if (mErr) meaningDropped++;
        if (eErr) exampleDropped++;
        rec = { id: r.id, mode, model: res.model, stop: res.stop_reason, ...a, meaningDrop: mErr, exampleDrop: eErr, input: u.input_tokens, output: u.output_tokens, cacheWrite: cw, cacheRead: cr, costUsd: +c.toFixed(7) };
        table.push(`| ${r.id} | ${mode} | ${r.cat} | ${esc(phrase)} | ${esc(a.translation)} | ${esc(a.meaning)}${mErr ? ` **[${mErr}]**` : ""} | ${esc(a.example)}${eErr ? ` **[${eErr}]**` : ""} |`);
      } catch (e) {
        failed++;
        rec = { id: r.id, mode, error: e instanceof Error ? e.message.slice(0, 200) : String(e) };
        table.push(`| ${r.id} | ${mode} | ${r.cat} | ${esc(phrase)} | ERROR | | |`);
      }
      const t = Math.round(performance.now() - t0);
      ms.push(t);
      rec.ms = t;
      lines.push(JSON.stringify(rec));
      console.log(JSON.stringify(rec));
    }
    ms.sort((a, b) => a - b);
    const calls = rows.length - failed;
    summary.push({
      mode, calls, failed, input, output, cacheWrite, cacheRead,
      outputPerCall: calls ? +(output / calls).toFixed(1) : null,
      meaningDropped, exampleDropped,
      totalUsd: +cost.toFixed(6),
      perCallUsd: calls ? +(cost / calls).toFixed(8) : null,
      per1000WordsUsd: calls ? +((cost / calls) * 1000).toFixed(4) : null,
      msP50: ms[Math.floor(ms.length / 2)], msP90: ms[Math.floor(ms.length * 0.9)],
    });
  }

  writeFileSync(join(out, "calls.jsonl"), lines.join("\n") + "\n");
  writeFileSync(
    join(out, "answers.md"),
    ["| id | mode | cat | phrase | translation | meaning | example |", "|---|---|---|---|---|---|---|", ...table].join("\n") + "\n",
  );
  writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 2));
  for (const s of summary) console.log(JSON.stringify({ summary: s }));
  console.log(JSON.stringify({ totalUsd: +spent.toFixed(6) }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
