import { describe, expect, it } from "vitest";
import {
  DEFAULTS,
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

describe("readLimits", () => {
  it("uses the defaults when nothing is set", () => {
    expect(readLimits({})).toEqual(DEFAULTS);
  });
  it("takes positive numbers and ignores the rest", () => {
    expect(readLimits({ MEMGUARD_START_MIN_MB: "4000", MEMGUARD_FLOOR_MB: "abc", MEMGUARD_MAX_PROCESSES: "-3" })).toEqual({
      ...DEFAULTS,
      startMinMb: 4000,
    });
  });
});

describe("readLimits with a script's own limits", () => {
  it("uses the script's limits over the defaults, and the env over both", () => {
    expect(readLimits({}, { startMinMb: 2048, floorMb: 400 })).toEqual({ ...DEFAULTS, startMinMb: 2048, floorMb: 400 });
    expect(readLimits({ MEMGUARD_START_MIN_MB: "1000", MEMGUARD_FLOOR_MB: "900" }, { startMinMb: 2048, floorMb: 400 })).toEqual({
      ...DEFAULTS,
      startMinMb: 1000,
      floorMb: 900,
    });
    expect(readLimits({}, {})).toEqual(DEFAULTS);
  });
});

describe("parseArgs", () => {
  it("takes leading guard options and leaves the command whole", () => {
    expect(parseArgs(["--start-min=1800", "--floor=400", "next", "dev", "--floor=1"])).toEqual({
      script: { startMinMb: 1800, floorMb: 400 },
      command: ["next", "dev", "--floor=1"],
    });
  });
  it("treats a command with no guard options as the command", () => {
    expect(parseArgs(["next", "dev"])).toEqual({ script: {}, command: ["next", "dev"] });
  });
});

describe("reusesRunningServer", () => {
  it("is true only with a --url argument", () => {
    expect(reusesRunningServer(["tsx", "scripts/budget.ts", "--url=http://localhost:3000"])).toBe(true);
    expect(reusesRunningServer(["tsx", "scripts/budget.ts", "--local"])).toBe(false);
  });
});

describe("parseSample", () => {
  it("reads free commit and the process list", () => {
    expect(parseSample("S 2304 10:4:node.exe|11:10:cmd.exe|")).toEqual({
      freeMb: 2304,
      processes: [
        { pid: 10, ppid: 4, name: "node.exe" },
        { pid: 11, ppid: 10, name: "cmd.exe" },
      ],
    });
  });
  it("accepts a sample with no processes and rejects other lines", () => {
    expect(parseSample("S 512 ")).toEqual({ freeMb: 512, processes: [] });
    expect(parseSample("WARNING: something")).toBeNull();
  });
});

describe("descendants", () => {
  const tree = [
    { pid: 1, ppid: 0, name: "root" },
    { pid: 2, ppid: 1, name: "a" },
    { pid: 3, ppid: 2, name: "b" },
    { pid: 4, ppid: 3, name: "c" },
    { pid: 5, ppid: 9, name: "unrelated" },
    { pid: 6, ppid: 6, name: "self-parent" },
  ];
  it("walks children, grandchildren and further", () => {
    expect(descendants(tree, 1).map((p) => p.pid)).toEqual([2, 3, 4]);
  });
  it("finds nothing under a leaf or an unknown pid", () => {
    expect(descendants(tree, 4)).toEqual([]);
    expect(descendants(tree, 42)).toEqual([]);
  });
  it("does not loop on a cycle", () => {
    const cycle = [
      { pid: 7, ppid: 8, name: "x" },
      { pid: 8, ppid: 7, name: "y" },
    ];
    expect(descendants(cycle, 7).map((p) => p.pid)).toEqual([8]);
  });
});

describe("preflight", () => {
  it("passes with enough free commit and no Next process", () => {
    expect(preflight({ freeMb: DEFAULTS.startMinMb, nextProcesses: [] }, DEFAULTS)).toEqual({ ok: true });
  });
  it("refuses below the start minimum", () => {
    const result = preflight({ freeMb: DEFAULTS.startMinMb - 1, nextProcesses: [] }, DEFAULTS);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/free commit/);
  });
  it("refuses while another Next process runs, whatever the memory", () => {
    const result = preflight({ freeMb: 99999, nextProcesses: [{ pid: 77 }] }, DEFAULTS);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/pid 77/);
  });
});

describe("verdict", () => {
  it("keeps running above the floor and under the cap", () => {
    expect(verdict({ freeMb: DEFAULTS.floorMb, treeSize: DEFAULTS.maxTreeProcesses }, DEFAULTS)).toEqual({ stop: false });
  });
  it("stops under the floor", () => {
    expect(verdict({ freeMb: DEFAULTS.floorMb - 1, treeSize: 1 }, DEFAULTS).stop).toBe(true);
  });
  it("stops past the process cap", () => {
    expect(verdict({ freeMb: 99999, treeSize: DEFAULTS.maxTreeProcesses + 1 }, DEFAULTS).stop).toBe(true);
  });
});

describe("orphanWorkers", () => {
  const worker = (pid, ppid, root = "D:\\Git\\colloquiz") => ({
    pid,
    ppid,
    name: "node.exe",
    cmd: `"node" ${root}\\.next\\dev\\build\\postcss.js 4982${pid}`,
  });
  const server = { pid: 100, ppid: 1, name: "node.exe", cmd: "node D:\\Git\\colloquiz\\node_modules\\next\\dist\\server\\lib\\start-server.js" };

  it("finds this repo's PostCSS workers whose parent is gone", () => {
    const processes = [server, worker(1, 100), worker(2, 16480), worker(3, 16480)];
    expect(orphanWorkers(processes, "d:/Git/colloquiz").map((p) => p.pid)).toEqual([2, 3]);
  });
  it("leaves workers with a live parent, other repos' workers and other processes", () => {
    const processes = [
      server,
      worker(1, 100),
      worker(4, 16480, "D:\\Git\\other"),
      { pid: 5, ppid: 16480, name: "node.exe", cmd: "node D:\\Git\\colloquiz\\node_modules\\vitest\\vitest.mjs" },
      { pid: 6, ppid: 16480, name: "node.exe" },
    ];
    expect(orphanWorkers(processes, "D:\\Git\\colloquiz\\")).toEqual([]);
  });
});

describe("isNextProcess", () => {
  it("recognises a Next server, dev and build", () => {
    expect(isNextProcess('"node" D:\\Git\\colloquiz\\node_modules\\next\\dist\\server\\lib\\start-server.js')).toBe(true);
    expect(isNextProcess('"C:\\node.exe" "D:\\Git\\colloquiz\\node_modules\\next\\dist\\bin\\next" dev -p 3100')).toBe(true);
    expect(isNextProcess("node D:/x/node_modules/next/dist/bin/next build")).toBe(true);
  });
  it("ignores other node processes", () => {
    expect(isNextProcess('"node" D:\\Git\\colloquiz\\.next\\dev\\build\\postcss.js 54602')).toBe(false);
    expect(isNextProcess("node D:/x/node_modules/vitest/vitest.mjs run")).toBe(false);
    expect(isNextProcess("node D:/x/node_modules/next/dist/bin/next lint")).toBe(false);
  });
});
