import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import type { InvitePreview } from "@/lib/runInvites";
import { linkStatement } from "@/lib/teacherLinks";

/**
 * docs/decisions/0363: the invite page follows the saved EN/RU choice in all eight states, with the
 * switch in its top bar. getInvitePreview is mocked: the pending and claimed states have no local
 * fixture (only not_found is reachable in e2e).
 */

const state = vi.hoisted(() => ({
  lang: "en" as "en" | "ru",
  signedIn: false,
  email: "learner@example.com" as string | null,
  preview: { state: "not_found" } as InvitePreview,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: state.lang }) }),
}));
vi.mock("@/lib/signedInAccount", () => ({
  getSignedInAccount: async () => (state.signedIn ? { email: state.email, username: null, isEditor: false, unreadMessages: 0 } : null),
}));
vi.mock("@/lib/runInvitesServer", () => ({ getInvitePreview: async () => state.preview }));
// The switch's Server Action module reads next/headers' cookies() to write; never called here.
vi.mock("../../setSurfaceLang", () => ({ setSurfaceLang: async () => {} }));
// BandTopBar is an async Server Component, which renderToStaticMarkup cannot render (the
// start/page.test.tsx precedent). A sync stand-in keeps what this page hands it.
vi.mock("../../BandTopBar", () => ({
  BandTopBar: ({ toggle, account }: { toggle?: ReactNode; account?: ReactNode }) => (
    <header>
      {toggle}
      {account}
    </header>
  ),
}));

import InvitePage from "./page";
import { inviteCopy, inviteMeta } from "./inviteCopy";

const TOKEN = "0".repeat(32);
const base = {
  courseSlug: "a-course",
  courseTitle: "A Course Title",
  runTitle: "Spring run",
  runStartsAt: "2026-12-01T00:00:00Z",
  tier: "extended" as const,
  alreadyEnrolled: false,
  teacherName: "Teacher Name",
};

type Case = { name: string; preview: InvitePreview; signedIn: boolean; expect: (c: (typeof inviteCopy)["en"]) => string[] };

const CASES: Case[] = [
  {
    name: "pending, signed out",
    preview: { ...base, state: "pending" },
    signedIn: false,
    expect: (c) => [c.eyebrow, c.tier.extended, c.pending.title, c.pending.signedOutBody, c.pending.signedOutCta],
  },
  {
    name: "pending, signed in",
    preview: { ...base, state: "pending" },
    signedIn: true,
    expect: (c) => [c.eyebrow, c.pending.title, c.pending.joiningAs, c.pending.join, c.pending.otherAccount.before, c.pending.otherAccount.signOut, c.pending.otherAccount.after],
  },
  {
    name: "pending, already enrolled",
    preview: { ...base, state: "pending", alreadyEnrolled: true, tier: "basic" },
    signedIn: true,
    expect: (c) => [c.eyebrow, c.tier.basic, c.alreadyEnrolled.title, c.alreadyEnrolled.body, c.goToCourse],
  },
  { name: "claimed by you", preview: { ...base, state: "claimed_by_you" }, signedIn: true, expect: (c) => [c.claimedByYou.title, c.claimedByYou.body, c.goToCourse] },
  { name: "used", preview: { ...base, state: "used" }, signedIn: false, expect: (c) => [c.used.title, c.used.body, c.home] },
  { name: "expired", preview: { ...base, state: "expired" }, signedIn: false, expect: (c) => [c.expired.title, c.expired.body, c.home] },
  { name: "revoked", preview: { ...base, state: "revoked" }, signedIn: false, expect: (c) => [c.revoked.title, c.revoked.body, c.home] },
  { name: "not found", preview: { state: "not_found" }, signedIn: false, expect: (c) => [c.eyebrow, c.notFound.title, c.notFound.body, c.home] },
];

/** Every string leaf of a copy object. */
function leaves(o: unknown): string[] {
  if (typeof o === "string") return [o];
  if (o && typeof o === "object") return Object.values(o).flatMap(leaves);
  return [];
}

/** renderToStaticMarkup's text escaping, so a string can be looked for in the markup. */
const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");

async function render(c: Case, lang: "en" | "ru") {
  state.lang = lang;
  state.signedIn = c.signedIn;
  state.preview = c.preview;
  return renderToStaticMarkup(await InvitePage({ params: Promise.resolve({ token: TOKEN }) }));
}

beforeEach(() => {
  state.lang = "en";
  state.signedIn = false;
  state.email = "learner@example.com";
  state.preview = { state: "not_found" };
});

describe("/invite/<token> in the saved language (0363)", () => {
  it.each(CASES)("$name: Russian strings, no English page string, the switch named «Язык»", async (c) => {
    const html = await render(c, "ru");
    for (const s of c.expect(inviteCopy.ru)) expect(html).toContain(esc(s));
    for (const s of leaves(inviteCopy.en)) expect(html, `English "${s}" on the Russian page`).not.toContain(esc(s));
    expect(html).toContain('role="group" aria-label="Язык"');
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*lang="ru"/);
    // The course title is content: never translated.
    if (c.preview.state !== "not_found") expect(html).toContain(base.courseTitle);
  });

  it.each(CASES)("$name: English unchanged, no Russian page string, the switch named Language", async (c) => {
    const html = await render(c, "en");
    for (const s of c.expect(inviteCopy.en)) expect(html).toContain(esc(s));
    for (const s of leaves(inviteCopy.ru)) expect(html, `Russian "${s}" on the English page`).not.toContain(esc(s));
    expect(html).toContain('role="group" aria-label="Language"');
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*lang="en"/);
  });

  it("the link statement follows the language too", async () => {
    const pending = CASES[0];
    expect(await render(pending, "ru")).toContain(esc(linkStatement.ru.leave));
    expect(await render(pending, "en")).toContain(esc(linkStatement.en.leave));
  });

  it("signed in with no email: the account line without one, in Russian", async () => {
    state.email = null;
    const html = await render(CASES[1], "ru");
    expect(html).toContain(inviteCopy.ru.pending.joiningSignedIn);
    expect(html).not.toContain(inviteCopy.ru.pending.joiningAs);
  });

  it("the Russian copy is complete: every English key has a Russian string, and none is the English one", () => {
    const en = leaves(inviteCopy.en);
    const ru = leaves(inviteCopy.ru);
    expect(ru).toHaveLength(en.length);
    for (const [i, s] of ru.entries()) expect(s, `RU leaf ${i}`).not.toBe(en[i]);
  });

  it("the share preview stays English (0137)", () => {
    expect(inviteMeta.metaTitleFor("X")).toBe("Invite to X");
    expect(inviteMeta.ogEyebrow).toBe("You’re invited");
  });
});
