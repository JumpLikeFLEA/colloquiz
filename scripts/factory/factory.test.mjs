import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { denial } from './builder-guard.mjs';
import { blockers } from './merge-check.mjs';
import { MAX_CODE_LINES, ownerAreas, touchesUi } from './policy.mjs';

const f = (path, extra) => ({ path, status: 'modified', lines: 5, ...extra });

describe('owner-only areas', () => {
  it.each([
    'supabase/migrations/146_x.sql', 'lib/payments/reconcile.ts', 'app/api/payments/route.ts', 'lib/courseAccess.ts',
    'proxy.ts', 'lib/supabase/admin.ts', 'lib/accountDelete.ts', 'docs/release/legal/terms-of-service.md', 'package.json',
    'vercel.json', 'app/api/cron/voice-purge/route.ts', '.github/workflows/ci.yml', '.claude/agents/scout.md', 'CLAUDE.md',
    'scripts/factory/policy.mjs', 'vitest.config.mts', 'eslint.config.mjs', 'app/globals.css',
  ])('reserves %s', (path) => expect(ownerAreas([f('lib/upNext.ts'), f(path)])).toHaveLength(1));
  it('leaves ordinary product files to the approver', () =>
    expect(ownerAreas([f('app/(english)/courses/page.tsx'), f('lib/upNext.ts'), f('lib/upNext.test.ts'), f('docs/decisions/0400-x.md')])).toEqual([]));
  it('sees where a renamed file came from', () => expect(ownerAreas([f('lib/x.ts', { previousPath: 'lib/courseAccess.ts' })])).toHaveLength(1));
  it('reserves a deleted test, a large change and an empty list', () => {
    expect(ownerAreas([f('lib/a.test.ts', { status: 'removed' })])).toEqual(['a deleted test']);
    expect(ownerAreas([f('lib/a.ts', { lines: MAX_CODE_LINES })])).toEqual([]);
    expect(ownerAreas([f('lib/a.ts', { lines: MAX_CODE_LINES + 1 })])).toHaveLength(1);
    expect(ownerAreas([])).toHaveLength(1);
  });
  it('knows a visible change', () => {
    expect(touchesUi([f('app/(english)/my/page.tsx')])).toBe(true);
    expect(touchesUi([f('app/(english)/accountCopy.ts')])).toBe(true);
    expect(touchesUi([f('lib/upNext.ts'), f('app/x.test.tsx'), f('app/api/events/route.ts')])).toBe(false);
  });
});

describe('merge check', () => {
  const good = () => ({
    repo: 'o/r', sha: 'abc',
    pr: { state: 'open', draft: false, base: { ref: 'main' }, head: { ref: 'factory/x', sha: 'abc', repo: { full_name: 'o/r' } }, changed_files: 1 },
    statuses: [{ context: 'factory/approver', state: 'success' }],
    checks: [{ name: 'check', conclusion: 'success', app: { slug: 'github-actions' } }],
    files: [f('lib/upNext.ts')], mainFiles: ['lib/other.ts'],
  });
  it('passes a change that meets every rule', () => expect(blockers(good())).toEqual([]));
  it.each([
    ['no approval', (g) => { g.statuses = []; }],
    ['approval withheld', (g) => { g.statuses[0].state = 'pending'; }],
    ['no CI run', (g) => { g.checks = []; }],
    ['CI still running', (g) => { g.checks[0].conclusion = null; }],
    ['a check of the same name from another app', (g) => { g.checks[0].app.slug = 'other'; }],
    ['a newer commit', (g) => { g.pr.head.sha = 'def'; }],
    ['a fork', (g) => { g.pr.head.repo.full_name = 'x/r'; }],
    ['another branch', (g) => { g.pr.head.ref = 'feature'; }],
    ['a draft', (g) => { g.pr.draft = true; }],
    ['a cut-off file list', (g) => { g.pr.changed_files = 2; }],
    ['an owner-only file', (g) => { g.files = [f('proxy.ts')]; }],
    ['main moved under it', (g) => { g.mainFiles = ['lib/upNext.ts']; }],
  ])('refuses %s', (_name, change) => {
    const g = good();
    change(g);
    expect(blockers(g)).toHaveLength(1);
  });
});

describe('builder guard', () => {
  it.each(['git push', 'git add . && git push origin HEAD', 'git -C . push', 'npx supabase@2.120.0 db query --linked "select 1"', 'npx supabase db push',
    'gh pr merge 1', 'cd x; gh api y', 'npx vercel deploy', 'MEMGUARD_OFF=1 npm test', 'node scripts/factory/publish.mjs x merge'])('blocks %s', (c) => expect(denial(c)).toBeTruthy());
  it.each(['npm run check', 'git commit -m "Move the push button on vercel pages"', 'npx supabase@2.120.0 db reset', 'node scripts/factory/gate.mjs x'])('allows %s', (c) => expect(denial(c)).toBeNull());
});

// Runs the real workflow script with agents that answer from a table.
describe('workflow', () => {
  const source = readFileSync('.claude/workflows/factory.js', 'utf8').replace('export const meta', 'const meta');
  const AsyncFunction = (async () => {}).constructor;
  const line = (o) => ({ exitCode: o.ok ? 0 : 1, result: `FACTORY_RESULT ${JSON.stringify(o)}` });
  const approve = { verdict: 'approve', findings: [] };
  const changes = { verdict: 'changes', findings: [{ severity: 'blocking', where: 'a:1', problem: 'p', fix: 'x' }] };

  async function play(answers = {}, args = 'an idea') {
    const calls = [];
    let sha = 0;
    const defaults = {
      preflight: () => line({ ok: true }),
      spec: () => ({ decision: 'build', slug: 'an-idea', title: 'An idea', questions: [], assumptions: [] }),
      branch: () => line({ ok: true }),
      build: () => ({ status: 'done', summary: '', disputed: [] }),
      gate: () => line({ ok: true, ui: true, sha: `s${(sha += 1)}`, ownerAreas: [] }),
      security: () => approve, code: () => approve, ux: () => approve, ui: () => approve,
      approver: () => ({ decision: 'merge', reason: '', ownerShouldCheck: [] }),
      publish: (n, prompt) => line({ ok: true, decision: / merge\n/.test(prompt) ? 'merge' : 'owner', url: 'u' }),
    };
    const agent = async (prompt, opts) => {
      const [name, n] = opts.label.split(' ');
      calls.push(opts.label);
      return (answers[name] ?? defaults[name])(Number(n ?? 0), prompt);
    };
    const parallel = (tasks) => Promise.all(tasks.map((t) => t()));
    const run = new AsyncFunction('args', 'agent', 'parallel', 'phase', 'log', source);
    return { result: await run(args, agent, parallel, () => {}, () => {}), calls };
  }

  it('approves in one round when everyone agrees', async () => {
    const { result, calls } = await play();
    expect(result).toMatchObject({ outcome: 'approved', rounds: 1 });
    expect(calls).toEqual(['preflight', 'spec', 'branch', 'build 1', 'gate 1', 'security 1', 'code 1', 'ux 1', 'ui 1', 'approver', 'publish']);
  });
  it('stops before building when the spec has questions', async () => {
    const { result, calls } = await play({ spec: () => ({ decision: 'owner', slug: 'an-idea', title: 't', questions: ['q'], assumptions: [] }) });
    expect(result).toMatchObject({ outcome: 'needs_answers', questions: ['q'] });
    expect(calls).toEqual(['preflight', 'spec']);
  });
  it('sends one reviewer\'s finding back and asks everyone again', async () => {
    const { result, calls } = await play({ ux: (n) => (n === 1 ? changes : approve) });
    expect(result).toMatchObject({ outcome: 'approved', rounds: 2 });
    expect(calls.filter((c) => c.endsWith(' 2'))).toEqual(['build 2', 'gate 2', 'security 2', 'code 2', 'ux 2', 'ui 2']);
  });
  it('does not send notes back', async () => {
    const { result } = await play({ ui: () => ({ verdict: 'approve', findings: [{ severity: 'note', where: 'a', problem: 'p', fix: 'x' }] }) });
    expect(result).toMatchObject({ outcome: 'approved', rounds: 1 });
    expect(result.notes).toHaveLength(1);
  });
  it('never reviews a change that fails the gate', async () => {
    const { result, calls } = await play({ gate: (n) => line({ ok: n > 1, ui: false, sha: `s${n}`, problems: ['check failed'] }) });
    expect(result).toMatchObject({ outcome: 'approved', rounds: 2 });
    expect(calls.filter((c) => /^(security|code|ux|ui)/.test(c))).toEqual(['security 2', 'code 2']);
  });
  it('hands over after the last round, whatever the approver says', async () => {
    const { result, calls } = await play({ security: () => changes });
    expect(result).toMatchObject({ outcome: 'needs_owner', rounds: 4 });
    expect(result.stillOpen).toHaveLength(1);
    expect(calls.at(-1)).toBe('publish');
  });
  it('stops early when nobody moves', async () => {
    const { result } = await play({ code: () => changes, gate: () => line({ ok: true, ui: true, sha: 'same' }) });
    expect(result).toMatchObject({ outcome: 'needs_owner', rounds: 2 });
  });
  it.each(['security', 'code', 'ux', 'ui'])('never takes a missing %s verdict as approval', async (role) => {
    const { result } = await play({ [role]: () => null });
    expect(result.outcome).toBe('needs_owner');
    expect(result.reason).toContain(role);
  });
  it('treats an unexplained "changes" as not approved', async () => {
    const { result } = await play({ ux: () => ({ verdict: 'changes', findings: [] }) });
    expect(result.outcome).toBe('needs_owner');
  });
  it('goes to the owner when the approver says so, fails, or the builder is blocked', async () => {
    expect((await play({ approver: () => ({ decision: 'owner', reason: 'r', ownerShouldCheck: [] }) })).result.outcome).toBe('needs_owner');
    expect((await play({ approver: () => null })).result.outcome).toBe('needs_owner');
    expect((await play({ build: () => ({ status: 'blocked', summary: 'no stack', disputed: [] }) })).result.outcome).toBe('needs_owner');
  });
  it('does not believe a result line that disagrees with the exit code', async () => {
    const { result } = await play({ gate: () => ({ exitCode: 1, result: 'FACTORY_RESULT {"ok":true,"ui":true,"sha":"a"}' }) });
    expect(result.outcome).toBe('needs_owner');
  });
});
