/** Small git and output helpers shared by the factory scripts. */
import { execFileSync } from 'node:child_process';

export const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 256 }).trimEnd();

/** Prints the one line the workflow reads, and ends the script. */
export function finish(result) {
  console.log(`FACTORY_RESULT ${JSON.stringify(result)}`);
  process.exit(result.ok ? 0 : 1);
}

/** Changed files between two commits, in the shape policy.mjs takes. */
export function changedFiles(from, to) {
  const WORD = { A: 'added', D: 'removed', R: 'renamed', C: 'added' };
  // --name-status and --numstat print the same files in the same order.
  const names = git('diff', '--name-status', '-z', '-M', from, to).split('\0');
  const files = [];
  for (let i = 0; i < names.length && names[i]; ) {
    const status = names[i][0];
    if (status === 'R' || status === 'C') {
      files.push({ status: WORD[status], previousPath: names[i + 1], path: names[i + 2] });
      i += 3;
    } else {
      files.push({ status: WORD[status] ?? 'modified', path: names[i + 1] });
      i += 2;
    }
  }
  // With -z a renamed file's counts are followed by an empty name, then both paths.
  const stats = git('diff', '--numstat', '-z', '-M', from, to).split('\0').filter((s) => /^(\d+|-)\t(\d+|-)\t/.test(s));
  if (stats.length !== files.length) throw new Error(`git listed ${files.length} files but ${stats.length} line counts`);
  stats.forEach((s, i) => {
    const [added, removed] = s.split('\t');
    files[i].lines = (Number(added) || 0) + (Number(removed) || 0);
  });
  return files;
}
