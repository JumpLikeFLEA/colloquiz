import type { NextConfig } from "next";

// Avatars are served from the project's Supabase Storage host, which differs
// per environment — derive it from the same env var the Supabase clients use
// rather than hardcoding a project ref.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : undefined;
// Derived, not hardcoded to "https", for the same reason the hostname above
// is: a local `supabase start` stack serves over plain http, and SHELL-008's
// course-cover images need next/image to load against it for
// `npm run budget` to be runnable locally at all. The hosted project is
// always https, so this changes nothing in production.
const supabaseProtocol = supabaseUrl ? (new URL(supabaseUrl).protocol.replace(":", "") as "http" | "https") : undefined;

// The build identifier stamped onto feedback submissions (see lib/appVersion.ts).
// Resolved here, at build time, because `VERCEL_GIT_COMMIT_SHA` is a server-side
// build variable — the `env` key below inlines it into the client bundle, which
// is what lets a report carry the version the REPORTER was running rather than
// the version currently deployed. An explicit NEXT_PUBLIC_APP_VERSION wins, as
// an escape hatch for non-Vercel builds.
const appVersion =
  process.env.NEXT_PUBLIC_APP_VERSION || process.env.VERCEL_GIT_COMMIT_SHA || "dev";

const isDev = process.env.NODE_ENV === "development";

// `npm run dev` (webpack) keeps its compile cache in memory, not on disk
// (docs/decisions/0285, "In-memory dev cache"): writing the on-disk cache about a
// minute after a compile took commit from 1,487 to 4,378 MB within 2.6 s on the
// owner's laptop, and the in-memory cache peaked at 1.9 GB where the disk cache
// peaked at 3.2-3.3 GB. Only on a webpack dev server: Next sets TURBOPACK for every
// Turbopack run (`next build`, the budget, `dev:turbopack`, Vercel), and Next 16
// fails a Turbopack build that finds a `webpack` key.
const devMemoryCache: NextConfig["webpack"] = (config, { dev }) => {
  if (dev) config.cache = { type: "memory" };
  return config;
};

// ── Content Security Policy ──────────────────────────────────────────────
// Shipped REPORT-ONLY first (locked decision): it observes and logs violations
// without blocking anything, so the real policy can be tightened against real
// traffic before it is enforced. No nonces — a nonce-based CSP forces every page
// to render dynamically (Next injects nonces per request), which would throw
// away the static/streamed rendering the app is built around; the cost is
// keeping 'unsafe-inline' for the framework's and next-themes' inline scripts.
//
// Origins allowed beyond 'self':
//   • Supabase — REST + Realtime websocket + Storage uploads (connect), avatar
//     images (img), voice-recording playback through signed URLs (media)
//   • Vercel — analytics script (script) + Web Vitals beacon (connect)
const supabaseHttps = supabaseUrl ? new URL(supabaseUrl).origin : "";
const supabaseWss = supabaseHost ? `wss://${supabaseHost}` : "";

const csp = [
  `default-src 'self'`,
  // 'unsafe-eval' only in dev (React uses eval for better stack traces).
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://va.vercel-scripts.com`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' blob: data: ${supabaseHttps}`.trim(),
  `font-src 'self' data:`,
  // VOICE-004: a voice take plays from a signed Storage URL on the Supabase
  // origin; blob: is the recorder's own listen-back before sending (VOICE-005).
  // Without this, media falls back to default-src 'self' and both are blocked.
  `media-src 'self' blob: ${supabaseHttps}`.trim(),
  `connect-src 'self' ${supabaseHttps} ${supabaseWss} https://vitals.vercel-insights.com https://va.vercel-scripts.com`.replace(/\s+/g, " ").trim(),
  // PLAY-001 lesson video facade: no iframe exists until the learner clicks
  // (see app/components/lesson-player/blocks/VideoBlock.tsx), so this only
  // ever permits an embed the learner opted into, never an eager one.
  `frame-src 'self' https://www.youtube-nocookie.com`,
  `frame-ancestors 'none'`,
  `base-uri 'self'`,
  // PAY-006/PAY-009 (docs/decisions/0317 Decision 6): the buy form posts here and is answered
  // with a 303 to lava's payment page, which Chrome checks against form-action. The first real
  // invoice (live test, 2026-12-15) sent the buyer to https://app.lava.top/products/<product>/<offer>.
  `form-action 'self' https://app.lava.top`,
  `object-src 'none'`,
  `upgrade-insecure-requests`,
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy-Report-Only", value: csp },
  // Defence in depth alongside the CSP frame-ancestors 'none' above.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // microphone=(self) on every route, not only the lesson page: a policy is
  // fixed when the document loads, and a learner usually reaches a lesson by a
  // client-side navigation from `/` or the course page, so a lesson-only rule
  // left Chrome refusing the recorder without a prompt (docs/decisions/0202).
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  // VOICE-012 (docs/decisions/0187): the analysis instructions are read from disk at request
  // time (lib/voice/analysis/server.ts), so the routes that run the pipeline ship the folder.
  outputFileTracingIncludes: {
    "/api/voice/**": ["./prompts/voice-analysis/**/*"],
    "/api/writing/checks/**": ["./prompts/writing-analysis/**/*"],
    "/api/writing/checks": ["./prompts/writing-analysis/**/*"],
    "/api/studio/imports": ["./prompts/course-import/**/*"],
    "/api/studio/imports/**": ["./prompts/course-import/**/*"],
    // VOC-003: the Vocabulary translation instruction (lib/vocabulary/translate/server.ts).
    "/api/cron/vocab-translation-sweep": ["./prompts/vocab-translation/**/*"],
    // OPS-033: the sponsor report embeds PT Sans (Cyrillic) read from disk at request time.
    "/api/studio/costs/report": ["./assets/fonts/**/*"],
  },
  ...(isDev && !process.env.TURBOPACK ? { webpack: devMemoryCache } : {}),
  // Drop the `X-Powered-By: Next.js` banner — no reason to advertise the stack.
  poweredByHeader: false,
  // Required because app/(english)/ and app/(colloquiz)/ are now two root
  // layouts with no single layout to compose a shared 404 from
  // (docs/decisions/0046). Still experimental as of Next 16 — see that
  // decision's "Experimental-flag risk, recorded".
  experimental: {
    globalNotFound: true,
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: appVersion,
  },
  images: {
    // 31 days, not Next 16's 4 h default (docs/decisions/0318): Supabase Storage sends
    // max-age=3600, so every cover and lesson image was re-transformed after each 4 h window and
    // the Hobby plan's 5,000 monthly transformations ran short. Safe because every upload goes
    // to a new random path; a deleted object's variants can outlive it (purge in Vercel).
    minimumCacheTTL: 2678400,
    remotePatterns: supabaseHost
      ? [
          {
            protocol: supabaseProtocol,
            hostname: supabaseHost,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
    ];
  },
  // SHELL-001: Colloquiz moved wholesale under /app so the English surface
  // (planned M2) can own the clean top-level URLs. Every route that used to
  // live directly under (main) gets a 308 here — enumerated from the route
  // tree (see `find "app/(colloquiz)/(main)/app" -name page.tsx`), not from
  // memory.
  // `redirects` run BEFORE proxy.ts (Next.js redirecting guide), so this list
  // is what a stale bookmark or an old share link actually hits first; the
  // proxy's own legacy `/dashboard` → `/progress` shortcut had to be
  // re-keyed onto the new `/app/...` paths for the same reason.
  //
  // "courses" was dropped from this list (SHELL-007, docs/decisions/0049):
  // it never had a target — `find "app/(colloquiz)/(main)/app" -iname
  // courses` finds nothing, so the 308 pointed at a route that doesn't
  // exist — and SHELL-005 (docs/decisions/0044) has since assigned
  // `/courses/[course-slug]/[lesson-slug]` to the public English surface.
  // Left in, this redirect would have run before proxy.ts and 308'd every
  // English course/lesson request to a 404 under /app.
  async redirects() {
    const movedSegments = [
      "achievements",
      "admin",
      "advanced",
      "build",
      "custom",
      "dashboard",
      "duels",
      "groups",
      "leaderboard",
      "my-quizzes",
      "progress",
      "quiz",
      "results",
      "s",
      "settings",
      "students",
    ];
    return [
      // SHELL-020 (docs/decisions/0109 Decision 3): course authoring moved
      // into Studio. Listed BEFORE the segment list below, which would never
      // match /app/... anyway, so order is for the reader. API routes under
      // /api/admin/courses did not move. Bare /app/admin/courses is matched
      // by :path* (zero or more segments).
      {
        source: "/app/admin/courses/:path*",
        destination: "/studio/courses/:path*",
        permanent: true,
      },
      // SHELL-013's temporary `/` → `/app` 307 is REMOVED here: SHELL-010
      // gave `/` a real page (app/(english)/page.tsx), so it no longer needs
      // a redirect at all — `curl -I /` returns 200 straight from that route.
      ...movedSegments.map((segment) => ({
        source: `/${segment}/:path*`,
        destination: `/app/${segment}/:path*`,
        permanent: true,
      })),
      // "invite" left the list above with COH-003 (docs/decisions/0107):
      // /invite/[token] is now the English surface's cohort-invite claim
      // page, whose tokens are 32 hex chars. The legacy tutor invite link
      // (/app/invite/[token], tutor_invites.token, a UUID since 006) keeps
      // its redirect, matched by its UUID shape only, so neither kind of
      // link can reach the other's page.
      {
        source: "/invite/:token([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})",
        destination: "/app/invite/:token",
        permanent: true,
      },
    ];
  },
  // docs/decisions/0365: /signup is served by the login route, so /login and /signup are one
  // route segment. AuthScreen swaps the two URLs with history.replaceState (0222 D1), which keeps
  // the router's tree; the EN/RU switch's Server Action then re-renders whatever route the URL
  // names. With a page of its own, "Sign up" from /login?next=/ followed by a switch rendered the
  // signup segment fresh and dropped everything typed (e2e/authLanguage.spec.ts 8(b), failed on
  // both engines without this). The visible URL stays /signup; the query passes through, so
  // /signup?next=/ renders /login?mode=register&next=/. Runs after proxy.ts, which still sees
  // /signup and bounces a signed-in visitor as before.
  async rewrites() {
    return [{ source: "/signup", destination: "/login?mode=register" }];
  },
};

export default nextConfig;
