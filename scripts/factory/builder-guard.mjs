#!/usr/bin/env node
/**
 * PreToolUse hook on the factory's builder only (.claude/agents/factory-builder.md).
 * Blocks the commands that reach outside this folder: publishing, the hosted database,
 * the deployment and GitHub. A pattern list catches a slip, not a determined attempt;
 * the merge check on GitHub is what protects main.
 */
import { readFileSync } from 'node:fs';

const DENIED = [
  [/\bgit(\.exe)?(\s+-{1,2}\S+(\s+[^-\s]\S*)?)*\s+push\b/, 'the factory publishes through scripts/factory/publish.mjs, after review'],
  [/\bsupabase\b[^|;&]*(--linked|--db-url|\bdb\s+push\b|\bmigration\s+repair\b|\blink\b)/, 'the hosted database is the owner\'s; use the local stack'],
  [/(^|[;&|(\n`])\s*(npx\s+(-\S+\s+)*)?(vercel|gh)(\.exe|@\S+)?\s/, 'the builder does not touch GitHub or the deployment'],
  [/MEMGUARD_OFF|CONTEXT_GUARD_DISABLE/, 'the guards stay on'],
  [/scripts[\\/]factory[\\/](publish|merge-check|start)\b/, 'the workflow runs that script, not the builder'],
];

export function denial(command) {
  return DENIED.find(([re]) => re.test(command))?.[1] ?? null;
}

if (process.argv[1]?.endsWith('builder-guard.mjs')) {
  let reason;
  try {
    reason = denial(String(JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? ''));
  } catch {
    reason = 'the builder guard could not read the command';
  }
  if (reason) {
    console.error(`Blocked: ${reason}.`);
    process.exit(2);
  }
}
