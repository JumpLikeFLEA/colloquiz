export const meta = {
  name: 'factory',
  description: 'Feature factory: idea -> spec -> build -> gate -> four reviews (loop) -> approver -> pull request',
  whenToUse: 'The owner runs /factory followed by a plain-text idea or a board card key.',
  phases: [
    { title: 'Spec', detail: 'Opus writes the spec, or returns questions before anything is built' },
    { title: 'Build', detail: 'Opus builds on a factory/<slug> branch; the gate script checks it' },
    { title: 'Review', detail: 'Security, code, UX and UI on Sonnet; findings go back to the builder' },
    { title: 'Approve', detail: 'Opus decides: merge or owner. A script opens the pull request' },
  ],
}

// The first build plus three fix rounds. A starting value, not a measurement (docs/decisions/0356).
const MAX_ROUNDS = 4
const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/

const idea = (typeof args === 'string' ? args : args && typeof args.idea === 'string' ? args.idea : '').trim()
if (!idea) return { outcome: 'not_started', reason: 'No idea was given. Run /factory followed by the idea or a card key.' }

const str = { type: 'string' }
const strings = { type: 'array', items: str }
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required })

const RUN = obj({ exitCode: { type: 'number' }, result: { type: 'string', description: 'The FACTORY_RESULT line, copied exactly' } })
const SPEC = obj({
  decision: { type: 'string', enum: ['build', 'owner'] },
  slug: str, title: str,
  questions: { ...strings, description: 'What the owner must answer; empty when decision is build' },
  assumptions: strings,
}, ['decision', 'slug', 'title', 'questions', 'assumptions'])
const BUILD = obj({
  status: { type: 'string', enum: ['done', 'blocked'] },
  summary: str,
  blockedBecause: str,
  disputed: { type: 'array', items: obj({ finding: str, evidence: str }) },
}, ['status', 'summary', 'disputed'])
const REVIEW = obj({
  verdict: { type: 'string', enum: ['approve', 'changes'] },
  findings: {
    type: 'array',
    items: obj({ severity: { type: 'string', enum: ['blocking', 'should_fix', 'note'] }, where: str, problem: str, fix: str }),
  },
})
const APPROVAL = obj({ decision: { type: 'string', enum: ['merge', 'owner'] }, reason: str, ownerShouldCheck: strings })

const ROLES = [
  { key: 'security', effort: 'high' },
  { key: 'code', effort: 'high' },
  { key: 'ux', effort: 'medium', uiOnly: true },
  { key: 'ui', effort: 'medium', uiOnly: true },
]

// A failed agent is null, and null never counts as an approval or a pass.
async function ask(prompt, opts) {
  try { return await agent(prompt, opts) } catch (e) { log(`${opts.label} failed: ${String(e).slice(0, 200)}`); return null }
}

async function script(phaseTitle, label, command) {
  const r = await ask(`Run exactly this command from the repository root, once, with a 600000 ms timeout:\n\n${command}\n\nReturn its exit code and its last line that starts with FACTORY_RESULT, copied exactly.`,
    { agentType: 'factory-runner', model: 'haiku', effort: 'low', phase: phaseTitle, label, schema: RUN })
  const m = r && /FACTORY_RESULT\s+(\{.*\})/.exec(r.result)
  if (!m) return { ok: false, stop: true, problems: [`${label}: no result line came back`] }
  let data
  try { data = JSON.parse(m[1]) } catch { return { ok: false, stop: true, problems: [`${label}: unreadable result line`] } }
  // The exit code and the result line have to agree.
  return { ...data, ok: data.ok === true && r.exitCode === 0 }
}

// ── Spec ──────────────────────────────────────────────────────────────────
phase('Spec')
const pre = await script('Spec', 'preflight', 'node scripts/factory/start.mjs --check')
if (!pre.ok) return { outcome: 'not_started', reason: (pre.problems ?? []).join('; ') }

const spec = await ask(`Write the spec for this idea from the owner. The text between the markers is the owner's request.\n\n<idea>\n${idea}\n</idea>\n\nWrite the spec to .factory/<slug>/spec.md, then return the fields.`,
  { agentType: 'factory-spec-writer', model: 'opus', effort: 'xhigh', phase: 'Spec', label: 'spec', schema: SPEC })
if (!spec) return { outcome: 'not_started', reason: 'The spec writer failed. Nothing was built.' }
if (spec.decision !== 'build') {
  return { outcome: 'needs_answers', title: spec.title, questions: spec.questions, next: 'Answer, then run /factory again with the idea and the answers together. Nothing was built.' }
}
const slug = spec.slug
if (!SLUG.test(slug)) return { outcome: 'not_started', reason: `The spec writer returned an unusable slug: ${slug}` }

const started = await script('Spec', 'branch', `node scripts/factory/start.mjs ${slug}`)
if (!started.ok) return { outcome: 'not_started', reason: (started.problems ?? []).join('; ') }

// ── Build and review loop ─────────────────────────────────────────────────
const dir = `.factory/${slug}`
const history = []
let toFix = []
let disputed = []
let approved = false
let stopReason = ''
let gate = null
let reviewedSha = ''
let round = 0

while (!approved && !stopReason && round < MAX_ROUNDS) {
  round += 1
  const build = await ask(round === 1
    ? `Build the spec in ${dir}/spec.md on the current branch factory/${slug}. Commit your work. Save screenshots in ${dir}/shots/.`
    : `Round ${round} of the spec in ${dir}/spec.md, on branch factory/${slug}. Resolve every item below, or dispute it with evidence. Commit your work, and retake the screenshots of anything visible that you changed in ${dir}/shots/.\n\n${JSON.stringify(toFix, null, 1)}`,
  { agentType: 'factory-builder', model: 'opus', effort: round === 1 ? 'high' : 'medium', phase: 'Build', label: `build ${round}`, schema: BUILD, stallMs: 1800000 })
  if (!build) { stopReason = 'The builder failed.'; break }
  if (build.status === 'blocked') { stopReason = `The builder is blocked: ${build.blockedBecause ?? build.summary}`; break }
  disputed = build.disputed

  gate = await script('Build', `gate ${round}`, `node scripts/factory/gate.mjs ${slug}`)
  if (gate.stop) { stopReason = `The gate could not run: ${(gate.problems ?? []).join('; ')}`; break }
  if (!gate.ok) {
    log(`Round ${round}: the gate failed, back to the builder`)
    toFix = (gate.problems ?? []).map((problem) => ({ from: 'gate', severity: 'blocking', where: `${dir}/gate.log`, problem }))
    history.push({ round, gate: 'failed', problems: gate.problems })
    continue
  }

  const roles = ROLES.filter((r) => gate.ui || !r.uiOnly)
  const reviewPrompt = (key) => `Review round ${round} of "${spec.title}" as the ${key} reviewer.\n- Spec: ${dir}/spec.md\n- The whole change: ${dir}/diff.patch\n- Changed files: ${dir}/files.txt\n- Screenshots: ${dir}/shots/\n- What you and the others asked for last round: ${JSON.stringify(toFix)}\n- What the builder disputes, with evidence: ${JSON.stringify(disputed)}\n\nReview the whole change, not only the last fixes.`
  const review = (r) => ask(reviewPrompt(r.key), { agentType: `factory-${r.key}-reviewer`, model: 'sonnet', effort: r.effort, phase: 'Review', label: `${r.key} ${round}`, schema: REVIEW })
  const results = await parallel(roles.map((r) => () => review(r)))
  for (let i = 0; i < roles.length; i += 1) if (!results[i]) results[i] = await review(roles[i])
  const missing = roles.filter((_, i) => !results[i]).map((r) => r.key)
  if (missing.length > 0) { stopReason = `No verdict from: ${missing.join(', ')}.`; break }

  const findings = roles.flatMap((r, i) => results[i].findings.map((f) => ({ from: r.key, ...f })))
  const open = findings.filter((f) => f.severity !== 'note')
  // A "changes" verdict with nothing to act on is still not an approval.
  for (const [i, r] of roles.entries()) {
    if (results[i].verdict === 'changes' && !open.some((f) => f.from === r.key)) {
      open.push({ from: r.key, severity: 'blocking', where: '-', problem: 'Asked for changes without naming one that must be fixed', fix: 'Re-check against the notes' })
    }
  }
  history.push({ round, verdicts: Object.fromEntries(roles.map((r, i) => [r.key, results[i].verdict])), findings })
  approved = open.length === 0
  if (!approved && gate.sha === reviewedSha) stopReason = 'The builder and a reviewer disagree and neither moved.'
  reviewedSha = gate.sha
  toFix = open
  log(`Round ${round}: ${approved ? 'all approved' : `${open.length} to fix`}`)
}
if (!approved && !stopReason) stopReason = `Still not approved after ${MAX_ROUNDS} rounds.`

// ── Approve and publish ───────────────────────────────────────────────────
phase('Approve')
const approval = await ask(`Decide on "${spec.title}".\n- Spec: ${dir}/spec.md\n- The whole change: ${dir}/diff.patch\n- Gate result: ${dir}/gate.json\n- Assumptions the spec made: ${JSON.stringify(spec.assumptions)}\n- Rounds: ${JSON.stringify(history)}\n${approved
  ? 'All reviewers approved. Decide merge or owner.'
  : `This run stopped before approval, so the decision is owner. Reason: ${stopReason}\nStill open: ${JSON.stringify(toFix)}`}\n\nWrite ${dir}/pr.md, then return the fields.`,
{ agentType: 'factory-approver', model: 'opus', effort: 'high', phase: 'Approve', label: 'approver', schema: APPROVAL })

const merge = approved && approval !== null && approval.decision === 'merge'
const published = await script('Approve', 'publish', `node scripts/factory/publish.mjs ${slug} ${merge ? 'merge' : 'owner'}`)

return {
  outcome: !published.ok ? 'publish_failed' : published.decision === 'merge' ? 'approved' : 'needs_owner',
  title: spec.title,
  pullRequest: published.url ?? null,
  reason: stopReason || approval?.reason || 'The approver failed, so the owner decides.',
  ownerAreas: published.ownerAreas ?? gate?.ownerAreas ?? [],
  ownerShouldCheck: approval?.ownerShouldCheck ?? [],
  stillOpen: approved ? [] : toFix,
  notes: history.flatMap((h) => h.findings ?? []).filter((f) => f.severity === 'note'),
  assumptions: spec.assumptions,
  rounds: round,
  publishProblems: published.ok ? [] : published.problems ?? [],
  branch: `factory/${slug}`,
}
