/**
 * The one place app/ and lib/ take zod from (docs/decisions/0349). Import it as
 * `import * as z from "@/lib/zod"` in app/, by a relative path in lib/ (the unit test project
 * has no `@` alias). A type-only `import type { z } from "zod"` ships nothing and stays as it is.
 *
 * Why: zod's `z` object carries `z.locales`, its error messages in every language it supports.
 * `import { z } from "zod"` keeps all of them in the bundle, and the lesson player parses the
 * lesson in the browser, so every lesson page downloaded them and used none (about 40 KB; the
 * figures are in 0349).
 *
 * Why not `import * as z from "zod"` directly: it drops the locales too, but zod's package says
 * `"sideEffects": false`, so the build also drops the module that sets zod's English messages,
 * on the server as well. Every "Invalid input: expected string, received number" would become
 * "Invalid input", and Studio's editor errors and the course import's repair step read those
 * messages. Vitest removes no unused code, so the tests would still pass; only a build shows it
 * (0349 has the build check). This file sets the English messages itself; this repo's package
 * has no `sideEffects` flag, so the bundler keeps the call.
 *
 * ESLint (eslint.config.mjs) forbids a value import of `z`, or of the whole module, from "zod"
 * in app/ and lib/, except here and in tests.
 */
import { config } from "zod";
import { en } from "zod/v4/locales";

config(en());

export * from "zod";
