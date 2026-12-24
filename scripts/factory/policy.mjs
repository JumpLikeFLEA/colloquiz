/**
 * The feature factory's fixed rules (docs/decisions/0356): which changes only the
 * owner may merge, and which changes are visible. Pure, so the gate, the publish
 * script and the merge check on GitHub all decide from the same list. No agent can
 * overrule it, and the GitHub check runs main's copy, never the pull request's.
 */

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,39}$/;

// Starting value, not a measurement: a change this size gets the owner's eyes.
export const MAX_CODE_LINES = 1200;

const AREAS = [
  ['database', /^supabase\//],
  ['payments and prices', /(payment|checkout|lava|pric(e|ing)|bundle|refund|purchase|\bbuy\b|accessPass|access-pass|(^|\/)pass\/|salesServer)/i],
  ['access to courses', /(access|entitle|courseGrants|publicLesson|coursePage\.ts|studioEditor|authorSeats|learnerHasCourse)/i],
  ['sign-in and sessions', /(^proxy\.ts$|^app\/auth\/|\(auth\)|^lib\/auth|^lib\/supabase\/|safeNext|signedInAccount)/i],
  ['account deletion and export', /(accountDelete|accountExport|^app\/api\/account\/)/i],
  ['legal text', /(^docs\/release\/legal\/|\(legal\)|legalDoc)/i],
  ['dependencies', /(^|\/)(package(-lock)?\.json|\.npmrc)$/],
  ['scheduled jobs and deploy settings', /(^next\.config\.|^vercel\.json$|^app\/api\/cron\/)/],
  ['checks and rules', /(^\.github\/|^\.claude\/|^\.agents\/|^(CLAUDE|AGENTS)\.md$|^docs\/handoff\.md$|^scripts\/(factory|session)\/|^scripts\/(check-|hex-literal-baseline|memGuard|ui-decisions-index)|^(eslint|vitest|playwright|postcss)\.[a-z.]*config|^vitest\.setup|^tsconfig\.json$|^knip\.json$|^\.gitignore$)/],
  ['colour tokens', /^app\/globals\.css$/],
];

const isTest = (path) => /\.(test|spec)\.[a-z]+$/.test(path);
const isProse = (path) => /^docs\//.test(path);

/**
 * files: [{ path, previousPath?, status, lines }], where status is GitHub's word
 * (added, modified, removed, renamed). Returns the owner-only areas the change
 * touches, sorted by the list above; empty means the approver may decide.
 */
export function ownerAreas(files) {
  if (!Array.isArray(files) || files.length === 0) return ['nothing to check: the list of changed files is empty'];
  const paths = files.flatMap((f) => [f.path, f.previousPath].filter(Boolean));
  const areas = AREAS.filter(([, re]) => paths.some((p) => re.test(p))).map(([name]) => name);
  if (files.some((f) => f.status === 'removed' && isTest(f.path))) areas.push('a deleted test');
  const lines = files.filter((f) => !isTest(f.path) && !isProse(f.path)).reduce((n, f) => n + (f.lines ?? 0), 0);
  if (lines > MAX_CODE_LINES) areas.push(`size: ${lines} changed lines outside tests and docs, limit ${MAX_CODE_LINES}`);
  return areas;
}

/** True when a person could see the change, so the UX and UI reviews and screenshots apply. */
export function touchesUi(files) {
  return files.some(({ path }) =>
    !isTest(path) && (/^app\/.*\.(tsx|css)$/.test(path) || /^(app|lib)\/.*(Copy|Classes)\.ts$/.test(path) || /^lib\/alliengll\//.test(path) || /^public\//.test(path)));
}
