import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

// docs/decisions/0349: zod reaches app/ and lib/ only through lib/zod.ts, which sets the English
// messages, so the build can drop z.locales (about 40 KB on every lesson page). A plain
// `import { z } from "zod"` ships every locale; `import * as z from "zod"` drops the English
// messages too. `importNames` also reports `import * as z`. A type-only import ships nothing.
const ZOD_VALUE_IMPORT = {
  name: 'zod',
  importNames: ['z', 'default'],
  allowTypeImports: true,
  message:
    'Import zod as `import * as z from "@/lib/zod"` (a relative path in lib/): lib/zod.ts sets the English messages so the build can drop z.locales (docs/decisions/0349). A type-only import is fine.',
}

// The English surface's heavy dependencies (OPS-006, below).
const ENGLISH_SURFACE_PATHS = [
  { name: 'recharts', message: 'Recharts is Colloquiz-only (Progress charts) — not for the English surface.' },
  { name: 'katex', message: 'KaTeX is for Colloquiz quiz-question maths — not for the English surface.' },
  { name: 'framer-motion', message: 'Framer Motion is Colloquiz-only unless the English surface itself needs it.' },
  { name: '@supabase/ssr', message: 'The English landing and free lessons render without an authenticated session — no @supabase/ssr on this path.' },
]
const ENGLISH_SURFACE_FILES = ['app/(english)/**/*.{ts,tsx}', 'app/components/lesson-player/**/*.{ts,tsx}']
const TEST_FILES = ['**/*.test.{ts,tsx}']

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Honour the `_name` convention already used in the codebase for
      // deliberately-unused params and bindings (Topbar's `_displayName`,
      // pickExemplars' `_subject`/`_difficulty`).
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  // OPS-006 / docs/handoff.md "Performance boundary": a visitor on the English
  // surface must not download Colloquiz's heavy dependencies. The byte budget
  // in scripts/budget.ts catches a regression after the fact; this catches the
  // import that would cause one, at review time, on the two trees the English
  // surface actually ships from (app/(english) is planned M2 and doesn't exist
  // yet, but the override still applies once it does).
  //
  // A later block's `no-restricted-imports` REPLACES an earlier one's for the same file, so the
  // zod rule (0349) is listed in each block: app/ and lib/ get zod alone, the English surface gets
  // its four packages plus zod, and its tests get the four packages without zod.
  {
    files: ['app/**/*.{ts,tsx}', 'lib/**/*.{ts,tsx}'],
    ignores: ['lib/zod.ts', ...TEST_FILES],
    rules: { 'no-restricted-imports': ['error', { paths: [ZOD_VALUE_IMPORT] }] },
  },
  {
    files: ENGLISH_SURFACE_FILES,
    ignores: TEST_FILES,
    rules: { 'no-restricted-imports': ['error', { paths: [...ENGLISH_SURFACE_PATHS, ZOD_VALUE_IMPORT] }] },
  },
  {
    files: ENGLISH_SURFACE_FILES.map((f) => f.replace('*.{ts,tsx}', '*.test.{ts,tsx}')),
    rules: { 'no-restricted-imports': ['error', { paths: ENGLISH_SURFACE_PATHS }] },
  },
  // Supplying globalIgnores overrides eslint-config-next's own defaults,
  // so its defaults have to be re-listed here by hand.
  globalIgnores([
    // Defaults of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Vendored shadcn/Radix primitives — upstream code, re-vendored on each add.
    'app/components/ui/**',
    // Vendored from the Figma export. ImageWithFallback's whole job is manual
    // <img> error handling, so no-img-element does not apply to it.
    'app/components/figma/**',
    // Vendored from react-bits at a pinned commit, verbatim (VIS-004,
    // docs/decisions/0174). Upstream code: it assigns refs during render, which
    // react-hooks/refs rejects. tsc still checks it.
    'app/components/react-bits/**',
    'exemplar-archive/**',
    'authored/**',
    'ds-bundle/**',
    '.ds-sync/**',
    '.design-sync/**',
  ]),
])

export default eslintConfig
