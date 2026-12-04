// Pure decisions for scripts/memGuard.mjs: no processes, no I/O, unit-tested
// in memGuardPolicy.test.mjs. Why the guard exists: docs/decisions/0285.

/** Defaults, in MB of free commit (Windows: commit limit minus committed). A
 * cold compile of one lesson route under `next dev` took 1,727 and 1,910 MB of
 * it on the owner's laptop (0285 "Measured"), and Windows refuses every new
 * process once it reaches 0, which is the "node processes everywhere" crash. */
export const DEFAULTS = Object.freeze({
  startMinMb: 3072,
  floorMb: 768,
  maxTreeProcesses: 40,
});

/** Splits the guard's own leading options from the command: `--start-min=<MB>`
 * and `--floor=<MB>` set this command's limits (an npm script's own need), and
 * parsing stops at the first argument that isn't one of them. */
export function parseArgs(argv) {
  const script = {};
  let i = 0;
  for (; i < argv.length; i++) {
    const match = /^--(start-min|floor)=(\d+)$/.exec(argv[i]);
    if (!match) break;
    script[match[1] === "floor" ? "floorMb" : "startMinMb"] = Number(match[2]);
  }
  return { script, command: argv.slice(i) };
}

/** A command handed `--url=<origin>` (budget, e2e) measures a server that is
 * already running, so another Next process is expected, not a reason to refuse. */
export function reusesRunningServer(command) {
  return command.some((arg) => arg.startsWith("--url"));
}

/** Limits from MEMGUARD_* env, then the script's own (`parseArgs`), then the
 * defaults; an unreadable value is skipped. */
export function readLimits(env, script = {}) {
  const num = (name, fallback) => {
    const value = Number(env[name]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  const own = (value, fallback) => (value > 0 ? value : fallback);
  return {
    startMinMb: num("MEMGUARD_START_MIN_MB", own(script.startMinMb, DEFAULTS.startMinMb)),
    floorMb: num("MEMGUARD_FLOOR_MB", own(script.floorMb, DEFAULTS.floorMb)),
    maxTreeProcesses: num("MEMGUARD_MAX_PROCESSES", DEFAULTS.maxTreeProcesses),
  };
}

/** A sampler line is "S <freeCommitMb> <pid>:<ppid>:<name>|..." (one per tick). */
export function parseSample(line) {
  const match = /^S (\d+) ?(.*)$/.exec(line.trim());
  if (!match) return null;
  const processes = match[2]
    .split("|")
    .filter(Boolean)
    .map((entry) => {
      const [pid, ppid, ...name] = entry.split(":");
      return { pid: Number(pid), ppid: Number(ppid), name: name.join(":") };
    })
    .filter((p) => Number.isInteger(p.pid) && Number.isInteger(p.ppid));
  return { freeMb: Number(match[1]), processes };
}

/** Every process descended from rootPid (rootPid itself excluded). A pid seen
 * twice in the walk is not followed again, so a reused pid can't loop it. */
export function descendants(processes, rootPid) {
  const children = new Map();
  for (const p of processes) {
    if (p.pid === p.ppid) continue;
    if (!children.has(p.ppid)) children.set(p.ppid, []);
    children.get(p.ppid).push(p);
  }
  const found = [];
  const seen = new Set([rootPid]);
  const queue = [rootPid];
  while (queue.length) {
    for (const child of children.get(queue.shift()) ?? []) {
      if (seen.has(child.pid)) continue;
      seen.add(child.pid);
      found.push(child);
      queue.push(child.pid);
    }
  }
  return found;
}

/** Before starting: refuse below startMinMb, or when another Next server or
 * build is already running (two compilers double the need). */
export function preflight({ freeMb, nextProcesses }, limits) {
  if (nextProcesses.length > 0) {
    return {
      ok: false,
      reason: `another Next process is running (pid ${nextProcesses.map((p) => p.pid).join(", ")}): stop it first, two compilers need twice the memory`,
    };
  }
  if (freeMb < limits.startMinMb) {
    return {
      ok: false,
      reason: `free commit is ${freeMb} MB, below the ${limits.startMinMb} MB this needs to start safely`,
    };
  }
  return { ok: true };
}

/** While running: stop the tree when free commit falls under the floor or the
 * tree grows past the process cap. */
export function verdict({ freeMb, treeSize }, limits) {
  if (freeMb < limits.floorMb) {
    return { stop: true, reason: `free commit fell to ${freeMb} MB (floor ${limits.floorMb} MB)` };
  }
  if (treeSize > limits.maxTreeProcesses) {
    return { stop: true, reason: `${treeSize} processes in the tree (cap ${limits.maxTreeProcesses})` };
  }
  return { stop: false };
}

/** Turbopack's PostCSS workers (`<repo>/.next/dev/build/postcss.js <port>`) that
 * outlived their dev server: the parent pid is no longer running. One dead
 * server left 49 of them, 2,198 MB, started within 2 s (0285 "Orphans"). Only
 * this repo's workers are matched, so another project's are never touched. */
export function orphanWorkers(processes, repoRoot) {
  const live = new Set(processes.map((p) => p.pid));
  const root = repoRoot.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return processes.filter((p) => {
    const cmd = (p.cmd ?? "").replace(/\\/g, "/").toLowerCase();
    return cmd.includes(`${root}/.next/dev/build/postcss.js`) && !live.has(p.ppid);
  });
}

/** A running `next dev`, `next start` or `next build`, from a command line. */
export function isNextProcess(commandLine) {
  const cmd = commandLine.replace(/\\/g, "/");
  return /next\/dist\/server\/lib\/start-server\.js/.test(cmd) || /next\/dist\/bin\/next"?\s+(dev|start|build)\b/.test(cmd);
}
