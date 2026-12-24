#!/usr/bin/env node
/**
 * Run by .github/workflows/factory-merge.yml from main's copy of the repo, never from
 * the pull request's. Merges a factory pull request when every rule in `blockers` holds
 * for the exact commit in SHA. With FACTORY_AUTO_MERGE anything but `on` it only prints
 * what it would have done.
 */
import { ownerAreas } from './policy.mjs';

/** Pure: every reason this pull request may not be merged by the factory. */
export function blockers({ pr, repo, sha, statuses, checks, files, mainFiles }) {
  const out = [];
  if (pr.state !== 'open' || pr.draft) out.push('the pull request is not open and ready');
  if (pr.base.ref !== 'main') out.push('it does not target main');
  if (pr.head.repo?.full_name !== repo) out.push('it comes from another repository');
  if (!pr.head.ref.startsWith('factory/')) out.push('it is not a factory branch');
  if (pr.head.sha !== sha) out.push('a newer commit exists');
  if (statuses.find((s) => s.context === 'factory/approver')?.state !== 'success') out.push('the approver has not approved this commit');
  const ci = checks.filter((c) => c.name === 'check' && c.app?.slug === 'github-actions');
  if (ci.length === 0 || ci.some((c) => c.conclusion !== 'success')) out.push('CI has not passed on this commit');
  if (files.length !== pr.changed_files) out.push(`GitHub listed ${files.length} of ${pr.changed_files} files`);
  for (const a of ownerAreas(files)) out.push(`owner only: ${a}`);
  const mine = new Set(files.flatMap((f) => [f.path, f.previousPath].filter(Boolean)));
  const both = mainFiles.filter((p) => mine.has(p));
  if (both.length > 0) out.push(`main has since changed the same files: ${both.join(', ')}`);
  return out;
}

async function main() {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY: repo, SHA: sha, FACTORY_AUTO_MERGE } = process.env;
  const api = async (path, init) => {
    const res = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
      ...init,
      headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${path}: ${res.status} ${await res.text()}`);
    return res.json();
  };
  const found = (await api(`commits/${sha}/pulls`)).find((p) => p.state === 'open' && p.head.ref.startsWith('factory/'));
  if (!found) return console.log(`No open factory pull request for ${sha}.`);
  const pr = await api(`pulls/${found.number}`);
  const files = [];
  for (let page = 1; page <= 30; page += 1) {
    const batch = await api(`pulls/${pr.number}/files?per_page=100&page=${page}`);
    files.push(...batch.map((f) => ({ path: f.filename, previousPath: f.previous_filename, status: f.status, lines: f.changes })));
    if (batch.length < 100) break;
  }
  const statuses = (await api(`commits/${sha}/status?per_page=100`)).statuses;
  const checks = (await api(`commits/${sha}/check-runs?per_page=100`)).check_runs;
  // Three dots: what main gained since the branch left it.
  const compare = await api(`compare/${sha}...main`);
  if ((compare.files ?? []).length >= 300) throw new Error('main moved too far to compare');
  const mainFiles = (compare.files ?? []).flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));

  const why = blockers({ pr, repo, sha, statuses, checks, files, mainFiles });
  if (why.length > 0) return console.log(`#${pr.number} is not merged:\n- ${why.join('\n- ')}`);
  if (FACTORY_AUTO_MERGE !== 'on') return console.log(`#${pr.number} passes every rule. FACTORY_AUTO_MERGE is not "on", so the owner merges it.`);
  await api(`pulls/${pr.number}/merge`, { method: 'PUT', body: JSON.stringify({ sha, merge_method: 'squash' }) });
  console.log(`Merged #${pr.number} at ${sha}.`);
}

if (process.argv[1]?.endsWith('merge-check.mjs')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
