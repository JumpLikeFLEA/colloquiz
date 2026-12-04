import path from "node:path";
import { defineConfig } from "vitest/config";

// Two projects under one `npm test`, per docs/decisions/0004-vitest-scope.md's
// own "what would make us revisit it": a suite that needs jsdom/React moves to
// its own project rather than loosening the "unit" project's `environment:
// "node"`. See docs/decisions/0036-auth003-editor-test-project.md.
//
// "unit": pure lib/ + scripts/ modules — no jsdom, no React rendering, no
// database. Unchanged from 0004.
//
// "editor": React Testing Library component tests for the authoring UI under
// app/ (AUTH-003 practice-item forms). jsdom environment, "@/" alias resolved
// to match tsconfig so these components can import the same way app code does.
export default defineConfig({
  test: {
    // Four workers, not one per CPU thread: with the default (15 on the owner's
    // laptop) a full run took over 2.2 GB of free commit and was stopped by the
    // memory guard; with 4 it peaked at 1,562 MB and took 108 s instead of 61
    // (docs/decisions/0285 "Measured"). `--maxWorkers=N` still overrides it.
    maxWorkers: 4,
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["lib/**/*.test.{ts,tsx}", "scripts/**/*.test.{mjs,js,ts}"],
        },
      },
      {
        resolve: {
          alias: { "@": path.resolve(import.meta.dirname) },
        },
        test: {
          name: "editor",
          environment: "jsdom",
          // Heavy component tests exceed the 5 s default when the whole suite runs in
          // parallel; the same files pass alone and with --maxWorkers=2 (OPS-032 run).
          testTimeout: 20000,
          include: ["app/**/*.test.{ts,tsx}"],
          // A default no-network `fetch` per test: see the file for the CI race it closes.
          setupFiles: ["./vitest.setup.editor.ts"],
          // A signed-in player records the lesson open and attempts through the browser
          // client. Without these the client throws and the catch logs after the test has
          // ended (7 such lines in CI run 47114393928, the same teardown race). With them
          // the client is created, finds no session and returns before any request
          // (lib/lessonPlayer/attemptStore.ts, lessonOpen.ts). `.test` never resolves.
          env: {
            NEXT_PUBLIC_SUPABASE_URL: "https://supabase.test",
            NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
          },
        },
      },
    ],
  },
});
