#!/usr/bin/env node
// Runs a command under a memory guard (docs/decisions/0285).
//
//   node scripts/memGuard.mjs [--start-min=<MB>] [--floor=<MB>] <command> [args...]
//                                                      e.g. memGuard.mjs next dev
//
// On Windows it refuses to start when free commit is below MEMGUARD_START_MIN_MB
// or another Next server/build is running, then samples free commit and the
// command's process tree twice a second and kills the whole tree (taskkill /T /F)
// when free commit falls below MEMGUARD_FLOOR_MB or the tree passes
// MEMGUARD_MAX_PROCESSES. Elsewhere (Linux CI, Vercel) it just runs the command.
// The decisions are pure and tested: memGuardPolicy.mjs.
import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";
import {
  descendants,
  isNextProcess,
  orphanWorkers,
  parseArgs,
  parseSample,
  preflight,
  readLimits,
  reusesRunningServer,
  verdict,
} from "./memGuardPolicy.mjs";

const parsed = parseArgs(process.argv.slice(2));
const [command, ...args] = parsed.command;
if (!command) {
  console.error("usage: node scripts/memGuard.mjs <command> [args...]");
  process.exit(2);
}

// The shell resolves `next`/`vitest` through npm's node_modules/.bin; an
// argument with a space or shell metacharacter (a Playwright `-g "a b"`) is
// quoted so it arrives as one argument.
const quote = (arg) => (/[\s"&|<>^()]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg);
function run() {
  return spawn([command, ...args].map(quote).join(" "), { stdio: "inherit", shell: true });
}

function powershell(script) {
  return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    encoding: "utf8",
    windowsHide: true,
  });
}

function topConsumers() {
  try {
    return powershell(
      "Get-CimInstance Win32_Process | Sort-Object PrivatePageCount -Descending | Select-Object -First 8 | " +
        "ForEach-Object { '  {0,7} MB  {1} (pid {2})' -f [int]($_.PrivatePageCount/1MB), $_.Name, $_.ProcessId }",
    ).trimEnd();
  } catch {
    return "  (could not list processes)";
  }
}

/** Free commit and every process (pid, ppid, name; the command line for node.exe only). */
function snapshot() {
  const raw = JSON.parse(
    powershell(
      "$f=[int]((Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory/1024); " +
        "$p=@(Get-CimInstance Win32_Process | ForEach-Object { @{ pid=[int]$_.ProcessId; ppid=[int]$_.ParentProcessId; name=$_.Name; " +
        "cmd=$(if ($_.Name -eq 'node.exe') { [string]$_.CommandLine } else { '' }); mb=[int]($_.PrivatePageCount/1MB) } }); " +
        "ConvertTo-Json -Compress -Depth 3 @{ free=$f; processes=$p }",
    ),
  );
  return { free: raw.free, processes: raw.processes ?? [] };
}

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

/** Stops this repo's PostCSS workers left behind by a dead dev server, and says so. */
function sweepOrphans(when) {
  try {
    const orphans = orphanWorkers(snapshot().processes, REPO_ROOT);
    if (orphans.length === 0) return;
    for (const p of orphans) killTree(p.pid);
    const mb = orphans.reduce((sum, p) => sum + (p.mb ?? 0), 0);
    console.error(`memguard: ${when}, stopped ${orphans.length} PostCSS workers left by a dev server that is gone (${mb} MB).`);
  } catch (error) {
    // A failed sweep must not block or fail the command, but it says so.
    console.error(`memguard: ${when}, the orphan sweep failed: ${error.message}`);
  }
}

function guarded() {
  const limits = readLimits(process.env, parsed.script);
  sweepOrphans("before starting");
  const snap = snapshot();
  const nextProcesses = reusesRunningServer(parsed.command)
    ? []
    : snap.processes.filter((p) => p.pid !== process.pid && p.name === "node.exe" && isNextProcess(p.cmd));
  const snapshotFree = snap.free;
  const check = preflight({ freeMb: snapshotFree, nextProcesses }, limits);
  if (!check.ok) {
    console.error(`memguard: not starting "${command} ${args.join(" ")}": ${check.reason}.`);
    console.error("memguard: largest processes by committed memory:\n" + topConsumers());
    console.error(
      "memguard: close something, or raise the page file. MEMGUARD_START_MIN_MB lowers the bar at your own risk; MEMGUARD_OFF=1 skips the guard.",
    );
    process.exit(3);
  }

  const child = run();
  let stopping = null;
  let lowest = snapshotFree;
  let largestTree = 0;

  // One long-lived sampler, not a process per tick: a guard that spawns a
  // process every half second is part of the problem it watches for.
  const sampler = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "while ($true) { $f=[int]((Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory/1024); " +
        "$p=(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name | ForEach-Object { '{0}:{1}:{2}' -f $_.ProcessId,$_.ParentProcessId,$_.Name }) -join '|'; " +
        "[Console]::Out.WriteLine(\"S $f $p\"); [Console]::Out.Flush(); Start-Sleep -Milliseconds 500 }",
    ],
    { stdio: ["ignore", "pipe", "ignore"], windowsHide: true },
  );
  createInterface({ input: sampler.stdout }).on("line", (line) => {
    const sample = parseSample(line);
    if (!sample || stopping) return;
    const tree = descendants(sample.processes, child.pid);
    lowest = Math.min(lowest, sample.freeMb);
    largestTree = Math.max(largestTree, tree.length);
    const decision = verdict({ freeMb: sample.freeMb, treeSize: tree.length }, limits);
    if (decision.stop) {
      stopping = decision.reason;
      // Kill first: listing the consumers takes about a second, and the tree
      // keeps allocating meanwhile (measured, 0285).
      killTree(child.pid);
      console.error(`\nmemguard: stopped "${command} ${args.join(" ")}": ${decision.reason}.`);
      console.error("memguard: largest processes by committed memory:\n" + topConsumers());
    }
  });

  const finish = (code) => {
    sampler.kill();
    // taskkill /T follows parent links, so a worker whose server died before
    // the kill is not in the tree any more: sweep those too.
    sweepOrphans("after exit");
    console.error(`memguard: lowest free commit ${lowest} MB, largest process tree ${largestTree}.`);
    process.exit(stopping ? 4 : code);
  };
  child.on("exit", (code, signal) => finish(code ?? (signal ? 1 : 0)));
  for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"]) {
    process.on(sig, () => {
      killTree(child.pid);
      finish(130);
    });
  }
}

function killTree(pid) {
  try {
    execFileSync("taskkill", ["/T", "/F", "/PID", String(pid)], { stdio: "ignore", windowsHide: true });
  } catch {
    // Already gone.
  }
}

// Last, so every module-level constant above is initialised before it runs.
if (process.platform !== "win32" || process.env.MEMGUARD_OFF === "1") {
  const child = run();
  child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
} else {
  guarded();
}
