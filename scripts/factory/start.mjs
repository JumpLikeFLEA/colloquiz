#!/usr/bin/env node
/**
 * node scripts/factory/start.mjs --check   is the working copy ready for a run?
 * node scripts/factory/start.mjs <slug>    the same, then make branch factory/<slug> from origin/main
 *
 * One run at a time: the builder works in this folder, so the folder has to be clean.
 */
import { git, finish } from './git.mjs';
import { SLUG_RE } from './policy.mjs';

const arg = process.argv[2] ?? '';
const problems = [];
try {
  if (arg !== '--check' && !SLUG_RE.test(arg)) problems.push(`"${arg}" is not a usable slug`);
  if (git('status', '--porcelain') !== '') problems.push('the working copy has uncommitted changes: commit or stash them first');
  if (git('branch', '--show-current') !== 'main') problems.push('not on main: run `git switch main` first');
  git('fetch', '--quiet', 'origin', 'main');
  const ahead = Number(git('rev-list', '--count', 'origin/main..main'));
  if (ahead > 0) problems.push(`main has ${ahead} commit(s) that are not pushed: push them first, or the feature is built without them`);
  if (arg !== '--check' && problems.length === 0) {
    if (git('branch', '--list', `factory/${arg}`) !== '') problems.push(`branch factory/${arg} already exists`);
    else git('switch', '--quiet', '--no-track', '-c', `factory/${arg}`, 'origin/main');
  }
} catch (e) {
  problems.push(String(e.stderr || e.message).trim().slice(0, 300));
}
finish({ ok: problems.length === 0, problems });
