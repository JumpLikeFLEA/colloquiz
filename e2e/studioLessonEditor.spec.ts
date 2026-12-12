/**
 * Two reads that broke in production on 2026-12-12 because PostgREST found two relationships for one
 * embed (PGRST201) and refused it:
 *   - the Studio lesson editor's version list embeds `profiles` from `lesson_versions`, and migration
 *     126's `lesson_listens` (both FKs inside its PK) is a second, many-to-many path between them;
 *   - the account export's listens read embeds `lessons` from `lesson_versions`, two paths since 041
 *     (`lesson_versions.lesson_id`, `lessons.published_version_id`).
 * Neither shows in a unit test: the client is mocked there, and only a real PostgREST reads the FKs.
 * docs/decisions/0311, "Consequence (2026-12-12)".
 *
 * Local stack fixtures (scripts/seed-local-fixtures.ts): play006-editor edits the play-006-smoke course.
 */

import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { FIXTURE_PASSWORD, signInThroughForm } from "../scripts/fixtureSignIn";
import { FIXTURES, storageStatePath } from "./fixtures";

const EDITOR = "play006-editor@example.com";
const COURSE_SLUG = "play-006-smoke";
const LESSON_SLUG = "free-lesson";

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error(`this spec needs the local stack's URL and service key in the env (got ${url ?? "no URL"})`);
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

async function userId(email: string): Promise<string> {
  const { data, error } = await admin().auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const user = data.users.find((u) => u.email === email);
  if (!user) throw new Error(`${email} is missing`);
  return user.id;
}

test.describe("editor", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the lesson editor opens, and its version list answers", async ({ page, baseURL }) => {
    const { data: course, error: courseErr } = await admin().from("courses").select("id").eq("slug", COURSE_SLUG).single();
    if (courseErr) throw courseErr;
    const { data: lesson, error: lessonErr } = await admin()
      .from("lessons")
      .select("id, title")
      .eq("course_id", course.id)
      .eq("slug", LESSON_SLUG)
      .single();
    if (lessonErr) throw lessonErr;
    const { count, error: versionsErr } = await admin()
      .from("lesson_versions")
      .select("id", { count: "exact", head: true })
      .eq("lesson_id", lesson.id);
    if (versionsErr) throw versionsErr;
    // With no saved version the list check below would pass on zero rows.
    expect(count, "the fixture lesson has no saved version").toBeGreaterThan(0);

    await signInThroughForm(page, baseURL ?? "", EDITOR, `is missing (password ${FIXTURE_PASSWORD}); seed the local stack`);
    await page.goto(`/studio/courses/${course.id}/lessons/${lesson.id}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: lesson.title })).toBeVisible();

    // The same read through the route the History dialog refreshes from. Not through the dialog
    // itself: this fixture has no author seat, so Studio's write freeze (docs/decisions/0155)
    // disables the editor's buttons, History included.
    const res = await page.request.get(`/api/admin/courses/${course.id}/lessons/${lesson.id}/versions`);
    expect(res.status(), await res.text()).toBe(200);
    const { versions } = (await res.json()) as { versions: unknown[] };
    expect(versions).toHaveLength(count ?? 0);
  });
});

test.describe("learner", () => {
  test.use({ storageState: storageStatePath("prog002") });

  test("the account export answers 200", async ({ page }) => {
    // The export is capped per hour (migration 038); this spec runs once per phone project.
    const { error } = await admin().from("account_export_log").delete().eq("user_id", await userId(FIXTURES.prog002));
    if (error) throw error;

    const res = await page.request.get("/api/account/export");
    expect(res.status(), await res.text()).toBe(200);
  });
});
