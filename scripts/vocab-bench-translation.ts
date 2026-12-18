/**
 * VOC-003: the Vocabulary translation call measured on Claude Haiku 5.5 and Claude Sonnet 5.5
 * (docs/decisions/0331 ruling 6, 0332 section 5.3). Owner approved the spend, 2026-12-19.
 *
 *   npx tsx --env-file=.env.local scripts/vocab-bench-translation.ts \
 *     --set=authored/bench/vocab-translation-set.json --out=<dir> [--arms=haiku,sonnet] [--prompt=v0] [--check]
 *
 * The set (gitignored: it quotes the partner's courses) is 100 rows of { id, cat, phrase,
 * sentence | null, expect }. `expect` is the reference meaning written by hand for grading; it
 * is never sent. --check validates the set (the word rule, the phrase inside its sentence) and
 * calls nothing.
 *
 * One call per row per arm, sequentially, the instruction as a cached system block. Writes
 * <out>/<arm>.jsonl (one row per call) and <out>/answers.md (one table row per phrase, every
 * arm side by side, for grading). Stops when its own cost tally passes $2.
 *
 * Cost is computed here from the reported usage at list prices (claude-api skill model table,
 * cached 2026-11-03). Cache write is priced at 1.25x input and cache read at 0.1x input for
 * Haiku 5.5, an assumption: its cache rates are not in that table.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { phraseError, vocabPhrase } from "../lib/vocabulary/phrase";

type Row = { id: number; cat: string; phrase: string; sentence: string | null; expect: string };
type Arm = {
  name: string;
  model: string;
  thinking: unknown;
  fallback: boolean;
  price: { input: number; output: number; cacheWrite: number; cacheRead: number };
};

const ARMS: Record<string, Arm> = {
  // Haiku 5.5 accepts disabled thinking at effort high or below; it has no server-side fallback.
  haiku: {
    name: "haiku",
    model: "claude-haiku-5-5",
    thinking: { type: "disabled" },
    fallback: false,
    price: { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
  },
  // Sonnet 5.5 rejects `disabled`; `between_tools` is its thinking-off form (not in SDK types yet).
  sonnet: {
    name: "sonnet",
    model: "claude-sonnet-5-5",
    thinking: { type: "between_tools" },
    fallback: true,
    price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  },
};
const CAP_USD = 2;

const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const setPath = flag("set") ?? "authored/bench/vocab-translation-set.json";
const out = flag("out") ?? "";
const arms = (flag("arms") ?? "haiku,sonnet").split(",").map((a) => {
  const arm = ARMS[a];
  if (!arm) throw new Error(`unknown arm ${a}`);
  return arm;
});

const rows = JSON.parse(readFileSync(setPath, "utf8")) as Row[];
const fold = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");

function check(): void {
  const problems: string[] = [];
  const ids = new Set<number>();
  for (const r of rows) {
    if (ids.has(r.id)) problems.push(`${r.id}: duplicate id`);
    ids.add(r.id);
    const p = vocabPhrase(r.phrase);
    const err = phraseError(p);
    if (err) problems.push(`${r.id}: word rule ${err}`);
    if (r.sentence !== null && !fold(r.sentence).includes(fold(p))) problems.push(`${r.id}: phrase not in sentence`);
  }
  const byCat: Record<string, number> = {};
  for (const r of rows) byCat[r.cat] = (byCat[r.cat] ?? 0) + 1;
  console.log(JSON.stringify({ rows: rows.length, byCat, withSentence: rows.filter((r) => r.sentence).length }));
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
}

const Answer = z.object({ translation: z.string().nullable() });
const promptVersion = flag("prompt") ?? "v0";
const system = readFileSync(`prompts/vocab-translation/translate-${promptVersion}.md`, "utf8").replace(/^<!--[\s\S]*?-->\s*/, "");
const userMessage = (r: Row) =>
  `<phrase>${vocabPhrase(r.phrase)}</phrase>` + (r.sentence ? `\n<sentence>${r.sentence}</sentence>` : "");

async function main() {
  check();
  if (args.includes("--check")) return;
  if (!out) throw new Error("--out=<dir> is required");
  mkdirSync(out, { recursive: true });
  const client = new Anthropic();
  let spent = 0;
  const answers = new Map<string, string>();
  const summary: Record<string, unknown>[] = [];

  for (const arm of arms) {
    const lines: string[] = [];
    let armCost = 0, input = 0, output = 0, cacheRead = 0, cacheWrite = 0, failed = 0;
    const ms: number[] = [];
    for (const r of rows) {
      if (spent > CAP_USD) throw new Error(`cost cap reached: $${spent.toFixed(4)}`);
      const t0 = performance.now();
      let rec: Record<string, unknown>;
      try {
        const res = await client.beta.messages.parse({
          model: arm.model,
          max_tokens: 256,
          ...(arm.fallback
            ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as unknown as undefined }
            : {}),
          thinking: arm.thinking as Anthropic.Beta.Messages.BetaThinkingConfigParam,
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: userMessage(r) }],
          output_config: { effort: "low", format: betaZodOutputFormat(Answer) },
        });
        const u = res.usage;
        const cw = u.cache_creation_input_tokens ?? 0;
        const cr = u.cache_read_input_tokens ?? 0;
        const cost =
          (u.input_tokens * arm.price.input + u.output_tokens * arm.price.output + cw * arm.price.cacheWrite + cr * arm.price.cacheRead) / 1e6;
        spent += cost;
        armCost += cost;
        input += u.input_tokens;
        output += u.output_tokens;
        cacheRead += cr;
        cacheWrite += cw;
        const translation = res.parsed_output?.translation ?? null;
        rec = {
          id: r.id,
          arm: arm.name,
          model: res.model,
          stop: res.stop_reason,
          translation,
          input: u.input_tokens,
          output: u.output_tokens,
          cacheWrite: cw,
          cacheRead: cr,
          costUsd: +cost.toFixed(6),
        };
        answers.set(`${r.id}:${arm.name}`, translation === null ? "∅" : translation);
      } catch (e) {
        failed++;
        rec = { id: r.id, arm: arm.name, error: e instanceof Error ? e.message.slice(0, 200) : String(e) };
        answers.set(`${r.id}:${arm.name}`, "ERROR");
      }
      const t = Math.round(performance.now() - t0);
      ms.push(t);
      rec.ms = t;
      lines.push(JSON.stringify(rec));
      console.log(JSON.stringify(rec));
    }
    writeFileSync(join(out, `${arm.name}.jsonl`), lines.join("\n") + "\n");
    ms.sort((a, b) => a - b);
    const calls = rows.length - failed;
    summary.push({
      arm: arm.name,
      calls,
      failed,
      input,
      output,
      cacheWrite,
      cacheRead,
      totalUsd: +armCost.toFixed(5),
      perCallUsd: calls ? +(armCost / calls).toFixed(7) : null,
      per1000WordsUsd: calls ? +((armCost / calls) * 1000).toFixed(4) : null,
      msP50: ms[Math.floor(ms.length / 2)],
      msP90: ms[Math.floor(ms.length * 0.9)],
    });
  }

  const head = `| id | cat | phrase | sentence | expect | ${arms.map((a) => a.name).join(" | ")} |`;
  const sep = `|${"---|".repeat(5 + arms.length)}`;
  const esc = (s: string) => s.replace(/\|/g, "\\|");
  const body = rows.map(
    (r) =>
      `| ${r.id} | ${r.cat} | ${esc(r.phrase)} | ${esc(r.sentence ?? "—")} | ${esc(r.expect)} | ${arms
        .map((a) => esc(answers.get(`${r.id}:${a.name}`) ?? ""))
        .join(" | ")} |`,
  );
  writeFileSync(join(out, "answers.md"), [head, sep, ...body].join("\n") + "\n");
  writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 2));
  for (const s of summary) console.log(JSON.stringify({ summary: s }));
  console.log(JSON.stringify({ totalUsd: +spent.toFixed(5) }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
