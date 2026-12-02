import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SITE_URL } from "@/lib/site";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { pageLangForPath, parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { PATHNAME_HEADER } from "@/lib/requestPath";
import { englishThemeScript } from "@/lib/theme";
import { getThemePreference } from "@/lib/themePreferenceServer";
import { EntryViewBeacon } from "./EntryViewBeacon";
import { HtmlLangSync } from "./HtmlLang";
import { landingShareText } from "./landingCopy";
import { bodyFont } from "../bodyFont";
import { caveat, unbounded } from "../displayFonts";
import "../globals.css";

// The body face is Montserrat (owner, 2026-11-05, docs/decisions/0219,
// replacing Geist here), defined in app/bodyFont.ts and shared with Studio.
// Geist Mono is NOT loaded here: nothing under this surface renders monospace
// text (docs/decisions/0046).

// Alina Cher's two display faces, Unbounded and Caveat, are defined in
// app/displayFonts.ts and shared with the sign-in screens (VIS-006).

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // The English surface's name is Alina Cher (owner, 2026-10-17,
  // docs/decisions/0161, superseding 0137): the tab title, the `· Alina Cher` suffix and
  // og:site_name. Pages set their own title/description; Next fills
  // og:title/og:description from those.
  title: {
    default: alliengllCopy.siteName,
    template: `%s · ${alliengllCopy.siteName}`,
  },
  // The landing's subtitle (SHELL-032, docs/decisions/0168).
  description: landingShareText().description,
  openGraph: { siteName: alliengllCopy.siteName, type: "website" },
  robots: { index: false, follow: false },
};

// No ThemeProvider on this surface (docs/decisions/0046). The theme is the
// learner's choice from /my/settings, shared with Colloquiz and Studio
// through next-themes' own localStorage key and profiles.theme_preference
// (docs/decisions/0181), else the device's preference. englishThemeScript
// (lib/theme.ts) runs before first paint — the same "first thing after
// <head>, before any other body content" position next-themes itself uses —
// so `.dark` (globals.css's dark-token selector) is on <html> before a pixel
// is drawn, with no flash. Kept dependency-free and tiny on purpose: this is
// the whole cost of dark mode on this surface.

export default async function EnglishRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // The saved EN/RU choice (docs/decisions/0080), for `<html lang>`.
  // Reading cookies here costs nothing extra: every route under this
  // layout is already dynamic (each reads the Supabase session cookies).
  // It stays current because the toggle saves through a Server Action,
  // which re-renders the layout too, not just the page.
  const savedLang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  // The page's chrome language on a full load (SHELL-018, docs/decisions/
  // 0091). The path comes from proxy.ts; HtmlLangSync keeps it current
  // across client-side navigation, which this layout doesn't re-render for.
  const lang = pageLangForPath((await headers()).get(PATHNAME_HEADER) ?? "", savedLang);
  // A signed-in learner's saved theme, adopted before first paint (0181).
  // Null, and no network call, for an anonymous visitor.
  const themeScript = englishThemeScript(await getThemePreference());

  return (
    // suppressHydrationWarning: the inline script below sets `class` before
    // hydration, so server and client markup necessarily disagree here —
    // same reasoning as the Colloquiz root layout. It also covers `lang`,
    // which HtmlLang.tsx may set after load.
    <html lang={lang} suppressHydrationWarning className={`${bodyFont.variable} ${unbounded.variable} ${caveat.variable} surface-alina h-full antialiased`}>
      {/* flex column + min-h-svh here (not on any page's own <main>) is the
          one full-height anchor for the whole surface: the wrapper below
          grows (flex-1) to fill the viewport, and each page's root takes
          flex-1 so its grid paper reaches the bottom on a short page, while
          long content just pushes past 100svh as normal. There is no footer
          (owner, 2026-12-02, docs/ui-decisions.md). A page's own <main>
          reintroducing min-h-svh double-forces height against this — don't
          add it back on any page under this layout. */}
      <body className="flex min-h-svh flex-col">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <EntryViewBeacon />
        <div className="flex flex-1 flex-col">{children}</div>
        {/* A bundling anchor, not a link anyone sees (`hidden`: no box, not
            in the accessibility tree, never prefetched). Turbopack puts
            next/link's client code in this layout's chunk only when the
            layout itself renders a Link; the removed footer was that Link.
            Without it every English page got its own copy, and /start
            loaded it twice: +7.8 KB on most routes (measured on the local
            stack, 2026-12-02: /start 170,312 -> 178,493 B, the free lesson
            274,390 -> 282,174 B; with this anchor back, /start's scripts
            537,162 B uncompressed against 537,499 B with the footer). Remove
            it only with `npm run budget:local` before and after. */}
        <Link href="/" hidden prefetch={false} />
        <HtmlLangSync savedLang={savedLang} />
        {/* Kept per docs/decisions/0046: the only source of field Web
            Vitals, which is the evidence the Performance boundary's own
            budget requirement asks for. Cookieless, same as the Colloquiz
            root — see app/(colloquiz)/layout.tsx. <Analytics/> (Vercel Web
            Analytics pageviews) is deliberately NOT added here — OPS-008
            (docs/decisions/0069) chose a first-party funnel_events table
            instead, since custom events require a Pro/Enterprise plan this
            project isn't on. */}
        <SpeedInsights />
      </body>
    </html>
  );
}
