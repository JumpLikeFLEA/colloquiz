#!/usr/bin/env node
/**
 * node scripts/factory/publish.mjs <slug> <merge|owner>
 *
 * Pushes factory/<slug>, opens its pull request, and records the approver's verdict as
 * the commit status `factory/approver` on the exact commit that was reviewed: a later
 * commit has no verdict. It never merges. .github/workflows/factory-merge.yml does,
 * and only while the repository variable FACTORY_AUTO_MERGE is `on`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { changedFiles, finish, git } from './git.mjs';
import { SLUG_RE, ownerAreas } from './policy.mjs';

const [slug = '', asked = ''] = process.argv.slice(2);
if (!SLUG_RE.test(slug) || !['merge', 'owner'].includes(asked)) finish({ ok: false, problems: ['usage: publish.mjs <slug> <merge|owner>'] });
const dir = join('.factory', slug);
const branch = `factory/${slug}`;
const REPO = 'repos/JumpLikeFLEA/colloquiz';

function api(path, body, method = 'POST') {
  const args = ['api', `${REPO}/${path}`];
  if (!body) return JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }));
  const file = join(dir, 'request.json');
  writeFileSync(file, JSON.stringify(body));
  return JSON.parse(execFileSync('gh', [...args, '-X', method, '--input', file], { encoding: 'utf8' }));
}

try {
  const problems = [];
  if (git('branch', '--show-current') !== branch) problems.push(`not on branch ${branch}`);
  if (git('status', '--porcelain') !== '') problems.push('uncommitted changes');
  if (!existsSync(join(dir, 'pr.md'))) problems.push(`${dir}/pr.md is missing`);
  if (problems.length > 0) finish({ ok: false, problems });

  const sha = git('rev-parse', 'HEAD');
  const files = changedFiles(git('merge-base', 'origin/main', 'HEAD'), sha);
  if (files.length === 0) finish({ ok: false, problems: ['the branch changes nothing, so there is no pull request to open'] });
  const areas = ownerAreas(files);
  const gate = existsSync(join(dir, 'gate.json')) ? JSON.parse(readFileSync(join(dir, 'gate.json'), 'utf8')) : {};
  // The approver can always hand a change to the owner. It can never take one the rules reserve.
  const decision = asked === 'merge' && areas.length === 0 && gate.ok === true && gate.sha === sha ? 'merge' : 'owner';

  const [first, ...rest] = readFileSync(join(dir, 'pr.md'), 'utf8').trim().split('\n');
  const title = first.replace(/^#\s*/, '').slice(0, 120);
  const spec = existsSync(join(dir, 'spec.md')) ? readFileSync(join(dir, 'spec.md'), 'utf8') : '';
  const body = [
    decision === 'merge' ? '**Factory verdict: ready to merge.**' : '**Factory verdict: needs the owner.**',
    areas.length > 0 ? `Only the owner merges changes to: ${areas.join('; ')}.` : '',
    rest.join('\n').trim(),
    `<details><summary>Spec</summary>\n\n${spec}\n\n</details>`,
  ].filter(Boolean).join('\n\n').slice(0, 60000);

  git('push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`);
  const existing = api(`pulls?state=open&head=JumpLikeFLEA:${branch}`);
  const pr = existing[0] ? api(`pulls/${existing[0].number}`, { title, body }, 'PATCH') : api('pulls', { title, body, head: branch, base: 'main' });
  if (decision === 'owner') api(`issues/${pr.number}/labels`, { labels: ['factory: needs owner'] });
  api(`statuses/${sha}`, {
    context: 'factory/approver',
    state: decision === 'merge' ? 'success' : 'pending',
    description: decision === 'merge' ? 'Approved for merge' : 'Waiting for the owner',
  });
  git('switch', '--quiet', 'main');
  finish({ ok: true, decision, url: pr.html_url, ownerAreas: areas });
} catch (e) {
  finish({ ok: false, problems: [String(e.stderr || e.message).trim().slice(0, 300)] });
}
