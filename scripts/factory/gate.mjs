#!/usr/bin/env node
/**
 * node scripts/factory/gate.mjs <slug>
 *
 * The checks no agent's word replaces. Runs `npm run check` and the tests related to
 * the change, then writes what the reviewers read (they have no shell):
 * .factory/<slug>/diff.patch, files.txt, gate.log and gate.json.
 * CI runs the whole suite on the pull request before anything can merge.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { changedFiles, finish, git } from './git.mjs';
import { SLUG_RE, ownerAreas, touchesUi } from './policy.mjs';

const slug = process.argv[2] ?? '';
if (!SLUG_RE.test(slug)) finish({ ok: false, stop: true, problems: ['usage: gate.mjs <slug>'] });
const dir = join('.factory', slug);
const problems = [];
let stop = false;

function run(name, command) {
  console.log(`\n== ${command}`);
  // A command string, because npm is npm.cmd on Windows and needs a shell. Nothing in it comes from an agent.
  const r = spawnSync(command, { shell: true, encoding: 'utf8', maxBuffer: 1024 * 1024 * 64 });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  appendFileSync(join(dir, 'gate.log'), `\n== ${command} (exit ${r.status})\n${out}`);
  console.log(out.split('\n').slice(-25).join('\n'));
  if (r.status === 0) return out;
  // The memory guard's own exits (docs/decisions/0285): the owner's call, not a bug to fix.
  if (name === 'tests' && (r.status === 3 || r.status === 4)) {
    stop = true;
    problems.push(`the memory guard refused or stopped the tests (exit ${r.status})`);
  } else problems.push(`${name} failed (exit ${r.status}); see gate.log`);
  return out;
}

try {
  if (git('branch', '--show-current') !== `factory/${slug}`) finish({ ok: false, stop: true, problems: [`not on branch factory/${slug}`] });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'gate.log'), '');

  if (git('status', '--porcelain') !== '') problems.push('uncommitted changes: commit them or remove them');
  const sha = git('rev-parse', 'HEAD');
  const base = git('merge-base', 'origin/main', 'HEAD');
  const files = changedFiles(base, sha);
  if (files.length === 0) problems.push('the branch changes nothing');
  const ui = touchesUi(files);
  const areas = ownerAreas(files);
  writeFileSync(join(dir, 'diff.patch'), `${git('diff', '-M', '--no-ext-diff', '--no-color', base, sha)}\n`);
  writeFileSync(join(dir, 'files.txt'), files.map((f) => `${f.status}\t${f.path}\t${f.lines}`).join('\n') + '\n');

  const pictures = () => { try { return readdirSync(join(dir, 'shots')).filter((f) => /\.(png|jpe?g)$/i.test(f)); } catch { return []; } };
  if (ui && pictures().length === 0) problems.push(`the change is visible but ${dir}/shots/ has no screenshot`);

  let tests = 'not run';
  if (problems.length === 0) {
    run('npm run check', 'npm run check');
    const out = run('tests', `npm test -- --changed ${base} --passWithNoTests`).replace(/\u001b\[[0-9;]*m/g, '');
    // Said plainly, so that a run over nothing is not read as a pass.
    tests = /^\s*Tests\s+(.+)$/m.exec(out)?.[1].trim() ?? 'no test is related to this change';
  }
  const result = { ok: problems.length === 0, stop, sha, base, ui, ownerAreas: areas, tests, problems };
  writeFileSync(join(dir, 'gate.json'), `${JSON.stringify(result, null, 2)}\n`);
  finish(result);
} catch (e) {
  finish({ ok: false, stop: true, problems: [String(e.stderr || e.message).trim().slice(0, 300)] });
}
