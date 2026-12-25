# UI decisions

Deliberate UI decisions with standing force. An entry here says "this is the
way it is, and it was chosen" — a future session that finds one of these
surprising should read the entry rather than "fix" it.

Entries dated before 2026-09-20 were written while `/figma-export` was the
visual source of truth, so many are phrased as departures from it. That folder
is gone and the running app is now the reference; the DECISIONS below still
stand, and their reasoning is the reason they are kept. Do not re-derive them.

Appended to in the same commit as the change it records, with
`docs/ui-decisions-index.md` regenerated (`node scripts/ui-decisions-index.mjs`;
`npm run check` fails while it is stale). Sessions find entries by searching
that index (CLAUDE.md, "UI decisions"; docs/decisions/0301): an entry's first
line, up to its dated parenthetical, is what the search matches, so it should
name the surface, the component or route, and the change.

The quiz platform's entries (SubjectGrid, NotificationBell, Groups, Leaderboard,
Duels, AppSidebar, its Settings and Progress pages) are in
`docs/ui-decisions-colloquiz.md` (docs/decisions/0299). An entry below that names
one of them is pointing there.

## Entries
- Body font: Geist via next/font (Figma export had no font loaded; 
  this is a deliberate choice, do not remove)
- AuthScreen: the apostrophe in "won't be here" is written `won&apos;t`
  (2026-07-27) to satisfy react/no-unescaped-entities. Rendered output is
  byte-identical; do not revert to a bare `'`
- AuthScreen (app/(auth)/AuthScreen.tsx): stats row ("47 Subjects / 10k+ 
  Learners / 500k+ Quizzes") and the Terms of Service / Privacy Policy 
  line removed at user request (2026-07-06); do not restore
- AuthScreen: "Check your email" confirmation view added (2026-07-08) for 
  the Supabase email-confirmation flow; not in the Figma export (which had 
  no auth logic). Composed entirely from classes already used elsewhere in 
  AuthScreen.tsx; do not remove
- AuthScreen: emerald notice box (2026-07-08) mirroring the error box 
  structure, for "email confirmed, please sign in" after clicking a 
  confirmation link on another device; do not remove
- AuthScreen: left decorative panel width changed (2026-07-08) from the 
  Figma fixed widths (w-[460px] xl:w-[520px]) to w-[40%] so the screen 
  splits roughly 40% panel / 60% form at user request; do not restore the 
  fixed widths
- AuthScreen: `redirectTo` prop added (2026-07-09) for the tutor invite-link 
  flow — after sign-in/sign-up the user lands on the `?next=` destination 
  (validated relative path) instead of always "/". Logic-only, no visual 
  change; do not remove
- AuthScreen: inline "forgot" mode added (2026-07-18) behind the formerly 
  decorative "Forgot password?" button — email-only form, Google button / 
  divider / footer-toggle hidden in this mode, reset-specific copy in the 
  "Check your email" view; the left decorative panel was extracted as 
  exported `AuthLeftPanel` and `Field` exported for reuse (JSX/classes 
  unchanged); do not remove
- AuthScreen: Discord OAuth added (2026-07-21). The single full-width 
  "Continue with Google" button became a 2-column row of compact 
  Google / Discord buttons (same button classes, `grid grid-cols-2 gap-3`) 
  so the form height is unchanged; both get a disabled state while any 
  auth request is in flight. Do not restore the single Google button
- ResetPasswordScreen (app/(auth)/reset-password/): set-new-password page 
  added (2026-07-18) for the Supabase password-recovery flow. No Figma 
  source exists; composed entirely from AuthScreen.tsx classes 
  (AuthLeftPanel, Field, header/button/error-box); do not remove
- ui/button.tsx + ui/dialog.tsx: `cursor-pointer` added (2026-07-22) to the 
  buttonVariants base class and to the dialog's close (X) control. Tailwind v4 
  removed the Preflight rule that gave `<button>` a pointer cursor, so every 
  shadcn button in the Figma export renders with the default arrow — a bug in 
  the port, not a design choice. This is the only change to those two files 
  and it alters no spacing, color or DOM structure. Note buttonVariants 
  already sets `disabled:pointer-events-none`, so no `disabled:cursor-not-allowed` 
  is needed there; hand-rolled buttons elsewhere do pair the two
- Settings > Data and privacy (2026-07-27, lib/accountExport.ts +
  settings/DataPrivacySection.tsx + app/api/account/export/route.ts): a new
  LAST section, deliberately set apart from the settings stack by a heavier
  rule (mt-4 pt-8 border-t-2) — these are rights, not preferences, and the
  destructive half must never read as one more row next to a theme toggle.
  Ships the EXPORT half only. GET /api/account/export streams a JSON
  attachment (profile, quiz_results, achievements, group_memberships,
  duel_history) with Cache-Control: no-store. It takes NO caller-supplied
  input — no params, no body — so the caller's own JWT is the only thing that
  selects rows; RLS is the scoping boundary and the .eq("user_id", …) filters
  are belt-and-braces for the indexes. SYNCHRONOUS on purpose: five indexed
  owner-scoped reads with no join fan-out, so a job runner would add a store, a
  status endpoint and a delivery path to save milliseconds. NO RATING is in the
  export and none can be — player_ratings is unreadable even by its owner
  (017), so the standing "never render the rating" rule holds for free.
  buildExportPayload() is pure and lives in lib/ so the document shape is
  testable without a database. ACCOUNT DELETION IS DELIBERATELY NOT BUILT and
  renders nothing at all — it is blocked on a decision about content other
  users depend on. Note for whoever builds it: six FKs to profiles have NO
  ON DELETE action (results.user_id, questions.created_by, questions.reviewed_by,
  quizzes.created_by, generation_batches.created_by, question_reports.resolved_by),
  so deleting an auth user FAILS TODAY; and groups.owner_id ON DELETE CASCADE
  chains through questions/quizzes.group_id into results, so cascading an owner
  would destroy other members' quiz history. Do not add a delete control before
  that is resolved
- Legal surface (2026-08-29, app/(legal)/** + lib/legalDoc.tsx + proxy.ts
  publicRoutes + migration 036 + docs/release/legal/*.md): the public /terms,
  /privacy and /subprocessors pages for the 1.0 release. No Figma source; the
  (legal) layout is composed from classes already in use (the AuthScreen logo
  chip, border/muted tokens, a max-w-3xl reading column) — same precedent as
  NotificationBell and Groups. The three markdown files under
  docs/release/legal/ are the SINGLE SOURCE OF TRUTH (reviewed legal copy); the
  pages readFileSync them at build time (force-static, so no runtime fs on
  Vercel) and render them through lib/legalDoc.tsx, a deliberately small
  Markdown-SUBSET renderer — NOT a general engine and must not become one. It
  handles only the constructs those files use, which is why there is no markdown
  npm dependency; blockquotes are dropped on purpose because the only
  blockquotes in the source are maintainer notes ("Source of truth", "Not legal
  advice") that must not reach users. proxy.ts gained a publicRoutes list read
  signed IN and OUT — kept SEPARATE from authRoutes, which also bounces
  signed-in users away. Do not fold the legal routes into authRoutes
- AuthScreen (app/(auth)/AuthScreen.tsx): sign-up clickwrap RESTORED
  (2026-08-29), deliberately REVERSING the 2026-07-06 entry that removed the
  Terms/Privacy line. Register mode now shows a required consent checkbox ("I am
  13 or over and agree to the Terms of Service and Privacy Policy", links to
  /terms + /privacy) gated in handleSubmit, plus a short consent-by-action note
  under the Google/Discord buttons for the OAuth path (which bypasses the form).
  Consent is RECORDED server-side by migration 036: handle_new_user() stamps
  profiles.terms_accepted_at + terms_version on every new profile. Composed from
  classes already in AuthScreen; the checkbox uses accent-brand. Do not remove
- Age floor lowered 16 → 13 (2026-09-01), deliberately REVERSING the DoR's locked
  "16+ only" decision. The 16+ bar mirrored GDPR Art. 8's DEFAULT digital-consent
  age, but Art. 8 only bites when the legal basis is CONSENT — Colloquiz's basis is
  contract (Art. 6(1)(b)) + legitimate interests, so nothing forces 16, and 16+
  needlessly excluded the secondary-school audience an educational quiz app exists
  for. 13 is the global baseline (US COPPA, lowest GDPR member-state age, UK DPA
  2018). Copy/clause change only — no DOB is collected and there is no server-side
  age logic, just the boolean clickwrap; no migration, terms_version stays '1.0'.
  Touched: legal/terms-of-service.md §2 (+ an under-18 parental-permission clause),
  legal/privacy-policy.md §3.1 + §11, AuthScreen.tsx (4 strings), and the DoR /
  next-session decision records. Under-13 restricted "Child Accounts" (verifiable
  parental consent) are DEFERRED to 1.1 and must NOT be promised in the public docs
- Settings > Data and privacy — DELETE half added (2026-08-29, migration 037 +
  lib/accountDelete.ts + lib/supabase/admin.ts + app/api/account/delete/route.ts +
  settings/DataPrivacySection.tsx). Right to erasure by ANONYMISATION, not row
  deletion (see docs/adr/0002-account-erasure.md — six FKs to profiles block a
  hard delete; groups.owner_id CASCADE would destroy other members' history).
  delete_my_account() (SECURITY DEFINER, returns JSONB) BLOCKS with the group
  list if the caller owns a group that still has other members (do NOT
  auto-transfer — locked in ADR 0002), else anonymises the profile
  (display_name → 'Deleted user', nulls name/city/avatar, sets deleted_at +
  leaderboard_opt_out), deletes solo-owned groups + transient data, and leaves
  results/authored content in place unattributable. The route then removes avatar
  objects and BANS the auth user with the SERVICE ROLE (ban, not delete — the FKs
  forbid delete); ban is the erasure mechanism. 037 also adds `deleted_at IS NULL`
  to the three leaderboard RPCs (belt-and-braces over the opt-out the RPC sets).
  NO column GRANT for deleted_at (same reasoning as 036: written only by the
  SECURITY DEFINER RPC). The route takes NO caller input — JWT is the only
  selector, mirroring the export route. UI is a danger-zone block below the export
  with a type-"DELETE" confirm dialog, export offered first; composed from the
  existing Dialog/Input + destructive-* tokens. lib/supabase/admin.ts is the
  first service-role client — server-only, bypasses RLS, never reaches the
  browser. Do not add a hard-delete path before the six FKs are redesigned (1.2)
- Ops & resilience surface (2026-08-29, Session E). No Figma source for any of it;
  the visible pieces compose from existing card/border/destructive tokens and the
  ErrorDialog copy voice (the NotificationBell precedent).
  • Error boundaries: app/global-error.tsx (INLINE-styled — it replaces the root
    layout, so globals.css/ThemeProvider/Geist are NOT available; a boundary that
    depends on what just failed is no boundary), app/not-found.tsx (root 404 in the
    root layout), app/(main)/error.tsx and app/(auth)/error.tsx (client boundaries;
    (main) renders INSIDE the shell so the sidebar survives one page's throw).
  • Sentry: lib/sentryScrub.ts is a pure, SDK-type-free PII scrubber (drops the whole
    cookie jar incl. the sb-* session, Cookie/Authorization/sb-* headers, email, IP)
    wired into every beforeSend; sendDefaultPii is off. Init split per runtime
    (sentry.server/edge.config.ts + instrumentation-client.ts) and loaded by
    instrumentation.ts register(). INERT without NEXT_PUBLIC_SENTRY_DSN and
    production-only, so dev/CI/build send nothing. Create the project in the EU region.
  • CSP is REPORT-ONLY and NONCE-FREE on purpose (next.config.ts headers()): a
    nonce-based CSP forces every page to render dynamically, discarding the app's
    static/streamed rendering — the cost is keeping 'unsafe-inline' for the framework
    and next-themes inline scripts. Do not switch to nonces without accepting that
    trade. Allows Supabase REST+wss, Sentry ingest, the Vercel analytics script/beacon.
  • Vercel Analytics + Speed Insights (<Analytics/> + <SpeedInsights/> in layout) are
    cookieless — this is load-bearing for the no-cookie-banner decision; do not swap in
    a cookie-setting analytics tool.
  • Metadata/OG: app/icon.tsx, apple-icon.tsx, opengraph-image.tsx generate the brand
    images via next/og from lib/site.ts (SITE_URL falls back to https://colloquiz.app);
    the brand hexes are duplicated in lib/site.ts because Satori has no CSS-var access.
    metadata.robots is index:false to match the noindex launch; app/robots.ts is the
    site-wide rule and /robots.txt is in proxy.ts publicRoutes (or it 307s to /login).
  • Export rate limit: migration 038 mirrors feedback_rate_limit (026) — a log table
    counted by a BEFORE INSERT trigger raising PT429; the route logs-and-counts BEFORE
    the reads. Same "cap lives in the DB, holds even for a direct PostgREST caller" rule
- `figma-export/` retired (2026-09-20, docs/decisions/0001-retire-figma-export.md): the
  folder deleted, the port finished and the app moved past it. The running app is now
  the reference. The replacement constraint: new UI composes from components already in
  `app/components/` and classes already used elsewhere in the app — the NotificationBell
  / Groups / Leaderboard / Duels precedent, already most of the app — and colours come
  from tokens in `app/globals.css`, never new hex literals. `figma-export/` was untracked
  and `.gitignore`'d, so nothing in `git log` removes it; the tree is archived at tag
  `archive/figma-export` (`git show archive/figma-export --stat`) before deletion.
  `app/components/figma/**` (incl. `ImageWithFallback`) is LIVE RUNTIME CODE, not part of
  the export, and survived this pass deliberately — the name is a leftover, the code is
  not. A "per Figma" or "matches Figma" comment found with no folder to check against
  should land here, not be treated as broken
- Lesson player: adaptive content width on wide screens (2026-09-26, ad-hoc,
  docs/decisions/0043). `LessonPlayer.tsx`'s column grows from `max-w-xl`
  (576px) to `lg:max-w-5xl`, and each block gets one of three widths, decided
  per block type by the pure `lessonBlockWidth()` (`lib/lessonPlayer/
  blockWidth.ts`), never by the block component itself: WIDE (no wrapper
  class, full column) — `image`, `video`; FIT (content-sized, clamped between
  reading width and the column — `lg:mx-auto lg:w-fit lg:min-w-[42rem]
  lg:max-w-full`) — `table` only, so a sparse table sits at reading width and
  a wide one grows up to the column before its own `overflow-x-auto` takes
  over; READING (`w-full lg:max-w-2xl lg:mx-auto`, centred) — every other
  theory block, EVERY PRACTICE BLOCK, the progress banner and the per-block
  explanation lines. `table` started as WIDE in the first pass of this
  decision and was moved to its own FIT band on owner review — a wide table
  always claiming the full column made even a small 2-column table stretch
  edge-to-edge; DO NOT put it back on WIDE. Practice blocks (incl.
  `matching`) deliberately stay at reading width; giving them the wide column
  without a layout redesign is PLAY-010's job, not this task's. A wide image
  or video is therefore intentionally wider than the reading text on both
  sides (a "breakout" look) — seen as intended, not a bug, pending a look in a
  real browser; if that reads as broken too, the FIT treatment already given
  to `table` is the precedent to reach for, not a bespoke fix.
  `HeadingBlockView` itself carries NO width or alignment class — heading
  centring lives at the wrapper level: a dedicated `HEADING_WIDTH_CLASS`
  (`"w-full lg:max-w-2xl lg:mx-auto lg:text-center"`), applied only to
  `heading` blocks by `LessonPlayer.tsx`'s own `widthClassFor()`, deliberately
  distinct from `READING_WIDTH_CLASS` (owner review, 2026-09-26: a
  left-aligned heading above/below a wide block read as hanging over its
  first third, so heading centring is explicit policy, not a shrink-to-fit
  side effect a future session might "fix" away — DO NOT move this back onto
  the `<Tag>` inside `HeadingBlockView`). `next/image`'s `sizes` on
  `ImageBlockView` moved from `640px` to `1024px` to match. Class strings live
  in `app/components/lesson-player/columnLayout.ts` as full literal strings
  (`LESSON_COLUMN_CLASS`, `LESSON_HEADER_COLUMN_CLASS`, `READING_WIDTH_CLASS`,
  `HEADING_WIDTH_CLASS`, `FIT_WIDTH_CLASS`, `THEORY_BODY_TEXT_CLASS`);
  `PreviewClient.tsx` and `lesson-player-demo/page.tsx` both import
  `LESSON_HEADER_COLUMN_CLASS` (re-exported from the `lesson-player` barrel)
  for their own headers instead of repeating `max-w-xl`, so the three surfaces
  cannot drift apart the way they had. Was briefly named `layout.ts`; renamed
  to `columnLayout.ts` because Next's App Router treats any file named
  exactly `layout.{js,jsx,ts,tsx}` anywhere under `app/` as a route-layout
  convention file — do not rename it back. ALSO INCLUDES a `text-sm` →
  `text-sm lg:text-base` experiment on every theory block's body text (not
  captions, not `self_check`'s `<input>`/`<textarea>`), isolated to
  `THEORY_BODY_TEXT_CLASS` so it reverts in one line if it reads wrong. Below
  `lg` (1024px) nothing changes — every new class is `lg:`-prefixed. No new
  `overflow` was added on any ancestor between the matching bank and the page
  scroller (docs/decisions/0039 Decision 5 still holds).
- Sentry removed entirely (2026-09-26, OPS-012, docs/decisions/0046 +
  docs/decisions/0047). SUPERSEDES the Sentry bullet in the 2026-08-29 "Ops &
  resilience surface" entry above — that bullet describes code that no longer
  exists: `lib/sentryScrub.ts`, `sentry.server.config.ts`,
  `sentry.edge.config.ts`, `instrumentation-client.ts` and `instrumentation.ts`
  are all deleted, `next.config.ts` no longer wraps with `withSentryConfig`
  and its CSP `connect-src` no longer allows the Sentry ingest origins, and
  `@sentry/nextjs` is out of package.json. `app/(main)/error.tsx` (and the
  other error boundaries) keep their existing user-facing behaviour — only the
  "reaches Sentry in production" comment is gone, since nothing reads the
  console.error call downstream now. Reason: never wired to a monitored
  destination anyone acted on, so its bundle-byte cost on every route
  (including every future English route), its CSP allowance and its
  PII-scrubbing surface were paid for no realized benefit — owner-approved,
  see docs/decisions/0046's "Sentry" section. Do not re-add error monitoring
  without picking a destination someone will actually watch first.
- English surface (`app/(english)/**`) introduced (2026-09-26, SHELL-007,
  docs/decisions/0049): its own root layout per docs/decisions/0046 —
  `<html lang="ru">`, Geist Sans only (no Geist Mono, no ThemeProvider, no
  katex CSS), a small inline script that adds `.dark` from
  `prefers-color-scheme` with no toggle. Its in-segment `not-found.tsx` and
  the app-root `global-not-found.tsx` (behind `experimental.globalNotFound`)
  compose from the SAME token classes and layout as the Colloquiz
  `(colloquiz)/not-found.tsx` precedent (`bg-background`,
  `text-muted-foreground`, `bg-brand` — no new hex literals) rather than a
  bespoke look; the two 404s read as the same page in two languages, not two
  designs. All learner-facing strings on this surface come from
  `lib/alliengll/copy.ts`, in Russian, with no locale-selection mechanism —
  this is one surface written in one language (docs/handoff.md, "Audience
  and language", 2026-09-24 delta), not an i18n layer. Do not add English
  strings to English-surface chrome, and do not add a language switcher.
- CourseDetailView (2026-09-26, AUTH-008): the "Course details" form gains a
  catalogue-summary input (bound to `courses.subtitle` — see the
  `AuthoredCourse` comment in `lib/courseAuthoring.ts` for why the field is
  named `subtitle`, not `summary`) with a live `N/200` counter mirroring
  `COURSE_SUBTITLE_MAX_LENGTH`, and a cover-image `LessonImageUploadButton`
  reused as-is from the lesson-content editor (AUTH-004) — same bucket, same
  limits hint, same client+bucket-enforced validation, same deferred-deletion
  contract (the replaced object is only removed after `saveMetadata`
  succeeds, never on upload). A new "Catalogue card preview" section below
  the form — cover in an `aspect-video` box (the only precedent for an
  authored image's aspect ratio, `ImageBlockView`), title, summary — lets the
  partner see whether her cover and summary work BEFORE she publishes. This
  is explicitly a preview, not the catalogue card's final design: no
  catalogue-card component exists yet (SHELL-010 builds the real one), so
  this composes from existing `bg-card`/`border`/`rounded-2xl` classes only
  and should be revisited (not necessarily kept) once SHELL-010 lands a real
  card to preview against instead. No Figma source; composed entirely from
  classes already used elsewhere in this same file and in the lesson editor —
  same precedent as NotificationBell/Groups. Do not build a second image-
  upload component for the cover.
- Practice renderers: explanations moved from a block-level list to a
  per-sub-part "Why?" (2026-09-26, PLAY-008, docs/decisions/0053). The
  `text-destructive-text` explanation list `LessonPlayer.tsx` used to render
  below a whole practice block is GONE; each of the five renderers now
  computes its own `resolveExplanations(item, result)` lookup and renders a
  shared `ExplanationDisclosure` (`app/components/lesson-player/practice/
  ExplanationDisclosure.tsx`) directly beneath the wrong row/pair/element/gap
  — a real `<button aria-expanded>`, 44px target (0029 Decision 4 precedent),
  collapsed by default, neutral `bg-muted`/`text-muted-foreground` tokens
  (never `destructive-*` — the wrong state is already signalled by the row's
  own tint and ✗ marker). Stays WRONG-ONLY on purpose: the issue's own
  acceptance flagged extending `resolveExplanations` to correct sub-parts too
  as a stop-and-ask, and the call (put to the user directly) was to leave
  0017's resolver contract alone. `selection_grid` rows and `matching` left
  rows are now visibly numbered 1, 2, 3 … — both confirmed unshuffled first
  (`selection_grid`'s rows never went through `shuffleForItem`; `matching`'s
  `left` doesn't either, only `right` does). `ordering` is NOT numbered here
  (that's PLAY-009's line) and `slots` gaps — inline in a running sentence,
  not a row of their own — get a small "Gap N: Why?" list below the sentence
  instead of an inline expansion, so a multi-line explanation never breaks
  mid-sentence. `selection` (one SubResult per item, 0009) gets exactly one
  disclosure below the whole option list, not per-option. Do not restore the
  block-level list, and do not make a gap's "Why?" expand inline without
  redesigning `slots`' layout first.
- Ordering: grip handle is now the ONLY pointer/touch control (2026-09-26,
  PLAY-009, docs/decisions/0054). The ▲/▼ move-button pair `OrderingRenderer`
  carried alongside the grip handle since 0030/0032 is GONE — three controls
  per row for one action was a partner review complaint. Keyboard reordering
  is unaffected: it was never the buttons' feature alone, dnd-kit's
  `KeyboardSensor` (`sortableKeyboardCoordinates`) was already spread onto
  the SAME grip-handle button via `{...attributes} {...listeners}` (0032),
  so removing the buttons removes a redundant path, not the only one — now
  verified by an RTL test (`OrderingRenderer.test.tsx`) that drives Space →
  ArrowDown → Space on the handle and asserts the rendered row order changes,
  the first time this repo's dnd-kit keyboard path has been driven end to end
  rather than only unit-tested at the pure-function layer. Each row now shows
  its live position (`{position + 1}.`), reusing the exact numbering span
  `docs/decisions/0053` (PLAY-008) already established for `matching`/
  `selection_grid` rows, rather than a new style. `lib/lessonPlayer/
  orderingResponse.ts`'s `moveOrderElement` wrapper (only the buttons' caller)
  was deleted with it — `moveOrderElementToIndex` is unchanged and still the
  one function both drag and (previously) the buttons went through. A
  `text-xs text-muted-foreground` hint ("Hold and drag the handle to
  reorder.") was added under the prompt because the buttons' own affordance
  (a pressable-looking button) is gone and the 200ms touch press-and-hold has
  none of its own. The handle also gained its own `focus-visible:ring-2
  focus-visible:ring-brand` (it used to share the row's visible keyboard
  focus with the now-removed buttons) — same token pairing already used in
  `SelectionRenderer`/`SlotsRenderer`/`ExplanationDisclosure`/`SubjectGrid`.
  Do not re-add the move buttons.
- Matching: a placed answer moves to a full-width line below the left
  content (2026-09-26, PLAY-010, docs/decisions/0055) -- superseding 0039
  Decision 1's "row height never moves" claim, which is corrected rather
  than defended: it held only for the empty slot, not a filled one (`w-28`
  wraps a long answer onto multiple lines and grows the row regardless).
  `SlotTarget` now renders inline (`w-28`, next to the left content) only
  when the slot is empty; once filled, it renders full-width on its own line
  below, for EVERY answer, not only long ones -- a character-length
  threshold was considered and rejected, since the gap between the shortest
  long-answer item (74 chars) and the longest short one (54 chars) is not a
  rendering fact, and the box wrapping is. The bank stays stacked below the
  rows (0039 Decision 5 unchanged); a side-by-side rows/bank layout (the
  same issue's other partner-review note) was decided against for now --
  phone-first traffic sees no benefit from it, and it would narrow the row
  column further, working against this same fix. Do not put the placed
  answer back in an inline fixed-width box.
- Lesson completion screen added (2026-09-26, PLAY-007, docs/decisions/0058):
  a new `LessonCompletion` section (`app/components/lesson-player/
  LessonCompletion.tsx`) renders UNCONDITIONALLY after `LessonPlayer`'s last
  authored block, inside a `bg-card`/`border-border` card matching the
  `app/(english)/error.tsx` / `not-found.tsx` idiom (no new hex — see 0058
  Decision 1 for why this is a footer, not a gated "lesson finished" state,
  since the player is a single scrolling page with no such transition to
  gate on). Contents: the Russian score line (`alliengllCopy.completion.
  scoreLabel`, shown only once `scoreSession(...).status === "scored"`), a
  consolidated "Разбор ответов" explanation review built from
  `explanationsForSession` (0058 Decision 2 — this DELIBERATELY duplicates
  the same wrong-sub-part text a per-item inline "Why?" already shows, per
  0053; not a bug), a next-lesson `<Link>` when `getNextLesson` (lib/
  publicLesson.ts) finds one by ordinal within the course, and an empty
  `RegistrationOfferSlot()` reserved for ANON-004 (which depends on this
  card, not the reverse — it isn't built yet, so the slot renders nothing).
  A new `data-testid="lesson-blocks"` wrapper (`className="contents"`, so it
  adds no extra flex child and doesn't disturb `LESSON_COLUMN_CLASS`'s
  `gap-4`) was added around the authored-block map purely so
  `LessonPlayer.test.tsx` can scope a query to "the inline copy" versus this
  new review section's copy of the same text. Separately, each of the five
  `next/dynamic()` renderers in `app/components/lesson-player/practice/
  index.tsx` gained a text-free, height-reserving `loading` skeleton (0058
  Decision 3) for the client-side-navigation chunk-flash gap 0057 had left
  unaddressed — deliberately NOT `PracticeBlockPlaceholder`, whose English
  "renderer not yet available" copy would be a language bug if it ever
  flashed on this Russian-chrome surface. Do not remove either the
  `lesson-blocks` wrapper or the per-renderer `loading` skeletons without
  re-reading 0058.
- Matching, `presentation: "sort"`: a new bucket renderer (2026-09-26,
  PLAY-011b, docs/decisions/0060) replaces the row/bank "tap to match" layout
  for categorisation items — visible category buckets the learner sorts
  statements INTO, not rows with answer slots (partner review note 5).
  `app/components/lesson-player/practice/BucketRenderer.tsx` is dispatched
  from `MatchingRenderer.tsx` by a one-line `if (item.payload.presentation ===
  "sort")` — NOT a new lazy chunk, since a presentation is a rendering variant
  of `matching`, not a new item type (0057's "one chunk per type" boundary
  still holds). That `if` had to move ABOVE `MatchingRenderer`'s own hooks
  into a hookless wrapper (`PairsMatchingRenderer` now holds the original
  body) — an early return before `useMemo`/`useState` in the same component
  breaks the Rules of Hooks the moment `presentation` differs across renders.
  TOPOLOGY DELIBERATELY INVERTS docs/decisions/0039 Decision 2: there, the
  risk was a shrinking BANK (drag-from pool) making the last row solvable by
  elimination, so the right/bank side was made non-consumable and only the
  left/row side filled up. Here the pool learners drag FROM is the
  statements (`left`) and they genuinely ARE consumed one placement at a
  time — a statement renders in exactly one place (the pool, or its bucket),
  a single draggable node, the same "consumed, not dual-noded" shape
  `slots.ts`'s `DragSlots` already uses (0032 Decision 3) rather than
  matching's reusable-bank shape. What must NOT shrink or disable here is the
  TARGET side instead: every bucket (`right`) stays a valid drop target for
  every remaining statement regardless of what it already holds, so
  elimination-by-"only one bucket is still open" can't return. Buckets
  render in AUTHORED order (never shuffled — they're column headers, not
  answer options, same reason `left` is never shuffled in the pairs
  renderer); the statement pool IS shuffled (`shuffleForItem`), for the same
  reason the old bank was — unshuffled statement order could leak grouping.
  State reuses the EXACT SAME `Map<leftId, rightId>` shape and the already-
  generic `setMatchingPair`/`clearMatchingPair`/`buildMatchingResponse`
  helpers in `lib/lessonPlayer/matchingResponse.ts`, unchanged — no new pure
  functions exist behind this renderer, since "statement maps to bucket" is
  exactly the left->right pairing `score()` already consumes.
  `moveMatchingPair`/`firstEmptyLeftId` are unused here: a bucket has no
  "empty slot" to auto-fill, and moving a statement between buckets is just
  overwriting its one map entry. Layout: `grid grid-cols-1 sm:grid-cols-2`
  (a literal, non-dynamic Tailwind class — bucket count varies per item and
  Tailwind only sees complete class strings in source, the Progress > History
  precedent) so narrow widths stack vertically with no horizontal scroll, and
  no bucket carries a height cap, so it grows with its placed statements
  (`f5-sort` puts 4 in one bucket). Feedback on submit: a wrong statement
  stays exactly where the learner put it (never moved) with a "Correct:
  <bucket>" note plus the standard PLAY-008 `ExplanationDisclosure` "Why?";
  an unplaced statement is marked wrong in the pool. Verified in a real
  browser (Edge via Playwright, temp admin test user, cleaned up after) at
  both 1280px and 375px viewports against `f5-sort`-shaped fixture data —
  buckets side-by-side and growing at desktop width, stacked at mobile width,
  tap-to-place moving a statement from pool into a bucket. `npm run budget`
  FAILs on `/courses/future-imperfect/*` before AND after this change
  (confirmed via `git stash`) — a pre-existing prod-build data gap unrelated
  to this card; `/login`'s budget (284.0 KB / 380 KB) is unchanged, and this
  card added no code to any English-surface route. Do not add height caps to
  `Bucket`, and do not make buckets draggable/shuffled.
- `app/(english)/EnglishFooter.tsx` added (2026-09-27, SHELL-012,
  docs/decisions/0062): a single centred footer line, rendered from
  `app/(english)/layout.tsx` below `{children}` so it appears on every page
  under the English root layout — `border-t border-border`, a
  `text-muted-foreground` link to `/app` (`hover:text-foreground`, existing
  token pairing). This is the ONLY link off the English surface to Colloquiz,
  per docs/handoff.md's settled "footer link only" answer — no header, no
  sidebar, no toggle. Copy lives in `lib/alliengll/copy.ts`
  (`footer.colloquizLink`), Russian, same rule as the rest of that module.
  `npm run budget` re-confirmed `/login` unchanged (284.0 KB / 380 KB); the
  pre-existing `/courses/future-imperfect/*` FAIL (0060) is unaffected and
  was re-verified via `git stash -u` on this same change. Do not add a
  second path to `/app` (a header nav entry, a toggle) without re-confirming
  with the owner first.
- `/` gets a real landing page (2026-09-27, SHELL-010, docs/decisions/0070):
  `app/(english)/page.tsx` — hero (`alliengllCopy.landing`), then a course
  catalogue grid (`CourseCard.tsx`, cover/level-badge/title/subtitle, mirrors
  the `/courses/[courseSlug]` page's own cover-block styling so a tap into a
  course reads as the same object growing). SHELL-013's temporary `/` →
  `/app` 307 is REMOVED from `next.config.ts` entirely — `curl -I /` returns
  200 straight from this route now. The hero's primary CTA deliberately
  skips the catalogue and links straight to the first published course's
  first free-sample lesson (SHELL-008's `firstFreeLesson()`, reused, not
  reimplemented) so the reel-to-lesson path is genuinely one tap from `/`,
  per the acceptance line — the catalogue link next to it is the secondary,
  browse-instead-of-jump-in path. `lib/publicCatalogue.ts` (new file, not
  added to the pre-existing `lib/courseCatalogue.ts`) holds the listing
  query: `courseCatalogue.ts` is imported into a Client Component
  (`CourseDetailView.tsx`) for its `COURSE_SUBTITLE_MAX_LENGTH` constant, and
  putting a `@/lib/supabase/server` import in the same file broke `next
  build` outright (confirmed by a real build failure, not assumed) — keep
  the split. Measured `npm run budget`: `/` is 172.0 KB against a 180 KB
  target (new ROUTES entry); `/login` unaffected; the pre-existing
  `/courses/future-imperfect/*` FAILs (0060/0062, no local Supabase stack in
  this environment) are unrelated and unaffected. Do not fold
  `getPublishedCourses()` back into `courseCatalogue.ts`.
- Lesson player chrome, fully wired to `lib/alliengll/copy.ts` (2026-09-27,
  SHELL-011, docs/decisions/0071): every practice renderer's "Submit" button
  and a long tail of other player chrome (True/False, "Tap to match", "Return
  to pool", "All words placed"/"All statements sorted", the "Gap N"/"Gap N:"
  labels, "Clear", the "Correct: <bucket>" note, the shared
  `ExplanationDisclosure`'s "Why?"/"Hide", `ExampleBlock`'s default "Example"
  label, `SelfCheckBlock`'s placeholder/"Model answer"/"Show model answer",
  `VideoBlock`'s title/play label/"Click to play video") were hardcoded
  English on this Russian-only surface (docs/handoff.md, "Audience and
  language") — some ignoring `alliengllCopy.player.submit`/`.why`, which
  already existed in Russian and were simply never imported. `LessonPlayer.tsx`'s
  own progress banner (previously "Progress: X% (...)", flagged but
  deliberately left unfixed by 0058) now reuses
  `alliengllCopy.completion.scoreLabel` — the same string `LessonCompletion`
  renders — so the banner and the completion box read identically once a
  lesson is scored; THIS DUPLICATION IS NOT NEW (the banner predates
  PLAY-007's completion box per 0058) and was not removed here — only its
  language was fixed. Screen-reader-only `aria-label`s that interpolate
  authored text (drag/gap descriptions) were deliberately left in English —
  deferred, not judged unimportant; see 0071. Also: lesson headings
  (`HeadingBlockView`) gained an `lg:` size step (`lg:text-xl`/`lg:text-lg`)
  and `LESSON_COLUMN_CLASS`'s block gap grew `lg:gap-6`, matching the `lg:`
  body-text precedent decision 0043 already set — the column grew to
  `max-w-5xl` at `lg` in that card but headings/spacing never scaled with it.
  Nothing changes below 1024px. Do not add a locale-selection mechanism to
  satisfy this — copy stays a flat, Russian-only object per the standing
  "one surface, one language" rule.
- ResetPasswordScreen: an "expired link" view added (2026-09-27, SHELL-015,
  docs/decisions/0073) for a visitor with no live session — an anonymous curl,
  a reused link, or a stale bookmark. `page.tsx` became an async Server
  Component that checks `supabase.auth.getUser()` and passes `hasSession` to
  `ResetPasswordScreen`; the component also flips to this view mid-flow if
  `updateUser` itself fails with `AuthSessionMissingError` (a session valid at
  page load can still be gone by submit time). The view reuses the exact
  `AuthLeftPanel` shell and the destructive-box styling already established by
  the login page's error banner, and its "Back to sign in" link points at
  `/login?error=recovery_expired` — the same URL and copy
  (`RECOVERY_EXPIRED_MESSAGE`, now exported from `login/page.tsx` instead of
  duplicated) that `/auth/confirm`'s own expired-token branches already use.
  `hasSession` is deliberately named for what it actually checks — ANY live
  session, not a recovery-specific one, since Supabase gives no way to tell
  the two apart. A signed-in (non-recovery) user who navigates here still sees
  the update-password form, unchanged from before this card; that a password
  change here needs no reauthentication is a separate, pre-existing gap this
  card does not fix (proposed as a follow-up card in #122's closing comment).
  Verified against the real recovery flow, not just curl: a `token_hash`
  minted via the Admin API and passed through `/auth/confirm` exactly as
  `docs/release/launch-checklist.md`'s configured email template does (`?
  token_hash=...&type=recovery&next=/reset-password`) lands on
  `/reset-password` showing the form — Supabase Admin API's own
  `generateLink()` `action_link` was tried first and does NOT match
  production: it uses Supabase's hosted `/verify` redirect, which delivers
  tokens in a URL fragment `/auth/confirm` never sees, landing on
  `/login?error=confirm_expired` instead. Do not use `generateLink()`'s
  `action_link` directly to test this flow again — build the `token_hash` URL
  by hand as this card's verification script did.
- Landing page rebuilt from a Claude Design import (2026-09-28, ad-hoc, option
  "1a — Catalogue-first" of the "Alliengll landing page options" project),
  with three deliberate departures from standing decisions, each an explicit
  owner overwrite in this session:
  1. **EN/RU toggle, landing page ONLY.** `LandingHeader.tsx` (new) adds a
     working language switch, reversing the "no locale switching" clause of
     the 2026-09-24 "Audience and language" decision — but only for `/`. See
     the carve-out now in `docs/handoff.md`, "Audience and language". Every
     other English route (course page, lesson player, completion, signup
     offer) is untouched: still Russian-only, still `lib/alliengll/copy.ts`,
     still no switcher. `app/(english)/landingCopy.ts` (new) holds the
     landing page's own `{ ru, en }` strings — deliberately NOT merged into
     `lib/alliengll/copy.ts`, so the rest of the surface can't accidentally
     inherit the toggle. `catalogue.title` / `catalogue.empty` moved out of
     `lib/alliengll/copy.ts` into `landingCopy.ts` (the catalogue's only
     home today is this page); `catalogue.freeSampleBadge` stays, unused by
     this card, for whenever a paid/free badge is built.
  2. **"Alliengll" rendered as the header wordmark.** This is NOT the
     branding decision `docs/handoff.md`'s "Open questions" still defers —
     `alliengllCopy.siteName` stays `"Colloquiz"`, and `layout.tsx`'s
     `<title>`/metadata are untouched. It is literal display text on one
     page, owner-approved as a demonstration of the page title, not a rename.
  3. **A "Log in" link in the header**, `/login` — new; nothing on this
     surface linked there before (registration was offered only after a
     completed lesson, never on entry). This is additive, not a reversal:
     the post-lesson signup offer (ANON-004) is unchanged.
  Also ported from the same design, without conflict: `CourseCard.tsx` grows
  a compact ROW layout below `sm` (84px→80px square cover beside the text)
  alongside its existing stacked/grid layout at `sm:` and up — a column of
  full-width stacked cards read as mostly whitespace at 390px. The design's
  per-card "Free / First lesson free" badge was deliberately NOT ported:
  `CatalogueCourse` (`lib/courseCatalogue.ts`) carries no free/paid field,
  and decision 0070 scoped the catalogue card to cover/title/description
  only — adding entitlement data to the card is a separate decision.
  4. **`EnglishFooter.tsx` enriched to match the design's footer** (owner
     overwrite, same session, after seeing the shipped page) — superseding
     the paragraph above, which had left it out. Decision 0062's "not nav"
     clause still holds (still one link to `/app`, no new nav item); only
     its "single line" clause is superseded. Now: a bold "Colloquiz ↗"
     heading + a description line (both linking to `/app`), plus a Privacy
     link (`/privacy`, the existing legal route — decision 0062 was written
     before that route existed) and a copyright line, laid out via the same
     `LESSON_HEADER_COLUMN_CLASS` column width the rest of the surface uses
     rather than a bespoke max-width. `alliengllCopy.footer.colloquizLink`
     (the old single string) was replaced by `colloquizHeading` /
     `colloquizDesc` / `privacy` / `copyright`. **Revised same day, same
     session (owner feedback: the description line "Наше приложение с
     квизами" wasn't translating on toggle, and the footer read as too
     tall):** the footer's markup was pulled into a shared, pure
     `FooterLayout.tsx` (heading/desc/privacy/copyright as props, no i18n
     logic), sized down to the design's literal proportions — both text
     rows at 14px/13px (not the `text-sm`/`text-xs` split first shipped,
     which read taller) and `py-5 sm:py-7` instead of a flat `py-6`. Two
     callers now render it: `EnglishFooter.tsx` (unchanged behaviour —
     Russian, from `alliengllCopy.footer`, rendered on every route except
     `/`) and the new `LandingFooter.tsx` (bilingual, from two new
     `landingCopy.ts` keys — `footerDesc`/`footerPrivacy` — reading the
     landing page's own `lang` state; "Colloquiz ↗" and the copyright line
     are NOT translated, matching the design script, which only templates
     the description and the Privacy label). Root layout no longer renders
     `EnglishFooter` directly; a new client `EnglishFooterGate.tsx`
     (`usePathname`) renders `EnglishFooter` on every route and renders
     nothing on `/`, so `LandingContent` — which now renders
     `LandingFooter` itself, full-bleed, after its padded header/hero/
     catalogue column — is the sole footer on the landing page. This is the
     one client-side pathname check on this surface; everywhere else still
     resolves at the server-component layer.
  Separately: `app/(english)/page.tsx`'s `<main>` dropped `min-h-svh` — with
  few courses in the catalogue it forced the page to a full-viewport
  minimum height, padding blank space above the footer and forcing a scroll
  to reach it for no visual reason (`body` already carries `bg-background`
  globally, per `app/globals.css`'s `@layer base`, so nothing needed `main`
  to force viewport height itself). **Superseded same session, owner
  feedback:** removing `min-h-svh` fixed the forced scroll but left blank
  space stranded BELOW the footer on a short page instead of above it — the
  footer just sat wherever the content happened to end, not at the bottom of
  the viewport. Fixed properly as a standard sticky-footer flex layout,
  anchored once at `app/(english)/layout.tsx`'s `<body>` (`flex min-h-svh
  flex-col`, wrapping `{children}` in a `flex flex-1 flex-col` div so it —
  not any individual page — absorbs the leftover space above
  `EnglishFooterGate`'s natural height). This is the ONE place `min-h-svh`
  belongs on this surface; a page's own `<main>` reintroducing it double-
  counts against the footer and reproduces the original bug, which is why
  `courses/[courseSlug]/page.tsx`'s `<main>` had its own `min-h-svh` removed
  in the same pass (identical bug, not previously reported). The landing
  page needed one more step, because `LandingFooter` renders INSIDE
  `<main>` (unlike every other route's `EnglishFooter`, which is `<body>`'s
  direct sibling of the wrapper div): `page.tsx`'s `<main>` is now `flex
  flex-1 flex-col` so it stretches to fill the wrapper handed down to it,
  and `LandingContent`'s own padded content div takes `flex-1` so it grows
  and pushes `LandingFooter` to `<main>`'s bottom — the same pattern,
  nested one level deeper. `FooterLayout`'s padding/font-size were NOT
  touched by this fix (verified: footer's own rendered height is unchanged
  from the prior revision, 111px at 390px width / 77px at 1440px, on every
  route). Verified at 390×844 and 1440×900 on `/`, the course page and a
  lesson page: short content sits flush with no scrollbar, long content
  (the lesson page; the course page at 1440px) scrolls normally with the
  footer following it. **Corrected same session, owner pushback:** the three
  `min-h-svh` holdouts named above — `error.tsx`, `not-found.tsx`, and the
  lesson page's `"not_available"` (paid-preview) state — were NOT a
  theoretical risk left for later. They render as the sole child of the
  same root-layout `flex flex-1 flex-col` wrapper as every other route, with
  the footer directly below as a sibling, so each was reproducing the exact
  bug this entry describes: forced to `min-h-svh` regardless of its own
  (short) content, then the footer's height stacked on top, overflowing the
  viewport by 77–111px. Fixed in the same commit: all three swapped
  `min-h-svh` for `flex-1` (keeping their existing `flex items-center
  justify-center` centering unchanged — `flex-1` only changes how much
  space they're given, not how they use it) so each fills exactly the space
  the wrapper hands it, the same as every page above. Verified live at
  390×844 and 1440×900 on `not-found.tsx` (a bogus lesson slug): flush
  footer, no scrollbar, at both sizes — the paid-preview state and
  `error.tsx` were not triggered live (this dev environment's only
  published course has no paid lesson to preview, and `error.tsx` needs a
  genuine thrown exception, not just a bad URL) but are code-identical in
  every relevant respect (same wrapper, same `flex flex-1 items-center
  justify-center` shape) to the one that was verified.
  Do not extend the EN/RU toggle to any other route without asking again.
  **Default toggle state flipped to EN (owner, same session):**
  `LandingContent`'s initial `lang` value is `"en"` for a first-time visitor
  — a first-time visitor now sees the English hero/header/catalogue strings
  before touching the toggle. Scoped to just this: `<html lang="ru">`
  (layout.tsx) and the page's `<title>`/`description` metadata (from
  `alliengllCopy.landing`, still Russian) are untouched, and every other
  route's chrome stays Russian-only per the standing rule above.
  **Toggle choice persisted across reloads (owner bug report, same
  session):** a `useState` default alone reset to `"en"` on every refresh —
  a visitor who picked RU got bounced back to EN. Persisted via a cookie
  (`LANDING_LANG_COOKIE = "colloquiz_landing_lang"`, `landingCopy.ts`), not
  localStorage: `page.tsx` (Server Component) reads it with `next/headers`'
  `cookies()` and passes the resolved `initialLang` prop into
  `LandingContent`, so a returning visitor's saved language is already
  correct in the FIRST server response — no client-side re-render, no
  flash. A `useEffect` reading `localStorage` after mount was tried first
  and dropped: besides the visible EN→RU flash on every return visit, it's
  exactly the "derive state via `setState` in an effect" antipattern the
  `react-hooks/set-state-in-effect` lint rule (part of `npm run check`)
  exists to catch — the fix was to not need the effect, not to suppress the
  rule. `LandingHeader`'s toggle handler now also writes the cookie
  (`document.cookie`, 1-year `max-age`, no `HttpOnly` — a UI preference, not
  a security-sensitive value, so no server round trip to set it).
- Browser-tab title for `/` changed from the Russian hero headline
  ("Английский без напряжения") to "Alliengll" (2026-09-28, ad-hoc):
  `app/(english)/layout.tsx`'s `metadata.title.default` no longer reads
  `alliengllCopy.landing.heroTitle`, it's the literal string "Alliengll" —
  the same literal display text as `LandingHeader.tsx`'s wordmark, not a
  branding decision (`alliengllCopy.siteName` stays "Colloquiz", untouched).
  Only the default (the landing page, which sets no title of its own) —
  the `%s · Colloquiz` template for every other English-surface page
  (course, lesson) is unchanged.
- Landing page redesigned (2026-10-07, ad-hoc, docs/decisions/0078),
  SUPERSEDING the 2026-09-28 entry's layout (not its EN/RU toggle, cookie,
  footer or sticky-footer rules, which all stand unchanged). `/` is now:
  - a full-bleed brand-gradient hero band (`from-brand-deep via-brand
    to-brand-accent`, dot grid, glow orbs — the `AuthLeftPanel` vocabulary,
    rebuilt in `app/(english)/HeroDecor.tsx` because that panel uses
    framer-motion, forbidden on English routes);
  - `LandingHeader` moved INSIDE that band and restyled white-on-gradient
    (`bg-white/10` toggle track, active `bg-white text-brand-deep`) — do not
    move it back onto `bg-background` without redoing those colours;
  - a white primary CTA (same one-tap `heroHref`, 0070 Decision 2);
  - a tappable demo card (`HeroDemo.tsx`, one real `selection` item copied
    from Future Imperfect, styled by the player's own `optionClassName`,
    now its own module);
  - a four-tile value strip overlapping the hero's bottom edge;
  - the catalogue;
  - a three-step "how it works";
  - a closing gradient CTA card.

  Hero word chips are a SOLID `bg-brand-deep`, not translucent white:
  white-on-white vanished where they overlap the demo card.

  `CourseCard` gained a "N lessons · ~M min" line (supersedes 0070's card
  scope; minutes omitted when any lesson lacks an estimate), a
  brand-gradient level tile in place of the grey "no cover" caption, and a
  hover lift + cover zoom instead of `hover:bg-accent`; its title is now an
  `h3` under the section's `h2`. Still no free/paid badge — that's
  entitlement display, a separate decision.

  Motion is CSS only: tw-animate-css entry stagger, `.landing-float`, and a
  `.reveal-on-scroll` driven by `animation-timeline: view()` inside
  `@supports` (unsupported browsers just show the section; nothing waits on
  JS). All of it is off under `prefers-reduced-motion`.

  Decorative markup (`GradientBackdrop`, `HeroChips`, `valueIcons`) is
  rendered by page.tsx and passed into the client `LandingContent` as
  props so it costs no client JS — `/` is at 179.8 KB of its 180 KB budget
  (`npm run budget`), so do not import those back into the client
  component.

  New Russian copy (value strip, steps, demo feedback, closing card) is
  pending owner/partner review.
- Course page redesigned (2026-10-07, ad-hoc, docs/decisions/0079),
  following the 0078 landing vocabulary. `/courses/[courseSlug]` is now:
  - a full-bleed gradient hero band (`CourseHero.tsx`) holding
    `BandTopBar` (the "Alliengll" wordmark linking to `/`, and "← Все
    курсы" linking to `/#catalogue`; no toggle, no login), the level pill,
    a "Весь курс бесплатно" pill when every lesson is free, the title, the
    lead (the short `subtitle`, falling back to `description`), a size line
    ("N уроков · ~M мин · K заданий"), the two progress numbers as two
    glass tiles, and the white CTA ("Начать курс" when the whole course is
    free). The cover sits on the right at `lg` and above the text on a
    phone. A course with no cover gets a translucent level tile at `lg`
    only, not `CourseCard`'s gradient tile, which would be gradient on
    gradient;
  - an "О курсе" section with the full `description`, only when it isn't
    already the hero's lead;
  - "Уроки курса": numbered rows (`LessonListItem.tsx`) using the
    landing's step-number tile and the catalogue card's hover lift. Each
    row shows its minutes and exercises on the right at `sm`+, and under
    the description on a phone.

  Everything below the band is left-aligned to the hero text's column
  edge. Do not centre a narrower block under a left-aligned hero; that
  misalignment is what this replaced.

  Progress shows ONLY once something has been attempted. It is still two
  numbers, never blended (docs/handoff.md); "0 из 8" for every anonymous
  visitor said nothing. An attempted row gets a ✓ on its tile and
  "Лучший: N%".

  "Бесплатно" is per-row only when the course is NOT entirely free; on an
  all-free course it would repeat on every row. Paid rows get no lock
  icon, since the paid preview is M3.

  Shared pieces moved out of `LandingContent.tsx`, with no change to the
  landing's output: `SectionHeading.tsx`, and `surfaceClasses.ts`
  (gradient band, hero entry stagger, white CTA, glass pill, lift card).
  The page adds no client JS: every new component is a Server Component.
- Lesson images and videos at reading width (2026-10-07, docs/decisions/0079
  Decision 11), REVISING the 2026-09-26 "Lesson player: adaptive content
  width" entry, which made `image`/`video` WIDE (full 1024px column). In a
  real browser that breakout read as misaligned next to the 672px text, so
  now every block is at reading width except `table`, which keeps its own
  FIT band. The "wide" band no longer exists in `lessonBlockWidth`.
  `ImageBlockView`'s `sizes` is 672px at `lg`. Heading centring is
  unchanged. If an image really needs more room, reach for `table`'s FIT
  band, not the old breakout.
- Exercise cards (2026-10-07, docs/decisions/0079 Decision 6). A practice
  block's card is now drawn ONCE, by `LessonPlayer` (`PRACTICE_CARD_CLASS`:
  rounded-2xl, shadow-sm, `p-4 sm:p-5`), not by each renderer. The six
  renderers lost their `rounded-lg border bg-card p-3` root; do not put it
  back, or the card doubles.

  A "Задание N из M" pill tops every card. It counts practice blocks only
  and turns green with a ✓ once answered. That means answered, NOT
  correct: it goes green on a wrong answer too, on purpose.

  "Проверить" is `SUBMIT_BUTTON_CLASS` (rounded-xl, `min-h-11`, tinted
  shadow) and prompts are `PROMPT_TEXT_CLASS` (semibold, `sm:text-base`),
  both from `practice/practiceClasses.ts`. Option rows (`optionClassName`)
  are unchanged.

  The admin lesson preview and the lesson-player demo change with it, by
  design: the preview is the learner's view.
- Lesson page header and progress strip (2026-10-07, docs/decisions/0079
  Decision 5). The bare `<h1>` at the 1024px column's edge is replaced by
  `LessonBand`, a compact gradient band. It holds `BandTopBar` with "←
  Назад к курсу", the course title, the lesson title and description, and
  glass pills ("Урок N из M", minutes, exercises). The band is aligned to
  the reading column via `LESSON_READING_FRAME_CLASS`, so the title starts
  where the content starts.

  Under the band, `LessonProgressStrip` is `sticky top-0`: an icon back
  link, a progress bar of answered exercises, "x/y", and the score % once
  every exercise is answered. It is CSS sticky with no JS observer. It
  exists only on the public lesson page (via `LessonPlayer`'s
  `renderProgress`), never in the admin preview or the demo.

  REMOVED: the score banner at the top of `LessonPlayer`'s column, which
  the SHELL-011 entry above kept. It showed at the top while the learner
  was at the bottom. Do not restore it: the strip and the completion card
  carry the score.
- Lesson completion card is state-aware (2026-10-07, docs/decisions/0079
  Decision 7), REVISING the 2026-09-26 "Lesson completion screen" entry's
  always-"Урок завершён" footer.

  Until every exercise has an answer, the footer is a neutral dashed card:
  "Осталось N заданий" plus a quiet next-lesson link. Once every exercise
  is answered, it is a gradient card in the landing's closing-CTA look:
  "✓ Урок завершён", the score as a big number with "earned из possible"
  (ru-RU decimals), and a white next-lesson CTA, or "Назад к курсу" on the
  last lesson.

  The registration offer is now its own card under the score, and it
  shows only once EVERY exercise is answered, revising 0068 Decision 2's
  "any item scored". "Разбор ответов" is its own card under that.

  "Every exercise answered" comes from `sessionProgress`, NOT
  `lessonScore.status === "scored"`, which is true after the first answer.
  Do not swap them back.
- Paid lesson state (2026-10-07, docs/decisions/0079 Decision 8): the
  "not_available" screen uses the same `LessonBand` as a playable lesson,
  then one card with the existing copy and "Назад к курсу". There is no
  buy CTA (M3), and no lock icon.
- Footer and error-boundary bundling (2026-10-07, docs/decisions/0079
  "Budget"). `EnglishFooterGate` receives the footer as server-rendered
  `children` (layout.tsx) instead of importing `EnglishFooter`. The English
  `error.tsx` reads its strings from `lib/alliengll/errorCopy.ts`.

  Both changes keep the ~2.2 KB copy.ts object out of `/`'s and the course
  page's client JS: `/` went from 180.0 KB (over budget) to 177.7. There is
  no visual change. Do not import copy.ts into a client component that
  renders on those routes.
- One EN/RU toggle for the landing and course pages (2026-10-07, ad-hoc,
  docs/decisions/0080), extending the 2026-09-28 landing-only toggle at the
  owner's request. `/courses/[courseSlug]` now carries the same switch,
  `LanguageToggle.tsx`, in its band's `BandTopBar`, between the wordmark and
  "← Все курсы", with the same white-on-gradient classes the landing's
  header used. The choice is the landing's existing cookie, read
  server-side by both pages, so landing EN → course EN, RU → RU, and a
  reload keeps it. The toggle saves through a Server Action
  (`setSurfaceLang.ts`), not `document.cookie`, so the page and the root
  layout's footer re-render in the new language at once. Do not swap it
  back to a client-only cookie write: the course page and the footer would
  stay in the old language until the next full load.

  Course-page strings moved from `lib/alliengll/copy.ts` to `courseCopy.ts`
  (`{ ru, en }`). Authored titles and descriptions are not translated.

  The footer follows the route (`footerLangForPath`): the saved choice on a
  course page, Russian elsewhere, and on `/` the landing renders it from
  its own toggle state. `LandingFooter.tsx` is gone; `EnglishFooter` takes a
  `lang` and both read `footerCopy.ts`.

  Verified at 360px (no horizontal scroll; wordmark, toggle and back link
  fit on one row) and 1440px.
- Lesson chrome is English (2026-10-07, ad-hoc, docs/decisions/0080
  Decision 5), REVERSING the SHELL-011 entry's Russian player chrome and
  the 2026-09-24 rule behind it for the lesson page, at the owner's
  request. Every interface string on `/courses/[courseSlug]/[lessonSlug]`
  is English, whatever the saved EN/RU choice:
  - the buttons (Check, Why?/Hide, True/False, Clear, Return to pool);
  - "Exercise N of M", "Lesson N of M" and the lesson band's "K min · J
    exercises";
  - "← Back to course";
  - the completion card ("N exercises left", "Lesson complete", "Your
    score", "Next lesson", "Answer review");
  - the signup offer and the paid-lesson notice.

  The lesson page has no toggle, and its footer is English
  (`footerLangForPath`). Strings stay in `lib/alliengll/copy.ts`, one fixed
  language, no switch. Labels SHELL-011 had translated reuse their earlier
  English wording, except "Submit", which is now "Check".

  Authored lesson content is unchanged. The 404 and error pages stay
  Russian. The admin preview and the demo change with it, by design. Do not
  add a toggle to the lesson page, and do not move these strings back to
  Russian, without asking the owner.
- Account chip on the English surface (2026-10-07, SHELL-019,
  docs/decisions/0086). A signed-in learner sees a white circle with their
  email's initial (a person icon if the session has no email) on `/`, the
  course page and the lesson page. On `/` it REPLACES the header's "Log in"
  link, which a signed-in learner could not use (proxy.ts bounced /login
  back to /). On the course and lesson pages it sits at the far right of
  `BandTopBar`. Tapping it opens a card with "Signed in as <email>" and
  "Sign out". A signed-out visitor sees exactly what they saw before:
  "Log in" on `/` only.
  - Zero client JS on purpose. `AccountMenu.tsx` is a Server Component; the
    menu is a native `<details>`, and an open summary's `::before` is a
    fixed full-viewport layer, so an outside tap closes it. There is no
    Escape-to-close.
  - Sign-out is a plain form POST to `/auth/sign-out`, which 303s back to
    the same page, signed out. Do not turn it into a Server Action or a
    client `signOut()`: the first re-renders the lesson player in place
    with a new `attemptId`, the second ships `@supabase/ssr` to every
    English route (+63.3 KB on `/`, measured in 0086).
  - On `/`, page.tsx renders the menu in both languages and
    `LandingContent` picks one with the toggle (the `EnglishFooterGate`
    pattern). Course page: the saved language. Lesson page: English.
    Strings in `app/(english)/accountCopy.ts`.
  - The card uses the `popover` tokens and the sign-out button reuses the
    paid-lesson card's "Back to course" button classes.
  - Course page on a phone: with the toggle AND the chip in the top bar,
    "← All courses" wrapped onto two lines at 360px. In that case only, the
    back link shows just its arrow below `sm` (label kept as its
    `aria-label`). The lesson page and signed-out views keep the label.
  - Sign-out is not a path to `/app`; the footer stays the only one (0062).
- Lesson page "Your best" note (2026-10-07, ad-hoc, docs/decisions/0088).
  Owner report: signing in from the end of a lesson brought them back to a
  blank lesson, which read as lost results. A signed-in learner who has
  attempted the lesson now sees a note at the top of the lesson column, at
  reading width, in `bg-brand-subtle text-brand-text` (the exercise pill's
  tokens): "**Your best: N%** Answer again to try to beat it. Your best
  score is kept." The exercises stay unanswered; restoring the answers
  themselves was option B and was not chosen.
  - This is NOT the running-score banner 0079 D5 removed. That showed this
    visit's score at the top; this shows the best score from earlier
    visits, and the running score still lives in the strip and the
    completion card.
  - The figure is the higher of the server's best (the course page's
    "Best") and the best still in the local attempt store. The local one
    is needed right after a sign-in, before the player uploads the
    anonymous attempts. Do not drop it in favour of the server figure
    alone.
  - Signed-in learners only. The admin preview and the demo pass no
    lesson version and show nothing.
- RegistrationOffer sign-in entry (2026-10-08, ANON-016, docs/decisions/0092):
  an "Already have an account? Sign in" text link (English, lesson chrome)
  under the offer, collapsed and expanded, to `/login?next=<lesson path>`.
  Composed from the offer's existing link/text classes. Do not remove: an
  existing account had no sign-in entry on a lesson at all.
- RegistrationOffer after an audio-only lesson (2026-12-16, ANON-021,
  docs/decisions/0326): the same offer card, in the same place under the
  completion card, also shows to a signed-out learner once every clip of a
  lesson with no exercises is listened. Not on a theory-only lesson (no
  clips): it is complete on opening and has nothing to carry. Do not
  "simplify" the gate back to `score.status === "scored"`: that is what hid
  the offer after audio-only lessons. Measured at 360px: offer collapsed
  360/360, offer form 360/360 (local stack, scratch audio-only lesson).
- Voice task placeholder (2026-10-10, VOICE-003, docs/decisions/0100). A
  voice task block renders in the lesson player and the admin preview as an
  exercise card (`PRACTICE_CARD_CLASS`, `PROMPT_TEXT_CLASS`) with a "Voice
  task" pill in the exercise pill's tokens. It shows the prompt, "Up to
  N min", and a disabled Record button in `SUBMIT_BUTTON_CLASS` with
  "Recording isn't available yet." (`VoiceTaskBlock.tsx`). It gets no
  "Exercise N of M" number and is not counted in the progress strip: it is
  not scored. VOICE-005 replaces the disabled button with the real
  recorder. The lesson editor's "Add block" menu gains "Voice task" below a
  separator; its form (`VoiceTaskForm.tsx`) reuses BlockForm's field
  helpers. No new tokens or classes.
- Course editor: per-lesson access level (2026-10-10, AUTH-009,
  docs/decisions/0103). The lesson row's "Free sample" switch is GONE.
  Each row now has a small Select ("Open to anyone" / "Sign-in required" /
  "Purchase required"), which calls `set_lesson_access_level` (055) through
  `.../access-level`. A refusal (`no_open_lesson`) shows as a toast. Above
  the list, one line reads "Open to anyone: <titles>". Rows that are not
  open to anyone get an eye link to a "Visitor view" page. That page
  renders the lesson page's own `LessonBand` + `LessonUnavailable`, read as
  an anonymous visitor (session-less anon client), inside a bordered frame.
  The row now wraps: the controls drop below the title on a narrow screen,
  because the Select made the row overflow at 390px. Composed from the
  existing Select, icon-button and pill classes; no new tokens. Do not
  bring back the switch, and do not render the visitor view from a
  TypeScript level-to-state mapping.
- Sign-in lesson screen (2026-10-10, ANON-011, docs/decisions/0104). A
  visitor on a lesson marked "Sign-in required" sees the lesson band, then
  the lesson's leading theory (as `lesson_teaser` cut it), then a card:
  "Sign in to open this lesson", "It's free. All you need is an account.",
  a "Sign in or create an account" button to `/login?next=<this lesson>`,
  "Or start with an open lesson: <title>" when the course has one, and
  "Back to course". English, like the rest of the lesson chrome. The paid
  state is unchanged. Composed from the paid card's frame and padding,
  `SUBMIT_BUTTON_CLASS` and the player's own block views; no new tokens or
  classes. A teaser VIDEO is a link to YouTube in a new tab, not the
  in-place embed: the player's video component, rendered here, grew every
  open lesson's JS (measured in 0104). Do not swap `TeaserBlock` for
  `TheoryBlockRenderer` without re-running `npm run budget`. The admin
  "Visitor view" shows the same screen.
- Cohort authoring (2026-10-10, AUTH-010, docs/decisions/0106). The course
  editor gains a "Format" section below the catalogue preview: a
  Self-paced / Cohort Select, locked with its reason once the course has a
  run. For a cohort course it also has a "How to join (link)" input with
  Save, a `bg-warning-subtle text-warning` notice while a run is in
  progress, and a "Runs and calls (N runs)" link. On a cohort course, each
  lesson row gets a week Select ("No week", Week 1–8) before the access-level
  Select, and an entitled lesson with no week gets a "Needs a week" warning
  pill. The row's control group is now `max-w-full flex-wrap`, not
  `shrink-0`: with the week Select it overflowed at 390px (measured). The
  new `/app/admin/courses/[id]/runs` page lists runs as cards: title, an
  Upcoming / In progress / Ended pill, start and end, and a calls list with
  edit/delete. It has a New run dialog (title, start), and the start is
  locked with its reason on a started run. A call dialog has a "Repeat
  weekly" Select. Close-run and delete confirms use AlertDialog. Times are
  shown in the editor's timezone, named on the page. Composed from the course
  editor's own classes and existing tokens; no new colours. Do not remove the
  started-run start lock: the RPC refuses the change anyway, and the lock is
  where the editor learns why.
- Cohort invites (2026-10-10, COH-003, docs/decisions/0107). The runs page
  (`/app/admin/courses/[id]/runs`) gives each run card a third section,
  "Invites (N)", below Calls, with the same header row and `+` button
  ("New invite", hidden on an ended run). Rows show the name, a state pill
  (Not claimed / Claimed / Expired / Revoked; Claimed in the run phase's
  `bg-brand-subtle text-brand-text`, the rest muted), the contact, the tier
  and the relevant date in the editor's timezone. A Revoke icon button
  (`Ban`) on a pending or claimed invite opens an AlertDialog, whose text
  says whether the learner loses access. `InviteDialog` (name, contact, tier
  Select) turns into a read-only link field with Copy (the Groups invite-link
  block's classes) after creation; the link is shown once and can't be shown
  again. The new English route `/invite/[token]` is the claim page: a compact
  gradient band (`BandTopBar` with the account chip, an "Invite" glass pill,
  the course title, run and tier pills), then one card in the paid-lesson
  card's frame, holding that state's copy and its one action. That action is
  `SUBMIT_BUTTON_CLASS` "Join the course" (a form POST) or "Sign in or create
  an account", or the secondary "Go to the course" / "Go to the home page".
  English, no toggle. Composed from existing classes and tokens; no new
  colours. Do not make the page claim on load: the button is how a learner
  on the wrong account notices before the link is spent.
- Cohort course page and the scheduled state (2026-10-10, COH-004,
  docs/decisions/0108). On a `cohort` course, `/courses/[courseSlug]`
  groups the lesson list by week (`CohortLessonList.tsx`): "Open lessons"
  (weekless) first, then "Week N" headings (`h3`, lesson titles drop to
  `h4`). A `scheduled` lesson shows "Opens <date>" in a `bg-muted
  text-muted-foreground` pill with a `CalendarClock` icon, in the week
  header when the whole week opens at one moment, else on the row. Rows
  keep their whole-list number and stay links; no lock icon. Above the
  list, `CohortInfo.tsx` renders by audience: an extended learner gets a
  "Calls" section (cards with the step-tile icon, the local date and a
  "Join" link in the paid card's `bg-brand-subtle` button classes, past
  calls muted below with no link); a basic learner gets nothing; a visitor
  gets "How the course runs" with the next start, two tier cards and a
  "How to join" link (also the hero CTA when no lesson is open). The lesson
  page's `scheduled` state reuses the paid card: "This lesson isn't open
  yet" / "It opens on <date>." / "Back to course". Dates render through
  `app/(english)/LocalDateTime.tsx`: UTC in the server HTML, the viewer's
  zone with its short name after hydration. Copy in `courseCopy.ts` (EN/RU)
  and `signInCopy.ts` (English lesson chrome); pending partner review.
  Composed from existing classes and tokens; no new colours. Self-paced
  course pages are unchanged. Do not compute a lesson's state or a call's
  visibility in TypeScript: both come from SQL (058).
- Voice recorder (2026-10-10, VOICE-005, docs/decisions/0111), replacing
  the VOICE-003 placeholder on the lesson page. Inside the same voice-task
  card: Record (`SUBMIT_BUTTON_CLASS`) → a pulsing `bg-destructive` dot
  with "Recording 0:12 / 3:00" and Stop → a native `<audio controls>` of
  the take, Send (primary) and Record again (the paid card's "Back to
  course" button classes). Sending shows a `bg-brand` bar in a `bg-muted`
  track with "Sending N%"; a failure shows a `destructive-subtle` notice
  and the primary button becomes "Try again". Sent: the learner's own
  playback and "Sent. Waiting for feedback."; recording again offers Send
  with "Recording again and sending replaces the recording you sent."
  Feedback published: a `bg-brand-subtle` box headed "Feedback" under the
  recording, bold runs as `<strong>`, then "Your recording has feedback,
  so it can't be replaced." and no record controls. Practice (anonymous,
  free, not enrolled): the same recorder without Send, and "Practice only:
  your recording stays on this device and isn't sent." No MediaRecorder or
  getUserMedia: "Recording doesn't work in this browser. Open this page in
  Safari or Chrome." with a Copy link button. English lesson chrome, in
  `lib/alliengll/voiceCopy.ts`, not copy.ts (bundle, 0111 Decision 1). The
  admin preview and the demo keep the disabled Record button; its note is
  now "Learners record here on the lesson page." Composed from existing
  classes and tokens; no new colours. Do not import the recorder or
  voiceCopy statically into LessonPlayer.
- Studio shell (2026-10-10, SHELL-020, docs/decisions/0109 + 0113). Course
  authoring (the list, the editor, runs, the lesson editor, preview and the
  visitor view) moved from `/app/admin/courses/**` to `/studio/courses/**`
  with its pages unchanged. `/app/admin/courses/**` 308s there.
  `app/(studio)/` is a third root layout: ThemeProvider, Toaster, Geist Sans,
  and Geist Mono unpreloaded for the editor's `font-mono` slugs. It has no
  KaTeX CSS, no Analytics and nothing from the Colloquiz shell.
  - The nav is `StudioSidebar.tsx`, built from `ui/sidebar` (offcanvas) with
    AppSidebar's link classes: a "Studio / Course workspace" header in the
    same brand-gradient tile, "Courses", then a "Leave Studio" group with
    "View site" (`/`) and, for admins only, "Colloquiz admin"
    (`/app/admin/review`; `/app/admin` has no index page).
  - Sign-out is a form POST to `/auth/sign-out` with `next=/`.
  - A small top bar holds the `SidebarTrigger`, which is the way into the nav
    at 360px.
  - A signed-in non-editor gets Studio's own 404 (`app/(studio)/not-found.tsx`,
    the Colloquiz 404's markup) on every Studio path. The moved pages' own
    per-course "Forbidden" screen is unchanged.
  - `/studio` redirects to `/studio/courses` until the inbox (AUTH-012)
    lands.
  - SUPERSEDES the destination in the 2026-09-24 AppSidebar "Course editing"
    entry: both that entry's "Courses" link and the Admin section's
    "Courses" link now go to `/studio`.
  - No new tokens or hex literals. Do not move Studio back under the
    Colloquiz shell, and do not import AppSidebar, Topbar or the duel badge
    into it.
- Studio review queue (2026-10-11, VOICE-006, docs/decisions/0114).
  `/studio/reviews`, a "Reviews" entry in the Studio nav under Courses
  (`MessageSquareText`). A filter row (Course, Run, Week, Status Selects, two
  columns at 360px, URL-driven), then:
  - "Recordings": one card per learner × voice task in the runs page's card
    frame, with the learner (invite name or email, then email · contact ·
    tier), course · run · week · lesson, the sent time, the task prompt, a
    native `<audio controls>` (`nodownload`), and the VOICE-002 editor. A
    take removed by the 6-month purge says so instead of a player.
  - "Status by learner and week": a real `<table>` in its own horizontal
    scroller, learner column sticky, one status pill per voice task.
  - "Final comments": one collapsed row per enrolment with a
    Not written / Draft / Published pill, expanding to the same editor.
  The editor: a bordered textarea with a Bold button bar ("**bold** · blank
  line = new paragraph"), Ctrl/⌘+B, HTML paste converted to `**…**`, a
  character count against 5,000, a "What the learner sees" preview in the
  learner's own `bg-brand-subtle` feedback box (`FeedbackContentView`), and
  Publish (primary, `bg-brand`) + Save draft before publishing, Save changes
  after. Status pills: Waiting and Draft in the warning set
  (`bg-warning-subtle text-warning`, already used by the Colloquiz review
  queues), Answered in `bg-brand-subtle text-brand-text`, Not sent / Not
  open yet muted. The course editor's Format section gains a "Reviews" link
  beside "Runs and calls", and each run card a `MessageSquareText` icon
  link, both pre-filtered. Composed from existing classes and tokens; no new
  colours. Do not let the editor's Ctrl+B reach the window: `ui/sidebar`
  toggles the nav on it.
- Before/after screen (2026-10-11, COH-005, docs/decisions/0115). The new
  English route `/runs/[runId]` uses the invite page's band: `BandTopBar`
  with "← Back to course" and the account chip, a "Before and after" glass
  pill, the course title and a run-title pill. Under it, at reading width:
  - the intro line and the shared prompt;
  - two cards side by side at `sm`, stacked on a phone, each topped by a
    "Before" / "After" pill in `bg-brand-subtle text-brand-text`;
  - a "Final comment" card.

  A card shows one of four things:
  - a native player (`SignedAudio`, moved from Studio's `ReviewAudio` to
    `app/components/voice/`, unchanged);
  - "removed after the course ended. You did record it.";
  - "You haven't sent a recording for this task yet. Record it in
    <lesson>.";
  - "isn't open yet" / "opens near the end of the course".

  The comment uses the weekly feedback box (`bg-brand-subtle`,
  `FeedbackContentView`), or a muted "isn't ready yet" line. Signed out:
  one card in the paid-lesson card's frame with "Sign in"
  (`SUBMIT_BUTTON_CLASS`). English, no toggle; the footer follows
  (`pageLangForPath`). The cohort course page gains a "Your before and
  after" row for an enrolled learner, below the cohort block, in the calls
  card's shape (step-tile `Mic` icon, the Join button's classes, "Open"),
  EN/RU. Composed from existing classes and tokens; no new colours. Do not
  render a purged take as "missing": the row says it was recorded.
- Studio learners page (2026-10-11, AUTH-011, docs/decisions/0116).
  `/studio/learners`, a "Learners" entry in the Studio nav under Reviews
  (`Users`). A Course and a Run Select (two columns at 360px, URL-driven,
  the review queue's filter row), a "N learners" count of people (not
  rows), then one card per learner × course × enrolment in the runs
  page's card frame: the label (invite name, else email) with a muted
  Basic / Extended pill and a muted "Revoked" pill on a revoked
  enrolment; email · invite contact; course · run (or "Not in a run");
  "Came from: <channel> · <course>" or "not recorded". Under a rule, a
  `dl` grid (2 columns, 4 at `sm`): lessons opened N of M, lessons
  completed N of M, recordings "N sent · N answered" ("—" without an
  enrolment), last active in the editor's timezone. Cards, not a table,
  so it fits 360px with no horizontal scroll. Every value comes from
  `learner_roster()` (063); no scores, per the privacy policy's "Course
  authors" list. Composed from existing classes and tokens; no new
  colours. Do not add a score column without a legal revision first
  (0109 Decision 8).
- Studio entry points (2026-10-11, SHELL-021, docs/decisions/0109
  Decision 4 + 0117). The English `AccountMenu` gains a "Studio" link
  (`/studio`, `PenTool` icon, the Sign out button's classes, above Sign
  out) for an admin or a holder of a `course_editors` grant; a learner's
  menu is unchanged. "Studio" in both languages: it is Studio's name. A
  plain `<a>`, still zero client JS. An editor who signs in with `next`
  absent or `/` (the landing's "Log in") lands on `/studio`; a deeper
  `next` wins. Do not move the editor check into the client: it lives in
  `lib/studioEditor.ts`, and the password sign-in reaches it through
  `/auth/after-sign-in`.
- Studio inbox (2026-10-11, AUTH-012, docs/decisions/0109 Decision 5 +
  0118). `/studio` no longer redirects to `/studio/courses`; it is "Needs
  attention", with three sections:
  - "Waiting for feedback": one row per course · run · week;
  - "Unpublished drafts": voice feedback per week, final comments per run;
  - "Calls in the next 7 days".
  Each row is a link card in the runs page's frame (`rounded-2xl border
  bg-card`, `hover:bg-accent`) with a `bg-muted` icon tile, the title, a
  muted detail line ("Oldest sent 2 days ago", or the call's local time)
  and a count pill in the review queue's Waiting tokens (`bg-warning-subtle
  text-warning`). Below `sm` the pill drops under the text: beside it, it
  squeezed the title at 360px. An untitled run reads "run from <date>"
  (`LocalTime`'s new `dateOnly`). One dashed empty box when nothing needs
  attention. The Studio nav gains "Inbox" first, with a waiting-count
  badge in AppSidebar's duels-badge classes. SUPERSEDES the SHELL-020
  entry's "`/studio` redirects to `/studio/courses`". Composed from
  existing classes and tokens; no new colours. Do not compute the badge
  from a second query: it and the waiting list read the same cached
  `review_queue` call (`inboxData.ts`).
- Studio learner page (2026-10-11, AUTH-013, docs/decisions/0119).
  `/studio/learners/[userId]`, opened by the learner's name on a roster
  card (now a link, `hover:underline`). The page has a "← Learners" back
  link (the lesson editor's back-link classes), then a header:
  - the label (invite name, else the email) with the email and invite
    contacts;
  - "Came from" and "Last active";
  - one muted pill per enrolment (course · run · tier, "· Revoked");
  - "Only the courses you edit."

  Then two sections:
  - "Lessons": one card per course in the runs page's card frame, with
    "Opened N of M · completed N of M" and a divided list of lessons. Each
    lesson has its number and title, a Week pill, "No longer published"
    for an archived lesson with activity, Completed
    (`bg-brand-subtle text-brand-text`) or Opened (muted), and last
    opened / completed / recordings.
  - "Recordings": one card per run, with a "Write feedback in Reviews"
    link in the course editor's outlined-link classes, pre-filtered. A
    "Before and after" pair sits side by side at `sm` and stacks on a
    phone; each side is topped by a Before / After pill in
    `bg-brand-subtle text-brand-text`, and a missing side is a dashed box
    with "Not sent yet." The weekly takes follow.

  A take shows its prompt, `SignedAudio` (no download), the review queue's
  Waiting / Draft / Answered pill, and its feedback in the learner's
  `bg-brand-subtle` box, labelled "Feedback draft: the learner can't see
  it yet" when it is a draft. A purged take says it was removed and that
  the learner did record it. Read-only: feedback is written in Reviews.

  No scores. Measured at 360px: `scrollWidth/innerWidth 360/360`.
  Composed from existing classes and tokens; no new colours. Do not add a
  score or an attempt count without a legal revision (0109 Decision 8).
- Learner home (2026-10-11, PROG-002, docs/decisions/0120). `/my` on the
  English surface, reached from a new "My courses" link (`BookOpen`, the
  Studio link's classes) first in the `AccountMenu` card for every
  signed-in user. Still a plain `<a>`, zero client JS. The page:
  - a compact gradient band (`BandTopBar` with "← All courses" and the
    account chip, a "Your account" glass pill, the "My courses" `h1`, a
    lead line);
  - "Next call", only for an extended enrolee with an upcoming call: one
    card in the course page's calls-row shape (step-tile `Video` icon,
    `LocalDateTime`, the course title linking to its page, Join);
  - "Courses": a two-column grid at `sm` of `LIFT_CARD_CLASS` cards
    linking to the course page, each with a 64px cover (or the gradient
    level tile), the level pill, a muted tier · run pill on an enrolled
    course, the title, and the two progress numbers as a `dl` ("N of M
    lessons attempted", "N% average score"). The average is absent until
    a lesson is attempted. Never blended into one number. No courses: a
    dashed box with "Browse courses" to `/#catalogue`;
  - "Feedback", for an enrolled learner or anyone with feedback: one card
    per published voice feedback or final comment, newest first, with the
    course · lesson, the local date, the text in the learner's
    `bg-brand-subtle` feedback box (`FeedbackContentView`), and "Open
    lesson" (or "Before and after" to `/runs/<run>`). No audio player
    here.
  Chrome follows the saved EN/RU choice with no toggle (owner,
  2026-10-11); strings in `app/(english)/my/myCopy.ts`. Sign-out from
  `/my` returns to `/`. Measured at 360px: `scrollWidth/innerWidth
  360/360`. Composed from existing classes and tokens; no new colours.
  Do not add scores per lesson or a blended percentage.
- Studio course stats (2026-10-11, AUTH-014, docs/decisions/0121).
  `/studio/courses/[id]/stats`, from a new "Stats" link (`ChartColumn`,
  the "Runs and calls" link's outlined classes) under the slug in the
  course editor header, for every course format. The runs page's back link
  and `h1`, then two muted notes: signed-in learners only, and the average
  is each learner's first try, shown from 5 learners, restarting when the
  exercise is edited. One card per published lesson in the runs page's
  card frame: "N. <title>", a muted Week pill on a cohort course, and a
  two-column `dl` of "Opened" / "Attempted" learner counts. Under a rule,
  one divided row per exercise: "Exercise N", the type in the lesson
  editor's raw type pill, the prompt as plain text (`line-clamp-2`), and
  on the right (below the prompt on a phone) the whole-percent average
  with a `bg-brand` bar in a `bg-muted` track and the learner count, or
  "N learners · average shows from 5". Measured at 360px:
  `scrollWidth/innerWidth 360/360`. Composed from existing classes and
  tokens; no new colours. Do not compute or threshold the average in
  TypeScript: `course_stats()` (065) returns NULL below 5 learners.
- Runs page: change a claimed learner's tier (2026-10-11, COH-007,
  docs/decisions/0122). A claimed invite's row on
  `/studio/courses/[id]/runs` gains a "Change tier" icon button
  (`ArrowUpDown`, the row's `ICON_BUTTON` class) beside Revoke. It opens the
  page's AlertDialog: "Move <name> to Extended (calls)?" / "Move <name> to
  Basic?", with what the learner gains or loses (the run's calls on the
  course page; lesson access unchanged), confirmed by "Change tier". The
  success toast is "<name> is now on <tier>.", and the row's tier text
  updates, because `set_enrolment_tier` (066) also sets the invite's tier.
  Pending, expired and revoked rows get no button. Measured at 360px:
  `scrollWidth/innerWidth 360/360`. Composed from existing classes and
  tokens; no new colours. Do not add a tier Select here while tier is
  binary.
- Studio "New course" for every editor (2026-10-11, AUTH-015,
  docs/decisions/0125 D2/D4 + 0126). `/studio/courses` shows "New course"
  to everyone who reaches the page (an admin or anyone with a
  `course_editors` row), not only to admins; the non-admin empty-state copy
  "No courses have been shared with you yet." is gone. In the dialog the
  slug fills from the title (`slugifyLessonTitle`, so a Cyrillic title
  transliterates) until the author types in the slug field; emptying the
  slug field hands it back to the title. `slug_taken` and `invalid_slug`
  show under the slug field (`text-xs text-destructive-text`, the field's
  border in `border-destructive-border`, `aria-invalid`), not in the
  dialog's general error box, which still carries every other refusal.
  The slug input gained `aria-label="Slug"`. Measured at 360px:
  `scrollWidth/innerWidth 360/360`. Composed from existing classes and
  tokens; no new colours. Do not hide the button from non-admin editors:
  `create_course` (067) allows them, and a creator becomes the new
  course's editor in the same transaction.
- Lesson editor: adding exercises (2026-10-11, AUTH-016, docs/decisions/0125
  D5/D6 + 0127). The "Add block" menu now has three groups. Each of the
  first two is headed by a muted `DropdownMenuLabel`:
  - "Theory": the nine theory types;
  - "Exercise": Multiple choice, True / False, True/False statements, Put
    in order, Match pairs, Sort into groups, Fill the gaps, Drag words into
    gaps;
  - Voice task, below its separator.

  A new exercise opens empty. True / False is the exception: its two
  options are prefilled. Saving an unfinished exercise gets a 422, and
  every message shows under the field it names. There is no placeholder
  text and no lenient draft.

  A practice block's row now shows the friendly label (`exerciseLabel`,
  read from the item) instead of "Practice · selection". Its preview shows
  the prompt instead of "selection item".

  The matching form gains a "Show as" Select (Pairs / Sort into groups)
  bound to `payload.presentation`. With "Sort into groups" selected, a
  muted line says which side holds the groups. The slots form gains one
  muted line under the prompt about the `___` gap marker.

  Measured at 360px with an empty exercise's errors showing and with the
  matching form open: `scrollWidth/innerWidth 360/360`. Composed from
  existing classes and tokens; no new colours. Do not add a placeholder
  exercise that passes validation: placeholder text can be published.
- Lesson editor: chapter outline (2026-10-11, AUTH-017, docs/decisions/0125
  D1/D7 + 0128). The block list is now an outline. Each level-1 heading
  heads a chapter card (the block list's own `rounded-2xl border bg-card
  divide-y` card). The card's header row is in `bg-muted` and holds:
  - a collapse chevron (`aria-expanded`);
  - the chapter's ↑↓ ("Move chapter up/down"; disabled at the edges);
  - the title (`font-semibold`, truncated) over "Chapter · N blocks";
    tapping it opens the heading's form;
  - a delete icon.

  Delete opens an AlertDialog that gives the number of blocks removed.
  Under the header come the chapter's block rows, unchanged, then a footer
  row with that chapter's own "Add block". Blocks before the first chapter
  sit in a card labelled "Before the first chapter", shown only when the
  card has blocks. A lesson with no level-1 heading looks exactly as
  before. "+ Add chapter" sits under the outline. It opens an inline
  "Chapter title" field whose "Add chapter" button (the editor's primary
  `bg-brand` button) stays disabled until there is a title.

  Header rows have no grip: a chapter heading is never dragged on its own.
  Blocks drag within and across chapters, and a block dropped on a header
  from above becomes that chapter's first block. The Add-block menu's
  heading entry is now "Subheading" (level 2); chapters come only from
  "+ Add chapter". The player and the lesson document are unchanged.
  Measured at 360px (outline loaded, title field open, chapter added,
  delete confirm open): `scrollWidth/innerWidth 360/360`. Composed from
  existing classes and tokens; no new colours. Do not give the header row
  a drag handle, and do not store chapters anywhere but the flat block
  array.
- Course editor: delete a draft course (2026-10-11, AUTH-018,
  docs/decisions/0125 D8 + 0129). A "Delete course" section is the editor's
  last section (`DeleteCourseSection.tsx`), shown to every editor of the
  course. When `course_delete_blockers` (068) returns none, it shows the
  Settings > Data and privacy danger zone: a `border-destructive-border
  bg-destructive-subtle` card with an `AlertTriangle` note that says what
  goes with the course, and an outlined destructive "Delete course" button.
  That button opens a Dialog that asks for the course title (trimmed,
  case-sensitive, as in SQL), with a `bg-destructive` "Delete course"
  button that stays disabled until the title matches. On success: a toast,
  then `/studio/courses`. Otherwise the section is one muted line naming
  the first blocker ("This course can't be deleted because it is
  published. Unpublish it first."), with no button. If the blocker call
  fails, the section is absent. Measured at 360px with the dialog open:
  `scrollWidth/innerWidth 360/360`. Composed from existing classes and
  tokens; no new colours. Do not decide deletability in TypeScript:
  `course_delete_blockers` decides, and `delete_course` re-checks it under
  row locks.
- Lesson table wraps at lg (2026-10-12, ad-hoc, desktop UX run). Owner's
  desktop run on colloquiz.app: at 1440px the Vocabulary table's Example
  column was cut mid-word behind the table's own horizontal scrollbar,
  because `min-w-max` stopped every cell from wrapping (measured on
  localhost: table 1159px in a 990px box). `TableBlock` keeps `min-w-max`
  below `lg` and adds `lg:min-w-0`, so at `lg` cells wrap and a text table
  fits the FIT band (measured: 990px in 990px at 1440 and 1920; lesson 4's
  five tables unchanged, 670–958px). The inner scroll stays as the fallback
  for a table whose longest words alone overflow the column, which is the
  FIT band's stated fallback (2026-09-26 entry). At 360px nothing changes
  (still scrolls inside its box, page `scrollWidth` 345). Cells and headers
  are now `align-top`: once a row wraps, a one-line cell centred against a
  two-line one read as misaligned. Do not put `min-w-max` back at `lg`.
- Matching bank: sticky only under the prompt and only before Check
  (2026-10-12, ad-hoc, desktop UX run). Two bugs in the 0039 Decision 5
  sticky bank, both seen on colloquiz.app at 1440px:
  - The bank's containing block was the whole renderer, prompt included,
    so when an exercise entered from the bottom of the viewport the bank
    rode up over its own prompt (measured on localhost: bank over the
    prompt with the card's top 100, 160 and 220px above the viewport
    bottom). Rows and bank now share a plain wrapper `<div>` (no overflow,
    so 0039 Decision 5's "no new overflow on an ancestor" holds); the bank
    can still ride over the rows it serves, never over the prompt
    (measured after: no overlap at any of the four offsets).
  - After Check the disabled bank stayed sticky and covered results
    (2 result rows under it at 1440). It is now `sticky bottom-0` only
    while unsubmitted, static after (measured after: 0 rows under it).

  Before Check nothing changes, at any width (360px: still sticky, page
  `scrollWidth` 345). Do not move the prompt back inside the bank's
  containing block.
- Matching bank chips are `text-left` (2026-10-12, ad-hoc, desktop UX run).
  A chip is a `<button>`, so a sentence that wrapped to two lines inherited
  the button's centred text (lesson 3's "Modern wireless earbuds…" chip on
  colloquiz.app) next to left-aligned one-line chips. `BucketRenderer`'s
  statement chips were already `text-left`; the pairs bank now matches
  (computed `text-align: left` on all 12 chips of lesson 3 on localhost).
- Typed gap underline uses `border-muted-foreground` (2026-10-12, ad-hoc,
  desktop UX run). An unanswered typed gap is drawn only by its 2px bottom
  border, and that border was `border-border` (10% black, 1.25:1 on the
  white card, computed from the tokens), so lesson 5's empty gaps were
  nearly invisible on colloquiz.app. WCAG 1.4.11 asks 3:1 for a control's
  boundary; `--muted-foreground` gives 5.44:1 (computed), is an existing
  token with a `.dark` value, and the focus (`border-brand`) and submitted
  (success/destructive) states are unchanged. Do not put an unanswered
  gap back on `border-border`.
- Matching and ordering row numbers (2026-10-12, ad-hoc, desktop UX run).
  Two alignment bugs in the 0053/0054 row numbers, measured on localhost
  (lesson 6 at 1440):
  - In a matching row the number was a sibling of the content inside an
    `items-center` row, so on a two-line statement it sat 9px below the
    first line, between the lines. Number and content are now one inner
    `items-start` flex unit, itself centred in the row as before: the
    number sits on the first line (1px off, measured), and a one-line row
    looks the same as before.
  - "1." is narrower than "2." (8.22px vs 11.5px), so row 1's text and grip
    started 3px left of the others. Both renderers' numbers are now
    `tabular-nums` (every number 11.23px; text starts at one x).

  Ordering keeps its number centred with the grip handle: number and
  handle are its control column. Do not split the matching number from
  its content again.
- True/False rows reserve the ✓/✗ slot before Check (2026-10-12, ad-hoc,
  desktop UX run). `SelectionGridRenderer` inserted the marker after the
  two buttons only on Check, so every statement narrowed by the marker and
  its gap (460px → 436px at 1440, measured on localhost) and re-wrapped:
  8 of 8 rows changed size on Check, one grew a line. An invisible
  `size-4` placeholder now holds the slot until Check (measured after: 0 of
  8 rows change). Below `sm` the buttons sit on their own line, so the
  placeholder is just trailing space there. The same reflow in typed gaps
  (`SlotsRenderer`, a marker after each gap inside a sentence) is NOT fixed
  here: reserving space after every gap changes how the unanswered
  sentence reads, which is a design call, not a bug fix.
- Hero demo reserves its feedback height (2026-10-12, SHELL-022, ad-hoc desktop
  UX run). Answering the demo added ~37px (feedback line + "Try again"), and
  the hero grid's `items-center` (LandingContent.tsx) re-centred the headline
  column, so the h1, CTA row and value strip jumped on a visitor's first tap.
  `HeroDemo` now always renders the feedback block, `invisible` until
  answered (same wording for both outcomes, so it is as tall as either real
  state); the `key` swap makes the real one mount fresh inside the
  `aria-live` region so it still announces. Grid alignment is unchanged.
  Measured on localhost, before vs after answering a right and a wrong
  option: h1 / CTA / value strip y and card width, x and height identical at
  1440 (179/407/573, 442px, 401px) and 360 (140/307/876, 328px, 405px).
  `npm run budget`: `/` 179.1 KB of 180. Do not render the feedback only
  after an answer, and do not switch the grid to `items-start` instead: that
  moves the headline off its 0078 centring.
- Lesson title not repeated under the band (2026-10-12, PLAY-014). Every Future
  Imperfect lesson opens with a level-1 heading equal to its title, so the page
  showed it in `LessonBand` and again directly beneath. `LessonPlayer` takes an
  optional `lessonTitle` and drops the FIRST block when it is a level-1 heading
  whose text equals the title (trimmed, case-insensitive), via the pure
  `dropTitleHeading` (`lib/lessonPlayer/titleHeading.ts`). Narrow on purpose: a
  level-1 heading is a chapter since AUTH-017 (0128), so a later one, a level-2
  one or a differing first one still renders. Render-time only: the lesson
  document and the editor outline are untouched. The public lesson page and the
  Studio preview both pass the title (the preview is the learner's view); the
  demo passes none. No new classes or tokens. Do not strip headings in the
  importer or the editor to get the same effect.
- Gap check marks take no inline space (2026-10-12, PLAY-013,
  docs/decisions/0130). `SlotsRenderer` added a ✓/✗ after each typed gap on
  Check, which re-wrapped sentences: 6 of 17 typed gaps on Grammar drilling
  moved at 1440 and 7 of 17 at 360 (measured on localhost, gap x/y relative
  to its sentence, before vs after Check). The mark is now absolutely
  positioned at the gap's top-right corner (`absolute -right-1 top-0.5`),
  so the unanswered sentence has no extra space and Check moves nothing
  (0 of 17 at both widths, measured). Reserving space up front (the
  True/False fix) was rejected for typed gaps: it would leave visible
  space after every blank. The drag variant's mark, inside the gap control,
  got the same treatment (`absolute -right-1.5 -top-1.5`, `bg-card` disc);
  no published lesson has a drag-slots item, so that one is not measured.
  "Gap N:" in the explanation list moved from `mt-2.5` to `mt-4` so its
  text centre matches "Why?" (443 vs 443 at 1440, measured). Existing
  tokens only. Do not put the mark back in the inline flow.
- Wrong sub-parts name the right answer (2026-10-12, PLAY-015,
  docs/decisions/0131). After Check, a wrong True/False row, matching pair,
  typed or dragged gap and ordering row each gets a `text-xs
  text-muted-foreground` line in the sort renderer's style: "Correct: True",
  "Correct: <right side>" (rendered as content, so an image pair shows the
  image), "Gap N: Correct: <first accepted answer>", "Correct position: N".
  Gap lines now appear for every wrong gap, not only those with an
  explanation. Right sub-parts get no note. English lesson chrome from
  `lib/alliengll/copy.ts`; existing tokens only. Do not drop the note back
  into "Why?" only.
- Answer review names its exercise and row (2026-10-12, PLAY-016,
  docs/decisions/0132). Each "Answer review" entry on the completion card now
  has a heading line, "Exercise N · k" (or "Exercise N · Gap k"; just
  "Exercise N" for a multiple-choice item), `text-xs font-semibold` over the
  statement or prompt it explains, cut to one line (`truncate`), and the
  explanation below. The heading line is a link to the exercise's card
  (`#exercise-<block id>`, `scroll-mt-20` under the sticky strip). Correct
  sub-parts stay out (0058 D2). Existing tokens only. Do not turn the list
  back into bare explanations.
- Desktop matching: rows left, bank right (2026-10-12, PLAY-017,
  docs/decisions/0133), superseding 0055's rejection of side-by-side for `lg`
  and up. The pairs bank is a 16rem column beside the rows, chips stacked,
  sticky at `top-16` under the progress strip until Check, scrolling inside
  itself if taller than the viewport. Below `lg` it is the stacked
  `sticky bottom-0` bank as before. The card stays at the 672px reading width
  (0079 D11). Measured at 1440x900: no row under the bank at any scroll
  position. Do not put the bank back under the rows at `lg`, and do not widen
  the practice card to fit it without redoing 0133 Decision 4.
- True/False rows are named groups (2026-10-12, PLAY-018,
  docs/decisions/0134). The True / False button pair in each
  `SelectionGridRenderer` row is a `role="group"` labelled by the row's
  statement. No visual change. Do not move the statement onto the buttons'
  names without updating the name-based tests.
- Sign-in from the English surface (2026-10-12, ANON-017,
  docs/decisions/0135). `/login` and `/signup` with a `next` outside `/app`
  (`isEnglishSurfaceEntry`) show `EnglishAuthPanel` in place of the quiz-app
  panel: the same gradient shell, an "Alliengll" heading, and "Sign in to save
  your progress and pick up where you left off." The mobile logo chip reads
  "Alliengll". English, fixed, no cookie read (owner choice over following the
  EN/RU cookie). No `next`, or a `next` under `/app`, keeps the Colloquiz panel
  unchanged. The password and confirm-password fields have no "••••••••"
  placeholder: it read as a pre-filled password. `reset-password` still has
  its dots (not in this card). Tab title stays "Colloquiz". Existing tokens
  only; `/login` 287.5 KB of 380 (287.4 before). Do not make the panel read
  the language cookie without redoing 0135.
- Gated lessons say how to get in (2026-10-14, PAY-001, docs/decisions/0136).
  The paid-lesson card gains a primary "How to get access" button
  (`SUBMIT_BUTTON_CLASS`, external link, new tab) above "Back to course" when
  the course has a `how_to_join_url`; without one it is unchanged. On the course
  page a lesson the visitor cannot open yet gets a muted pill, "Sign in to open"
  or "Paid" (`bg-muted text-muted-foreground`, the "Opens <date>" pill's
  tokens), read from the SQL lesson state, so a granted learner sees none and
  an all-free course is unchanged. No lock icon. Studio's "How to join (link)"
  field now shows for self-paced courses too. Existing tokens only. Do not
  derive the pill from `accessLevel`.
- English surface shares say Alliengll (2026-10-14, ad-hoc,
  docs/decisions/0137). The tab-title suffix on every English route is
  "· Alliengll" (was "· Colloquiz"), and og:site_name is Alliengll. Every
  share card (`courses/ogImageCard.tsx`) carries an "Alliengll" wordmark at
  the top left. `/` and every English route without a card of its own get a
  new surface card (hero title and subtitle on the brand gradient), replacing
  the Colloquiz quiz card they fell back to. Invite links get a card with the
  course cover, a "You're invited" pill and the title, and the title "Invite
  to <course>", the same for every invite state. Colloquiz (`/app`, `/login`)
  is unchanged. No new hex literals. Do not make the invite card or title
  depend on the invite's state: Telegram caches the preview per URL.
- Runs page: delete an unclaimed invite (2026-10-14, COH-009,
  docs/decisions/0138). Every unclaimed invite row (pending, expired,
  revoked-unclaimed) gains a Delete icon button (`Trash2`, the row's
  `ICON_BUTTON` class with `hover:text-destructive-text`), beside Revoke on a
  pending row. It opens the page's AlertDialog: "Delete the invite for <name>?"
  / "The link stops working and the name and contact are removed. It can't be
  undone; create a new invite if needed."; toast "Invite deleted." A claimed
  invite has no Delete (Revoke and Change tier only). A pending row now has the
  same two icons a claimed row already had; width at 360px not re-measured.
  Composed from existing classes and tokens; no new colours. Do not offer
  Delete on a claimed invite: its label belongs to the enrolment.
- Telegram sign-in (2026-10-14, ANON-012, docs/decisions/0139). AuthScreen
  (both panels) and the lesson's registration offer gain a full-width
  "Continue with Telegram" button above the Google/Discord row, in the same
  button classes, grouped with that row at `gap-3`. The icon is Telegram's
  mark in a new `--telegram` token (`#2aabee`, same in `.dark`). The sign-up
  consent note reads "Signing up with Telegram, Google or Discord…". In an
  Instagram or Telegram in-app browser the registration offer shows no OAuth
  button, Telegram included, and its notice names all three, until a phone
  pass proves Telegram there (`lib/inAppBrowser.ts`). Settings › Sign-in
  methods gains a Telegram row, last, showing "@username" when connected.
  Do not show Telegram in the in-app offer without that pass's result in
  docs/decisions/0098.
- Auth form reachable when taller than the screen (2026-10-14, ANON-012,
  docs/decisions/0139 Decision 8). AuthScreen's right panel no longer
  centres with `items-center`. The form column centres with `my-auto`
  instead, so a sign-up form taller than the viewport starts at the panel's
  top padding rather than overflowing above it. Measured on `/signup`: the
  form's top was at −123 px at 360×800 and −35 px at 1440×900; now it is
  48 px at both. A form that fits is centred exactly as before (`/login`
  unchanged). Do not put `items-center` back on that panel.
- Voice takes (2026-10-15, VOICE-008, docs/decisions/0141 Decision 11). The
  voice-task card keeps up to five takes made on the page instead of the last
  one. Each take is a bordered row (`rounded-xl border border-border p-3`)
  with a "Take N" label, a native `<audio controls>`, "Send this take"
  (`SUBMIT_BUTTON_CLASS`, send mode only) and "Delete" (the recorder's
  secondary button with a `Trash2` icon). Below the list: "Your takes stay on
  this device until you reload the page." Nothing is stored in IndexedDB or
  localStorage. With five takes "Record again" is disabled and a line says
  "You have 5 takes. Delete one to record another." A sent take leaves the
  list and becomes the sent playback; the other takes stay. The cap, add and
  delete rules are `lib/voice/takes.ts`. Sending, replace-until-feedback and
  the post-feedback lock are unchanged. Existing classes and tokens only; not
  measured at 360px. Do not persist takes without redoing 0141 Decision 11.
- Studio shows a Telegram learner's @username (2026-10-16, AUTH-019,
  docs/decisions/0145, migration 073, applied to hosted). Where Studio showed a
  learner's email (roster, learner page, review queue), an account with no
  email shows "@username" from its Telegram identity. The inbox shows no
  learner label, so it is unchanged. The label order is unchanged (invite
  name, email, @username). No new classes or tokens. Measured at 360px (local
  stack, a Telegram learner with a 32-character username):
  `scrollWidth/innerWidth 360/360` on `/studio/learners`, the learner page,
  `/studio/reviews` and `/studio`. Do not add a separate username column to
  the UI.
- Lesson completion on the course page (2026-10-16, PROG-006, docs/decisions/
  0143 + 0147, migration 075 not yet applied). A lesson row's ✓ and "Best: N%"
  now mean COMPLETE (every exercise answered, or opened when it has none), not
  "has an attempt". A partly answered lesson gets a muted pill
  (`bg-muted text-muted-foreground`, the "Opens <date>" tokens) reading
  "N из M заданий" / "N of M exercises", no ✓ and no score, and counts toward
  neither progress number. EN "lessons attempted" is now "lessons completed"
  (course hero and /my); RU "пройдено уроков" is unchanged. Studio course stats
  label "Attempted" becomes "Completed". /my has no lesson list, so no tile
  there. Existing tokens only; 360px not measured. Do not recompute
  completeness in TypeScript: `lesson_completion()` decides.
- Teacher links (2026-10-16, TCH-001, docs/decisions/0148, migration 076 not
  yet applied). Three surfaces, all composed from existing classes and tokens;
  no new colours:
  - `/join/[token]` on the English surface, in the invite page's frame: a
    compact gradient band ("Teacher" glass pill, "Link to <name>"), then one
    card holding the statement of what the teacher sees (`LinkStatementCard`:
    a `bg-muted` box, a bulleted list, two muted sentences), the learner's
    account, and "Join" (`SUBMIT_BUTTON_CLASS`, a form POST). Signed out: the
    same statement and "Sign in or create an account" with `next` = the page.
    An already-linked, own-link or invalid token gets its own card. Follows the
    saved EN/RU choice, no toggle (the `/my` rule).
  - The invite page shows the same statement, in English, above "Join the
    course" whenever claiming will also link the learner to the invite's
    creator.
  - `/my` gains "Your teachers" between Courses and Feedback, shown only when
    there is a link: one `rounded-2xl border bg-card` row per teacher with
    "Linked since <date>" and a "Leave" button in the course page's Join-button
    classes. Leave opens, in place, a sentence on what changes and "Yes, leave"
    (a native `<details>`, no client JS).
  - Studio Learners gains a panel above the roster: "Your student link"
    (Create/Rotate, the invite dialog's link field with Copy, a confirm before
    replacing the link) and "N linked students" rows with a
    `bg-brand-subtle text-brand-text` "Linked" pill, the source and date, and
    Remove behind an AlertDialog. Roster cards of linked learners get the same
    pill.
  Measured at 360px (076 applied; `/join` budget 177.0 KB of 183): `scrollWidth/innerWidth
  360/360` on /join (signed out, signed in unlinked, already linked, invalid
  token, RU), the invite page with the statement, /my with a linked teacher
  (EN and RU), and Studio Learners with a linked student. Not reached: the
  opened Leave confirm and the Studio dialogs.
  Do not show the join link after a reload: it is stored hashed. Do not put a
  teacher's `full_name` on the join page.
- Teacher groups (2026-10-16, TCH-002, docs/decisions/0149, migration 077). Studio only; no learner-facing page shows a group. Composed
  from existing classes and tokens; no new colours:
  - Learners gains a "Groups" outlined link under the filters
    ("Groups (N)" once there are some) and a third Select, "Group" ("All
    students" or one of the teacher's groups), shown only when the teacher has
    a group. It narrows the roster and the linked-students list.
  - `/studio/learners/groups`: a "New group" field + "Create group" (the
    student-link panel's input and `bg-brand` button), then one
    `rounded-2xl border bg-card` link row per group with a name and "N
    students".
  - `/studio/learners/groups/[groupId]`: a "← Groups" back link, the name, a
    Name card (input + Rename), the members (a row each with Remove), "Add
    students" (a checkbox list of linked students not yet in the group, rows
    `min-h-11`, and "Add N to group"), and an outlined "Delete group" that
    opens an AlertDialog.
  - A linked learner's page gains a "Groups" section above Lessons: one
    checkbox per group, each toggle one call; with no groups, a dashed box
    linking to the groups page.
  - Wherever Studio names a group (New group, Name, Add students, the
    learner page's Groups) a `text-xs text-muted-foreground` line reads
    "Students see the names of groups they are in only in their data export."
  Measured at 360px (077 applied): `scrollWidth/innerWidth 360/360` on the
  groups list (empty, one group, with a toast), the group page (no members,
  member + candidate, delete confirm open), Learners (unfiltered and group
  filtered) and the learner page. Do not show a group's name anywhere a
  student can see it in the app; the export is the one place.
- Linked student's answers (2026-10-16, TCH-003, docs/decisions/0150, migration
  078 not yet applied). On `/studio/learners/[userId]` for a student linked to
  the teacher, an "Answers" section sits above "Lessons": one card per course
  in the runs page's card frame, one native `<details>` row per lesson with a
  `bg-brand-subtle text-brand-text` "Best: N%" pill (or a muted "N of M
  answered" pill before the lesson is complete). Open, each exercise is a
  bordered `rounded-xl` box: "Exercise N", the prompt, then each attempt as a
  muted "Attempt k · time · E of P (n%)" line over the answer as plain text
  lines. "No answer stored for this attempt." and "The answer can't be shown:
  the exercise no longer reads." are muted lines. A non-linked learner's page
  is unchanged and shows no scores. Existing classes and tokens only; 360px
  measured (078 applied): `scrollWidth/innerWidth 360/360` on the learner page
  with the section closed, and 360/360 with a lesson row open (two exercises,
  three attempts, a long title and prompt). Do not show scores for
  a learner who is not linked.
- Messages (2026-10-16, TCH-004, docs/decisions/0151, migration 079 applied). One conversation per linked pair, in the app.
  Composed from existing classes and tokens; no new colours:
  - Learner: `/my/messages` (the saved EN/RU choice, no toggle, the `/my` rule)
    is `/my`'s band, then one `LIFT_CARD_CLASS` row per teacher (step-tile
    `MessageSquare` icon, the name, a `bg-brand text-white` "N new" pill, a muted
    "Closed" pill, "Open" or "Start a conversation"). `/my/messages/[teacherId]`
    is the same band with the teacher's name as the `h1`, then the thread, then
    the composer, or, once the link has ended, a dashed "This conversation is
    closed" note in place of the composer. `/my` gains a "Messages" section
    between Courses and Your teachers: one row to `/my/messages` with "N new" or
    a muted "No new messages", shown only when the learner has a link or a
    conversation.
  - The account chip gets a `bg-destructive` dot with a white ring while a
    teacher reply is unread, its accessible name gains "Unread messages: N", and
    the card gains a "Messages (N)" link in the other links' classes. Server
    markup only; no client JS.
  - Thread (shared by both surfaces): bubbles at `max-w-[85%]`, the reader's own
    in `bg-brand-subtle` and right-aligned, the other party's in `bg-muted` and
    left-aligned, a `text-xs text-muted-foreground` line under each with who and
    the local time, and a `bg-brand text-white` "New" pill on a message the
    reader had not read. Bodies are the feedback format (`FeedbackContentView`).
    The composer is the feedback editor's textarea with its Bold bar, hint and
    character count (`N / 2,000`, `text-destructive-text` over the cap), a
    `bg-brand` Send button and an inline `destructive-subtle` error line. No
    realtime: a page load shows new messages.
  - Studio: a "Messages" nav entry under Learners with a `bg-brand` badge from
    the unanswered count (AppSidebar's duels badge classes); the inbox gains an
    "Unanswered questions" section between "Waiting for feedback" and
    "Unpublished drafts" (the inbox's link rows, "Last message N ago", a warning
    pill with the unread count). `/studio/messages` lists conversations newest
    first, then "Linked students you haven't written to" (so a teacher can write
    first), with Unanswered / unread / Closed pills. `/studio/messages/[studentId]`
    has the learner page's back link, the label as `h1`, the thread and the
    composer, or the closed note. Studio's chrome stays English.
  Measured at 360px (079 applied locally): `scrollWidth/innerWidth 360/360` on
  `/my` (dot and Messages row), `/my` with the account card open, `/my/messages`,
  `/my/messages/<teacher>` (a long unbroken word, bold, "New" pills, unread),
  `/studio` (unanswered row), `/studio/messages`, `/studio/messages/<student>`
  (also with a 2,001-character draft), and the closed state of both threads and
  of both lists. Not reached: the composer's error line (a refused send).
  Do not show a sender when the reader read their message: no read receipt is
  shown or returned to the sender (0151 Decision 5).
- Homework (2026-10-16, TCH-005, docs/decisions/0152, migration 080 applied to
  the local stack only, not yet to the hosted project). Composed from existing
  classes and tokens; no new colours:
  - Studio: a "Homework" nav entry under Learners (`ClipboardList`).
    `/studio/homework` is a heading, a muted line ("A due date is information
    only: nothing locks…"), an outlined "Assign homework" button and one
    `rounded-2xl border bg-card` card per assignment: the title ("Course ·
    Lesson", or "Course · whole course"), a muted due pill ("Due 20 Oct", "Was
    due 13 Oct"), a "N of M done" pill (`bg-brand-subtle text-brand-text` once
    everyone is done, else muted), a muted "Course not published: students
    don't see it" pill where it applies, the note, a "For:" line, Edit and
    Delete (outlined buttons; Delete confirms in an AlertDialog), and a native
    `<details>` "Students (N)" listing each recipient with a Done / "k of n
    lessons" / "Not yet" pill, "Best: N%" and the last activity.
  - The assign dialog (course select unless fixed, "What" select with "The
    whole course" first, a date input, a note with an N / 500 counter, a "Who"
    checkbox list of groups then students at `min-h-11`) opens from the course
    editor, a linked learner's page (student ticked) and a group's page (group
    ticked). The groups list carries the "Students see the names of groups they
    are in only in their data export." line. A "Homework" section with a short
    link-row list sits on the course editor (published courses only), a linked
    learner's page (above Answers) and a group's page (above Name).
  - A linked student's Answers section now also lists the lessons the teacher
    assigned but does not edit. A linked student with no activity yet opens
    their page instead of a 404.
  - Learner: `/my` gains "Homework" between Courses and Messages (EN/RU with
    the saved choice, no toggle): one `LIFT_CARD_CLASS` row per assignment with
    the step-tile icon (a check once done), the lesson or course title, "from
    <teacher>", the note, and muted pills: "Due 21 Oct" / "Was due 18 Oct",
    "k of n lessons" for a course, "Sign in to open" / "Not available yet" /
    "Opens <date>" for a lesson the student cannot open yet. "Done" is the only
    brand-coloured pill. Past due is never a destructive colour and nothing
    locks.
  - The lesson band gains a glass pill with a clipboard icon: "Homework",
    "Homework · due 21 Oct", "Homework · was due 1 Oct" or "Homework ✓", on the
    open and the paid/scheduled/sign-in states, for a signed-in learner whose
    teacher assigned the lesson or its course.
  Measured at 360px (`scrollWidth/innerWidth`, local stack, seeded teacher and
  students): 360/360 on `/my` (EN and RU), the lesson page with the pill,
  `/studio/homework` (closed and with every `<details>` open), the same page
  with the assign dialog, the edit dialog and the delete confirm open,
  `/studio/learners`, a linked learner's page (with activity and with none),
  a group's page and the course editor. `npm run budget` before and after:
  `/my` 171.5 / 171.5 KB, the free lesson 256.0 / 256.0 KB. Not reached: a
  toast, the dialogs' error box.
  Do not colour a past due date destructive, and do not show a group's name to a
  student in the app.
- Ask the teacher (2026-10-16, TCH-006, docs/decisions/0153, migration 081
  applied to the local stack and, through the hosted-apply gate, to hosted).
  Composed from existing classes and tokens; no new colours:
  - Lesson page: for a signed-in student with a teacher who edits the course
    or assigned the lesson, every exercise card and voice-task card ends with a
    text button, "Ask the teacher" (`MessageCircleQuestion`, `text-brand-text`,
    `min-h-11`, underline on hover). Nobody else sees it: not a visitor, not a
    student nobody qualifies for, not the Studio preview or the demo.
  - It opens a Radix dialog (`ui/dialog`, `max-h-[calc(100dvh-2rem)]`, scrolls
    inside): "Ask the teacher" and one muted sentence; "To" as radio rows
    (`rounded-xl border`, `min-h-11`) when more than one teacher qualifies, or
    "To: <name>" when one; "What your teacher will see", the frozen copy as a
    read-only card in its own scroll box (`max-h-60`); an "Include my answer"
    checkbox (`accent-brand`, on after Check, disabled with "Check your answer
    first if you want to include it." before); the existing message box; and,
    once sent, "Sent" with a success icon, "Open the conversation"
    (`SUBMIT_BUTTON_CLASS`, new tab) and "Close". English, like the rest of the
    lesson chrome.
  - In both threads a message from an exercise carries, under its text and
    inside the bubble, `AttachmentCard`: `rounded-xl border bg-card p-3`, the
    course · lesson line (`text-xs text-muted-foreground`, truncated) over
    "Exercise N" or "Voice task" (`font-semibold`), together a link to the
    lesson's exercise; the prompt (`font-medium`), what the exercise offered
    (bulleted, muted) and, under a rule, "Answer" and the student's answer, or
    "Answer not included." `/my` follows the saved EN/RU choice, Studio is
    English. The card never shows which option is right.
  - Loading: the link is part of a lazy chunk only a linked student's lesson
    downloads; the dialog behind it is a second chunk fetched on the first click.
    `npm run budget`, free lesson 257.2 to 257.4 KB (the loader stub; 0153
    "Budget" says why it is not zero).
  Measured at 360px (`scrollWidth/innerWidth`, local stack, seeded student and
  two teachers): 360/360 on the lesson with the links, the dialog unanswered
  with two teachers (one with a long name), answered with the answer included,
  with a long unbroken question typed, in the sent state (dialog 16 to 344 px
  wide, never past the viewport), `/my/messages/<teacher>` (EN and RU) and
  `/studio/messages/<student>`, each with an attachment card. Not reached: a
  voice task's card in a browser, and the dialog's error line.
  Do not draw the answer key in the card, and do not refresh the lesson page
  after sending (it re-renders the player with a new attemptId).
- Author seats (2026-10-16, TCH-007, docs/decisions/0154, migration 082 applied to
  the local stack and, by the owner, to the hosted project). Studio only; composed from
  existing classes and tokens, no new colours:
  - `/studio/authors`, admin only (a seated teacher gets Studio's 404), with an
    "Authors" nav entry for admins, last (`UserCog`). An "Add a teacher" card
    (email, optional public name, optional "Through" date, notes, "Add seat"), then
    one `rounded-2xl border bg-card` card per seat: the public name (wraps), a
    House (`bg-brand-subtle text-brand-text`) or Teacher (muted) pill, a state
    pill (active and open-ended `bg-brand-subtle text-brand-text`, ending within 7
    days `bg-warning-subtle text-warning`, lapsed `bg-destructive-subtle
    text-destructive-text`), the contact, a `dl` of expiry / courses / linked
    students (2 columns, 3 at `sm`), the notes, and outlined buttons Edit, Extend,
    Freeze now (hidden on a lapsed seat) and Mark as house seat / Make a regular
    seat. Edit and Extend are Radix dialogs (`max-h-[calc(100dvh-2rem)]`, scroll
    inside); Freeze is an AlertDialog. The notes field says they are private to
    admins and included in the teacher's data export.
  - Extend's +1/+3/+12-month buttons only fill the date field; the admin confirms
    it with "Set date", or chooses "No expiry".
  - A lapsed seat reads in the destructive-subtle set because this page is the
    admin's, not the learner's: "Nothing demotivates the learner" does not apply.
  - A seated teacher with no course yet can open Studio and sees "New course"; a
    lapsed seat's `create_course` answers with its own message.
  Measured at 360px (local stack, `scrollWidth/innerWidth`): 360/360 on
  `/studio/authors` with 5 seats (a 66-character unbroken name, a long contact, a
  750-character note, a house seat, a seat ending in 3 days), with the Edit dialog
  open, the Extend dialog open with a date filled, the Freeze confirm open, the
  unknown-email error toast showing, and after adding a sixth seat; 360/360 on
  `/studio/courses` for a seated teacher with no course. Not reached: the empty
  list ("No seats yet.") and the Add form's other error toasts.
  Do not show the page to a non-admin, and do not decide "active" in the client:
  `author_seats_list()` returns `is_active`.
- Frozen Studio (2026-10-17, TCH-008, docs/decisions/0155, migration 083 applied to the
  local stack and, by the owner, to hosted). While the signed-in teacher cannot write (an admin
  always can; so can an active seat), every Studio page shows, above its content,
  a `rounded-2xl border bg-warning-subtle` banner with a `Lock` icon: a
  `text-warning` title ("Your author seat has ended: Studio is read-only"), then
  one line with the expiry date ("It ended on 13 Oct 2026"), what is not lost
  (published courses, students' access, reading and replying to messages,
  feedback on recordings) and who to ask. A teacher with no seat reads "You don't
  have an author seat". Eleven client components that write (course list and
  editor, lesson editor and preview, runs, homework assign and actions, student
  link panel, learner groups, groups list and group page) are wrapped in
  `WriteArea`: frozen, a native `<fieldset disabled>` (links keep working,
  disabled controls dim to 50% with `cursor-not-allowed`, the reason is the
  tooltip); not frozen, nothing is rendered around them, so the pages are
  unchanged. Filters, the review queue's feedback editors and the message
  composer stay enabled: reading, feedback and replies are what a lapse leaves
  open. Composed from existing classes and tokens; no new colours. Measured at
  360px with the banner showing (local stack, `scrollWidth/innerWidth`): 360/360
  on `/studio`, `/studio/courses`, the course editor, the runs page, the lesson
  editor, `/studio/learners`, a linked learner's page, the groups list, a group,
  `/studio/homework` and `/studio/messages`. Not reached: a dialog left open
  across a lapse. Do not decide frozen-ness in the client: `studio_can_write()`
  decides, and the database refuses every write whatever the page shows.
- Account menu names a Telegram user (2026-10-17, SHELL-024, docs/decisions/0157).
  An account with no email shows its Telegram username in the English account
  chip and card: the chip its first letter (upper-cased), the card "Signed in as
  @username" in the same `truncate` line the email used (and the chip's
  accessible name). With neither email nor username the person icon and "You are
  signed in" stay. Email accounts are unchanged. The username is read from the
  JWT's `user_metadata.preferred_username` (`lib/auth.ts`), so no network call is
  added; `AccountMenu` is still a Server Component with zero client JS.
  `npm run budget`, before and after (local stack, seeded): `/` 178.2 / 178.2 KB,
  the course page 172.0 / 172.0, the free lesson 256.2 / 256.2. Existing classes
  and tokens only. 360px not measured: the change is a string inside the
  existing truncating span, and a real no-email session was not available locally.
  Do not show a username for an account that has an email.
- Calendar events (2026-10-17, COH-014, docs/decisions/0158, migration 084 applied to
  the local stack only, not to the hosted project). Studio only; no learner page shows an
  event until COH-015. Composed from the runs page's Calls list and CallDialog, and the
  group page's card frame; no new colours:
  - Each run card on `/studio/courses/[id]/runs` gains an "Events (N events, both tiers)"
    section between Calls and Invites: the Calls header row with an "Add event" button, and
    a divided list (`rounded-xl border`) with the title (wraps), the local start (and end), an
    optional link (`break-all`) and Edit / Delete icon buttons.
  - The group page gains the same section in a `rounded-2xl border bg-card` card above the
    roster, headed "(N events, this group's students)".
  - One Radix dialog for add and edit (`max-h-[calc(100dvh-2rem)]`, scrolls inside): Title,
    Starts, Ends (optional), Link (optional), the existing `destructive-subtle` error box,
    and a description saying who sees it ("They don't see the group's name." for a group).
    Delete is the page's AlertDialog. Deleting a group's confirm now says its events go too.
  - Both sections sit in `WriteArea`: a frozen seat disables Add, Edit and Delete.
  Measured at 360px (local stack, seeded teacher, a long wrapping title and a long
  unbroken link): `scrollWidth/innerWidth` 360/360 on the runs page and on the group page;
  360/360 with the add dialog open (dialog 16 to 344 px), with its error box showing, after
  a create, with the edit dialog and the delete confirm open, on both pages; 360/360 on both
  pages with the seat lapsed and "Add event" disabled. Not reached: the toast.
  Do not show an event's group name to a student, and do not decide who may edit in the
  client: `calendar_events()` returns `can_manage` and the RPCs refuse regardless.
- Calendar (2026-10-17, COH-015, docs/decisions/0159, migration 085 applied to the local
  stack only until the hosted gate). One server-rendered month, no client JS, composed from
  existing classes and tokens (no new colours, `ui/calendar.tsx` unused):
  - `/my` gains a "Calendar" section (`SectionHeading`, EN/RU with the saved choice, no
    toggle) between Homework and Messages, shown only when the learner has at least one date.
    Studio gains `/studio/calendar` and a "Calendar" nav entry (`CalendarDays`) under
    Messages; its chrome is English.
  - Header row: previous and next month icon buttons and a "Today" link (`min-h-11`,
    the outlined `rounded-xl border bg-card` link look), the month name between them. The
    month is `?month=YYYY-MM`; an unreadable value falls back to the current month. A muted
    line names the time zone, or says times are in UTC when the zone is not known.
  - At `sm` and up a `<table>` in a `rounded-2xl border bg-card` frame, Monday first, a
    `bg-muted` weekday header, days of neighbouring months on `bg-muted/40`, today's number
    in a `bg-brand text-white` circle. Below `sm` an agenda: one heading per day that has
    something (weekday, day, month) over rounded chips, an empty month a dashed box. Both are
    in the HTML and CSS chooses.
  - A chip is `rounded-lg`: run start/end and week openings and homework in `bg-muted`
    (homework is quiet on purpose: a due date never reads as an alarm, 0152), calls and
    events in `bg-brand-subtle text-brand-text`. A done homework gets a small check. Text
    wraps (`break-words`); in the grid the second line (time and course) is clamped to one
    line with the full text as a tooltip.
  - The page learns the viewer's zone from a cookie (`colloquiz_tz`) an inline script
    writes, reloading once when it was missing or different (0159 Decision 7).
  Measured at 360px (`scrollWidth/innerWidth`, local stack, a seeded learner and teacher,
  an event title with a 34-letter unbroken word): 360/360 on `/my`
  (October, with every kind of item), `/my?month=2026-11`, `/my?month=2099-01` (empty month),
  `/my` with the saved RU choice, and `/studio/calendar`. Checked in Edge at 1280px and 360px
  with the zone Europe/Belgrade: the call at 14:41 on 20 Oct reads 13:41 on 27 Oct, across
  the 25 Oct clock change. `npm run budget`: `/my` 171.5 KB before and after.
  Do not shift a homework due date into the viewer's zone, and do not add client JS to
  learn the zone.
- Calendar feed panel (2026-10-17, COH-016, docs/decisions/0160, migration 086 written and
  applied to the local stack only). A "Subscribe in your calendar" card under the calendar on
  `/my` (EN/RU with the saved choice) and on `/studio/calendar` (English), composed from
  existing classes and tokens, no new colours: the calendar cards' `rounded-2xl border bg-card`
  frame, a `bg-brand-subtle` primary and an outlined secondary button (`min-h-11`), the
  `destructive-subtle` error line.
  - No link yet: one line about what it does and "Create link". With a link made earlier: "You
    made a link on <date>. It can't be shown again; replace it to get a new one." with "Replace
    link" and "Turn off". Replace asks in place ("The old link will stop working in every
    calendar that uses it. Replace it?", "Yes, replace" / "Cancel"); Turn off does not ask, as
    creating a link again undoes it.
  - A new link is shown once in a read-only field (selects on focus) with Copy ("Copied" after),
    and a note that anyone with it can read the dates. The address is stored hashed, so a later
    visit shows the first state again, never the link.
  - The panel is left out when the status read fails (086 not applied).
  Measured at 360px (`scrollWidth/innerWidth`, local stack): 360/360 on `/my` with no link, with
  the link shown (a 64-character token in the field), in the replace confirm, and after Turn
  off; 360/360 on `/studio/calendar` with no link, the link shown and after Turn off; 1280/1280
  on `/my` in the same states. Not reached: the confirm on `/studio/calendar`, the error line,
  RU wording in a browser. `npm run budget`: `/my` 171.5 KB before, 174.0 KB after (limit 180).
  Do not show a stored address again (only its hash exists), and do not make Replace a
  one-click action: it breaks every calendar already subscribed.
- English surface renamed Alliengll to Alina Cher (2026-10-17, SHELL-025,
  docs/decisions/0161), superseding 0137's name (not its share-card layout). The
  wordmark (landing, course and lesson bands), the tab-title suffix
  (`· Alina Cher`), og:site_name, the share-card wordmark, the footer
  copyright, the English auth panel heading and its mobile logo label, and the
  calendar feed's name all read "Alina Cher". The Colloquiz panel is unchanged.
  The tagline "английский с умом" is not shown anywhere yet (SHELL-027). No new
  classes or tokens. Do not rename `lib/alliengll/*` or the
  `alliengll.attempts.v1` storage key: the second would orphan saved anonymous
  attempts.
- Alina Cher foundation (2026-10-17, SHELL-026, docs/decisions/0163, values from
  0162). The English surface is violet. `surface-alina` on `<html>` in
  `app/(english)/layout.tsx` overrides `--brand*` (`#5b3fd9` as fill, `#a595ea`
  as dark text); on a wrapper it does the same, for the sign-in panel. Every
  existing `bg-brand` / `text-brand-text` / `bg-brand-subtle` on an English
  route therefore turns violet, with no change to a component. Colloquiz and
  Studio stay indigo (measured: `--brand` `#4f46e5`). New tokens in `:root` and
  `.dark`: `--highlight`, `--highlight-foreground`, `--ink`, `--paper`,
  `--grid-line`, `--offset-shadow` (`shadow-offset`). Fonts: Unbounded 800
  (`font-display`, preloaded) and Caveat 600 (`font-accent`, not preloaded),
  with cyrillic. `.grid-paper`, `.marker`, `Marker` and `HandOval` are
  server-rendered CSS/SVG. `--background` is not changed yet, so no English page
  has the paper ground until a later card puts `.grid-paper` on it. Measured at
  360px on a scratch page (deleted): `scrollWidth/innerWidth` 360/360, light and
  dark; the real pages are not re-measured, since nothing but colour changed on
  them. `npm run budget`: unchanged on every route. Do not hard-code the violet
  in a component: use the tokens, and do not use `--ink` as the colour of text on
  the marker.
- Course access (2026-10-17, TCH-009, docs/decisions/0164, migration 087 applied to
  the local stack and, through the hosted-apply gate, to hosted). Studio only; a student sees
  nothing new. Composed from the group page's row frame, button classes and
  AlertDialog confirm; no new colours:
  - A linked student's page (`/studio/learners/[userId]`) gains "Course access"
    between Groups and Homework: one `rounded-2xl border bg-card` row per
    self-paced course the teacher edits, with the title (wraps), a
    `bg-brand-subtle text-brand-text` "Access opened" pill and "Since <date>" once
    granted, a muted "Draft" pill on an unpublished course, and a primary "Open
    access" button, or an outlined "Close access" that opens an AlertDialog. A
    student who already has the course through a purchase or an admin has no
    button, and a muted line says so. With no self-paced course, a dashed box
    explains that cohort courses use runs and invites.
  - The course editor of a self-paced course gains "Granted access (N)" above
    Homework: a row per linked student the teacher opened it for (their name is a
    link to their page), "Since <date>", and "Close access" behind the same confirm.
  - Both are in `WriteArea`: a frozen seat disables the buttons. A failed read hides
    the section instead of the page.
  Measured at 360px (local stack, seeded teacher, three linked students,
  `scrollWidth/innerWidth`): 360/360 on a linked student's page with no grants,
  after a grant (a 76-character title, a 70-character email), with the confirm
  open (dialog x 21, width 318), for a student with a purchase, and with the seat
  lapsed; 360/360 on the course editor with two grantees, with its confirm open,
  after a revoke, and with the seat lapsed. Not reached: a toast.
  Do not offer Close access on a row the teacher did not make, and do not decide
  the state in the client: `teacher_grantable_courses()` returns it.
- Alina Cher landing (2026-10-17, SHELL-027, docs/decisions/0165), SUPERSEDING
  the 0078 landing layout (the gradient hero band, `HeroDemo`, the word chips,
  the value strip and the gradient closing card); the EN/RU toggle, its cookie
  and the sticky-footer rules stand. `/` is grid paper (`.grid-paper`) from the
  header to the footer:
  - Header: wordmark (`font-display`), the tagline "английский с умом" in
    `font-accent` with the oval round "с умом" (Russian in both languages),
    Courses, the toggle and Log in or the account chip, in their `paper` tone
    (`LanguageToggle` and `AccountMenu` take `tone`; the default is the old
    white-on-gradient look, so the course and lesson bands are unchanged).
  - Hero: eyebrow, headline with "without the stress" / "без напряжения" on the
    marker, subtitle, a violet button with an ink outline and the offset shadow
    (`OFFSET_CTA_CLASS`), an "All courses" underlined link, a bio line (Alina's
    photo in a circle, "Courses made by Alina", Instagram and YouTube), and the
    comic panel with a yellow "10-15 minutes a day" sticker. No About me, no
    reviews.
  - Catalogue cards: ink outline, offset shadow, yellow level pill; a course with
    no cover gets a grid-paper tile with the level in the display face. How it
    works is record / feedback / compare, with yellow numeral tiles. The closing
    CTA is a yellow card with ink text.
  - New tokens `--comic-cell`, `--comic-frame`, `--comic-dino-big`,
    `--comic-dino-small`, `--comic-drop` in `:root` and `.dark` (0162's table).
    The dinosaur outline follows `--ink`, so it is a light line in dark.
  - `SectionHeading` gained `display`; off by default, the course page keeps its
    heading until SHELL-028. Removed: `HeroDemo`, `HeroChips`, `valueIcons`,
    `.landing-float`.
  Measured at 360px: `scrollWidth/innerWidth 360/360` (`npm run viewport360`,
  and Edge in light and dark, EN and RU); 1440/1440 at 1440px. `npm run budget`
  `/`: 179.1 KB before, 178.1 KB after, of 180. Not measured: a signed-in `/`.
  Do not put the gradient band or the demo back on `/`, and do not drop the
  dinosaur outline to `--comic-frame` in dark (too faint to read as a line).
- Course page and lesson chrome in the Alina Cher look (2026-10-17, SHELL-028,
  docs/decisions/0166), SUPERSEDING the gradient bands of 0079 D1 and D5 on
  `/courses/[courseSlug]` and the lesson page (the EN/RU toggle, saved choice,
  lesson-chrome language, access states and one-tap path stand). Both pages are
  grid paper (`.grid-paper`); the gradient stays on `/invite`, `/join`, `/runs`
  and `/my` until PROG-007. `BandTopBar` gained `tone="paper"` (default
  unchanged).
  - Course hero: yellow level pill, ink-outlined "Whole course free" pill, the
    title in `font-display`, the two progress numbers as ink-outlined tiles
    (still two numbers), the violet offset button, a cover with the ink outline
    and offset shadow; no cover shows `CourseCard`'s grid-paper level tile at
    `lg`. Lesson rows take the catalogue card's ink outline and offset shadow
    (`PAPER_CARD_CLASS`) and a yellow numeral tile; the cohort calls, tiers and
    before/after cards the same frame. Section headings use `SectionHeading
    display`.
  - Lesson band: the course title in `font-accent`, the title in `font-display`,
    a yellow "Lesson N of M" pill and ink-outlined pills, an ink rule under it.
    The progress strip has an ink-outlined track with a solid `bg-brand` fill and
    the count in the display face. The completion card is marker yellow
    (`--highlight`, `--highlight-foreground`) with the score in the display face
    and the violet offset "Next lesson" button; before completion it is the same
    dashed card with an ink border. The paid, scheduled and sign-in cards get the
    ink frame. The Studio "Visitor view" shows the same band, in Studio's indigo.
  - Unchanged: exercise cards, the registration offer, the answer review, the
    footer. No new tokens or hex literals. Measured at 360px:
    `scrollWidth/innerWidth 360/360` on the course page (EN, RU), a cohort course
    page (EN, RU), a free lesson, a drag/typed lesson, the paid state, the
    sign-in state; 360/360 and 1440/1440 in Edge, light and dark, with a lesson
    completed. `npm run budget`: course page 173.0 / 173.0 KB, free lesson 257.4 /
    257.4. Not measured: a signed-in session.
    Do not put the gradient band back on these two routes, and do not use
    `--ink` as the text colour on the yellow card (`--highlight-foreground`).
- Landing wording from the owner's mockups (2026-10-17, SHELL-031,
  docs/decisions/0167), SUPERSEDING SHELL-027's hero copy (0165), not its layout.
  The hero reads as `docs/design/alina-cher/owner-landing-hero-{ru,en}.png`:
  "Ты знаешь больше, чем можешь сказать" / "You know more than you can say",
  with the marker on "больше"/"more" and the hand-drawn oval on "сказать"/"say".
  The tagline in the header lost its oval. The eyebrow and the "no account"
  line are gone. The bio is "**Алина.** …" / "**Alina.** …"; the social row's
  label is visible text in the accent face with an arrow; Instagram and YouTube
  carry monochrome marks (`SocialIcons.tsx`, `currentColor`) in place of the
  external-link arrow. The sticker is "10–15" in the display face over a small
  unit, raised to `-top-12` (with `mt-4` on the panel below `lg`) so it clears
  the second caption; a line in the accent face with lucide's `Brain` sits
  under the panel. The landing's Russian says "ты" throughout. Existing classes
  and tokens; no new colours. Measured: `scrollWidth/innerWidth` 360/360 and
  1440/1440, EN and RU; no sticker overlap at 360–1440. `npm run budget`: `/`
  178.2 / 177.9 KB of 180. Do not put "About me" or "Student reviews" back
  without the partner's text (0156 Decision 14), and do not move the headline
  strings into the client component: `HeroTitle` keeps them server-rendered.
- Landing comic is one square block of four quarters (2026-10-17, SHELL-032,
  docs/decisions/0168), SUPERSEDING SHELL-027's two separate cells (0165
  Decision 5). One `aspect-square` 2×2 grid framed in `--comic-frame`, inner
  lines from the cells' own right/bottom borders, the violet offset shadow on
  the whole block, tilted −1° (none under reduced motion). The left column holds
  the drawings: the big dinosaur on `bg-brand-subtle`, then the small one with
  its bubble at the cell's top right, on a dashed line. The right column holds
  the captions, now bold sans in place of Caveat. The sticker is a yellow
  circle over the top right corner, `-right-1` below `xl` (an 8px overhang
  scrolled the page by 1px at 512–576 and 1024). Share cards and the English
  meta description now read the landing's headline and subtitle
  (`landingShareText`); "Английский без напряжения" is gone. The account menu
  keeps "вы". Existing tokens; no new colours. Measured: no horizontal scroll at
  any width 320–1600 (8px steps); 360/360 light and dark, EN and RU.
  `npm run budget`: `/` 177.9 / 177.9 KB. Do not split the block back into
  cards, and do not widen the sticker's overhang below `xl`.
- English sign-in screen in the Alina Cher violet (2026-10-17, SHELL-029,
  docs/decisions/0169). `AuthScreen`'s root takes `surface-alina` when the entry
  is English (`isEnglishSurfaceEntry`: `/login` or `/signup` with a `next`
  outside `/app`), so the gradient panel, the Sign In and Create Account
  buttons, the links and the consent checkbox read the violet `--brand*` set;
  dark uses the surface's dark values. The class is on the screen root, not on
  `EnglishAuthPanel` alone, so the panel and the form never disagree. A
  Colloquiz entry carries no class and stays indigo. Colour only: no new
  tokens, fonts or layout. Measured at 360px and 1280px, light and dark (Edge,
  `next dev`, local stack): `scrollWidth/innerWidth` 360/360 and 1280/1280 on
  `/login?next=/`, `/signup?next=/` and `/login`; Sign In background
  `rgb(91, 63, 217)` on the English entries, `rgb(79, 70, 229)` on `/login`.
  `npm run budget` `/login`: 287.9 / 287.9 KB of 380 (the route measures plain
  `/login`; the English entry is the same component and bundle). Not measured:
  the "Check your email" and forgot-password views, and a signed-in session.
  Do not move the class onto `EnglishAuthPanel` alone, and do not put it on a
  Colloquiz entry.
- Listed courses (2026-10-18, TCH-010, docs/decisions/0171, migration 088 applied to
  the local stack only, not to the hosted project). The public catalogue shows a published
  course only when an admin has listed it; a teacher's course otherwise opens by its link.
  No learner-facing page changes. Studio, admin only, composed from the seat cards' classes
  and the existing `ui/switch`; no new colours:
  - `/studio/authors` gains a "Catalogue" section under the seats: a `divide-y rounded-2xl
    border bg-card` list, one row per course with the title (wraps), a Published
    (`bg-brand-subtle text-brand-text`) or Draft (muted) pill, "By <public name>" and a muted
    House pill, and a switch with one muted line ("Shown in the public catalogue…" / "Opens by
    its link only…" / "A draft cannot be listed."). The switch is disabled on a draft.
  - The course editor gains a "Catalogue" card with the same switch, last before Granted
    access, for admins only.
  Measured at 360px (local stack, an admin, a course with a 105-character title containing a
  58-character unbroken word): `scrollWidth/innerWidth` 360/360 on `/studio/authors` and on the
  course editor. `npm run budget` `/`: 177.0 KB before and after (limit 180). Not reached: a
  toast, and the page with the seat lapsed (an admin is never frozen).
  Do not render the switch for a non-admin, and do not decide whether a course may be listed in
  the client: `set_course_listed` decides.
- "By <name>" on a teacher's course page (2026-10-18, TCH-011, docs/decisions/0172,
  migration 089 applied to the local stack only, not to the hosted project). The course
  hero gains one line between the title and the lead: "By <public name>" in English,
  "Автор: <public name>" in Russian (the saved choice), `text-sm font-medium text-foreground`
  with `break-words`, in the hero's entry stagger. It shows only for a non-house teacher's
  published course: a house course, a course with no author and a draft show nothing. The
  catalogue card, the share card and the lesson band are unchanged. Existing classes and
  tokens; no new colours. Measured at 360px (local stack, a 67-character unbroken seat
  name, EN and RU): `scrollWidth/innerWidth` 360/360. `npm run budget` course page:
  172.1 KB before and after (limit 182). Not measured: a signed-in session.
  Do not read the name from a table in the page: `author_seats` has no grants, and
  `course_author_name` is the one read.
- Telegram reminders panel (2026-10-18, COH-010, docs/decisions/0173, migration 090 applied to the local stack and, through the
  hosted-apply gate, to hosted). A card, "Reminders in Telegram" /
  "Напоминания в Telegram" (the saved EN/RU choice, no toggle), shown to an enrolee only:
  on `/my` as its own section between Teachers and Feedback, on a cohort course page below
  the "Your before and after" row. Composed from the calendar feed panel's frame
  (`rounded-2xl border bg-card`), its `bg-brand-subtle` primary and outlined secondary
  buttons (`min-h-11`) and the `destructive-subtle` error line; no new colours. States: off
  (a lead and "Get reminders in Telegram"), pending (one hint line, an "Open Telegram" link
  to `t.me/Alliengll_bot?start=<token>` in a new tab and a "Check" button that refreshes
  the page), on (a lead and "Turn off", no confirm: pressing the button again links again),
  and off again ("Reminders are off."). The link is made by a `fetch` to
  `/api/telegram/link`, which stores only its hash. A failed status read leaves the card
  out. Measured at 360px (local stack, `scrollWidth/innerWidth`): 360/360 on `/my` and
  `/courses/coh005-fixture` in the off, pending, on and turned-off states, and on `/my` in
  RU; 0 panels for a signed-in non-enrolled user and for a visitor. `npm run budget`: `/my`
  174.0 / 174.4 KB, course page 172.1 / 172.9 KB. Not reached: the error line, and the
  panel in an Instagram or Telegram in-app browser.
  Do not show the panel to someone who is not enrolled, and do not make "Turn off" a
  confirm: it undoes itself with one press.
- Landing sticker digits roll, start button sparks (2026-10-18, VIS-004,
  docs/decisions/0174). The sticker's "10–15" is two React Bits `Counter`s with the
  dash between them (`StickerFigure.tsx`), in the display face at 18px below 640px and
  22px from 640px, weight 800. Once, when the sticker is half in view, each digit spins
  a turn and lands on the same value; under `prefers-reduced-motion` nothing moves. The
  server HTML already reads 10–15, and a screen reader reads "10–15" once, then the
  unit. Both "Start for free" buttons (hero and closing card) throw ten violet sparks
  from the press (`SparkCta.tsx`, React Bits `ClickSpark`): colour is the resolved
  `--brand-text` (`#5b3fd9` in light, `#a595ea` in dark), 520 ms, radius 34, size 12; a
  mouse press sparks on pointerdown and a tap on click. The wrapper leaves the button's
  box, focus ring, offset shadow, lift and href as they were (bounding boxes identical
  before and after at 360, 390, 768, 1024 and 1440, EN and RU). The sparks live on the
  landing's DOM, so the lesson page replacing it (432 to 478 ms after the press in 11 of
  12 runs on a local production build) cuts them short. The vendored files are
  `app/components/react-bits/**`, unlinted and out of the hex guard like `ui/**` and
  `figma/**`; never edit them in place. No new tokens or hex literals. Measured at
  360px: `scrollWidth/innerWidth` 360/360, EN and RU (`npm run viewport360`), and
  390/390, 768/768, 1024/1024, 1440/1440 in a browser. Sticker digits inside the 88px /
  112px circle at all five widths. `npm run budget` `/`: 177.9 KB before, 184.5 KB
  after, over its 180 KB budget until OPS-028; every other route unchanged. Not
  measured: a signed-in `/`, and an in-app browser. This supersedes 0165 Decision 9
  (a server-only sticker) for the sticker only. Do not put the digits back to plain
  text without redoing 0174, and do not give the wrapper `w-full`.
- Landing: living grid paper on computers (2026-10-18, VIS-005, docs/decisions/0175).
  On a computer (`(min-width: 1024px) and (hover: hover) and (pointer: fine) and
  (prefers-reduced-motion: no-preference)`) the grid paper behind the whole landing
  drifts slowly, lights the cell under the cursor and ripples about eight cells out
  from a click on empty paper. It is the vendored React Bits `ShapeGrid` with two
  patches (`cascadeReach`, `ignoreSelector`), in one `fixed inset-0 -z-10` viewport
  layer that paints `--paper` itself and has `pointer-events: none`; the settings are
  the owner's draft's. Controls (`a, button, input, select, textarea, label, summary,
  [role=button], [role=tab]`) and the two `data-paper-quiet` blocks (the comic panel,
  the closing card) light nothing under the cursor and start no ripple. A phone, a
  narrow window, a touch screen and `prefers-reduced-motion: reduce` keep the still CSS
  grid and never request the code (it is a `next/dynamic` chunk behind the media
  query, followed live). The still grid stays until the canvas has drawn, then the two
  swap in one frame (`data-paper-live` on `<html>` makes the wrapper transparent). New
  token `--grid-line-live` in `:root` and `.dark` (the canvas lines, a little stronger
  than `--grid-line`); the glow is `--brand-text`; both are read at mount and when the
  scheme changes. `<main>` on the landing lost `bg-background` and every English
  `<footer>` gained it (same colour as `body`, so nothing changes off the landing; on
  the landing the footer keeps its own ground over the layer). Measured at 1440x900 in
  Edge: ripple 8.2 cells, glow 0 lit pixels over a link, a button or the comic block,
  0 frames showing both grids or neither at hand-over, 12 of 12 controls hit by
  `elementFromPoint`; 360px `scrollWidth/innerWidth` 360/360 (nothing renders there).
  `npm run budget` `/`: 184.5 KB before, 192.6 KB after, over its 180 KB budget until
  OPS-028. Not measured: a signed-in `/`, a hidden tab (Playwright cannot produce one;
  a minimised window ran about 1 frame per second). Do not make the layer
  document-height, do not add a third patch to the vendored file, and do not put
  `bg-background` back on the landing's `<main>`.
- Studio: "Messages in Telegram" (2026-10-18, TCH-012, docs/decisions/0177, migration 091
  applied to the local stack and, through the hosted-apply gate, to hosted). `/studio/messages`
  gains COH-010's reminder card (`TelegramRemindersPanel`: the calendar feed panel's
  `rounded-2xl border bg-card` frame, `bg-brand-subtle` primary and outlined secondary buttons
  at `min-h-11`, the `destructive-subtle` error line) between the page intro and the
  conversation list, with English copy (`studioTelegramCopy`): "Messages in Telegram" / "Get
  messages in Telegram" / "Turn off". The card is left out when the status read fails.
  The learner side is unchanged (a student's pings use the `/my` reminders card, offered to
  enrolees only). No new classes or tokens. Measured at 360px (local stack, a seeded teacher):
  `scrollWidth/innerWidth` 360/360 on `/studio/messages` with the card in its off state. Not
  reached: the pending, on and error states (the same component COH-010 measured on `/my`),
  and a teacher with conversations. Do not give Studio a second link mechanism.
- Studio thread: "No reply needed" (2026-10-19, ad-hoc, docs/decisions/0178, migration 092).
  On `/studio/messages/[studentId]`, while the thread is unanswered (the student wrote last,
  link live), a `rounded-2xl border bg-card p-4` card sits between the thread and the
  composer: one muted line ("Nothing to add? Take this conversation off your unanswered list.
  If the student writes again, it comes back.") and an outlined `min-h-11` button with a
  `Check` icon, the calendar feed panel's secondary button classes. It posts to
  `/api/messages/dismiss` and refreshes, so the Messages badge, the inbox's "Unanswered
  questions" and the list's "Unanswered" pill drop the thread together; the student's next
  message brings it back. A refusal shows the composer's `destructive-subtle` line. Not in
  `WriteArea`: a lapsed seat can still dismiss, as it can still reply (0155 Decision 5).
  Existing classes and tokens; no new colours. Measured (local stack, seeded teacher and
  student): `scrollWidth/innerWidth` 360/360 and 1280/1280 with the card showing, after the
  click and after the student writes again. Not reached: the error line. Do not make the
  badge an unread count instead (0178 Option B), and do not show the student anything.
- "Continue" on the course page and /my (2026-10-19, PROG-003, docs/decisions/0179).
  Once a learner has completed or partly answered a lesson of a course, the course
  hero's button reads "Continue: <lesson title>" ("Продолжить: <title>" in RU) in
  place of "Start the course" / "Start the first free lesson", and opens the first
  open lesson that is not complete (a partly answered lesson counts as not
  complete), or, when every open lesson is complete, the last one opened. A cohort
  learner's scheduled lessons, and sign-in or paid ones, are never the target. The
  button keeps its classes and gains `max-w-full` with the label on one truncated
  line, so a long title cannot change its height. `/my`'s course card gets the same
  action as a `LINK_BUTTON_CLASS` link under the card body; the card itself became a
  `div` with a stretched title link (`after:absolute after:inset-0`), because two
  links cannot nest, and its focus ring now follows `has-[:focus-visible]`. An
  anonymous visitor gets the same button and a ✓ on completed rows from their
  browser's stores after hydration: the ✓ is absolutely positioned on the number
  tile and the button changes text only, so nothing moves. The anonymous visitor
  deliberately gets no score pill, in-progress pill or hero progress tiles, since
  each would insert content into the flow. New localStorage key
  `alliengll.opens.v1` (versions opened, for theory-only lessons). Existing classes
  and tokens; no new colours. Measured at 360px (`npm run viewport360` and a
  browser script, local stack): `scrollWidth/innerWidth` 360/360 on the course page
  anonymous (fresh, lesson 1 done, partly done, all done, RU, unreadable stores),
  signed in in five progress states, and on `/my` in the same states; 1280/1280
  anonymous. CTA box height 52 px and list top unchanged between a fresh and a
  seeded anonymous load; layout-shift 0 in eight of nine runs and 0.00015 in the
  ninth (RU, not traced). `npm run budget`: course page 172.8 to 175.3 KB of 182,
  `/my` 174.4 to 174.4 of 180. Not measured: a phone or an in-app browser. Do not
  put a score or progress pill on an anonymous row without reserving its space, and
  do not nest the Continue link inside the card's link.
- English surface follows the shared theme choice (2026-10-19, ad-hoc,
  docs/decisions/0181 Decisions 3-4), REVISING the SHELL-007 entry's "adds `.dark`
  from `prefers-color-scheme` with no toggle". The English root layout's inline
  script (`englishThemeScript`, `lib/theme.ts`) now reads next-themes' localStorage
  `theme`, the key Colloquiz and Studio already use, and falls back to the device
  only for "system" or no choice. For a signed-in learner, the layout also embeds
  `profiles.theme_preference` (`getThemePreference`), which the script adopts and
  stores before first paint when it differs from the device's value. So a learner
  who picked Dark in Colloquiz, or on another device, sees Alina Cher dark too.
  Still no next-themes and no theme JS on any English route. Measured on the local
  stack (0181 "Measured"): `.dark` was already set when the first `<main>` was
  parsed in every case, signed out and signed in, on `/` and a course page. Do not
  give the English surface a storage key of its own without redoing 0181 Decision 3.
- Learner settings at `/my/settings` (2026-10-19, ad-hoc, docs/decisions/0181). A new
  English-surface page in `/my/messages`' frame: the gradient band (`BandTopBar` with
  "← My courses" and the account chip, a "Your account" glass pill, the "Settings" `h1`),
  then three sections under `SectionHeading`, each with a muted lead line:
  - "Appearance": a `rounded-2xl border bg-card` card with the Colloquiz Appearance
    control's segmented Light / Dark / System radio rail (`bg-brand-subtle text-brand-text`
    active segment, `min-h-11`), a live "Following your device…" line, and "Saved to your
    account, so it follows you to your other devices and to Colloquiz.";
  - "Sign-in methods": the Colloquiz list's rows (Email & password, Google, Discord,
    Telegram) in a divided card, Connect in `bg-brand-subtle`, Disconnect outlined. The
    row wraps its button below the text when it doesn't fit. Disconnect confirms in an
    AlertDialog. In an Instagram or Telegram in-app browser a row that isn't connected
    shows "—" and a muted note under the list says to open the page in a regular
    browser. Outcomes are inline: a status line, or a `destructive-subtle` box;
  - "Data and privacy", last, set apart by a `border-t-2` rule as on the Colloquiz page:
    the export card and the `destructive-subtle` danger zone, whose dialog lists what
    deletion does (privacy policy §9) and asks for DELETE. Then a muted line with the
    Terms and Privacy links.
  EN/RU with the saved choice, no toggle (the `/my` rule). No Account or Notifications
  section. Measured at 360px: `scrollWidth/innerWidth` 360/360 in EN, RU, with an
  in-app-browser user agent, with the unlink confirm open, after an unlink, with the
  delete dialog open (dialog 23 to 338 px), and on the English sign-in page after
  deletion (0181 "Measured"). `npm run budget`: `/my/settings` 199.4 KB of 208; every
  other route unchanged. Existing classes and tokens; no new colours. Do not import
  `@/lib/supabase/client` statically here: it put `@supabase/ssr` in the first load
  (262.3 KB, flagged by the budget guard).
- Account card gains "Settings" (2026-10-19, ad-hoc, docs/decisions/0181 Decision 7). Every
  signed-in user's English account card has a "Settings" / "Настройки" link to `/my/settings`
  just above Sign out, with lucide's `Settings` icon and its neighbours' button classes, as a
  plain `<a>` (still zero client JS). The card is one 44px row taller. It does not link to
  `/app/settings`: the footer stays the only path to Colloquiz (0062). Measured at 360px with
  the card open on `/`, a course page, a lesson page and `/my`, EN and RU:
  `scrollWidth/innerWidth` 360/360, card 88 to 344 px. `npm run budget` unchanged on every
  route. Not measured: an editor's or an unread-messages card (taller still).
- English sign-in notice after deletion (2026-10-19, ad-hoc, docs/decisions/0181 Decision 6).
  `/login?next=/&notice=account_deleted`, where `/my/settings` sends a deleted account, shows
  the English panel (0135) with "Your account has been closed and your personal details
  erased.", without the Colloquiz entry's "Thanks for using Colloquiz." A bare `/login`
  keeps the old wording. The box is the existing emerald notice; no layout change. Wording
  chosen in `lib/loginNotice.ts`. Do not put the Colloquiz name back on the English entry.
- Voice task: "Expressions to listen for" (2026-10-21, AUTH-020, docs/decisions/0186). The
  Studio lesson editor's voice-task form gains an optional textarea below the Before / after
  Select: one expression per line, at most 12 lines of 60 characters, with a muted hint and an
  `N / 12` counter (`text-xs tabular-nums`, `text-destructive-text` over 12). The schema's
  messages show under the field (`text-xs text-destructive-text`), for the whole list and for a
  line. Setting a task to After while its list is empty fills it from the Before task's list,
  once; a list the author wrote is never overwritten. Studio only: no learner page shows the
  field yet (VOICE-014). Existing classes and tokens (`inputClass`, `labelClass`); no new
  colours. Measured at 360px (local stack, seeded editor, `scrollWidth/innerWidth`): 360/360 with
  the task added and the list empty, with three lines including a 70-character unbroken word,
  with 13 lines (counter red), and after Save with the over-12 error and with a duplicate (the
  field 37 to 323 px inside a 21 to 339 px card, counter right edge 323). The copy was checked in a browser at 1280px: with the
  course's published Before task listing two expressions in another lesson, switching the After
  task from None to After filled the field with both lines. The lesson editor
  page already has elements wider than 360px at load (the Preview / History / Save row and block
  rows reach 456px inside Studio's scroll container; measured before this change), which is not
  from this field and is not fixed here. Do not store an empty array, and do not copy the
  Before list over an After list the author has written.
- AI feedback under a voice take (2026-10-22, VOICE-014, docs/decisions/0189). Inside the
  voice-task card, under a sent take, a `rounded-xl border bg-card` section labelled by a
  `bg-brand-subtle` "AI feedback" pill (`Sparkles`), shown only while the analysis is switched
  on (`context.analysis`); with the mode off nothing here renders or downloads. It is the
  recorder's `next/dynamic` chunk. A finished analysis, top to bottom: "What worked"; four count
  cards in a `grid-cols-2 sm:grid-cols-4` of `bg-muted` tiles (value, label, and "was N" from the
  first take on a final; they are counts of what was marked, so no colour judges them); the
  learner's words with each marked phrase a real `<button>` (`aria-pressed`), told apart by
  underline as well as colour (errors `bg-warning-subtle text-warning` wavy, good moments and
  self-corrections `bg-brand-subtle text-brand-text` solid and dotted, a hesitation `bg-muted`
  dashed, an expression from the lesson `bg-highlight` double), a key naming the kinds shown, and
  one `aria-live` box under the text that explains the tapped phrase; the lesson's expressions
  used (and, off a `before` task, those not used yet); "One thing to fix" and an "All errors (n)"
  `<details>`; "How it sounds"; the goal in a `bg-brand-subtle` card (first) or the goal verdict,
  "Then and now" pairs and "Next step" (final); a collapsed "Day 1 feedback" `<details>`. The
  states with no feedback are a title and a muted line in the same box: analysing (a pulsing dot,
  `motion-safe`, `role="status"`), failed, "Feedback withdrawn — send again", paused, and "AI
  limit reached; your teacher will still answer." on a cohort course. A task that is not a
  `before` task lists "Try to use" as `bg-highlight` chips under its limit line (practice
  learners too). A send refused for a cap shows the muted notice line, names the limit and, for
  the daily one, the local time. Errors use the `warning` tokens, never `destructive`. Existing
  classes and tokens; no new colours. Measured at 360px (`scrollWidth/innerWidth`, local stack,
  seeded learner): 360/360 on a self-paced lesson showing a first result, a final result with
  its baseline, analysing, failed, withdrawn and paused, 360/360 on a cohort lesson showing the
  limit state and a result beside published feedback, and with a phrase tapped open; 1280/1280
  at 1280px. Not measured: dark mode, every disclosure open, the daily-cap notice in a browser.
  `npm run budget`: the voice lessons 326.4 KB before, 327.0 KB after with the mode off, 333.6 KB
  with it on; the free lesson unchanged at 256.5 KB.
  Do not draw the feedback while the mode is off, do not colour a count or an error as a failure,
  and do not render any stored text as HTML.
- Studio: "AI feedback" (2026-10-22, VOICE-015, docs/decisions/0190). Studio only; no learner page
  changes. Composed from existing classes and tokens; no new colours:
  - A "AI feedback" nav entry (`Sparkles`) after Reviews. `/studio/voice` is a heading, a Course
    Select (the review queue's filter row, URL-driven) and one link row per analysed take in the
    runs page's frame (`rounded-2xl border bg-card`, `hover:bg-accent`): the learner's label, a
    state pill (Done `bg-brand-subtle text-brand-text`, Failed `bg-warning-subtle text-warning`,
    Analysing and Withdrawn muted), a muted Cohort / Self-paced pill, course · lesson, the sent
    time. 25 per page with Newer / Older links.
  - `/studio/voice/[submissionId]`: a back link, the learner and course header, the task prompt,
    the take's native audio (`SignedAudio`), then the learner's own AI feedback view
    (`AnalysisResult`, read-only) with the model and prompt version in a muted line. "Hide this
    analysis" is an outlined `min-h-11` button that opens the page's AlertDialog ("The learner will
    see "Feedback withdrawn — send again"… This can't be undone."). A hidden analysis stays on the
    page, marked Withdrawn, with a line saying what the learner sees, and no button. The button is
    inside `WriteArea`, so a lapsed seat sees it disabled.
  - The cohort review card gains the same view in a collapsed `<details>` beside the written-feedback
    editor at `lg` and under it below, so the queue stays short. The queue, the inbox and the
    published-feedback lock are unchanged; a self-paced take never appears in them.
  Measured at 360px (local stack, `scrollWidth/innerWidth`): 360/360 on the list, a finished final, a
  withdrawn take, a failed take and the review queue; 360/360 with the Hide confirm open (dialog 22 to
  337 px) and the review card's analysis opened; 1280/1280 in the last two. Not measured: the list
  with its pager, dark mode, the lapsed-seat banner on these pages.
  Do not draw a hidden analysis as removed from Studio (the author needs to see what was withdrawn),
  and do not list a take the caller only owns: the list is scoped to the courses they edit.
- `/my` and the before/after screen in the Alina Cher look (2026-10-22, PROG-007,
  docs/decisions/0191), SUPERSEDING the gradient bands of 0120 and 0115 on `/my` and `/runs/[runId]`
  (their content, sections and states stand). Both pages are grid paper (`.grid-paper`) with
  `BandTopBar` and `AccountMenu` in `tone="paper"`: a yellow eyebrow pill, the title in
  `font-display`, `SectionHeading display`, ink-outlined cards with the offset shadow
  (`PAPER_CARD_CLASS`, `PAPER_PANEL_CLASS`), the yellow numeral tile, the yellow level pill, and a
  grid-paper level tile for a course with no cover; empty boxes use the ink dashed border.
  - `/my` gains "AI feedback on your recordings" ("ИИ-разбор ваших записей" in RU, the saved choice)
    between Teachers/Reminders and Feedback: one row per finished, shown analysis, newest first, at
    most 12, each a link to its lesson with a "Recording" / "Final recording" pill and the local time.
    Absent when there is none, when the mode is `off` and when the read fails.
  - `/runs` shows the After take's AI feedback (the lesson page's view, read once, not polled) beside
    the final comment from `lg` and above it on a phone; "still being prepared", failed, withdrawn,
    paused and limit states reuse the lesson page's copy; nothing is drawn with the mode `off`, for a
    signed-out visitor or for a purged take. With no analysis the comment keeps the reading width.
  Measured at 360px: `scrollWidth/innerWidth` 360/360 on `/my` with the list (EN, RU) and without,
  and on `/runs` signed in, signed out and with the mode `off`; 1280/1280 in Edge, light and dark.
  `npm run budget`: `/my` 174.4 / 174.4 KB, `/runs` signed in 176.3 / 171.0, signed out 176.3 /
  180.7 (limit 184). Not measured: a phone, an in-app browser, the non-`done` analysis states in a
  browser. `/my/messages`, `/my/settings`, `/invite` and `/join` keep the gradient band. Existing
  tokens and classes only; no new colours. Do not put the gradient band back on these two pages, and
  do not import `AnalysisResult` statically into `/runs`: it ships its chunk to a visitor who sees no
  analysis (measured 245.3 KB signed out).
- The rest of the learner pages in the Alina Cher look (2026-10-22, SHELL-033,
  docs/decisions/0192), SUPERSEDING the gradient bands of 0151, 0181, 0107 and 0148 on
  `/my/messages`, `/my/messages/[teacherId]`, `/my/settings`, `/invite/[token]` and
  `/join/[token]` (their content, states and copy stand). Every page is grid paper
  (`.grid-paper`) with `BandTopBar` and `AccountMenu` in `tone="paper"`, a yellow eyebrow
  pill, the title in `font-display`, `SectionHeading display`, ink-outlined cards with the
  offset shadow (`PAPER_CARD_CLASS` for the message rows, `PAPER_PANEL_CLASS` for the rest),
  the yellow tile on the message rows, and the dashed ink box for an empty or closed thread.
  Invite and join: the state card is one paper panel, "Join" and "Sign in or create an
  account" are the violet offset button (`OFFSET_CTA_CLASS`), the secondary link is
  `OUTLINE_CTA_CLASS`, and the run and tier pills are ink-outlined. Settings: the appearance,
  export and sign-in cards take the panel frame and the "Data and privacy" rule is ink; the
  delete danger zone keeps its destructive tokens. The thread, composer and attachment card
  are shared with Studio and unchanged. Removed: `GradientBackdrop` (`HeroDecor.tsx`),
  `GRADIENT_BAND_CLASS`, `GLASS_PILL_CLASS`, `WHITE_CTA_CLASS`. Existing tokens and classes
  only; no new colours. Measured at 360px (`scrollWidth/innerWidth`, local stack): 360/360 on
  `/join` (signed out, signed in, already linked, invalid token, RU), `/invite` (signed out,
  signed in, invalid token), `/my/messages` (closed conversation, RU, a new link), a thread
  with an exercise attachment and an unbroken word, a live thread with the composer, and
  `/my/settings` (EN, RU, an in-app-browser user agent, the delete dialog open at x 22 width
  316). `npm run budget` before and after: `/invite` and `/join` 175.9 / 175.9 KB,
  `/my/messages` 175.9 / 175.9, `/my/settings` 199.4 / 199.7 (limit 208). Not measured: the
  unlink confirm (one sign-in method in the fixture), the invite page's used, expired and
  revoked states, a phone. Do not put the gradient band back on these pages, and do not
  restyle the shared thread for them without checking Studio.
- Calendar, feed and Telegram reminder panels in the Alina Cher look (2026-10-22, SHELL-034,
  docs/decisions/0193), finishing 0191 and 0192 on `/my`. `CalendarView`, `CalendarFeedPanel` and
  `TelegramRemindersPanel` take a `paper` prop (default off); `/my` passes it to all three and the course
  page to the Telegram panel it shows an enrolled cohort learner. Paper: the panels take `PAPER_PANEL_CLASS`,
  the primary button is the violet offset button and the secondary the ink-outlined one, the address field has
  an ink outline; the month table is `border-2 border-ink shadow-offset` with `border-ink/30` inner lines,
  the nav links are ink-outlined, "today" is the marker yellow instead of the violet disc, chips gain a
  `border-ink/30` outline, an empty agenda is the dashed ink box. Chip fills, copy, the error line's
  destructive tokens and every state are unchanged. Studio's calendar and messages pages pass nothing and
  keep the plain frame (0 ink-framed nodes measured there). Existing classes and tokens; no new colours.
  Measured at 360px (`scrollWidth/innerWidth`, local stack, `prog002-learner`): 360/360 on `/my` with
  items, with an empty month, in RU and in dark; 360/360 for the feed panel (link shown, has-token,
  replace confirm, turned off, error line) and the Telegram panel (pending, on, turned off, error line),
  also on `/courses/coh005-fixture`; 1280/1280 on `/my` light and dark. `npm run budget`: `/my` 174.4 to
  174.8 KB (limit 180, 182), `/courses/coh005-fixture` 175.4 to 175.4 (limit 181). Not measured: Studio's
  calendar with items, a phone, an in-app browser. Do not restyle these components in place: Studio shares
  them, so the paper look stays behind the prop.
- Footer language under /my, zone sync, OAuth buttons after Back (2026-10-22, ad hoc,
  docs/decisions/0194). `/my/settings` and `/my/messages[/<teacher>]` now follow the saved EN/RU choice in
  `<html lang>` and the footer, like `/my` (they had fallen to Russian while their bodies were English).
  `TimeZoneSync` is a client component again (effect plus `router.refresh()`), REVISING the 2026-10-17 calendar
  entry's "do not add client JS to learn the zone" and 0159 Decision 7: an inline script rendered on a client
  navigation never runs and makes React warn. `AuthScreen` clears its in-flight state on a persisted `pageshow`,
  so the sign-in buttons are usable after Back from a provider. No visual change. `npm run budget`: `/my` 174.8
  to 175.0 KB, `/login` 286.8 to 286.9. Do not render a `<script>` from a component reachable by a link.
- Landing's "#catalogue" links are plain `<a>` (2026-10-23, ad hoc). The header's "Courses" and the
  hero's "All courses" were `next/link` `Link`s to `#catalogue`; once the URL already ended in
  `#catalogue`, a second click did nothing, because Next scrolls on a same-path navigation only when
  the hash changes (`onlyHashChange`, `next/dist/client/components/segment-cache/navigation.js`).
  A plain anchor gets the browser's own fragment scroll, which repeats on the same hash. No visual
  change; classes unchanged. Links to `/#catalogue` from other pages stay `Link` (the path changes).
  Do not swap these two back to `Link`.
- Band tone removed from `BandTopBar`, `AccountMenu`, `LanguageToggle` (2026-10-23, SHELL-035,
  docs/decisions/0196). The `tone` prop and the white-on-gradient branch are deleted; the paper look is
  the only one, so no page changes. Measured at 360px: `scrollWidth/innerWidth` 360/360 on `/`, a course
  page and `/invite`. `npm run budget` unchanged on the public routes. Not measured: signed-in routes
  (`/my`, the account menu open) — the budget fixtures could not sign in locally, before or after — and
  before/after screenshots. Do not add a tone prop back; a gradient band would be its own component.
- Reminders panel and bot wording mention homework (2026-10-23, TCH-013, docs/decisions/0199). The
  `/my` and course-page "Reminders in Telegram" card's off-state lead gains one sentence, EN/RU: "If a
  teacher assigns you homework, it messages you then and the day before it is due." The bot's linked
  and help replies name homework too. Copy only: no new element, class or token. 360px not measured
  (a wrapping paragraph in the existing card). Do not drop the sentence: the panel must say what the
  bot sends.
- Studio date fields use the app's calendar, not the browser picker (2026-10-23, ad hoc). The eight
  native `<input type="date">` / `datetime-local` fields in Studio (run start, call, event start and
  end, homework due date in Assign and Edit, seat "Through" in Add and Extend) opened the browser's
  own unstyled picker. They are now `DateField` (a button in the inputs' look with a `CalendarDays`
  icon, showing "20 Oct 2026" or "Pick a date", opening `ui/calendar` in a `ui/popover`, Monday first,
  the chosen day in `bg-brand`, "Clear" on an optional field) and `DateTimeField` (that button plus a
  typed 24-hour `HH:MM` box; "9:05" becomes "09:05" on blur, anything else shows "Enter the time as
  HH:MM, e.g. 19:00." in `text-destructive-text` and the value stays empty, so Create/Save stay
  disabled as before). Values keep the native inputs' strings (`lib/dateField.ts`), so no caller's
  state or validation changed; a started run's start is still locked (both halves disabled).
  `ui/calendar.tsx` was re-vendored for react-day-picker v9+: the old copy used the v8 API under
  `@ts-nocheck` while v10.0.1 is installed, and was imported nowhere. Studio only: no English route
  references the picker's chunks (client-reference manifests of the build). Existing tokens; no new
  colours. Measured at 360px with each popover open (local stack, Edge, Europe/Belgrade):
  `scrollWidth/innerWidth` 360/360 for New run, Add call, Add event (end), seat Add and Extend,
  and Assign homework, popover 238-242 px wide from x 37-41; 1280/1280 with the run popover open,
  light and dark. Round trip: 9 Nov 2026 09:05 saved as `2026-11-09T08:05:00+00:00`; seat Through
  15 Nov saved as `2026-11-15T22:59:59+00:00`. Not measured: Edit homework's dialog. Do not put
  native date inputs back in Studio.
- Reminders panel for a learner with a teacher (2026-10-23, TCH-014, docs/decisions/0200). `/my`
  shows the "Reminders in Telegram" card to a learner with an active teacher link, a teacher
  conversation or assigned homework as well as to an enrolee; anyone with none still sees nothing.
  A learner who is not enrolled reads a shorter off-state lead (EN/RU): teacher replies and homework,
  and the day before it is due, with no weeks or calls. Same card, classes and tokens; no new colours.
  Measured at 360px (`npm run viewport360`, local stack): `scrollWidth/innerWidth` 360/360 on `/my`
  for a linked student with no enrolment (panel present, EN and RU) and for a signed-in user with no
  tie (panel absent). Not measured: the pending and on states (unchanged component), a phone.
  Do not show the panel to a learner with no enrolment, link, conversation or homework.
- Voice task: the sent take stays while recording again; the lesson paper reaches the footer
  (2026-10-24, ad hoc). Owner report: on a lesson with a sent take, "Record again" left a wide
  white band between the lesson and the footer, and the page jumped. Two causes:
  - `VoiceRecorder` hid the sent block (playback, "Sent…" line, AI feedback panel) for the whole
    recording (`showSent` excluded `phase === "recording"`) and remounted it on Stop, so the page
    shrank, the browser clamped the scroll, and the AI panel came back through its loading box.
    The sent block now stays on screen while recording; Record/Stop and the takes list are
    unchanged.
  - The lesson wrapper had no `flex-1` inside the English layout's sticky-footer column, so on a
    page shorter than the viewport the leftover space was the body's white, not grid paper. Both
    `LessonPageClient` and `LinkedLessonPageClient` wrappers are now `grid-paper flex-1 pb-8`;
    `LinkedLessonPageClient` had no `grid-paper` at all (missed by SHELL-028, 0166), so a student
    with a teacher now gets the paper too.
  Measured (local stack, Edge, `prog007-learner` on `/courses/coh005-fixture/week-one`, AI
  analysis on, scrolled to the bottom, every frame tracked from Record again to 3 s after Stop).
  Before: at 1280x1000 the page fell from 1622 to 1000 px, scroll 622 to 0, a 152 px gap under
  the paper; at 360x800, 1833 to 831 px, scroll 1033 to 31. After: page height never below its
  start (1622 / 1833), scroll unchanged (622 / 1033), gap 0 in every state; the same for a linked
  student (1678 / 1889, scroll 678 / 1089, gap 0) and at 1280x2400 (page shorter than the
  viewport, gap 0, linked and not). `npm run viewport360`: 360/360. `npm run budget` identical
  before and after on every route. Existing classes and tokens; no new colours. Do not hide the
  sent block while recording, and do not drop `flex-1` from the lesson wrappers.
  Same day, owner report on `/my`: every English page whose root is `<main className="grid-paper">`
  had the same white band on a page shorter than the viewport. Those six roots (the course page,
  the lesson page's paid/sign-in state, `/my`, `/my/messages`, `/my/messages/[teacherId]`,
  `/my/settings`) are now `grid-paper flex-1`, like the landing, `/invite`, `/join` and `/runs`
  already were. Measured (local stack, Edge, gap from `<main>`'s bottom to the footer's top, a
  viewport taller than the page): before, 934 / 1752 / 1358 / 1866 / 1398 / 608 px at 1280 and
  704 / 1730 / 1520 / 1878 / 1120 / 500 at 360, in that order; after, 0 on all twelve.
  `npm run viewport360`: 360/360 on all six. `npm run budget` identical. A new English page on
  grid paper takes `flex-1` on its root.
- Course import switch on author seats (2026-10-24, AUTH-021, docs/decisions/0203 Decision 1,
  migration 102 applied to the local stack only, not to the hosted project). Studio only; no
  learner page changes. Each seat card on `/studio/authors` gains, between the notes and the
  button row, a "Course import" row: the `ui/switch` (as `ListedSwitch`) beside the label and
  one `text-xs text-muted-foreground` line ("Can't import a course from a file." / "Can import a
  course from a PDF, DOCX, Markdown or text file into a new draft." / "Allowed, but the seat has
  lapsed: it works again when the seat is extended."). It posts `{ action: "import", userId, on }`
  to `/api/studio/authors`, toasts the outcome and refreshes; the switch is disabled while the
  call is in flight. The flag is shown as stored, and the lapsed wording is a hint: whether the
  seat can import now is `can_import_course()`, not this card. Admin only, like the page. Existing
  classes and tokens; no new colours. Measured at 360px (local stack, an admin, a seat with a
  66-character unbroken name): `scrollWidth/innerWidth` 360/360 loaded, after switching on and
  after switching off, via `npm run viewport360` and a browser script. Not measured: the page with
  a toast showing. Do not decide in the client whether a seat may import.
- Studio: import a course from a file (2026-10-24, CNT-019, docs/decisions/0204). Studio only;
  composed from the New course dialog's field classes, the runs page's card frame and the
  existing tokens, no new colours:
  - `/studio/courses` gains an outlined "Import from file" link (`FileUp`, the Cancel button's
    border classes) beside "New course", only for a holder of the import grant. The header row now
    wraps (`flex-wrap`), because the two buttons beside the title pushed the page's scroller to 430px
    at 360px.
  - An "Imports" nav entry (`FileUp`) right after Courses, grant holders only.
  - `/studio/imports`: a heading with a primary "Import from file" link, then one
    `rounded-2xl border bg-card` link row per import (title, slug · level · format · local time,
    and a pill: Done `bg-brand-subtle text-brand-text`, In progress muted, Failed
    `bg-warning-subtle text-warning`, the review queue's tokens). Empty: the dashed box.
  - `/studio/imports/new`: a `rounded-2xl border bg-card` form. File (the limits line sits above the
    native picker: "PDF, DOCX, Markdown or plain text, up to 32 MB. Images in a DOCX are left
    out."), Title, Slug (follows the title until typed in; `slug_taken` and `invalid_slug` show under
    the field, as in the New course dialog), Level, a muted `bg-muted` line saying the file is sent to
    Anthropic, the `destructive-subtle` error box (a cap reads "You have reached the limit of 3
    imports in 24 hours. You can import again from …"), and a `bg-brand` "Start import" that reads
    "Uploading…" then "Starting…". With the mode off, one dashed note replaces the form.
  - `/studio/imports/[id]`: a back link, the title (breaks anywhere) over slug · level, then a card
    with the four steps (a `bg-brand` check disc when done, a spinning `Loader2` in
    `bg-brand-subtle` when active, a muted dot when waiting; the spinner is `motion-safe`) and, while
    running, a muted line about leaving the page. A failure is the `destructive-subtle` box with the
    sentence from `failureMessage`, the code in muted text and "Start a new import". Done: a primary
    "Open course", then "Review before you publish": course-level flags (a `text-warning`
    `AlertTriangle`), how marks became scores, plan notes, then one card per lesson with its exercise
    count and minutes, flags, a "Rewritten for the screen" list (a `bg-warning-subtle` "Converted"
    pill and the original instruction) and the model's notes. Warnings use the `warning` tokens,
    never `destructive`: a flag is for the author's attention, not a failure.
  Measured at 360px (local stack, an admin, rows seeded in each state, strings with a 65-character
  unbroken word; `scrollWidth/innerWidth`, with the page's own scroller `main` checked too, which the
  document width does not show): 360/360 and main 360/360 on `/studio/courses` with the link, the
  sidebar open with the Imports entry, the list, a running import (lesson 2 of 3), a planning import,
  a failed import, a done import with the report, a done import with no stored report, the form
  empty, with an unsupported file, filled and with `slug_taken`, and a real import started through
  the routes just after upload and after it failed (no valid key, so `llm_http_401`, nothing spent);
  1280/1280 on all of those except the started ones. Also checked: an editor without the grant sees
  no link and no nav entry, and `/studio/imports`, `/studio/imports/new` and another author's import
  are 404 for them (the course list loading is the positive control). Not measured: a frozen seat's
  banner on these pages, the daily-cap line in a browser, a phone.
  Do not show the entry on a failed `can_import_course()` read, and do not colour a report flag
  destructive.
- Studio onboarding: "Get started" card, Guide, welcome message (2026-10-24, TCH-015,
  docs/decisions/0206). Studio only; composed from the inbox's row frame, the sidebar's brand
  tokens and the student-link panel's Copy field; no new colours.
  - `/studio` gains a `rounded-2xl border bg-card` card above the inbox for an author-seat holder
    (not an admin, not a grantee with no seat, not while the seat is lapsed). "Get started" lists
    four core steps (Create a course, Add a lesson, Publish the course, Invite students) and, under
    "Optional", Add a cover and a summary, Preview a lesson as a learner, Choose who can open each
    lesson, Assign homework. A step is a `bg-brand` check disc when ticked, a bordered circle when
    not; each row has an action link and "How?" to its article. Preview and access are links only
    and never tick. Once the core steps are ticked it collapses to "You're set up" with the
    optional steps left, and it is gone when the tickable optional ones are done or the inbox has
    items. Nothing is stored. Ticks and the focus course: `lib/studioGuide/checklist.ts`.
  - A "Guide" entry (`BookOpen`) is last in the Studio nav. `/studio/guide` lists the articles as
    link rows; `/studio/guide/[slug]` shows purpose, numbered steps (button labels in bold), "Good
    to know" and a "Go there" button. Server Components, zero client JS. The import article is a
    404 without `can_import_course()`. Articles are data in `lib/studioGuide/articles.ts`; a Studio
    flow change updates its article in the same commit (CLAUDE.md).
  - `/studio/authors`: after "Add seat" a "Message for the teacher" card shows the welcome text in
    a read-only textarea with Copy and Close.
  Measured at 360px (`scrollWidth/innerWidth`, document and the page's own `main`, local stack,
  seeded seat holders): 360/360 for a fresh seat, part-way (course + lesson), core done ("You're
  set up"), all done (card absent), lapsed seat (absent), seatless admin (absent), a grantee with
  no seat (absent); 360/360 on `/studio/guide` and five articles; 360/360 on `/studio/authors`
  with the welcome card showing. Not measured: dark mode, a phone. Copy is pending owner review.
  Do not store a dismissal, and do not tick "Preview" or "access levels": nothing records them.
- Studio: Costs (2026-10-24, OPS-032, docs/decisions/0207, migration 105 applied to the local
  stack only, not to the hosted project). Admin only; a plain user gets Studio's 404 on the page and
  a 403 from `/api/studio/costs`. A "Costs" nav entry for admins and a month selector (previous/next
  icon buttons), then: "Paid this month" (bills plus credit top-ups entered by hand; the app's usage
  at list price sits beside it and is never added to it), "Credit left (estimate)", usage by day
  (UTC), "Bills" (expenses) and "Resources" (limits, measured by the app or by a hand-entered
  reading). Add and edit dialogs and a delete AlertDialog reuse the runs page's frame and the
  existing tokens; no new colours. Measured at 360px (local stack, Edge, an admin):
  `scrollWidth/innerWidth` 360/360 on the page and on Studio's scroll area, with usage only, with
  expenses and limits, with each dialog open, with the error showing and with the delete confirm
  open. Not measured: dark mode, a phone. The dev overlay's "1 Issue" is the CSP report-only notice
  ("'upgrade-insecure-requests' is ignored…"), which `/studio/authors` shows too: not this page. Do not add usage to
  "Paid this month": a top-up already paid for it.
- Studio: Sponsor report card (2026-10-24, OPS-033, docs/decisions/0207 Decision 11). Admin only,
  last on `/studio/costs`: a `rounded-2xl border bg-card` card with a short line on what the PDF
  holds, two month Selects (From, To; the last 24 months, `min-h-11`, two columns), a muted
  `text-destructive-text` line when From is after To, and a primary "Download PDF" link
  (`FileDown`, `PRIMARY_BUTTON`) to `/api/studio/costs/report`. A plain download link, disabled
  while the period is reversed. Existing classes and tokens; no new colours.
  Measured at 360px (local stack, an admin, `scrollWidth/innerWidth`): 360/360 and `main` 360/360.
  `npm run budget`, before and after (local stack): identical on every route (`/` 191.7 / 191.7 KB, course page
  175.4 / 175.4, `/my` 175.1 / 175.1, `/login` 286.9 / 286.9); `/runs/...f1a1` 180.8 KB reads OVER BUDGET (limit
  179) both before and after. 0 client-reference manifests and 0 `.next/static` chunks mention react-pdf.
  Not measured: dark mode, the Select open. Do not offer the report to a non-admin: the route
  answers 403 and the page is admin-only.
- Studio nav in sections (2026-10-26, ad hoc, docs/decisions/0208), SUPERSEDING the nav order in
  the SHELL-020, AUTH-012, VOICE-015, CNT-019, TCH-007, OPS-032 and TCH-015 entries (their pages
  stand). `StudioSidebar` is Inbox, then labelled groups in the old "Leave Studio" label classes:
  "Content" (Courses, Recordings), "Students" (Learners, Homework, Messages, Calendar), "Admin" for
  admins only (Authors, Catalogue, Costs, Colloquiz admin with a trailing `ExternalLink` glyph), then
  an unlabelled Guide / View site group at the end of the scrolling list; Sign out alone in the footer.
  The "Leave Studio" group is gone. Active links carry `aria-current="page"`.
  - Recordings is one entry for `/studio/reviews` and `/studio/voice`, and both pages open with
    `RecordingsTabs` ("Teacher review" | "AI feedback", `min-h-11` pills in `ProgressTabs`' classes).
    It links to the queue while the waiting count is above 0, else to the AI list, and carries the
    waiting badge, which left Inbox. The queue's `h1` and title, the course editor's link, the run
    card's icon label and the learner page's link now say "Teacher review" / "Write feedback".
  - Imports has no nav entry: Courses gains an outlined "Imports" link (`History`) beside "Import
    from file", grant holders only, and Courses is active on `/studio/imports/**`.
  - The catalogue list moved from `/studio/authors` to its own admin page, `/studio/catalogue`
    (`h1` "Catalogue", the lead, `CourseListingPanel` without its own heading). Authors is seats only.
  Measured (hosted, two throwaway users, deleted): 360px `scrollWidth/innerWidth` and `main` 360/360
  on `/studio`, `/studio/courses`, `/studio/reviews`, `/studio/voice`, `/studio/catalogue`,
  `/studio/authors`; the sheet open 288px wide, document 360/360. Not reached: Recordings pointing at
  the queue (waiting count 0), dark mode. Existing classes and tokens; no new colours. Do not append
  a grant-only or admin-only entry to the shared groups, and do not put Guide and View site back in
  the footer: three footer rows pushed Admin below the fold on an 800px phone.
- Course complete (2026-11-02, PROG-008, docs/decisions/0209). When the lesson on screen finishes
  the course (every listed lesson open and complete, 0143), the lesson's completion card becomes a
  "Course complete" card in the same marker-yellow frame: a `Trophy` pill, the course title in
  `font-display`, two ink-outlined tiles ("Lessons completed N of N", "Average score X%" over
  completed lessons; never one blended number), a quiet "This lesson: X% (e of p)" line, the violet
  offset "Next course: <title>" (the next listed course; absent when there is none), then "Share" and
  "Back to course" as `OUTLINE_CTA_CLASS` buttons. The answered card's "Next lesson" is now the first
  open lesson that is not complete (a learner who skipped lesson 2 is sent to it); the unfinished
  lesson's dashed card keeps the next lesson in course order. The course-aware card is a lazy chunk;
  while it loads the completed card shows without a CTA. The course page hero gains, for a signed-in
  learner who has finished, a "Course complete" pill beside the level and a row under the CTA with
  "Next course" (wrapping, never truncated: a nowrap label pushed the RU hero to 372px at 360) and
  "Share"; an anonymous visitor's hero is unchanged (0179, no layout shift). Share uses the phone's
  share sheet, else copies the link ("Link copied"). New English route `/completed/[courseSlug]`, the
  share target: the invite page's paper frame, a yellow "Course complete" pill, the course title and
  lead, one panel with a line and "Open the course"; the saved EN/RU choice, no toggle; its og:image is
  the course card with a "Course complete" pill and no score. Existing classes and tokens; no new
  colours. Measured at 360px: `scrollWidth/innerWidth` 360/360 for the card (anonymous fresh and
  complete, signed in complete), the hero (EN, RU, signed out) and `/completed` (EN, RU); 1280/1280 for
  the card. `npm run budget`: free lesson 256.7 / 257.0 KB of 260, course page 175.4 / 176.0 of 182,
  `/completed` 176.0 of 183. Not measured: a phone, an in-app browser, dark mode. Do not put a score on
  the share card or its URL, and do not import `CourseAwareCompletion` statically into the player.
- Half-done lesson resumes (2026-11-02, PLAY-019, docs/decisions/0210). The lesson's progress strip
  and completion card count exercises answered on an earlier visit (same lesson version; the server's
  `lesson_attempts` when signed in, the local attempt store for everyone), so a lesson left at 3 of 6
  reopens at "3/6" and "3 exercises left", like the course page. Such an exercise gets a muted
  `text-xs text-muted-foreground` "Answered before" beside its "Exercise N of M" pill, on the pill's
  line (the pill and the mark are now a `flex items-center gap-2` row with the pill's old `mb-3`),
  until it is answered again in this visit; its inputs stay empty (0088 option B still declined). The
  completed card's score is the best per exercise across both, never below the learner's best; when
  that best is the higher figure the "earned of possible" line is left out. Existing tokens; no new
  colours. Measured at 360px (local stack, `applied-practice` with 3 of 6 answered):
  `scrollWidth/innerWidth` 360/360 anonymous and signed in, 1280/1280 both. `npm run budget`: free
  lesson 257.0 / 259.3 KB of 260. Not measured: a phone, dark mode. Do not restore answers into the
  inputs without redoing 0088, and do not count another version's attempts here (0210 Decision 3).
- "Up next" on /my (2026-11-02, PROG-009, docs/decisions/0211). `/my` opens with an "Up next"
  section ("Что дальше" in RU, the saved choice, no toggle) above everything else: at most three
  `PAPER_CARD_CLASS` link rows in the Homework row's shape (the yellow icon tile, a bold line over a
  muted line, a trailing arrow). One row per kind, in this order: an unread teacher reply ("New reply
  from <teacher>" / "New replies from your teachers", "N new", to the thread or the list), the undone
  openable homework with the soonest due date (lesson title; "<course> · Homework from <teacher> ·
  Due 3 Nov", or "Was due" in the same muted text), "Continue: <lesson>" for a course not yet
  complete, and a call in the next seven days ("Call · <local time>", an `ExternalLink` row opening
  the meeting link in a new tab). Ranking is `lib/upNext.ts`. Nothing to do: no section. When the card
  shows the call, the "Next call" section below is left out; otherwise it shows as before. No new
  read, classes or tokens. Measured at 360px (local stack, `scrollWidth/innerWidth`): 360/360 with no
  items, with each kind alone, with all four kinds (EN and RU; the call drops, Next call returns), and
  with homework, Continue and a call (EN and RU). `npm run budget` `/my`: 175.1 / 175.1 KB (limits 180,
  182). Not measured: a phone, dark mode, 1280px. Do not add a row per thread or per homework: one per
  kind is the rule (0211 Decision 1).
- Studio inbox: Homework section (2026-11-02, TCH-017, docs/decisions/0212). `/studio` gains a "Homework"
  section between "Unanswered questions" and "Unpublished drafts", in the inbox's link rows (the clipboard icon
  tile): assignments due in the next 7 days or past due with someone not done (title "Course · lesson" or "Course ·
  whole course", "Due 5 Nov" / "Was due 28 Oct" in muted text, a warning-token "k of n not done" pill), then
  assignments everyone finished in the last 7 days ("Everyone is done · last activity N ago", no pill). Each row
  links to `/studio/homework#hw-<id>`. The empty and failed states are the inbox's dashed box, and the page's
  "Nothing needs your attention" and GetStarted's `inboxHasItems` count the section. Existing classes and tokens; no
  new colours. A past due date is never destructive (0152). Measured at 360px (local stack, seeded teacher, a
  course title with a 56-character unbroken word): `scrollWidth/innerWidth` 360/360 and `main` 360/360 with a
  past-due row, an upcoming row and a finished row, and 360/360 and 360/360 with none. Not measured: a lapsed seat's
  banner with the section, dark mode, a phone. Do not hide the section from a lapsed seat, and do not list
  an undated unfinished assignment.
- Homework results by exercise (2026-11-02, TCH-018, docs/decisions/0213, migration 106 applied to the
  local stack and, at the owner's request through the hosted-apply gate, to hosted). Studio only. Each homework card with recipients gains an
  outlined "Results by exercise" link (the Edit button's classes) beside Edit and Delete, to
  `/studio/homework/[id]/results`: a "← Homework" back link, the title, the due pill and a muted line, then a
  `rounded-2xl border bg-card` frame holding a real `<table>` in its own `overflow-x-auto` scroller, the student
  column sticky (the review queue's status table precedent). Header: lesson titles spanning their exercises
  (numbered titles for a whole-course assignment), then "1, 2, 3…" with the prompt as a tooltip. A cell is the
  best attempt as `earned/possible` in a `bg-muted` pill, a link; "—" for none. The chosen cell shows
  `bg-brand-subtle text-brand-text`, and its answer renders in a card under the grid with TCH-003's text.
  Existing classes and tokens; no new colours. Measured at 360px (`npm run viewport360`, local stack, a
  teacher with 3 students, 2 lessons, 3 exercises each, a 70-character unbroken student email):
  `scrollWidth/innerWidth` 360/360 on `/studio/homework`, the results grid and the results page with an
  answer open. Not measured: dark mode, a phone, a lapsed seat's banner. Do not show a student who is not
  a current recipient, and do not decide "best" in the client: `homework_results()` returns it.
- Studio: Duplicate a lesson or a course (2026-11-02, AUTH-022, docs/decisions/0214, migration 107
  applied to the local stack and, through the hosted-apply gate, to hosted). Studio only; no learner page changes.
  The lesson list gains a copy icon button (`Copy`, the row's existing icon-button classes) before
  Archive, on non-archived rows; the course editor gains an outlined "Duplicate" button beside "Stats"
  (the Stats link's classes). Both open the editor's AlertDialog ("Duplicate <title>?", what is copied
  and that no learner data is) with Cancel and "Duplicate" ("Duplicating…" while busy), and land on the
  copy with a toast. Inside `WriteArea`, so a frozen seat sees them disabled. Existing classes and
  tokens; no new colours. Measured at 360px (local stack, Edge, an admin, a course with two lessons with
  50-character unbroken titles): `scrollWidth/innerWidth` 360/360 on the editor, with the course confirm
  open (dialog x 20, width 320), with the lesson confirm open, on the landed copy and on the copied
  course; 1280/1280 on the same. The page's own `main` scrolls 389/360 on this fixture with or without
  this change (measured with the file stashed), from the long seeded titles; with a 64-character unbroken
  course title the h1 pushes it to 1028 (also pre-existing: the h1 has no break rule). Not measured: dark
  mode, a lapsed seat's disabled state in a browser, a phone. Do not offer Duplicate on an archived lesson.
- Course complete for an anonymous visitor (2026-11-02, PROG-010, docs/decisions/0215). On a course whose lessons
  are all open to a visitor, the hero's "Course complete" pill and the "Next course" / "Share" row are in the server
  HTML, `invisible` and `inert`, and become visible after hydration once the local stores say every lesson is
  complete (`isCourseComplete`), so the hero is the same height before and after. A visitor on such a course sees an
  empty row under the CTA until then; courses with a sign-in, paid or scheduled lesson reserve nothing. Existing
  classes and tokens; no new colours. Measured at 360px: `scrollWidth/innerWidth` 360/360 fresh and finished, EN and
  RU; hero height 834/834 (EN), 854/854 (RU); layout shift identical. `npm run budget` course page 176.9 / 177.3 KB of
  182. Not measured: a phone, dark mode. Do not make the pill or row render only after hydration.
- Audio block in lessons (2026-11-05, ad hoc, docs/decisions/0217, migration 108 applied to the
  local stack and, through the hosted-apply gate, to hosted). A theory block,
  `audio`, played by the browser's own `<audio controls preload="none">` at the block's full width,
  inside a `<figure>` with an optional caption in the image block's caption classes (`text-xs
  text-muted-foreground`, below the player). Reading width, like image and video. No client JS, no
  speed control of ours. The sign-in teaser leaves audio out (055's `lesson_teaser`). Studio's
  lesson editor gains "Audio" in the Add block menu's Theory group, after Video. Its form is the
  image form's shape: an outlined "Upload audio" button with "MP3 or M4A, up to 5 MB" beside it,
  an "Audio URL" field, a native preview player once there is a URL, and "Caption (optional)". The
  row shows the caption, "(no caption)" or "(no audio)". Existing classes and tokens; no new
  colours. Measured (local stack): 360/360 on the lesson page anonymous (player 328 px), 1280/1280
  (672 px); the Studio preview 360/360 with two players; the editor `document 360/360` with the
  form open, a WAV refused and an MP3 uploaded. The editor's scroll area was `main 451/360`
  before any audio form opened: pre-existing (see the AUTH-020 entry). `npm run budget`: free
  lesson 259.3 / 259.4 KB of 260, every other route unchanged. Not measured: dark mode, a phone,
  Safari's controls. Do not make the player a client component without re-running the budget,
  and do not queue a replaced clip for deletion on save (0217 Decision 7).
- Lesson images at their own shape, with a size (2026-11-05, ad hoc, docs/decisions/0218),
  SUPERSEDING the fixed `aspect-video` box with `bg-muted`, border and rounding that every
  theory image sat in (`object-contain`, so wide images got grey bands above and below and
  tall ones at the sides). The image now shows as uploaded, `w-full h-auto`, with no box,
  background, border or rounding, centred, at most as wide as its Size: Small 256 px, Medium
  384, Large 512, Full width (the reading column, the default and the absent `size`). On a
  360px phone Medium to Full fill the column. The block stores the image's pixel size, so the
  browser reserves its height before it loads; a block saved before this has none and shows
  at its own shape once loaded. Studio's image form (`ImageBlockForm.tsx`) opens with a
  dashed `border-border` box, `focus:border-brand`, that shows the image at its size and takes
  a pasted image (click, then Ctrl+V; a paste with an image file anywhere in the form uploads
  it like the Upload button), then Upload image, a Size Select with a muted line, Image URL,
  Alt text and Caption. Existing classes and tokens; no new colours. Measured (local stack):
  the lesson 360/360 and 1280/1280, sizes 256 / 384 / 672 at 1280, height before load equal
  to after for every image with a size; the editor document 360/360 with the form open, filled
  and empty (Studio's `main` 464/360 from the header's History/Save buttons, pre-existing, see
  the AUTH-020 entry). `npm run budget`: free lesson 259.4 / 257.8 KB of 260 (a chunk merge,
  re-derived in 0218), applied-practice 287.1 / 285.5 of 290, every other route within
  0.1 KB. Not measured: a real OS clipboard paste, dark mode, a phone. Do not put the image
  back in a fixed-aspect box, and do not make the sizes percentages: they would shrink every
  image on a phone.
- Body font Montserrat on the English surface and in Studio (2026-11-05, ad hoc,
  docs/decisions/0219), SUPERSEDING the first entry's "Body font: Geist via next/font" for
  everything but Colloquiz, and the SHELL-007 entry's "Geist Sans only" on the English layout.
  The author asked for Century Gothic; it is a paid Monotype font that phones don't have, and the
  owner chose Montserrat for every language instead (0219 Context). Body text only: Unbounded
  headlines, Caveat accents and Studio's Geist Mono slugs are unchanged, and Colloquiz (`/app`,
  plain `/login`) stays on Geist. Montserrat reaches the English root layout, the Studio root
  layout, the global 404 and the English sign-in screen's wrapper (the one with `surface-alina`,
  0169) through `app/bodyFont.ts`, and `--font-sans` reads `--font-montserrat` before Geist, so no
  component class changed. Montserrat is wider than Geist, so paragraphs re-break and pages grow a
  little taller; no row gained an overflow. Measured: `scrollWidth/innerWidth` 360/360 on 56 route
  × state rows (English surface signed out EN/RU/dark and signed in EN/RU, sign-in pages, Studio
  as a teacher and an admin, `/app`), 1280/1280 on the same 56. The lesson editor's pre-existing
  inner overflow went 476 → 495/360. `npm run budget`: unchanged except `/login` 286.9 → 287.1 KB.
  Not measured: a gaps lesson, dialogs, a phone, Safari. Do not add a second next/font definition
  of Montserrat (it emits the files under other URLs), and do not preload Geist again: the merged
  CSS chunk puts its preload on every English route (0219 Decision 6).
- A table can be hidden until opened (2026-11-05, ad hoc, docs/decisions/0220). A table block
  with "Hidden until the learner opens it" switched on (`collapsed`) sits closed in a native
  `<details>`: a `min-h-11` row in `text-brand-text` (the voice feedback's summary classes, the
  brand focus ring) with the results page's rotating `▼` and "Show the text", "Hide the text"
  once open; the table and its caption appear under it, unchanged. Closed again on every load.
  The sign-in teaser and the Studio preview show it the same way. A table without the switch
  renders exactly as before. Studio's table form opens with the switch (the list form's
  "Ordered" pattern) and one muted line; the block row says "· hidden". Fixed English lesson
  chrome. Existing classes and tokens; no new colours, no lucide icon. Measured (local stack, a
  scratch course, deleted): 360/360 on the lesson and the sign-in teaser (`npm run viewport360
  --expect="Show the text"`), 360/360 and 1280/1280 closed and open in Edge, Enter and Space
  toggle it; the preview 360/360; the editor document 360/360 with the form open (its `main`
  470/360 from the header row, the same with this change stashed). `npm run budget`: free
  lesson 257.8 / 258.0 KB of 260, applied-practice 285.5 / 285.7 of 290, every other route
  identical. Not measured: dark mode, a phone, Safari. Do not store `collapsed: false`, and do
  not hide the table with client state: `<details>` needs no JS.
- Discord sign-in removed (2026-11-05, ANON-019, docs/decisions/0221). The owner disabled the
  provider in Supabase. The Discord button is gone from `/login` and `/signup` (both entries) and
  the lesson's registration offer, and the Discord row from both sign-in-method lists. Where Google
  shared a two-column row with Discord it now takes the full width under Telegram (0139's order
  stays); in the registration offer it is a full-width button. The consent note and the in-app
  browser notes name Telegram and Google only. Existing classes and tokens; no new colours. Do not
  re-add the button without re-enabling the provider in Supabase.
- Sign-in screens in the landing's paper look (2026-11-05, VIS-006, docs/decisions/0222), SUPERSEDING
  the violet gradient `EnglishAuthPanel` of 0135 and 0169 (the violet, the English copy and the
  `next`-based entry stand). An English entry (`/login` or `/signup` with a `next` outside `/app`) and
  `/reset-password` for everyone render in `PaperAuthFrame`: grid paper, the landing header's "Alina Cher"
  (link to `/`) and tagline at its place and size, one `PAPER_PANEL_CLASS` card (`max-w-md`). Headings are
  `font-display` with the last word on the marker; Telegram and Google are `OUTLINE_CTA_CLASS`; Sign In,
  Create Account, Send reset link, Update password and the full-width "Back to sign in" are
  `OFFSET_CTA_CLASS` (disabled: no lift, no press); links use the landing's "All courses" style
  (`PAPER_LINK_CLASS`); inputs have a 2px ink outline and a 3px offset focus shadow in `--brand-text`
  (6.65:1 light, 6.90:1 dark), and an autofilled input keeps the card fill. "Check your email" has a round
  yellow tilted sticker. Under the card, in log in and sign up, ANON-017's line in the accent face with the
  Brain icon. Plain `/login` and `/signup` are untouched (form-panel DOM byte-identical). No new tokens or
  hex literals. Measured at 360 and 1280, light and dark: `scrollWidth/innerWidth` equal, 28 of 28 cells.
  Not measured: autofill with a real saved login, a phone. Do not put `EnglishAuthPanel` back, do not fork
  `AuthScreen`'s behaviour for the paper look, and do not import `lib/alliengll/copy.ts` into a client
  component for the tagline (use `tagline.ts`).
- Course editor header breaks long words (2026-11-06, SHELL-038, AUTH-022's finding in #272). The
  `h1` takes `break-words` and the slug line `break-all`, and the text column gains `min-w-0`, so a
  title or slug with no break point wraps inside the column and the Publish / Unpublish button stays
  in the page. Classes only; existing tokens. Measured at 360px (local stack, an editor, a draft course
  with a 64-character unbroken title, `scrollWidth/innerWidth`, document and the page's own `main`):
  before `360/360` and `main 1341/360`; after `360/360` and `main 360/360`; with a 64-character unbroken
  lesson title as well, `360/360` and `main 360/360`, so AUTH-022's 389/360 was not reproduced on this
  fixture (its source, long lesson-row titles, is truncated by `truncate` on the row). Not measured:
  Stats and Duplicate wrapping at a narrower width, dark mode. Do not remove `min-w-0` from the column:
  without it the flex child keeps its content width.
- Voice task prompt takes line breaks (2026-11-09, ad hoc, docs/decisions/0224). On the lesson page,
  the Studio preview, the before/after screen and the ask-the-teacher attachment card, a voice task's
  prompt is drawn with `whitespace-pre-line`. A `\n` in a run is a line break, two make a blank line,
  and the space after a break is dropped, so a line starts flush. In Studio's lesson editor, each run of
  the voice prompt is a textarea (the input's classes, `resize-none field-sizing-content`) that grows
  with its text. Its mark buttons and its remove button are centred on the first line (`items-start`,
  `pt-1` / `mt-1.5`). A muted `text-xs` line under the field reads "Press Enter to start a new line."
  Every other inline field keeps its single-line input. Existing classes and tokens; no new colours.
  Measured on the local stack, with the fixture's Before task given the owner's two-situation prompt.
  - `npm run viewport360 --expect="Situation 2."`: `scrollWidth/innerWidth` 360/360 on the lesson and
    `/runs` (enrolled learner), and on `/studio/reviews`, the preview and the learner page (editor).
  - In Edge, "Situation 2." and "Record both…" start at x 0 on lines of their own: on the lesson,
    `/runs` and `/studio/reviews`, at 360 and at 1280.
  - The editor with the form open: document 360/360 and 1280/1280; both buttons centred at 17 of the
    textarea's 34px. Enter followed by typing appended "\nThird line" and the box grew (294 → 314px
    at 360). Studio's `main` was 466/360 at page load, before the form opened (pre-existing, see the
    AUTH-020 entry).
  - `npm run budget` before and after: identical on all 16 routes. `/runs/…f1a1` is 180.8 KB of 179
    both times, over before this change; no budget route has a voice task.

  Not measured: the attachment card in a browser, dark mode, a phone. Do not put the voice prompt back
  in single-line inputs, and do not read a voice prompt with `InlineContentSchema`: a multi-line
  prompt fails that parse and shows nothing.
- Writing task: editor and practice mode (2026-11-10, WRITE-001, docs/decisions/0225). A new task
  block, `type: "writing"`, beside the voice task.
  - Studio: "Writing task" in the Add block menu below "Voice task". Its form is the voice form's
    shape: the multiline prompt (`InlineField`, "Press Enter to start a new line.") and a
    `ui/switch` "Send answers to the teacher" with one muted line saying who receives them and that,
    until sending is built (WRITE-002), every learner practises. A new task starts with the switch off.
    The block row reads "Writing task" or "Writing task · sent" over the prompt.
  - Lesson page: a `PRACTICE_CARD_CLASS` card with a `bg-brand-subtle` "Writing task" pill (`PenLine`),
    the prompt in `whitespace-pre-line`, a textarea that grows with its text (`field-sizing: content`,
    `min-h-28`, `maxLength` 4000, the 2px `border-border` look with a `border-brand` focus), and under
    it "Practice: your answer stays on this device." beside an `N / 4000` counter. No "Exercise N of M",
    not in the strip, the score or completion; no Check button. Strings in `lib/alliengll/writingCopy.ts`
    (English lesson chrome). The card is a `next/dynamic` chunk; the draft is in localStorage per lesson
    path and block (key in 0225 Decision 3), read after mount.
  - Existing classes and tokens; no new colours.
  Measured (local stack, Edge, `scrollWidth/innerWidth`): 360/360 and 1280/1280 on the lesson with two
  empty cards, with a 4,000-character draft (counter "4000 / 4000"; typing 4,100 stops at 4,000) and after
  a reload, which restored the 4,000 characters; the second card stayed empty. The network log carried 0
  requests with the draft. Studio editor document 360/360 with the form open (its `main` 489/360, the same
  pre-existing overflow as the AUTH-020 entry); the preview 360/360 with `main` 360/360 and no
  localStorage key written. `npm run budget` free lesson 259.8 / 259.9 KB of 260, applied-practice
  287.5 / 287.6 of 290, every other route within 0.1 KB (`/runs/…f1a1` 180.8 of 179 both times, as before).
  Not measured: dark mode, a phone, Safari, a lesson with a writing task in the budget list.
  Do not number or count a writing task, and do not upload a practice draft.
- Writing task: sending an answer (2026-11-10, WRITE-002, docs/decisions/0225, migration 109 applied to the
  local stack only, not to the hosted project). The WRITE-001 card gains send states for a signed-in learner whose
  lesson page found a route (`writing_task_state`: cohort or linked). A visitor, an unrouted learner, an unticked task
  and a failed read keep the practice card unchanged.
  - Below the textarea, the muted line says where the answer goes ("…goes to the authors of this course" / "…goes to
    your teacher. You can edit it and send again until you get feedback."), replacing the practice note.
  - Under it, an `aria-live` status area: a `SUBMIT_BUTTON_CLASS` "Send" (disabled while empty), "Sending…", then
    "Sent. Waiting for feedback." in `text-sm font-medium` with no button. Editing a sent answer shows a muted "You have
    changes that are not sent yet." and "Send again"; editing back to the sent text returns to "Sent…". A failed send
    shows the card's `destructive-subtle` line (the voice recorder's) and "Try again"; the text and draft are kept.
  - Once feedback is published the textarea is replaced by the answer in a bordered `whitespace-pre-wrap break-words`
    box, the feedback in the voice task's `bg-brand-subtle` box (`FeedbackContentView`, headed "Feedback") and a muted
    "You got feedback, so this answer can't be changed."
  - A refusal that says the page's read is stale (`no_route`, `lesson_not_open`, `not_sent_to_teacher`, `locked`, …)
    drops the card to practice with a muted `bg-muted` line, "Sending isn't available for this task right now. Your
    answer stays on this device.", and keeps the text.
  - The browser draft is cleared by a successful send. Existing classes and tokens; no new colours.
  Measured at 360px (local stack, Edge, a student linked to a teacher who edits the course, a 150-character unbroken
  word typed; `scrollWidth/innerWidth`): 360/360 in send/empty, send with long text, sending, sent, unsent changes +
  Send again, error + Try again, refused (practice fallback), sent earlier (reload) and locked with feedback. The
  locked state first measured 950/360 (an unbroken word in the feedback box); `break-words` on the box fixed it.
  Not measured: a cohort enrolee in a browser (same component; the route is covered by `supabase/verify/109`), dark
  mode, a phone. `npm run budget`, before and after (local stack): true-or-false 259.9 / 259.9 KB of 260,
  applied-practice 287.6 / 287.7 of 290, `/` 191.9 / 191.9 of 202; no budget route has a writing task, and
  `/runs/…f1a1` reads 180.8 KB of 179 both times. Do not offer Send without a route from `writing_task_state`, and do
  not keep the textarea editable after feedback is published: the database refuses the resend.
- Studio Reviews: Written answers tab (2026-11-10, WRITE-003, docs/decisions/0225 Decision 4), SUPERSEDING
  0208 Decision 2's "Recordings" nav entry and its two-tab strip (the pages stand). The entry is now
  "Reviews", active on `/studio/reviews`, `/studio/writing` and `/studio/voice`, and every one of those
  pages opens with `ReviewsTabs` ("Recordings" | "Written answers" | "AI feedback", the old strip's pill
  classes; the first tab was "Teacher review", and the queue's `h1` and title now say "Recordings"). The
  entry opens recordings while one waits, else written answers while one waits, else AI feedback; its badge
  sums both waiting counts (`reviewsNav`, `lib/writing/review.ts`).
  - `/studio/writing`: the recordings queue's filter row (Course, Status; two columns at 360px, URL-driven),
    then one `rounded-2xl border bg-card` card per answer in the recording card's frame: the learner, a status
    pill (the queue's Waiting / Draft / Answered tokens), a muted Cohort / Linked student pill, course · run ·
    lesson, sent (and edited) times, the task, the answer as `whitespace-pre-wrap break-words` text, a
    `bg-warning-subtle text-warning` "Edited after your draft" note where the learner changed the answer
    after a saved draft, and the `FeedbackEditor`. A failed read is a dashed box, not an error page.
  - The inbox's "Waiting for feedback" gains one row per course ("N written answers", the `PenLine` tile,
    linking to the tab filtered to that course and Waiting); a failed read adds a muted line under the list.
  Existing classes and tokens; no new colours. Measured at 360px (local stack, an admin, 4 seeded answers:
  waiting with a 150-character unbroken word, waiting multi-line, draft edited later, answered):
  `scrollWidth/innerWidth` 360/360 and `main` 360/360 on `/studio/writing` (to review, all, answered, no
  match), `/studio/reviews` and `/studio` with the writing rows; the sidebar open (288px) with the badge
  and "Reviews" active, document 360/360; 1280/1280 and `main` 1024/1024 on the same. Publishing from the tab
  moved the card out of the queue and the badge 4 to 3. Not measured: dark mode, a phone, a lapsed seat's
  banner on the tab, the badge with a failed read. Do not count a null read as zero in the badge when the
  other read succeeded, and do not show the answer as HTML.
- Written-answer feedback on /my (2026-11-10, WRITE-005, docs/decisions/0225 Decision 10). `/my`'s Feedback section lists a teacher's published feedback on a written answer in the voice feedback card's frame, newest first among the voice and final items: the title "Feedback on your written answer" ("Отзыв на письменный ответ" in RU, the saved choice), course · lesson · local date, the text in the `bg-brand-subtle` feedback box and "Open lesson". Existing classes and tokens; no new colours. Measured at 360px (local stack, one seeded published feedback with a bold run; no long unbroken word tried): `scrollWidth/innerWidth` 360/360 in EN and RU. `npm run budget` `/my`: 175.2 / 175.2 KB (limits 180, 182). Not measured: dark mode, a phone. Do not show a draft: only published feedback is read.
- Add editor: pick an author (2026-11-14, ad hoc, docs/decisions/0227). The course editor's "Add
  editor" dialog (admin only) gains a `ui/select` "Author" above the email field: one item per
  author-seat holder not already editing the course ("Public name · contact", the contact muted),
  then "Someone else (type email)", the default. Picking an author hides the email field and
  grants by that seat's email through the same route; "Someone else" shows the field as before. A
  seat with no email contact is listed disabled with "(no email)". No seat holder left, or a failed
  read: the select is absent. The description reads "Pick an author, or type the email of someone
  with an account." Existing classes and tokens; no new colours. Measured (local stack, Edge, an
  admin, two seats, one with a 56-character email): `scrollWidth/innerWidth` 360/360 with the
  dialog open, the list open and the unknown-email error showing; 1280/1280 with the list open.
  Picking a seat added it to Editors and dropped it from the list; a typed unknown email still
  shows "No account found with that email." Not measured: dark mode, a disabled "(no email)"
  item in a browser. Do not grant by user id from the client without a by-id RPC.
- Interim feedback: "In this course" and a third pill (2026-11-20, VOICE-017, docs/decisions/0229).
  An interim analysis (the end of a free first lesson) draws like a final (summary, then and now, goal
  check, the other cards, next step) plus an "In this course" section after "Next step": up to two
  `bg-muted` cards, each a bold line "Lesson N · <current title>" in `text-brand-text` linking to that
  lesson, then the model's note in muted text. The title and path are read when the page loads
  (`lessonTargets`, from the lessons the caller's own session can read); a lesson that is gone,
  unpublished or archived shows "Lesson N" in plain text with no link. No offer, price or button
  (VOICE-018). With no links the section is absent. `/my`'s AI feedback list gains a third pill,
  "End-of-lesson recording" / "Запись в конце урока", worded like its neighbours "Recording" and "Final
  recording" (not "AI feedback · …": the row already sits under the AI feedback heading). Studio's AI
  feedback list marks an interim take with a muted "End of lesson" pill beside Cohort / Self-paced, and
  its detail page shows the same section and baseline as a final. Existing classes and tokens; no new
  colours. Measured at 360px (local stack, seeded learner, `next dev`, `scrollWidth/innerWidth`): 360/360
  on the lesson with three interim analyses on one page (two links; none; one link and one gone lesson),
  1280/1280 at 1280px, 360/360 on `/my` with the pill. In Edge: two "In this course" sections, the first
  with two links, the second with one link and "Lesson 4" unlinked, the empty analysis with none. Not
  measured: Studio's list and detail page in a browser, dark mode, a phone. Do not decide in the client
  where a link opens: `lessonTargets` comes from the status route.
- Multiple choice: the "correct" radio is visible (2026-11-20, ad hoc, author feedback). The
  single-choice option rows in Studio's exercise form (`SelectionForm.tsx`) used the vendored
  `RadioGroupItem` as is. Its `border-input` is `transparent` in light mode (`app/globals.css`
  `--input`), so only a faint shadow showed. The form now passes `size-5 border-2
  border-muted-foreground bg-card`, a `border-brand` ring and a brand dot when checked. The label
  reads "Options (mark the correct answer)" ("answers" with multiple correct on). `ui/radio-group.tsx`
  itself is unchanged, so other radios are untouched. Existing tokens; no new colours. Measured
  (local stack, Edge, an editor adding a Multiple choice exercise): unchecked border `rgb(105, 104,
  121)` at 2px on white, checked border and dot `rgb(79, 70, 229)`; document 360/360 and 1280/1280,
  light, and 360/360 dark. Studio's `main` is 474/360 light and 491/360 dark, the lesson editor's
  pre-existing header overflow (see the AUTH-020 entry). Do not move these classes into
  `ui/radio-group.tsx`: it is vendored.
- Explanations are optional (2026-11-20, ad hoc, docs/decisions/0230). Studio's per-part field
  is labelled "Explanation (optional)". The fallback's note adds that leaving both empty shows the
  learner the right answer only. Saving an exercise with no explanation no longer shows "explanationRef(s)
  resolve to no explanation…". In the player, a wrong part with no explanation has no "Why?" and
  keeps its right-answer marking ("Correct: …", or the correct option ticked). Copy only; no new
  classes. Measured (local stack, Edge, 360px): a multiple-choice exercise saved with no
  explanation showed the toast "Saved." and 0 explanation errors. Answered wrongly in the preview,
  it showed 0 "Why?" buttons, the correct option ticked, 0 page errors and 360/360. In the same
  preview, the lesson's other exercise, which has an explanation, showed 1 "Why?" after a wrong
  answer. Do not bring back the coverage error: a stale `explanations` key is still rejected.
- Offer beside the interim feedback, sign-in invitation on the start task (2026-11-20, VOICE-018,
  docs/decisions/0231). Inside the voice-task card, existing classes and tokens, no new colours:
  - Under the "In this course" list, only when the server found a linked lesson the learner cannot
    open and the course has a join link: a `bg-brand-subtle text-brand-text` box with one line
    ("The lessons above are part of the full course." / "Эти уроки входят в полный курс.") and a
    `SUBMIT_BUTTON_CLASS` link, "How to get access" / "Как получить доступ", to the course's
    how-to-join URL in a new tab. No price: no course column holds one.
  - For an anonymous visitor on a `before` task (analysis on): a `bg-brand-subtle` note under the
    recorder ("Sign in to send this recording and get AI feedback on it." plus a muted line that
    recordings stay on the device) and, once a take exists, a `SUBMIT_BUTTON_CLASS` "Sign in to
    send" link in the take row in place of Send, to `/login?next=<lesson>#voice-<block id>`. RU with
    the saved choice. The voice card gained `id="voice-<block id>"` and `scroll-mt-20`.
  Measured at 360px (`scrollWidth/innerWidth`, local stack, `next dev` with the analysis on, Edge,
  seeded learner): 360/360 for the signed-in lesson with two interim analyses showing the offer
  (EN and RU; card x 46, width 268) and for the anonymous lesson with a recorded take and the link
  (EN and RU); `npm run viewport360` 360/360 on the anonymous lesson with the note. Control: with
  an entitlement grant the same page drew 2 course-link sections and 0 offers. Not measured: dark
  mode, a phone, `npm run budget` (the code is in the recorder's lazy chunk, which no budget route
  loads). Do not decide the offer in the client, and do not show it without course links.
- Rich-text fields and line breaks everywhere (2026-11-21, AUTH-025, docs/decisions/0233), SUPERSEDING
  the run-by-run inline editor (0033 Decision 3) and the 2026-11-09 entry's voice-prompt textarea runs
  and hint (0224 Decision 4); the drawing half of that entry stands.
  - Studio: every inline field (theory text, list items, table cells, captions, the voice and writing
    prompts) is one Tiptap field in the old input's look (`rounded-lg border border-border bg-background
    text-sm`, `focus:border-brand`), with the Em / EN / A / B buttons beside it as before, now applying to
    the selection or to what is typed next and lit (`bg-brand text-white`, `aria-pressed`) while the
    cursor is in that mark. In the field, English text has a dotted underline and A / B the player's own
    highlight classes. Enter starts a new line everywhere except a heading's text. "+ Add run", "Remove
    run" and the voice and writing forms' "Press Enter to start a new line." are gone. Practice prompts,
    options, statements, ordering elements and matching text are textareas that grow with their text
    (`GrowingTextarea`, the input's classes plus `resize-none field-sizing-content`).
  - Player: a line feed is drawn as a line break (`LineBreaks`, `<br>`) in every theory block, caption,
    table cell, practice prompt, option, statement, ordering row, matching text, slots sentence and
    explanation. Text with no line feed renders as before.
  - Existing classes and tokens; no new colours.
  Measured (local stack, `next build` + `next start`, Edge, a scratch admin and a scratch version of
  `play-006-smoke/writing-lesson`, both removed after): the lesson editor `document 360/360` and
  `1280/1280` at load and with each form open in turn (Prose, Multiple choice, True/False statements, Put
  in order, Match pairs, Fill the gaps, Voice task, Writing task). Studio's `main` is 380/360 at load,
  before any form opens: the lesson editor's pre-existing header overflow (see the AUTH-020 entry). In a
  browser at 1280: two lines typed with Em on one word, saved as `[{"text":"Two lines with one
  "},{"text":"stressed","marks":["emphasis"]},{"text":" word.\nThis is the second line."}]`, reloaded as
  `<p>Two lines with one <em>stressed</em> word.<br>This is the second line.</p>` in the editor. The
  lesson page with that paragraph, a two-line prompt, a two-line option and a two-line voice prompt:
  `npm run viewport360 --expect="This is the second line."` 360/360; in Edge `document 360/360` and
  `1280/1280`, 0 page errors, a `<br>` in each of the four. Bundle: the editor code is in one chunk,
  referenced only by the Studio lesson editor's client-reference manifest (0 of 191 others). `npm run
  budget` before and after the editor, identical on all 9 routes it reached (`/login` 289.2 KB, `/` 192.9,
  `/` phone 185.9, true-or-false 261.1, applied-practice 289.2, the course page 177.4, `/invite`, `/join`
  and `/completed` 177.1); the line-break drawing itself adds 0.1 KB to true-or-false (261.0 before the
  card, already over its 260) and 0.3 KB to applied-practice (288.9). The signed-in routes FAIL to sign in
  locally before and after. Not measured: dark mode, a phone, Safari, a real OS paste into the field (paste
  is covered by a jsdom test). Do not register another Tiptap node or mark without widening the stored
  shape first (0233 "Revisit if"), and do not import `RichTextField` outside Studio.
- Rich-text field: shortcuts named in the tooltips (2026-11-21, AUTH-026, docs/decisions/0234).
  The Em / EN / A / B buttons' tooltips now name their shortcut for the platform ("Emphasis (Ctrl+I)",
  "English span (Ctrl+Alt+1)", "Highlight A (Ctrl+Alt+2)", "Highlight B (Ctrl+Alt+3)"; ⌘ and ⌥ on a Mac)
  and carry `aria-keyshortcuts`. Nothing else changes visually: the field is built in the first frame
  instead of one frame later, a paste keeps the stored shape, and an outside change is not undoable (all
  behaviour, no new state). Existing classes and tokens; no new colours. Not measured: no new state.
  Do not bind the marks to Ctrl+Shift+digit (Cmd+Shift+3 is a macOS screenshot).
- Voice task: up to 24 expressions to listen for (2026-11-22, ad hoc, docs/decisions/0186
  "Revised"), REVISING the AUTH-020 entry's "at most 12 lines" and `N / 12` counter: the counter
  reads `N / 24` and turns `text-destructive-text` over 24; the 60-character line limit is
  unchanged. Classes and layout unchanged. Not measured: the form or the learner's "Try to use"
  chips at 360px with 24 lines. Do not lower it below a course's published lists without
  checking them: a stored list over the cap fails to parse.
- Lesson editor block rows clip their preview (2026-11-23, ad hoc, owner report). A long prose
  preview in a block row ran under the row's delete icon on colloquiz.app: `truncate` sat on an
  inline `<span>`, where `overflow: hidden` and `text-overflow` do nothing. The row's toggle button
  is now `flex items-center`, the type label `shrink-0` and the preview `min-w-0 truncate`, so the
  preview ends in an ellipsis before the icon. Classes only; existing tokens. Measured (local
  stack, Edge, a scratch lesson version with the reported Russian prose and a 160-character
  unbroken word, removed after): before, the preview's right edge was at x 1630 at 360px and 1886
  at 1280px, past the delete icon's left edge (301, 1221); after, 293 and 1213 for both long
  blocks, 8px clear of the icon, ellipsis on, a short block unchanged. Document 360/360 and
  1280/1280 before and after. Studio's `main` is 491/360 before and after, so the rows are not the
  source of the lesson editor's overflow in the AUTH-020 entry. Not measured: dark mode, a phone.
  Do not put `truncate` back on an inline element.
- Notebook at `/my/notebook` (2026-11-25, PROG-014, docs/decisions/0235 + 0240). A signed-in English-surface
  page in `/my/messages`' frame (grid paper, "← My courses", the account chip, a "Your account" pill, the
  "Notebook" / "Блокнот" `h1`), EN/RU with the saved choice and no toggle. Compact, not grouped by course, top
  to bottom:
  - "Latest summary": a `PAPER_PANEL_CLASS` card with the kind pill, the copied summary, its goal or next step
    in a `bg-brand-subtle` box (or one muted line when it has neither), the lesson, and `/my`'s AI disclaimer;
  - the record: one panel of four numbers in one row at every width (display face over a small label);
  - course chips (`min-h-11`, ink outline, the chosen one marker yellow), then three tabs with counts (links,
    a `border-brand` underline on the chosen one), then one divided panel of rows. A said phrase has a
    microphone icon and "You said: …" with a muted "close" pill when not exact; an own note has a pencil; a
    fix is "You said" over "Better"; each row ends with its course · lesson;
  - "Recordings": one native `<details>` row; open, each take has its kind, sent time, "Kept until <date>" /
    "The audio will be deleted soon" / "Audio deleted, notes kept" / "Audio deleted", and "Listen in the
    lesson" where the lesson's content is readable.
  An empty list is the dashed ink box. An empty notebook is an invitation and one violet "Choose a course"
  button to `/#catalogue`. Filters are links, no client JS beyond `LocalDateTime`. Existing classes and tokens;
  no new colours. Measured at 360px (local stack): `scrollWidth/innerWidth` 360/360 in every state (0240
  "Measured"), RU and dark included; 1280/1280 light and dark. `npm run budget`: `/my/notebook` 166.5 KB of
  180, `/my` 175.2 before and after. Not measured: a phone, a screen reader. Copy is pending owner review.
  Do not put `SignedAudio` on this page (0120 Decision 3), and do not read To try's lists with the service role.
- Notebook: own notes and delete (2026-11-26, PROG-016, docs/decisions/0241). `/my/notebook` gains an
  "Add a phrase" / "Добавить фразу" native `<details>` in the panel frame (`PAPER_PANEL_CLASS`, a `Plus`
  icon, the Recordings fold's chevron) between the record and the list, shown in an empty notebook too.
  Open, it holds one muted line and the form: Phrase (an input) and Note (optional, a textarea that grows),
  both `.paper-input` (VIS-006's 2px ink outline and offset focus shadow), each with a `N / 200` or
  `N / 500` counter (`text-destructive-text` over the limit) and a muted hint naming the limit (the note's
  also names the 1,000-note cap), a `destructive-subtle` error line, and the violet offset "Save". A
  refused field gets `border-destructive-border` and `aria-invalid`. A saved note opens Phrases, All
  courses. Every phrase, fix and the summary card end with right-aligned `min-h-11` text buttons:
  "Edit" (`Pencil`, own notes only: copied text is never editable) and "Delete" (`Trash2`). Edit opens
  the same form in place in an `border-ink/30` box, with Cancel. Delete opens, in place, a
  `border-destructive-border bg-destructive-subtle` box (`role="alertdialog"`) naming what goes and
  saying it can't be undone, with a `bg-destructive` "Yes, delete" (focused) and an outlined Cancel.
  EN/RU with the saved choice. Existing classes and tokens; no new colours. Measured at 360px (local
  stack, Edge, the fixture learner, a 150-character unbroken word in the phrase): `scrollWidth/innerWidth`
  360/360, EN and RU, on load, with the form open, with each error, after an add, with the edit form open
  and with each confirmation open (said, fix, own, summary); 1280/1280. `npm run budget` `/my/notebook`
  166.5 / 169.3 KB of 180. Not measured: a phone, dark mode, the cap message. Do not add Edit to a copied
  row, and do not delete on the first tap.
- `/my` loses its AI feedback list and gains a notebook link (2026-11-26, PROG-015, docs/decisions/0242),
  SUPERSEDING the PROG-007 entry's "AI feedback on your recordings" section (0191) and the VOICE-017
  entry's third pill on it; the kind lives on the notebook's recording row (PROG-014). `/my` now opens,
  under its header and above Up next, with one `PAPER_CARD_CLASS` link row to `/my/notebook`: the yellow
  icon tile with `NotebookPen`, "Notebook" / "Блокнот" over a muted line, a trailing arrow; for every
  signed-in learner. The lesson's AI feedback, once done, ends with a rule and "The phrases you used and
  the fix are saved in your notebook. Open notebook →" (`text-brand-text`, `min-h-11`), in
  `VoiceAnalysisPanel` only (Studio and `/runs` draw `AnalysisResult` without it). The course-complete
  card gains, for a signed-in learner only, "The phrases you said in this course are saved in your
  notebook." with an underlined "Open notebook" link under Share and Back to course; an anonymous
  finisher's card is unchanged. Both lesson strings are English (lesson chrome). The resend note adds
  "…and removes what your notebook kept from it." Existing classes and tokens; no new colours. Measured
  at 360px (local stack): `/my` 360/360 EN and RU; the voice lesson with a finished analysis 360/360; the
  course-complete card 360/360 signed in (and 1280/1280) and anonymous; the resend note 360/360.
  `npm run budget`: free lesson 259.9 / 259.9 KB of 260, `/my` 175.2 / 175.2; the voice lesson
  (scratch script, no budget entry) 343.2 / 344.0 KB. Not measured: a phone, dark mode. Do not move
  the lesson link into `AnalysisResult`, and do not put the notebook link inside Up next.
- Notebook downloads (2026-11-26, PROG-019, docs/decisions/0243). `/my/notebook`'s top bar gains a
  `Download` icon link (44x44, the back link's hover and focus classes) before "← My courses", named
  "Download notebook (.txt)" / "Скачать блокнот (.txt)"; it goes in `BandTopBar`'s new `action` slot,
  which crowds like the toggle. It downloads the notebook as a UTF-8 text file built on the server
  (0236 section 8). Each recording row whose audio is kept gains, beside "Listen in the lesson", a
  "Download" link (`PAPER_LINK_INLINE_CLASS`, `Download` icon, `min-h-11`) and the format as muted
  text ("WEBM file" / "файл WEBM"); a purged row has none. Both are plain links: no client JS.
  Existing classes and tokens; no new colours. Measured at 360px: `scrollWidth/innerWidth` 360/360 on
  `/my/notebook` EN, RU and empty (`npm run viewport360`), and with Recordings open, EN and RU, plus
  1280/1280. `npm run budget` `/my/notebook`: 169.3 / 169.3 KB of 180. Not measured: a phone, dark
  mode, playing the downloaded file on a phone. Do not sign a download for anyone but the take's
  owner, and do not claim which devices play a format.
- A linked student's notebook in Studio (2026-11-26, PROG-020, docs/decisions/0244). On
  `/studio/learners/[userId]`, for a student linked to the caller only, a "Notebook" section follows
  "Answers": a muted lead (what is shown, own notes never, "AI feedback can be wrong. It is not a
  grade."), then one `rounded-2xl border bg-card` card per course with one native `<details>` per lesson
  (LinkedAnswers' frame and its muted count pill: "N phrases · N fixes · N summaries"). Open, each AI
  summary, phrase ("× N" when said in several takes, "(close)" when not exact) and fix is a bordered
  `rounded-xl` box. Empty: the dashed box. Read-only; no client JS. The join and invite statement gains
  two bullets (written answers, notebook), EN and RU. Existing classes and tokens; no new colours.
  Measured: `scrollWidth/innerWidth` and `main` 360/360 with entries (all lessons, one assigned lesson),
  empty and with no section; 1280/1280; `/join` (signed out and in, EN and RU) and `/invite` 360/360
  with the longer statement. Not measured: dark mode, a phone. Do not decide in the client which rows a
  teacher sees, and do not show a student's own notes.
- "Add a phrase" in the lesson strip (2026-11-27, PROG-022, docs/decisions/0246 + 0248), superseding
  0079 D5 in part: a signed-in learner's sticky strip ends with a `NotebookPen` icon button (44px,
  "Add a phrase", `-mr-2 ml-auto`, `text-muted-foreground`, `hover:bg-accent`, the brand focus ring),
  and on a lesson with no exercises the strip still renders, with the back link and the button only,
  no bar and no count. A signed-out visitor's strip is unchanged, and the admin preview and the demo
  have none. The button opens the `ui/dialog` Radix dialog pinned to the top (`top-4 translate-y-0`,
  `max-h-[calc(100dvh-2rem)] overflow-y-auto`), fetched on the first tap: "Add a phrase", one muted
  lead, a muted "From: <course> · <lesson>" line, then the notebook's own `NoteForm` (Phrase, Note
  (optional), counters, the `destructive-subtle` error line, the violet offset Save). An expired
  session's message ends with a "Sign in again" link (`PAPER_LINK_INLINE_CLASS`) to
  `/login?next=<lesson>`, and the typed text stays. After a save the dialog stays open: a focused
  `role="status"` "Added to your notebook" with a `text-success` check, an "Open your notebook" link
  (`PAPER_LINK_CLASS`) to the notebook on this course, "Add another" (the offset button) and Close
  (`OUTLINE_CTA_CLASS`); closing, by Close, the X or Escape, puts focus back on the button. Nothing
  is added to the strip. English lesson chrome. Existing classes and tokens; no new colours. Measured
  at 360 in webkit-iphone and chromium-pixel (`e2e/lessonNotebook.spec.ts`): `scrollWidth/innerWidth`
  360/360 with the button, without exercises, with the dialog open, with each refusal and in the added
  state; 1280/1280 with the dialog open. `npm run budget:local` free lesson anonymous 266,181 B before,
  266,206 B after, of 266,240. Not measured: a phone, an in-app browser, an on-screen keyboard, dark
  mode. Do not add a status line to the strip (0248 Decision 6), and do not let the save refresh the
  lesson page.
- Tabs across the personal area (2026-11-27, SHELL-039, docs/decisions/0251). Every /my page (`/my`,
  `/my/notebook`, `/my/messages`, a thread, `/my/settings`) gains, under the top bar and above the
  eyebrow, one `<nav>` ("My learning" / "Кабинет") of plain links: Overview, Notebook, Messages,
  Settings (Обзор, Блокнот, Сообщения, Настройки); `MyTabs.tsx`, zero client JS, `prefetch={false}`.
  A boxed rail: `rounded-xl border-2 border-ink bg-card p-1 gap-1`, segments `rounded-lg min-h-11
  flex-auto`, `text-xs` below `sm`; the current one `bg-foreground text-background` with
  `aria-current="page"` (19.79:1 light, 18.96:1 dark), the rest `text-muted-foreground hover:bg-muted`.
  Not violet: that is LanguageToggle's look, and on Settings the rail sits above the Appearance rail
  (a grey `border-border` box with a `bg-brand-subtle` selection), a switch. The notebook's underline
  tabs and yellow course chips stay different objects. Messages shows with a thread, with an unread
  reply ("Messages (2)") and always on the Messages pages. The back links to /my on the notebook, the
  messages list and settings are gone (Overview replaces them). `/my/settings` opens with an "Account"
  section: a paper panel with "Signed in as <who>" and an `OUTLINE_CTA_CLASS` Sign out (form POST,
  `next=/`). An editor gets a Studio row on `/my` after the notebook card (`PAPER_CARD_CLASS`,
  `PenTool` tile, a plain `<a href="/studio">`). The account menu is unchanged until SHELL-040.
  Existing classes and tokens; no new colours. Measured at 360px (local stack; a learner with no
  teacher, a linked learner with unread replies, an editor; EN and RU): `scrollWidth/innerWidth`
  360/360 on every page, the rail 324/324 with no label overflowing (RU, four tabs, "Сообщения (2)":
  54/66/103/81 px); 1280/1280 on the notebook and settings. `npm run budget:local`: identical on all
  17 routes. Not measured: a phone, dark-mode screenshots. Do not fill the current tab violet, and do
  not add a fifth tab without re-measuring RU at 360.
- The account circle is the "My learning" / «Кабинет» pill (2026-11-28, SHELL-040,
  docs/decisions/0252), SUPERSEDING the menu parts of the SHELL-019 "Account chip" entry (0086),
  SHELL-021's Studio link, PROG-002's "My courses" link, TCH-004's "Messages (N)" link and 0181's
  Settings link (SHELL-039 gave each a home on the /my pages). A signed-in learner's top bar shows
  `AccountPill`: one plain `<a href="/my">`, a 2px ink outline on `bg-card`, `rounded-full`,
  `min-h-11`, the brand focus ring, holding the violet initial circle (the person icon with no email
  or username) and the label. Below `sm` the circle is `size-7` and the padding tighter; the label
  stays `text-sm`. The unread dot stays on the circle; `aria-current="page"` on /my. No `<details>`,
  no card, zero client JS. Two top bars change shape on a phone (below `sm`), signed in:
  - The course page (and the notebook, which carries the download action) is TWO ROWS: the wordmark
    and the pill, then "← All courses" with its label and the EN/RU toggle (the notebook: the
    download icon). From `sm` one row, as before.
  - Other bars with the pill (lesson, /my, a thread, /runs, join, invite) stay one row; the back
    link shows only its arrow below `sm`.
  - The landing header is two rows signed in AND signed out: the wordmark and the pill or "Log in",
    then the tagline with the toggle and "Courses". The toggle moved from beside "Log in" to beside
    "Courses" (a change to the 0165 landing); from `sm` the one row is unchanged.
  Join and invite: "Not you? Sign out from the menu at the top…" is now "Not you? [Sign out] and sign
  in with the right account.", the button an inline link-styled form POST back to the same page.
  Existing classes and tokens; no new colours. Measured at 360px in WebKit and Chromium: every top
  bar keeps at least 13px per row (landing EN; RU 23), `npm run viewport360` 360/360 on every page
  with the pill, EN and RU, learner, linked learner with an unread reply and editor, and on `/`
  signed out. Not measured: a phone, an in-app browser, browser text scaling. Do not hide the
  pill's label, and do not let a bar's row drop under 8px of slack (`e2e/accountPill.spec.ts`).
- Save bar under the lesson strip (2026-11-28, PROG-023, docs/decisions/0253 + 0254). For a signed-in
  learner, selecting text in the lesson (band or player; not in a field, a drag item, a dialog, the
  strip or the bar) shows a bar directly under the sticky strip: `absolute inset-x-0 top-full` from the
  strip's action slot, full width, `border-b-2 border-ink bg-paper/95 backdrop-blur` (the strip's
  look), its content in `LESSON_READING_FRAME_CLASS`. It covers the strip's 2px bottom border and
  draws its own. LessonProgressStrip and LessonFrame are unchanged. States:
  - ready: one 44px violet button (`bg-brand text-white border-2 border-ink rounded-xl`, the brand
    focus ring), `BookmarkPlus`, "Save “<phrase>”" cut to one line;
  - too long: one line, "Select up to 200 characters to save a phrase. This selection has N.", no
    button;
  - saving: the button disabled, "Saving…";
  - saved: a `role="status"` line with a `text-success` check, "Saved to your notebook", then text
    buttons Add a note and Undo (`min-h-11`, `hover:bg-accent`), a "Notebook" link
    (`PAPER_LINK_INLINE_CLASS`) to the notebook on this course, and an X;
  - removed: "Removed from your notebook" and the X;
  - refused: one `text-destructive-text` line in the dialog's wording, with "Sign in again" after an
    expired session, and Undo again after a failed undo.

  A collapsed selection hides ready and too long. Saved, removed and refused stay until the X, a new
  selection, or 8 s with neither focus nor pointer in the bar and the dialog closed. "Add a note"
  opens the strip's dialog in an edit mode ("Add a note", "Save note", "Note saved", no "Add another")
  and focus returns to it. Nothing redirects or refreshes. A signed-out visitor sees nothing, and the
  anonymous free lesson reads 266,207 B (+1 B, traced to a chunk name in 0254). English lesson
  chrome; existing classes and tokens, no new colours. Measured at 360 in WebKit and Chromium with
  touch: `scrollWidth/innerWidth` 360/360 in every state and in the edit dialog; 1280/1280 saved. Not
  measured: a phone, a real long-press, an in-app browser, dark mode. Do not move the bar into
  LessonProgressStrip, and do not give it its own dialog: the timer would hide it mid-note (0254
  Decision 4).
- Save chip under the selection; selection in violet (2026-11-28, PROG-024, docs/decisions/0255 +
  0256), SUPERSEDING the PROG-023 "Save bar under the lesson strip" entry's placement and look (its
  states, wording, 8 s timer, edit dialog and signed-in-only rule stand). The bar is removed: the
  strip's action slot holds only the "Add a phrase" button again, and LessonProgressStrip and
  LessonFrame are unchanged. The Save control is a chip portalled to `<body>`, `absolute`, `z-30`,
  placed (`lib/notebook/chipPlacement`) 28px under the selection's last line, centred on its end and
  kept 16px inside the viewport; flipped 28px above the first line when below would end past the
  viewport bottom. It moves with the text on scroll (document coordinates, no scroll listener) and,
  after a tap clears the highlight, stays where the selection was. Ready and saving: the violet button
  alone, now with `shadow-offset`. Every other state: a `rounded-xl border-2 border-ink bg-card p-1
  shadow-offset` panel; saved is two rows (status and X, then Add a note, Undo, Notebook). Width
  `w-max`, at most `min(22rem, 100vw - 2rem)`. Separately, on the English surface for everyone,
  selected text is `--brand-subtle` behind `--brand-text` (`.surface-alina ::selection`); Studio and
  Colloquiz keep the browser's. Existing classes and tokens; no new colours. Measured at 360 in WebKit
  and Chromium with touch: `scrollWidth/innerWidth` 360/360 in hidden, ready, left edge, right edge,
  flipped, too long, saving, saved, removed, each refusal and the edit dialog; 1280/1280 saved;
  `::selection` computed `rgb(242, 240, 252)` / `rgb(91, 63, 217)` light and `rgb(43, 35, 81)` /
  `rgb(165, 149, 234)` dark in both engines. `npm run budget:local` identical on every route. Not
  measured: a phone, a real long-press, the phone's own handles and menu, iOS's selection tint. Do
  not put the control back in the strip, and do not attach the chip to the strip or the lesson tree:
  in `<body>` is what makes it follow the text without a scroll listener.
- Onboarding quiz at `/start` (2026-11-28, ONB-002, docs/decisions/0257; spec docs/onboarding-quiz.md).
  Both landing "Start for free" buttons open it (they linked to the first course's first open lesson
  and fell back to `#catalogue`); `closingTitle` now reads "Find your first lesson in 30 seconds" /
  «Найдём ваш первый урок за 30 секунд» (was "Your first lesson is one tap away" / «Первый урок — в
  одно касание»). One English-surface page on grid paper in `/my/messages`' frame (`BandTopBar` with a
  "Home" back link and the account pill for a signed-in learner), the saved EN/RU choice, no toggle.
  Server Components, zero client JS; the answers are the URL. A step is a `PAPER_PANEL_CLASS` card under
  a yellow "Question N" pill and a segmented progress bar (`role="progressbar"`, three segments until the
  level is known). Q1 is a GET form of six `min-h-14` checkbox rows (a native 24px `accent-brand` box, the
  row `has-[:checked]:bg-brand-subtle`) and a violet offset "Next"; Q2 and each Q3 are single-choice rows
  that are links and advance on tap. A picked row (on a revisit) is a filled check disc, `bg-brand-subtle`
  and `aria-current`, never colour alone. "Back" is an outlined link; a revisited step also offers
  "Next" / "Show my route". Errors are a `destructive-subtle` line (`role="alert"`) and keep the picks.
  The result is one `PAPER_PANEL_CLASS` card per route (level pill, display-face name, the "said" line, the
  courses as rows with a yellow "Start here" badge and a muted "Coming soon" pill for a course that is not
  live, the violet "Start for free" button), a songs card when fun led to it, then "Start over" and "See all
  courses". No price, buy button or sign-in ask. Existing classes and tokens; no new colours. Measured at
  360px in WebKit (iPhone 13) and Chromium (Pixel 7) with touch, `scrollWidth/innerWidth` 360/360 on Q1, Q2,
  Q3, Q1 with the error, the result, talk + work, a route with nothing playable, the songs card, two routes
  and Q1 in Russian (`e2e/onboardingQuiz.spec.ts`, 16 passed). Not measured: dark mode, a phone, an in-app
  browser, every Russian result state. Copy: the Russian is the partner's, the English pending her review.
  Do not make Q2/Q3 a form with a Next button (0257 default), and do not store the answers.
- Lesson tables framed and at reading width; one exercise text size; matching slot states
  (2026-11-28, ad hoc, docs/decisions/0258). This supersedes the table half of the 2026-09-26
  "Lesson player: adaptive content width" entry and the "except `table`, which keeps its own FIT
  band" of the 2026-10-07 "Lesson images and videos at reading width" entry.
  - **Tables.** The wrapper is `rounded-xl border-2 border-ink bg-card`: the paper panel's outline
    with no offset shadow, so grid lines no longer show through the cells. The header is `bg-muted`
    with semibold text over a `border-ink/30` 2px line. Row lines are `border-ink/30`, and
    `divide-x divide-ink/30` draws the column lines between EN and RU. Every table sits at reading
    width, 672px at `lg`. `FIT_WIDTH_CLASS` and `lib/lessonPlayer/blockWidth.ts` are deleted; a
    wider table scrolls inside its frame.
  - **Exercise text.** Content text is `text-sm lg:text-base` (`PRACTICE_TEXT_CLASS`), the same
    step as theory: options, statements, rows, chips, gaps and slots sentences. Controls (Check,
    True / False) stay `text-sm`. A `<button>` carrying content takes `font-normal`, because the
    base `button` rule (16px, medium) had made a placed matching answer 16px/500 beside its
    14px/400 statement.
  - **Matching slots before Check.**
    - Selected: `border-brand bg-brand-subtle ring-2 ring-brand/30`.
    - Filled: `border-brand bg-brand-subtle/40`.
    - Drag over: `ring-2 ring-brand`.
    - After Check: neutral.
  - Existing tokens only; no new colours.
  - **Measured** on the local stack: `next build` + `start`, Edge, a scratch course copied from
    `no-way/no-way-the-truck` (4 tables, 2 matching), deleted after.
    - Table widths at 1280: 907 / 672 / 992 / 907 before, 672 ×4 after.
    - Lines: frame `2px rgb(30, 26, 58)` on `rgb(255, 255, 255)`, row and column lines 1px at
      ink 30%.
    - Matching statement / placed answer / bank chip / option: 14/400, 16/500, 14/500, 14/500
      before. After: 16/400 for all four at 1280, 14/400 at 360.
    - Filled slot border: `rgba(0, 0, 0, 0.1)` before, `rgb(91, 63, 217)` after.
    - `scrollWidth/innerWidth`: 360/360 (`npm run viewport360 --expect="Show the text"`), and
      1280/1280 light and dark.
    - `npm run budget:local` before and after: true-or-false 266,218 → 266,144 B of 266,240;
      applied-practice 294,686 → 294,755 of 296,960; every other route within 0.1 KB.
      `/runs/…f1a1` is over its budget both times. The after run's server crashed (exit
      0xC0000409) before its last two routes; re-measured with `--url` against a local-backed
      server: identical to before.
  - Not measured: a phone, Safari, bucket and slots chips in a browser (they share the class
    change), the Studio preview.
  - Do not put the "fit" band back, and do not change the base `button` rule to fix a renderer.
- Catalogue cards span the column (2026-11-28, ad hoc, owner report: "cards are too narrow, so the
  images and descriptions are cut"). SUPERSEDES the 2026-09-28 entry's compact row below `sm` (an
  80px square cover beside the text) and the `sm:grid-cols-2 lg:grid-cols-3` grid of 0070/0078. The
  landing catalogue is one column (`grid grid-cols-1 gap-5 lg:gap-6`), so each `CourseCard` takes the
  column's width. Below `sm` the card stacks: the cover on top at full width, then the level pill,
  the title, the subtitle in full and the meta line. From `sm` the card is horizontal: the cover on
  the left (`sm:w-2/5 lg:w-[22rem]`), the text beside it, the title in `font-display` at
  `sm:text-xl lg:text-2xl`, the subtitle at `sm:text-base` (`sm:line-clamp-4` only as a safety net
  for the 200-character cap). The cover is always `aspect-video` with a 2px ink frame, the shape
  every cover is framed to at upload (`lib/courseCover.ts`), so it is never cropped. A course with no
  cover gets the grid-paper level tile at the same size. A new "Open course →" / «Открыть курс →»
  cue (`text-brand-text`, `aria-hidden`: the whole card is the link) sits opposite the meta line,
  and its arrow nudges on hover. `sizes` is `(min-width: 1024px) 352px, (min-width: 640px) 40vw,
  100vw`. Existing classes and tokens; no new colours. Measured on the local stack (`next build` +
  `start`, Edge, 7 seeded courses), before and after:
  - 360px: card 328×112–152 with an 80×80 cover (ratio 1.00), Future Imperfect's subtitle clipped;
    after, 328×338–387 with a 300×169 cover (1.78), no subtitle clipped.
  - 768px: 262×297–319, cover 226×127, one subtitle clipped; after, 544×196–251, cover 203×114,
    none clipped.
  - 1280px: 317×328–332, cover 281×158, one clipped; after, 992×234, cover 352×198, none clipped.
  - `scrollWidth/innerWidth` 360/360, 768/768 and 1280/1280, EN and RU, light and dark (768 light
    only).
  - `npm run budget:local` (Supabase `http://127.0.0.1:54321`): `/` 196,508 → 196,626 B (of 202 KB),
    `/` (phone) 189,431 → 189,549 B (of 194 KB), every other route identical; `/runs/…f1a1` is over
    its budget before and after.
  With 7 courses the catalogue section is taller on a desktop than the 3-column grid was (each card
  is shorter, but they no longer sit three abreast). Not measured: a phone, real cover images (the
  local fixtures' cover URLs don't resolve). Do not put the square phone cover back: it cut 44% of
  every 16:9 cover.
  **Revised same day (owner: "two columns as before, but the cards wider"):** from `lg` the grid is
  two columns (`lg:grid-cols-2`) and the card stacks again (`lg:flex-col`, cover `lg:w-full` on top);
  one column with the horizontal card stays below `lg`, where two columns in the 576px column were
  the old ~278px cards. Title `sm:text-xl` (no `lg:text-2xl`); `sizes` `(min-width: 1024px) 470px,
  (min-width: 640px) 40vw, 100vw`. Measured the same way: at 1280px card 484×436–463, cover 448×252
  (1.78), was 317×328–332 / 281×158 in the three-column grid; 360 and 768 unchanged from above; no
  subtitle clipped; `scrollWidth/innerWidth` 360/360, 768/768, 1280/1280, EN and RU, light and dark.
  `npm run budget:local`: `/` 196,625 B, `/` (phone) 189,548 B, every other route identical.
- Images have no alt text field (2026-11-28, ad hoc, docs/decisions/0259 Decision 1), SUPERSEDING
  the "Alt text" field in the 0218 image-form entry and the alt input on a Match pairs image card.
  The lesson editor's image form is: paste box, Upload image, Size, Image URL, Caption (optional).
  A matching image card is: Upload, Image URL. The image row's summary is its caption, "(image)",
  or "(no image)". `alt` is optional in both schemas. A new image has none and renders as
  decorative (`alt=""`). An alt stored before stays and still renders. No new classes or tokens.
  Measured (local stack, `next build` + `start`, Edge, a scratch admin): the form shows 0 "Alt
  text" labels and 1 "Image URL". An image saved with only a URL has no `alt` key. A stored alt
  rendered as `img[alt="An old alt"]` in the preview. Not measured: a matching image card in a
  browser (the vitest covers its parse). Do not put the field back without redoing 0259.
- Lesson editor: Preview saves first, leaving asks (2026-11-28, ad hoc, docs/decisions/0259 Decision 2).
  Preview is now a button (same outlined classes). With no unsaved change it opens the current
  version. With one, it saves first and opens the new version. If the save fails, the author stays
  in the editor with the edits and the field errors, and the toast reads "Fix the errors below to
  preview your changes." While it saves, Preview reads "Saving…". It is offered once the lesson has
  a version or a change. While the lesson is dirty, a reload or closing the tab gets the browser's
  prompt, and an in-app link in this tab gets "You have unsaved changes. Leave without saving
  them?". The header's title column has `min-w-0`, and its `h1` has `break-words` and wraps with
  the status pill, so an unbroken title no longer pushes Preview and Save off the page (the
  SHELL-038 fix). The Studio Guide's Preview article says so. No new classes or tokens. Measured
  (local stack, `next build` + `start`, Edge, a 67-character unbroken lesson title):
  - Studio's `main` was 1276/360 and 1276/1024 before the title fix, and is 360/360 and 1024/1024
    after.
  - With an empty Multiple choice added, Preview kept the URL and the row, and showed the toast.
  - Dirty, the trail's and the sidebar's links each raised the confirm, and Cancel stayed.
  - Valid, Preview saved and opened the new version.

  Not measured: the browser's Back button inside the app, which is not guarded. Do not make
  Preview a link to the last saved version again.
- Studio top bar shows a trail (2026-11-28, ad hoc, docs/decisions/0259 Decision 3), replacing the
  bar's fixed "Studio" text. The bar holds the sidebar trigger and then a server-rendered
  `<nav aria-label="Breadcrumb">` from the `@crumbs` slot:
  - links are `text-muted-foreground hover:text-foreground`;
  - a `ChevronRight` separates them;
  - the current page is `font-medium text-foreground` with `aria-current="page"`;
  - every title truncates, and the first crumb (a section name) never does;
  - below `sm` only the last two show.

  Inside a course it reads "Courses › <course> › <lesson> › Preview / Visitor view", or "… ›
  Runs and calls / Stats". Imports read "Courses › Imports". Other pages show their section
  ("Inbox", "Learners", …). The in-page back arrows, one step up, stay beside the trail
  (owner, same day, after a first version removed them):
  - the lesson editor's and the visitor view's "Back to course";
  - the preview's "Back to editor";
  - the course-title links on runs and stats, now `max-w-full` with the title `truncate`d;
  - a new "← Courses" on the course page, in the runs page's back-link classes.

  No new classes or tokens.

  Measured (local stack, `next build` + `start`, Edge, a course and a lesson titled with a
  67-character unbroken word):
  - `scrollWidth/innerWidth` is 360/360 and 1280/1280, with the header 360/360 and 1024/1024, on
    the inbox, courses, learners, the course page, runs, stats, the lesson editor, the visitor view
    and the preview.
  - Studio's `main` is 360/360 on all of them except the visitor view: 901/360, from its `h1`
    ("Visitor view: <title>" has no break rule; the trail did not change it).
  - A soft navigation from the editor to Learners, then to Courses, shows "Learners", then
    "Courses".
  - With the back arrows restored, each page's arrow goes one step up: course to Courses, runs
    and stats to the course, the lesson editor and the visitor view to the course, the preview to
    the editor. Runs and stats first measured `main` 534/360, from the untruncated title in their
    back link; with the truncation, 360/360. `main` is 360/360 and 1024/1024 on all six pages
    except the visitor view's 901/360, as above.

  Not measured: dark mode, a phone. Do not move the trail back into the pages, and do not drop the
  slot's `[...catchAll]`: without it a soft navigation keeps the last page's trail.
- Adjacent lesson images are a carousel (2026-11-29, ad hoc, docs/decisions/0260). Two or more image
  blocks in a row, with nothing between them, draw as one carousel at reading width; a single image
  is unchanged (0218). The track scrolls sideways and snaps per slide (swipe on a phone), with no
  visible scrollbar in the player. Each slide is the image's own `ImageBlockView` (its size, its
  caption) with a `rounded-full border-2 border-ink bg-card text-xs font-semibold tabular-nums`
  "N / M" badge at the image's top right. From `sm` up, `size-11` round arrows (`border-2
  border-ink bg-card shadow-offset`, the brand focus ring) sit at the image's vertical middle; the
  first slide has only Next, the last only Previous. The track is as tall as its tallest slide.
  The sign-in teaser shows the same carousel without arrows and keeps the scrollbar. The lesson
  editor's image form gains a muted line: adjacent images show as one carousel, and another block
  between them stacks them. Fixed English lesson chrome; existing classes and tokens, no new
  colours. Measured (local stack, a scratch version, removed after): 360/360 (`npm run viewport360
  --expect="3 / 3"`), 1280/1280 light and dark, the teaser 360/360 and 1280/1280; Next and Enter
  step 0 → 672 → 1344 at a steady 398 px height. `npm run budget:local`: true-or-false 266,151 →
  267,111 B (limit raised 260 → 262 KB by the owner), applied-practice 294,764 → 295,724 B of
  290 KB, every other route identical. Not measured: a phone, Safari, the Studio preview in a
  browser. Do not give the teaser a client arrow (0104 Decision 2), and do not replace the
  per-slide badge with one counter driven by scroll state: the badge is right before hydration.
- Voice task: "Kind of task" with an exercise option (2026-11-29, ad hoc, docs/decisions/0261
  step 1). The voice task form's "Before / after comparison" Select is renamed "Kind of task"
  and gains "Exercise — one AI check" after "None (a weekly task)". It is stored as
  `singleCheck: true` with no `compare`. With it chosen, the muted line under the Select says the
  learner records takes and checks one, that you see it under Reviews › AI feedback, and that it
  never goes to the review queue. The other options keep their line. Existing classes and tokens;
  no new colours. 360px not measured: one Select item and one line in the existing form. Do not
  store `singleCheck: false`, and do not let an exercise take the Before task's expressions.
- Voice exercise on the lesson page (2026-11-29, ad hoc, docs/decisions/0261 step 3). A voice task
  with `singleCheck` draws the same card and recorder with these changes:
  - the pill reads "Voice exercise";
  - a muted line reads "Record as many takes as you like, then check the best one. Each exercise
    gets one AI check.";
  - each take row has "Check this take" (`SUBMIT_BUTTON_CLASS`) in place of "Send this take";
  - Check opens an in-place `bg-brand-subtle` box ("You can check one take of this exercise.
    Check this one?") with "Yes, check it" and an outlined "Cancel";
  - the progress line reads "Checking N%", and the checked take shows "Checked." with the AI
    feedback panel under it;
  - after that, the Record controls and the other takes' Check buttons are hidden. When the
    analysis is withdrawn, fails or is paused, the muted notice "You can check again: …" appears
    and the controls come back;
  - with the analysis off: no Check, and "AI checks are switched off for now…";
  - an anonymous visitor gets the 0231 sign-in note and link worded "Sign in to check" (EN and RU,
    `voiceOfferCopy`).

  English lesson chrome otherwise. Existing classes and tokens; no new colours. Measured at 360px
  (`scripts/voice-exercise-local-run.ts`, Edge, fake microphone): `scrollWidth/innerWidth`
  360/360 anonymous, loaded, two takes, confirm open, checked, paused (check back), closed, closed
  after a reload, and failed. Not measured: 1280px, dark mode, a phone. Do not check on the first
  tap, and do not draw Check while the panel has not reported a reopening status.
- Studio AI feedback list: "Exercise" pill (2026-11-29, ad hoc, docs/decisions/0261 step 4). A row on
  `/studio/voice` whose take was recorded on a voice exercise (`singleCheck`) gains a muted "Exercise"
  pill (`bg-muted text-muted-foreground`, the Cohort / Self-paced pill's classes) after that pill. It
  is read from the lesson version the take was recorded against, not the current one. Existing classes
  and tokens; no new colours. Measured (`scripts/voice-exercise-local-run.ts`, local stack, Edge, an
  editor): `scrollWidth/innerWidth` 360/360 and `main` 360/360; rows 3, with "Exercise" 2 (the weekly
  take is the control). Not measured: 1280px, dark mode. Do not decide the pill from the lesson's
  current version: an edited block would relabel old takes.
- AI feedback: the off-task card (2026-11-29, ad hoc, docs/decisions/0262 Decision 1). A stored
  analysis with `taskFit: "off_task"` (first-v3, not live until its bench and sign-off) draws one
  `rounded-xl bg-muted` card in place of the result: "This recording doesn't answer the task"
  (`text-sm font-semibold`) over the summary, then "What we heard" with the transcript unmarked,
  then the goal card when the take has one. No count cards, marks, expressions, errors or "How it
  sounds", and no "What worked" heading. Muted tokens, never warning or destructive: it points back
  to the task, it is not a failure. `partly`, `on_task` and rows with no `taskFit` draw as before.
  Studio's AI feedback detail page uses the same component. The lesson's "saved in your notebook"
  line is not drawn under an off-task take, since migration 115 copies nothing from it. Fixed
  English lesson chrome (`voiceAnalysisCopy`). Existing classes and tokens; no new colours.
  Measured (local stack, `next dev`, Edge, `scripts/voice-view-local-run.ts`'s `k-offtask` take, a
  transcript with a 55-character unbroken word, beside the seed's on-task takes as the control):
  `npm run viewport360` 360/360 and `--width=1280` 1280/1280, each with the heading, "What we
  heard", the unbroken word and the goal on the page. In Edge the card is x 46, width 268 at 360
  (light and dark) and x 342, width 596 at 1280; inside the off-task voice card, "What worked" 0,
  marked-phrase buttons 0 and notebook lines 0, while the page's on-task takes still draw "What
  worked" and their notebook lines. Before the notebook fix the off-task card showed the line.
  Not measured: Studio's detail page in a browser, a phone. Do not draw praise, counts or marks
  for an off-task take, even if a row carries lists.
- Lesson editor: duplicate a block (2026-11-29, ad hoc, docs/decisions/0263). Each block row gains a
  `Copy` icon button ("Duplicate block", the Delete icon's classes without the destructive hover) before
  Delete. The copy opens right under the original, expanded. A voice task's copy loses its before /
  interim / after slot, with a toast. Studio only; existing classes and tokens; no new colours. 360px not
  measured: one 14px icon in a row that already holds a grip, two chevrons and a delete. Do not add a
  duplicate to a chapter header without redoing 0263.
- Collapsible chapters (2026-11-29, ad hoc, docs/decisions/0264). On the lesson page and in the
  Studio preview, a level-1 heading and the blocks under it are one native `<details open>`: the
  summary row (`min-h-11`, reading width, the brand focus ring, no marker) holds a rotating `▼`, the
  heading (centred at `lg`, as 0043 set) and, at the right, "answered/total" in `text-xs
  text-muted-foreground tabular-nums` or a `text-success` ✓ once every exercise is answered; a chapter
  without exercises shows nothing. Open on every load, nothing stored. The blocks sit in an inner
  flex div with the column's gap. The intro and a lesson with no level-1 heading render as before.
  The answer review's links open the chapter they point into. In Studio's lesson editor a chapter's
  title folds it and a `Pencil` icon ("Edit chapter title") opens the heading form. Existing classes
  and tokens; no new colours. `npm run budget:local`: free lesson 267,198 → 267,853 B of 268,288,
  applied-practice 295,811 → 296,466 of 296,960. NOT measured at 360px or in a browser (no seeded
  lesson has a chapter); do not call this verified on a phone yet. Do not put `display: flex` on
  the `<details>`, and do not count a wrong answer as unanswered.
- Lesson sidebar (2026-11-29, ad hoc, docs/decisions/0265). On the lesson page, a "Contents" panel:
  from `xl` a 15rem rail left of the reading column (sticky under the strip), below `xl` a `ListTree`
  icon button right after the strip's back link opening a fixed paper panel (`border-2 border-ink
  bg-card shadow-offset`) portalled to body, closed by a tap outside or Escape. Panels: "In this
  lesson", "Course", and for a signed-in learner "Notebook". Rows `min-h-11`; the current row
  `bg-brand-subtle text-brand-text`. The strip's "Add a phrase" is `xl:hidden`; the rail carries it
  from `xl`. Existing classes and tokens; no new colours. `npm run budget:local`: free lesson
  267,853 -> 273,186 B (limit raised to 268 KB), applied-practice 296,466 -> 301,799 (296 KB). NOT
  measured at 360/1280/1440px or in a phone engine. Do not hide the rail's notebook button.
- Lesson sidebar: the current lesson's row returns to the top (2026-11-29, ad hoc, docs/decisions/0266).
  A plain click on it scrolls to the top (smooth unless reduced motion), clears a chapter hash, focuses the
  band's `<h1>` (`id="lesson-title"`, `tabIndex={-1}`) and closes the sheet. Modified clicks are left to the
  browser. No visual change. Not measured in a browser or a phone engine. Do not make it a `<Link>` again:
  a Link to the open page neither scrolls nor keeps the hash.
- The signed-in lesson's selection scope is a real box (2026-11-29, ad hoc, docs/decisions/0267). `LessonScope`
  is `flex flex-1 flex-col`, not `display: contents`. With no box, Next's scroll handler skipped it and never
  scrolled a lesson opened from another lesson to the top. No visual change. Measured: `e2e/lessonScroll.spec.ts`,
  signed in scrollY 1777 -> 0 (WebKit) and 1602 -> 0 (Chromium); it was unchanged before. Do not make the
  page's first element `display: contents` again.
- Lesson rail fits a laptop screen (2026-11-29, VIS-007, docs/decisions/0268), REVISING the 0265 "Lesson
  sidebar" entry's geometry and two of its panels.
  - **Vertical.** From `xl` the rail starts level with the first block. It sticks 1.5rem under the strip
    (`top-[4.625rem]`), with 1rem left below.
  - **Horizontal.** Its gap to the reading text is `clamp(2rem, half the gutter left after the rail,
    6rem)`, read in `cqw` from the lesson wrapper, which is now `@container`.
  - **Course.** "Course" is one `min-h-11` `<details>` row: the h2, a muted "Lesson N of M" and a ▼ that
    turns. It is closed on load when the lesson has chapters and open when it has none, in the rail and
    the phone sheet.
  - **Notebook.** The lead line is gone. "Open" (named "Open your notebook") sits right of the heading,
    and "Add a phrase" stays.
  - **Section gap.** `gap-3`, was `gap-5`.

  Existing classes and tokens; no new colours.

  Measured (local stack, Edge, a locally published eight-chapter lesson, restored after):
  - Gap 32 / 69 / 96 px at 1280 / 1440 / 1920; left margin 25 at 1280.
  - Signed in, folded: rail 550/550 at 1366x640 (sections 390 + 44 + 92).
  - Phone sheet folded and open: 345/360 (360 minus the scrollbar), light and dark.
  - `npm run budget:local`: free lesson 273,761 B of 274,432, applied-practice 302,374 of 303,104.

  Not measured: a real phone, Safari.

  Do not put `group` on the `<summary>` (it never carries `[open]`). Do not make rows shorter, or open
  the course on load for a lesson with chapters, without re-measuring 1366x640: the rail has 0 px spare.
- Video block: paste the link, set a clip (2026-11-29, ad hoc, docs/decisions/0269). Studio's video form
  is "YouTube link" (any watch, youtu.be, shorts, embed or live link, or a bare id; only the id is stored),
  then "Start (optional)" and "End (optional)" side by side (`grid-cols-2`, `m:ss` or `h:mm:ss`,
  `tabular-nums`), a muted line saying the learner's video plays only that part, then the caption. A link
  with `t=` fills an empty Start. An unreadable time shows "Enter a time like 1:05" under its field once
  it loses focus; an end before the start shows the schema's error under End after Save. The block row
  reads "<id> · 1:05–2:30". The player's facade is unchanged; its embed plays the clip, and the sign-in
  teaser's link opens at the start. Existing classes and tokens; no new colours. Measured
  (`scripts/video-block-local-run.ts`): lesson 360/360 and 1280/1280; editor 360/360 with `main` 360/360,
  loaded, after a pasted link, with each error; 1280/1280 saved. Not measured: dark mode, a phone. Do not
  store the pasted URL: the stored value is the id (CNT-003).
- Lesson sidebar: framed cards and chapter states (2026-11-30, ad hoc, docs/decisions/0270), REVISING the
  look of the 0265 and 0268 entries (their geometry, doors and folding stand). The rail and the phone sheet
  draw two cards (`rounded-xl border border-ink bg-card p-2`, `dark:border-comic-frame`, no shadow, `gap-4`):
  "In this lesson", then the Course row, a 1px `--border` divider and Notebook (signed out: the Course row
  only, no divider). Headings are uppercase `text-xs font-semibold tracking-wider` eyebrows at `px-3`; "In
  this lesson" shows the sum of the rows' counts. Each row has a 16px status circle (done: `bg-highlight`
  with a `--highlight-foreground` ring and check; current: a ring in the pill's text colour around a yellow
  dot; not started: an empty `--border` ring), `gap-3`, the count at the right. The current chapter and the
  current lesson are a `bg-brand text-white font-semibold` pill, with the focus ring offset onto the card.
  Rows are 36px on the desktop rail (`xl:min-h-9`) and 44px in the sheet (owner, 2026-11-30). "Open" is a
  1px-underlined violet link; "Add a phrase" is a content-width `h-10` (sheet `h-11`) ink-outlined button
  with `Pencil`, `text-sm font-bold`. Existing tokens; no new colours. Measured (local stack, Edge, an
  8-chapter lesson): rail 523/523 at 1366x640 and 1280x720 signed in, folded (was 550/550); card 1's top
  level with the first block (445/445); the sheet 360/360 with 44px rows, light and dark. `npm run
  budget:local`: true-or-false 273,858 to 274,071 B of 274,432, applied-practice 302,471 to 302,684 of
  303,104. Not measured: a phone, Safari. Do not draw a theory-only chapter as done without data that it
  was read, and do not shrink sheet rows below 44px.
- Course page: "Topics" section (2026-11-30, AUTH-028, docs/decisions/0274). Studio only, between the course
  details and the Catalogue card: a `rounded-2xl border bg-card p-4` card headed "Topics", a muted line, one
  `min-h-11` row per active topic (a native 20px `accent-brand` checkbox and "English · Русский", wrapping),
  a `bg-brand` "Save topics" button disabled until a change, and a muted `text-xs` line "Also tagged with
  retired topics: …" when the course has any. With no topic the card is one muted line saying who can add
  them. The list and button sit in `WriteArea`, so a lapsed seat sees them disabled. Existing classes and
  tokens; no new colours. 360px NOT measured (no dev server was started from the session, see the
  avoid-next-dev-process-storm note, since written down as docs/decisions/0285): run `npm run viewport360 -- --base=<origin> --as=<editor> --expect="Topics"
  /studio/courses/<id>` with 0, 3 and 8 topics ticked and one retired. Do not show retired topics as
  checkboxes: saving cannot remove them.
- Studio: Topics page and the seat card's Topics switch (2026-11-30, AUTH-027, docs/decisions/0273).
  Studio only; composed from the seat cards' and the catalogue page's classes and `studioClasses`, no new
  colours:
  - `/studio/topics` and a "Topics" nav entry (`Tags`) in Content after Reviews, shown to exactly who
    `can_manage_topics()` says: an admin, or an active seat an admin granted the switch. Anyone else, a lapsed
    seat included, gets Studio's 404.
  - "Add a topic" card (English label, Russian label, a monospace Code that follows the English label until typed
    in, a muted line that the code is permanent), then one `rounded-2xl border bg-card` card per active topic: the
    code in a muted monospace chip, "N courses", up/down icon buttons, two label inputs, "Save labels" and
    "Retire". Retired topics sit in a collapsed `<details>` "Retired (N)" with "Restore". No drag library.
  - Each seat card on `/studio/authors` gains a "Topics" switch under "Course import", the same component and
    behaviour; its aria-label is "Topics: <name>".
  Measured at 360px (local stack, Edge, `scripts/topics-page-local-run.ts`): `scrollWidth/innerWidth` and `main`
  360/360 on the list, the add form with a refusal, after an add, the code_taken toast, after a rename, after a
  reorder, the Retired group open, after a restore, `/studio/authors` with the switch off, on and off again;
  1280/1280 with the Retired group open. Not measured: dark mode, a phone, a lapsed seat's read-only view (there
  is none: the page is a 404 for it). Do not render the page for a lapsed seat without a read predicate (0272
  Decision 7).
- Landing catalogue filters (2026-11-30, SHELL-041, docs/decisions/0271 + 0275). Under the catalogue
  heading, three groups of toggle chips: Level, Topic, Price (EN/RU with the landing's toggle; topic labels
  from `topics`, Free / Paid in `landingCopy.ts`). Several picks per group; OR within a group, AND across.
  A chip is a `<button aria-pressed>` in a `role="group"` named for its group, `min-h-11`, `rounded-full
  border-2 border-ink`; selected is the marker yellow (the notebook's course chips) with an ×, unselected
  shows its count, and a 0 is `opacity-40` with `aria-disabled` and does nothing. A chip nobody carries is
  absent and a group with fewer than two chips is absent. Below `sm` each group is one line that scrolls
  sideways inside itself (scrollbar hidden); from `sm` one wrapped bar with a `border-ink/30` separator
  between groups. Under it, "N courses" (`aria-live="polite"`) and a "Reset filters" inline link when
  anything is picked; an empty result (reachable from a link) is the dashed ink box with that text.
  The selection is the URL (`?level=A2,B1&topic=songs&price=free#catalogue`), updated with
  `history.replaceState(null, …)`: no navigation, no scroll jump, Back keeps it. `CourseCard` now has,
  above the title, the yellow level pill and a price pill (ink outline, `bg-card`; none when no lesson
  counts), and at the bottom, above the lessons line, every topic as a small muted pill (a selected topic
  is `bg-brand-subtle text-brand-text` and first). The catalogue's "N courses" beside the heading moved
  into the filter row. Existing classes and tokens; no new colours. Measured at 360px in WebKit and
  Chromium (`e2e/catalogueFilters.spec.ts`, 12 passed): `scrollWidth/innerWidth` 360/360 with no filter,
  two levels and a topic, two levels and two topics, an empty result and the RU cookie with a topic
  picked. `npm run budget:local` `/` 196,634 to 198,329 B of 206,848, `/` (phone) 189,557 to 191,252 of
  198,656. Not measured: dark mode, a real phone, `npm run viewport360` itself (the e2e takes the same
  `scrollWidth/innerWidth`), the sideways row's scrolling by hand. The Russian chip copy is pending the
  partner's review. Do not turn the chips into links (the replaceState keeps Back and the scroll), do not
  pass `window.history.state` to `replaceState` (Next then skips its sync), and do not hold the selection
  in `useState`.
- Lesson preview on the learner's surface (2026-11-30, ad hoc, docs/decisions/0276), SUPERSEDING the
  AUTH-005 preview inside Studio and every "the admin preview … changes with it / shows nothing" note
  above. Studio's Preview button now opens `/preview/lessons/<lessonId>?version=<id>` under the English
  root layout. That page is the lesson page as a visitor who isn't signed in sees it:
  - grid paper, `LessonBand` with no account pill, the sticky strip, the contents rail (from `xl`) and
    sheet button (below), the course-aware completion card and the footer;
  - the violet tokens, Unbounded and Caveat;
  - voice tasks with the real recorder in on-device practice.

  Above the band is one non-sticky bar (`PreviewBar.tsx`): `border-b-2 border-ink bg-card`, at
  `LESSON_READING_FRAME_CLASS` width. It holds an `Eye` icon and "Preview: what a visitor sees" over a
  muted "Nothing you do here is saved.", then a muted "Back to editor" link (`min-h-11`) and
  "Publish this version" in `SUBMIT_BUTTON_CLASS`, which reads "Published" when this version is live.
  Outcomes are lines under the bar: a `text-success` "Published. Learners now get this version.", the
  `destructive-subtle` error box, the stale notice with a link back to the editor, and a lapsed seat's
  reason. The completion card's registration offer is drawn but `inert`. The old Studio URL redirects
  here. Existing classes and tokens; no new colours.

  Measured on the local stack (`scripts/lesson-preview-local-run.ts`, `next build` + `start`, Edge,
  seeded rows and users removed after; `scrollWidth/innerWidth`):
  - 360/360 and 1280/1280 on a published lesson ("Lesson 1 of 1"), a draft lesson in a published
    course ("Lesson 2 of 2") and a lesson in a draft course (no position). Each has `--brand`
    `#5b3fd9`, the h1 in Unbounded, `lang="en"`, the strip and the footer; the rail is visible at
    1280 and the sheet button at 360.
  - Answered: 360/360 and 1280/1280, the offer inside `[inert]`.
  - The voice task: "Practice only" and Record shown.
  - The stale notice: 360/360.
  - Publishing from the preview set `published_version_id` to the previewed version.
  - Access: signed out goes to `/login?next=`, a learner who edits nothing gets HTTP 404, the admin
    renders.
  - Rows: `lesson_attempts` 0 → 0, the admin's `lesson_opens` 0 → 0, and `funnel_events` (all)
    4005 → 4005.

  The first run counted the preview as a `landing_view` (one row with the preview's path), so
  `EntryViewBeacon` now skips `/preview/`. The second run wrote none.

  `npm run budget:local` (local stack): +25 B on every English route (the beacon's check), e.g. `/`
  198,461 → 198,486 B. true-or-false 274,089 → 274,166 B of 274,432, applied-practice 302,700 →
  302,779 of 303,104. `/runs/…f1a1` is over its 179 KB both before (186,602 B) and after (186,627).

  Not measured: dark mode, a phone, Safari, the lapsed-seat bar in a browser (an admin is never
  frozen).

  Do not move the preview back into Studio's shell, and do not let it pass a `lessonVersionId` or
  drop `preview`: either would record the author's answers or funnel events.
- Lesson sidebar: the clicked chapter lights at once (2026-12-01, ad hoc, owner report: "the old
  chapter is still highlighted until I scroll"). The "In this lesson" pill was moved only by an
  IntersectionObserver on a zero-height line 35% down the viewport. A fragment jump is instant, so
  no summary was ever seen crossing that line. Measured on the old code (local stack, `next build`
  + `start`, Edge, the 8-chapter `and-you-coffee` lesson published locally and restored after): at
  1366x768, 0 callbacks from that observer for a click on row 4 or row 8, and the pill stayed on row 1.
  Now `ChapterList` reads positions on mount (a layout effect, so the phone sheet's first frame is
  right) and on every `scroll`/`resize`, once a frame, with the same `currentChapterId`. A click
  lights its row at once and holds it through the jump until the learner's own wheel, touch or key,
  because the last chapters can't scroll up to the line. Measured after, same run: rows 4 and 8 lit
  after the click at 1366x768 and 360x800, and four 1200px wheel steps up then lit Shadowing,
  Notes, Notice and Scene at both widths. `scrollWidth/innerWidth` 1366/1366 and 360/360.
  `npm run budget:local` against the 0276 figures (code unchanged since): true-or-false 274,166 to
  274,259 B of 274,432, applied-practice 302,779 to 302,872 of 303,104, every other route identical
  (`/runs/…f1a1` 186,627 B, over its 179 KB before and after). No visual change. Not measured: a phone, Safari. Do not go back to an observer on a zero-height
  line: it misses every instant jump.
- Course editor: "Signature phrases" (2026-12-01, ad hoc, docs/decisions/0277, migration 117 applied to
  the local stack and, through the hosted-apply gate, to hosted). Studio only; no learner page shows the
  phrases yet. A `rounded-2xl border bg-card p-4` card after Topics, in Topics' frame: a muted lead (what
  a phrase is, the dinosaur on the home page, "Two to five work best"), then one `rounded-xl border` row
  per phrase, numbered, with a "Phrase" input (`N / 80`) and a "Chip label (optional)" input (`N / 24`),
  two columns from `sm`, counters `text-destructive-text` over the limit. Under each row: the row's one
  error in `text-xs text-destructive-text` (empty, too long or a line break, label too long, already in
  the list; the input gets `aria-invalid` and `border-destructive-border`), and 44px up / down / remove
  icon buttons. Then an outlined "Add phrase" (disabled at 5, with a muted "A course has at most 5
  phrases.") and a `bg-brand` "Save phrases", disabled until a change and while any row has an error.
  A muted line under the card says what the chip label is. In `WriteArea`, so a lapsed seat sees it
  disabled; a failed read hides the section. Existing classes and tokens; no new colours. Measured (local
  stack, `next dev`, Edge, an admin, the `no-way` course): `scrollWidth/innerWidth` 360/360 and `main`
  360/360 empty, with 5 rows (a 78-character phrase, an 81-character unbroken word, a 26-character label,
  a duplicate: 2 errors shown, Save disabled) and after a save and reload (order kept); 1280/1280 and
  `main` 1024/1024 saved. Not measured: dark mode, a lapsed seat in a browser, a phone. Do not decide in
  the client what may be saved: `set_course_phrases` re-checks every rule.
- The catalogue moves to `/courses`; the landing keeps a courses block (2026-12-01, ad hoc, owner,
  docs/decisions/0277), SUPERSEDING where SHELL-010 (0070) and SHELL-041 (0275) put the catalogue (the
  filters, cards and their rules stand). `/courses` is grid paper with `BandTopBar` (wordmark, the
  shared EN/RU `LanguageToggle`, the account pill; no back link), then `SectionHeading display as="h1"`
  ("Catalogue" / "Courses" and the subtitle) and `CatalogueBrowser` as it was. The landing's section
  keeps `id="catalogue"` and is, until the dino stage lands, the same heading as an `h2` with a
  `PAPER_LINK_CLASS` "All N courses →" / «Все N курсов →» to `/courses` at its right (wrapping below
  it on a phone), or the dashed empty box with no course. The header's "Courses" and the hero's "All
  courses" go to `/courses` as `Link`s, SUPERSEDING the 2026-10-23 "plain `<a>`" entry. `SectionHeading`
  gains `as` ("h1" | "h2", default "h2"). Existing classes and tokens; no new colours. Measured: e2e
  360/360 in WebKit and Chromium on `/courses` (no filter, filtered, empty, RU, a redirected filter
  link) and the landing block; Edge 360/360 and 1280/1280, light and dark, EN and RU, on `/`,
  `/courses` and `/courses?level=B1`, and signed in on `/courses`. `npm run budget:local`: `/` 195,983 B
  (was 198,486), `/courses` 180,374 B of 184 KB. Not measured: a phone, the toggle pressed on
  `/courses` in a browser. Do not put the filters back on `/`, and do not drop `id="catalogue"` from
  the landing block: old `/#catalogue` links land on it.
- The landing's courses block gets the talking dino (2026-12-01, ad hoc, owner, docs/decisions/0277
  Decision 4, step 5). Under the "Courses" heading and "All N courses →": a row of phrase chips
  (`min-h-11 rounded-full border-2`, ink outline on `bg-card`, the phrase on stage `bg-brand
  text-white`), each a link to the course that teaches it, then the stage (`CoursesStage.tsx`,
  `data-paper-quiet`): the owner's small dinosaur from `Main.dc.html` (`DinoTalker.tsx`, 150 px, ink
  lines, `--comic-dino-big` body) standing on a 3px dashed ink ground line, a crossed-out "uhh… um" /
  "ээ…мм" pill and "before" / "было" in `font-accent text-muted-foreground`, the phrase in a bubble
  (`font-display font-extrabold`, `rounded-[18px_18px_18px_4px] border-2 border-ink bg-card`, the
  violet offset shadow `shadow-[4px_4px_0_0_var(--brand)]`), "a course teaches this" / "этому научит
  курс" in `font-accent text-brand-text` with a hand-drawn arrow, and the course's `CourseCard`. From
  `lg` one row with the ground line under all of it; below `lg` the stage stacks (dino, the line with a
  down arrow, the card) and the ground line runs under the dino only. The first phrase of the day's
  rotation is server-rendered; nothing moves yet (step 6). With no phrases the stage is absent and the
  heading stays. Existing classes and tokens; no new colours. Measured (local stack, Edge,
  `scripts/dino-stage-local-run.ts`): `scrollWidth/innerWidth` 360/360 and 1280/1280, light and dark,
  EN and RU, and with an 80-character phrase in the bubble (inside the stage at both widths).
  `npm run budget:local` `/` 195,983 → 196,076 B of 202 KB, phone 188,906 → 188,999 of 194 KB. Not
  measured: a phone, Safari. Do not port the prototype's per-course card colours, and do not make the
  dino a button before it does something (step 6).
- The talking dino moves (2026-12-01, ad hoc, owner, docs/decisions/0277 Decision 5, step 6),
  REVISING the step-5 entry above: the chips are now buttons (`aria-pressed`, same classes) that put
  their phrase on stage, and the dino is a "Next phrase" button (`rounded-xl`, the brand focus ring)
  with the hand-written hint "← tap, I'll say more" / "← нажми, скажу ещё" (`font-accent
  text-brand-text`) beside it. A new phrase every 4.2 s, paused by a mouse over the block, focus
  inside it, or a 44 px round Pause / Play button (`border-2 border-ink bg-card`, lucide `Pause` /
  `Play`) at the stage's top right; under prefers-reduced-motion it waits for Play. CSS motion from
  the owner's prototype (bob, blink, tail wag on hover or focus; on each change the spikes flash
  yellow in turn, the drop falls, the bubble pops, the card rises), all off under reduced motion. The
  pupil follows a fine pointer. The bubble's live region is `off` while it turns by itself. Existing
  tokens; no new colours. Measured (local stack, Edge, `scripts/dino-stage-local-run.ts`):
  `scrollWidth/innerWidth` 360/360 and 1280/1280, light and dark, EN and RU; the rotation, pause,
  hover pause, chip, dino button and reduced motion as listed in 0277 step 6. `npm run budget:local`
  `/` 196,076 → 199,983 B of 202 KB, phone 188,999 → 192,906 of 194 KB. Not measured: a real phone,
  Safari, a screen reader. Do not autoplay under reduced motion, and do not drop the Pause button.
- Secret dino game at `/dino` and its door on the landing (2026-12-01, ad hoc, owner, docs/decisions/0278,
  0277 step 7). On the landing, three presses of the dino within 2.5 s show, under the stage, a yellow
  link "psst… secret game →" / «псс… секретная игра →» (`min-h-11 rounded-full border-2 border-ink
  bg-highlight text-highlight-foreground font-accent`, an ink `3px` offset shadow, a pop under motion),
  in a polite live region; it stays for the visit. `/dino` is grid paper with `BandTopBar` ("← Back to
  courses" to `/courses`, the account pill), a `font-accent text-brand-text` eyebrow, the `font-display`
  `h1` "The dino learns to talk" / «Динозавр учится говорить», a lead, three ink-outlined score tiles
  (phrases in `text-brand-text`, jumped, best on `bg-highlight`), then the field: one `<button>` in a
  `rounded-2xl border-2 border-ink bg-card shadow-offset` frame, 360 px tall (400 from `sm`), grid
  paper inside, a dashed ink floor, moving `--border` ground dashes, hesitations as `bg-muted
  border-muted-foreground font-accent` bubbles, pauses as dashed outlines, phrases as `bg-brand
  text-white font-display` pills with an ink shadow, "+1 · phrase" floating up in `text-brand-text`, and
  the prototype's big dinosaur (ink lines, `--comic-dino-big` body) trotting while it runs. Start and end
  cards sit over the field (`border-2 border-ink bg-card`, the violet offset shadow): "Help the dino
  talk?" with the violet offset "Start"; "new best!" or "oops, a hesitation" in the accent face, "The dino
  said N phrases!", a line on the courses, an outlined "Play again" and the violet offset "Find a course →"
  to `/start`. The saved EN/RU choice, no toggle; noindex. No signature phrase short enough: a dashed box
  "come back soon" with "All courses →". Existing classes and tokens; no new colours. Measured: e2e
  360/360 in WebKit and Chromium (landing with the link, /dino ready, over, over in RU); Edge 360/360 and
  1280/1280, light and dark, EN and RU, ready, running and over; the end card 324 px inside the 360 px
  field. `npm run budget:local`: `/dino` 185,108 B (budget 189 KB), `/` 199,983 → 200,171 B, phone
  192,906 → 193,094. Not measured: a real phone, Safari, a screen reader. Do not add a window-wide key
  listener, and do not let a press on the field restart a run that has just ended.
- Course editor: "Signature phrases" is read-only (2026-12-02, ad hoc, docs/decisions/0279),
  SUPERSEDING the 2026-12-01 "Course editor: Signature phrases" entry. Phrases are written by the
  course import, not typed in Studio, so the editable rows, the up/down/remove buttons, "Add
  phrase" and "Save phrases" are gone, with their API route. In the same place after Topics,
  `CoursePhrasesCard` (Server Component, no controls): a `rounded-2xl border bg-card p-4` card
  headed "Signature phrases", a muted `text-xs` lead, then a numbered list of `rounded-xl border`
  rows. Each row has the phrase (`break-words`, the number in muted `tabular-nums`) and, when it
  differs from the phrase, "Chip: …" in muted `text-xs`, beside it from `sm` and under it below.
  With none, one muted line: "None yet, so the course doesn't appear in the dinosaur block. Ask
  the site admin to add them." A failed read hides the card. Existing classes and tokens; no new
  colours. Measured (local stack, `next start` against the e2e build, Edge, `play006-editor`):
  `npm run viewport360 --expect="None yet"` and `--expect="Chip: A food truck?"` 360/360. In a
  browser script, both states, document 360/360 and `main` 360/360 at 360 (card x 36 to 324), and
  1280/1280 with `main` 1024/1024. The filled state had 4 phrases, one with a 60-character
  unbroken word. Not measured: dark mode, a phone. Do not put an editable control back without
  redoing 0279.
- The talking dino's card no longer moves the page; slower rotation (2026-12-02, ad hoc, owner,
  docs/decisions/0277 step 6), REVISING the 2026-12-01 "The talking dino moves" entry's 4.2 s.
  Owner: "the game area twitches depending on the size of the course card". The stage was as tall
  as the card on show, so each change moved everything under it. `DinoStage` now renders every
  course card in the rotation in one grid cell (`[grid-area:1/1]`), the others `invisible`, `inert`
  and `aria-hidden`, so the stage is as tall as the tallest card; each card fills that height
  (`*:h-full`), so a short one shows the same frame with its meta line at the bottom. The rise
  animation still plays on the card that comes on. A new phrase every 7 s (was 4.2: with the card
  rising ~1 s in, it left about 3 s to read). Measured on the local stack (`next build` + `start`,
  Edge, phrases seeded for four courses, removed after), pressing each of 8 chips: stage heights
  before 696 / 716 / 743 px at 360, 554 / 578 / 581 / 607 at 768, 439 / 463 / 492 at 1280; after
  743, 607 and 492, the next section's top constant; `scrollWidth/innerWidth` 360/360, 768/768,
  1280/1280; one focusable card each time. `npm run budget:local` `/` 200,171 → 200,234 B of 202 KB,
  phone 193,094 → 193,157 of 194 KB. Not measured: a phone, dark mode, real covers (the hidden cards'
  cover images now load with the page). Do not mount only the current card again.
- Site icon is the dinosaur's head (2026-12-02, ad hoc, owner). The tab icon (`app/icon.tsx`, 32px,
  7px corners) and the iOS home-screen icon (`app/apple-icon.tsx`, 180px, square) are one drawing,
  `app/siteMark.tsx`: the landing's small dinosaur (`DinoTalker`'s paths, unchanged) cropped to its
  head and three spikes, on the marker yellow, with thicker lines so it reads at 16px. It replaces the
  Colloquiz graduation cap on the indigo gradient, for the whole domain (English surface, Studio and
  `/app`, owner's choice). `app/favicon.ico`, create-next-app's default (the black triangle browsers
  showed, since they asked for `/favicon.ico` before `/icon`), is deleted; `/favicon.ico` is now a 404
  and every page's `<link rel="icon">` points at `/icon`. The colours are the light-theme values of
  `--highlight`, `--ink`, `--comic-dino-big` and `--card`, repeated as literals in `lib/site.ts`
  because Satori cannot read CSS variables (the existing exemption). Measured (local production
  build): `/icon` and `/apple-icon` 200 `image/png`, `/favicon.ico` 404, the `<link>` tags on
  `/courses` and `/login`; rendered at 16, 32 and 180px and checked by eye. Not measured: how each
  browser caches the old favicon (a hard reload may be needed). Do not put a `favicon.ico` back: it
  wins over `/icon` in browsers.
- English footer removed (2026-12-02, ad hoc, owner: "slowly going away from Colloquiz legacy"),
  SUPERSEDING the footer in the SHELL-012 entry (0062), the 2026-09-28 landing entry's item 4, the
  0080 "footer follows the route" rule and every "the footer stays the only path to `/app`" note
  above. No English page has a `<footer>`: `EnglishFooter`, `EnglishFooterGate`, `FooterLayout`,
  `footerCopy.ts` and `footerLangForPath` are deleted. Nothing on the English surface links to `/app`
  any more, and the public pages no longer link to `/privacy` (the sign-up consent and `/my/settings`
  still do; owner's choice, told this). The layout's full-height column stays (`body` `flex min-h-svh
  flex-col`, a `flex-1` wrapper, `flex-1` page roots), so grid paper still reaches the bottom of a
  short page. The layout renders one `<Link href="/" hidden prefetch={false} />`, which draws nothing:
  without a Link in the layout, Turbopack gave each page its own copy of next/link's client code and
  `/start` loaded it twice. Measured (local stack, `npm run budget:local`, footer vs no footer vs no
  footer + the anchor): `/start` 170,312 / 178,493 / 170,215 B, the free lesson 274,390 / 282,174 /
  274,293, `/my/settings` 206,002 / 214,080 / 205,905; with the anchor every route is within budget
  and a little lighter than with the footer (`/runs/…f1a1` 186,639 → 176,556 B, now under its
  179 KB). `npm run viewport360` 360/360 on `/`, `/courses`, a course page, a lesson, `/start`,
  `/dino`, and signed in on `/my`, `/my/settings` and a cohort course page; 0 `<footer>` elements;
  the page root's bottom equals the viewport at 360x2000 and 1280x2400 on `/start` and a course page;
  the hidden link has a 0px box. Not measured: a phone, dark mode. Do not remove the hidden link
  without `npm run budget:local` before and after.
- Drag gaps: word bank above the text, gap states (2026-12-04, ad hoc, owner). In a "Drag words
  into gaps" exercise (`slots`, `input: "drag"`) the word bank moves from under the sentence to
  above it. The instruction is not a field of its own, so the prompt's text before the first gap, up
  to its first blank line, else up to its first line break (`splitSlotsLead`,
  lib/lessonPlayer/slotsLead.ts; the line-break fallback and its trade-off are docs/decisions/0287),
  stays above the bank as the instruction, at the prompt's `leading-8`. With no line break before
  the first gap, the bank sits above the whole prompt. "Clear" stays under the sentence. Before Check, an empty gap is a 2px dashed `border-brand` on `bg-card` (it was a
  1px `border-border`, 1.25:1 on the card, the same faint line the typed-gap entry replaced), a
  filled gap is solid `border-brand bg-brand-subtle text-brand-text`, a selected gap (empty or
  filled) adds `ring-2 ring-brand/30` (matching slots, 0258), and a chip held over a gap
  `ring-2 ring-brand`. After Check: green or red as before, now at 2px. Typed gaps are unchanged.
  Existing tokens; no new colours. Measured (local stack, `next dev` under the memory guard, Edge,
  a scratch version of `play-006-smoke/gaps-lesson` with the owner's six-gap exercise and a
  two-gap one with no instruction line, removed after): at 360 and 1280 the instruction, bank and
  message are in that order and the message starts "Kai, where are you?"; the no-instruction
  exercise has its bank first. Empty gap `2px dashed rgb(91, 63, 217)` on `rgb(255, 255, 255)`;
  selected empty gap fill `rgb(242, 240, 252)` with the ring; filled gap `solid rgb(91, 63, 217)`,
  fill `rgb(242, 240, 252)`, text `rgb(91, 63, 217)`; `scrollWidth/innerWidth` 360/360 and
  1280/1280, with a gap selected too. Not measured: dark mode, a phone, the drag (only taps were
  driven), `npm run budget:local` (not run: the renderer is a lazy chunk, and the machine had
  2,234 MB of free commit against the guard's 3,072 MB start minimum, docs/decisions/0285).
  **Revised same day (owner: the bank sat above everything in "Max and Kate argue", and the gap
  boxes touched the boxes on the lines above and below):** the instruction also ends at a single
  line break (above, 0287). A gap box is `min-h-8` (32px, `py-0`, `mx-0.5`) on a 44px line (the
  typed gaps' `leading-[44px]`, now one constant), with no "___" inside an empty gap: the dashed
  outline marks it, and its name stays "Gap N, empty". The empty gap's button carries a `::before`
  10px out sideways and 8px up and down, so its tap area is the whole box widened to 44px tall;
  a placed chip has none (0287: it is `touch-action: none`), so its target is the box's inside,
  28px tall. Both buttons are `self-stretch`: `h-full` did not resolve in the box. Checked state
  and its corner mark unchanged. Measured (local stack, `npm run dev` under the memory guard, Edge,
  a scratch course with `can-men-and-women-be-friends`' "Max and Kate argue" exercise and a two-gap
  control whose first gap is on its first line, removed after), at 360 and 1280 alike:
  - before: box 44.0px, line pitch 44px (`leading-8` grown by the box), 0.0px between boxes on
    neighbouring lines, the empty gap's button 60.0x24.0px (taps on the box's padding missed it);
  - after: box 32.0px, line pitch 44px, 12.0px between boxes on neighbouring lines, empty-gap tap
    area 80x44.0px; neighbouring rows' tap areas 0.0px apart (they touch, no overlap); a tap 5px
    above or below each of the six empty boxes hits that gap, 7px out hits the text or the
    neighbouring row's gap; placed chips 28.0px tall, 16.0px apart between rows;
  - order: instruction bottom 435 / bank 447-561 / "Max: Okay" top 573 at 360 (426 / 438-500 /
    512 at 1280); the control's bank above its text, with only the "Exercise 2 of 2" pill above it;
  - states: empty `2px dashed rgb(91, 63, 217)` on `rgb(255, 255, 255)`, no text; selected fill
    `rgb(242, 240, 252)` with the ring; filled `solid rgb(91, 63, 217)` on `rgb(242, 240, 252)`;
    checked `rgb(167, 243, 208)` border on `rgb(236, 253, 245)` with its mark;
  - `scrollWidth/innerWidth` 360/360 (`npm run viewport360`, and in every state) and 1280/1280.
  Not measured: dark mode, a phone, a drag (taps only), a placed chip long enough to wrap at 360,
  `npm run budget:local`. Do not put the bank back under the sentence, do not draw an empty gap
  with `border-border`, and do not give the placed chip the tap extension without redoing 0287.
- Drag gaps: one tap removes a word, "Clear all" (2026-12-04, ad hoc, owner, docs/decisions/0288),
  REVISING the 2026-12-04 "Drag gaps" entry's "selected (empty or filled)" state: only an empty gap
  is ever selected now. One tap on a placed word (or Delete / Backspace while it has focus, named in
  `aria-keyshortcuts`) sends it back to the bank, selects its gap and focuses it, so the next bank
  tap refills that gap. The word's label is `"<word>" in gap N. Tap to remove, or drag to move`.
  A drop that fills the selected gap ends the selection. The empty gap's button carries
  `aria-pressed`. The per-gap "Clear" button that appeared under the sentence while a filled gap was
  selected (`text-xs text-muted-foreground`, 1px `border-border`) is gone, with
  `alliengllCopy.player.clear`. The action row is `mt-2 flex items-center justify-between gap-3`:
  Check (`SUBMIT_BUTTON_CLASS`, 44px) on the left, "Clear all" (`OUTLINE_CTA_CLASS`, 48px, a
  `RotateCcw` icon, plus `cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`) at the
  far right. Clear all is disabled while nothing is placed, absent after Check, and returns every
  word, ends the selection and focuses gap 1. Typed gaps, matching and the bucket renderer are
  unchanged. Existing classes and tokens; no new colours. Measured
  (`scripts/drag-gaps-remove-local-run.ts`: local stack, `next build` + `start` under the memory
  guard, a scratch course with the owner's "Max and Kate argue" exercise and a two-gap control,
  removed after):
  - `npm run viewport360 --expect="Clear all"` 360/360, and `--width=1280` 1280/1280.
  - Edge, `scrollWidth/innerWidth` with the card height (360 / 1280): nothing placed 360/360, 816 px
    / 1280/1280, 564; some placed (3 of 6) 764 / 564; all placed 758 / 558; after one tap on
    "said" 764 / 564 (gap 3 empty, selected and focused, "said" in the bank); after Clear all 816 /
    564 (focus "Gap 1, empty"); after Check 710 / 510, both buttons gone. The card's height moves
    with the bank's rows only. The action row stays put in every unsubmitted state: Check x 33-118,
    Clear all x 202-327 at 360; 325-410 and 830-955 at 1280.
  - Clear all's contrast from computed colours: light text 19.80:1, 2px border 16.61:1 on
    `rgb(255,255,255)`; dark text 17.18:1, border 15.90:1 on `rgb(23,23,23)`.
  - Edge mouse at 1280: "attractive" dragged from gap 1 onto gap 2 moved there ("saying" to the
    bank); "said" dragged 50px away and back onto gap 3 stayed, the bank unchanged.
  - Edge keyboard: Space keydown on a placed word started dnd-kit's keyboard drag (`aria-pressed`
    true); after the keyup the word was still in its gap, so no click leaked. Enter: the same.
    Escape cancelled both. Delete on "mean" removed it and focused "Gap 4, empty". Enter on Clear
    all emptied every gap and focused "Gap 1, empty".
  - Touch at 360: a quick tap on "said" removed it and selected gap 3 in WebKit (iPhone 13) and
    Chromium (Pixel 7). Chromium only: a 350 ms press on "mean", moved 30px out and back and
    released on its own gap, left every word in place (captured by the PointerSensor, not the
    TouchSensor); a 60px swipe up in 6 steps of 16 ms starting on "just" removed no word by click,
    but was taken as a drag: "just" moved from gap 5 to gap 4 and "mean" went to the bank, and the
    page did not scroll (scrollY 276 -> 276). The sensors and `touch-action: none` are unchanged by
    this change; that behaviour was not re-measured on the old code. Proposed as a card.
  - `npm run budget:local` before / after: true-or-false 274,293 / 274,296 B of 268 KB,
    applied-practice 302,906 / 302,909 of 296 KB, `/courses` 180,282 / 180,301, the course pages
    180,770 / 180,783; every other route identical; all within budget.
  Not measured: WebKit long-press and swipe (Playwright has no touch-move API there,
  e2e/touchDrag.ts), a real phone, dark mode beyond the contrast figures, a screen reader. The
  jsdom test covers the click swallowed after a pointer drag (with a sub-5px press as its control);
  a jsdom drag ONTO another gap was not written (dnd-kit's collision needs mocked rects for every
  gap), and the browser run above covers it. Do not bring back a control that appears inside the
  card to remove one word, do not put Clear all next to Check, and do not add a click guard after
  a drag without a measurement that a click leaks (0288 Decision 5).
- Drag chips: a swipe scrolls the page, a hold drags (2026-12-06, PLAY-023, docs/decisions/0292),
  REVISING the 0288 entry's "`touch-action: none`" and 0287's tap-area reasoning for placed chips. On a
  phone a swipe that starts on a placed gap word, a bank chip, an ordering handle or a matching chip
  now scrolls the page and leaves every placement as it was; a 200 ms hold then a move still drags.
  Cause: dnd-kit's `PointerSensor` takes touch pointers, so the sensor hook uses `MouseSensor`, and the
  draggables carry `touch-action: manipulation` instead of `none`. No visual change. Measured (local
  stack, Chromium Pixel 7 at 360, `scripts/touch-swipe-local-run.ts`): before, all four swipes captured
  by the PointerSensor with scrollY unchanged and the card changed; after, TouchSensor, scrollY +45 each,
  card unchanged; hold control drags on all four; `npm run viewport360` 360/360 and 1280/1280. Not
  measured: WebKit, a real phone, the sort-bucket renderer in a browser. Do not put `touch-action: none`
  or a `PointerSensor` back on a lesson chip.
- Catalogue: three columns from `lg` (2026-12-06, ad hoc, owner: "cards look too large, 3 in a
  row, maybe 20% smaller, keep the description uncut"), REVISING the 2026-11-28 "Catalogue cards span
  the column" entry's two-column `lg` grid (its phone and `sm` card stand). `/courses`' grid is
  `lg:grid-cols-3 lg:gap-5`, and `CatalogueBrowser` passes `CourseCard` a new `compact` prop, which
  from `lg` only sets `lg:p-3 lg:gap-3`, the title `lg:text-lg`, the summary `lg:text-sm` with
  `lg:line-clamp-7`, the lessons line `lg:text-xs` and "Open course" `lg:text-sm`; `sizes` gives
  310px at `lg`. The landing's dino stage does not pass it and is unchanged. Seven lines is what the
  200-character subtitle cap takes at this width (measured: the 200-character summary is 7 lines),
  so no current summary is cut. Existing classes and tokens; no new colours. Measured (`npm run dev`
  against hosted, read only, Edge, the 10 listed courses): at 1280 and 1440 cards 317 px wide
  (were ~484), cover 289x163, rows 435 / 445 / 486 / 450 px, 3 per row, 0 summaries clipped (2 at a
  six-line clamp before raising it to 7); `scrollWidth/innerWidth` 1280/1280, 1440/1440, 360/360
  (EN and RU), and 360 unchanged (card 328 px, 0 clipped). Not measured: dark mode, a phone,
  `npm run budget:local`.
  **Extended same day (owner: "fix the 768px range too"):** from `sm` to `lg` (the one-column
  horizontal card) the `sm:line-clamp-4 sm:text-base` summary cut 8 of 10 at 768. With `compact` the
  summary is now `text-sm` at every width with one `sm:line-clamp-7` (the separate `lg` clamp is
  gone). The text column is 285 px from 640 to 1023 (measured at 640, 768 and 1023), where the
  200-character summary needs 6 lines. Measured the same way: 0 of 10 clipped at 640, 768 and 1023;
  768 card heights 210 to 313 px (were 246 to 325); `scrollWidth/innerWidth` 640/640, 768/768,
  1023/1023; 1280, 1440 and 360 unchanged from above. Do not lower the clamp below 7, or put the
  summary back at `text-base` from `sm`, without lowering the subtitle cap.
- Studio course lists: filters (2026-12-07, ad hoc, owner). Studio only.
  - **`/studio/courses`** gains a filter row under the header, in the review queue's look
    (`ui/select`, two columns at 360px, URL-driven, `router.push`):
    - Status: All statuses / Published / Draft.
    - Sort: Title A–Z (the old order and the default) / Newest first / Oldest first.
    - Created: any time / in the last 7, 30 or 90 days / in the last 12 months. These are rolling
      windows, so the answer doesn't depend on a time zone.
    - Each row's meta line adds "· Created <date>" (`LocalTime dateOnly`, the editor's zone) and now
      wraps (`break-words`).
  - **`/studio/catalogue`** gains one Status Select: All courses / Published / Draft / Listed /
    "Published, not listed". The last leaves drafts out, since a draft can't be listed. No creation
    date here (owner).
  - **Both pages:**
    - While anything is picked, "Showing N of M" and a "Reset filters" link (`text-brand-text`,
      `min-h-11`) sit under the row.
    - When nothing matches, a dashed box says so and links to the reset.
    - The row is absent while the list is empty.
    - Filters are parsed and applied on the server (`lib/studioCourseFilter.ts`, unknown values fall
      back to the defaults), so the client never re-filters with its own clock.
  - **`CoursesListView` no longer sits whole inside `WriteArea`.** Only "New course" and its dialog
    do, so a lapsed seat keeps the filters (TCH-008: filters stay enabled).
  - Existing classes and tokens; no new colours.

  Measured (local stack, `npm run dev`, a scratch admin, deleted after; 13 courses: 5 drafts, 8
  published, 7 of them listed):
  - `npm run viewport360` 360/360 on `/studio/courses` (default), `?status=published&created=7d&sort=newest`
    ("Showing 1 of 13"), `?status=draft` ("Showing 5 of 13"), `/studio/catalogue`, `?status=unlisted`
    ("Showing 1 of 13") and `?status=listed` ("Showing 7 of 13"). The counts match a SQL count of the
    same buckets.
  - Edge, document and Studio's `main`: 360/360 and 360/360 at 360, 1280/1280 and 1024/1024 at 1280,
    on both pages loaded and in both no-match states. The no-match states were reached by backdating
    the drafts and listing the unlisted course, restored after.
  - Picking Status → Published, then Sort → Newest first, gave
    `/studio/courses?status=published&sort=newest`, "Showing 8 of 13", rows newest first, and 360/360
    on both measures. Reset filters went back to `/studio/courses` with no count line.

  Not measured: dark mode, a phone, a lapsed seat's banner with the row.

  Do not put the filter row inside `WriteArea`, and do not filter on the client.

  **Title search added the same day (owner).** `/studio/courses`' filter row opens with a full-width
  `role="search"` form:
  - a `type="search"` box ("Search by title", `min-h-11`, the New course dialog's input classes,
    `focus:border-brand`, at most 120 characters);
  - a 44px outlined icon button (`Search`, named "Search") beside it.

  Behaviour:
  - It submits on Enter or the button, not per keystroke: one request per search, and no URL update
    racing text still being typed. The value goes to the URL as `q`.
  - The match is case-insensitive, on any part of the title, with runs of spaces treated as one.
  - The box follows `q` when it changes from outside: Reset filters empties it, Back refills it.
  - The Catalogue page has no search.

  Measured (local stack, `npm run dev`, Edge, a scratch admin deleted after, the same 13 courses):
  - `"  THE  "` + Enter gave `?q=THE` and "Showing 2 of 13" (2 rows, both titles containing "the").
  - Adding Status → Draft gave `?q=THE&status=draft` and 1 row.
  - `zzzz` via the button gave the no-match box.
  - Reset emptied the box (13 rows); Back restored `zzzz`.
  - A 150-character query was held at 120.
  - Every step 360/360 with `main` 360/360 at 360, and 1280/1280 with `main` 1024/1024 at 1280.

  Not measured: dark mode, a phone's keyboard "search" key.
- B1+ level (2026-12-07, ad hoc, owner, docs/decisions/0294). A course may be B1+, between B1 and B2.
  - The catalogue's Level group gains a "B1+" chip between B1 and B2, shown only while some course
    carries it, like every chip.
  - The course card's yellow level pill and the course hero read "B1+".
  - Studio's level selects (course editor, New course, import form) list it between B1 and B2.
  - The filter link is `?level=B1%2B`.
  - No new classes or tokens.

  Measured (local stack, `npm run dev`, one published course set to B1+ and restored after):
  - `npm run viewport360` 360/360 on `/courses?level=B1%2B` and on the course page; 1280/1280 on
    `/courses?level=B1%2B`.
  - In Edge at 360: the chip read "B1+ 1" and was unpressed. A tap pressed it and set
    `?level=B1%2B`, leaving 1 card. After a reload it was still pressed.

  Not measured: the Studio selects in a browser (they list `CEFR_LEVELS`; saving B1+ through
  `update_course` is in `supabase/verify/122`), dark mode, a phone.

  Do not write a level into the filter URL unencoded.
- AI feedback: shorter disclaimer and notebook line (2026-12-08, VOICE-022, docs/decisions/0295),
  REVISING the PROG-015 entry's line under a finished feedback (0242). The disclaimer under every
  AI feedback reads "This feedback is made by AI from your recording. It can make mistakes. It is
  not a grade."; the notebook's English lead says the same for several recordings. The line under a
  finished feedback is now one link, "Saved to your notebook ✓" (owner's pick of the two the notes
  doc offered), in the old link's classes (`text-brand-text`, `min-h-11`, underline on hover), the
  ✓ `aria-hidden`; the sentence before it and the arrow are gone. The course-complete card's
  notebook line and the Russian lead are unchanged. Existing classes and tokens; no new colours.
  Not measured at 360px: the line is shorter than the one it replaces, inside the same card. Do not
  drop the link from the line: it is the lesson's way into the notebook.
- Sort into groups: a placed statement is framed in violet (2026-12-08, PLAY-026, docs/decisions/0296).
  Before Check, a statement chip inside a group takes the matching slot's filled look (0258):
  `border-brand bg-brand-subtle/40`. A chip in the pool keeps `border-border bg-card`. The selected
  chip, in the pool or in a group, is `border-brand bg-brand-subtle ring-2 ring-brand/30`, so
  selected and placed differ by the 2px ring as well as the fill. After Check the right/wrong
  borders, fills and marks are unchanged, wherever the chip sits. Existing tokens; no new colours.
  Measured (`scripts/sort-placed-local-run.ts`: local stack, `next build` + `start`, a scratch course
  with the notes doc's exercise, removed after; Edge; values read 400 ms after each tap, past
  `transition-colors`):
  - `npm run viewport360` 360/360, and `--width=1280` 1280/1280.
  - Light, 360 and 1280 identical: pool border 1px `rgba(0, 0, 0, 0.1)`, fill `rgb(255, 255, 255)`,
    no ring; selected border `rgb(91, 63, 217)`, fill `rgb(242, 240, 252)`, ring 2px brand at 30%;
    placed border `rgb(91, 63, 217)`, fill brand-subtle at 40%, no ring; placed + selected as
    selected; checked right `rgb(167, 243, 208)` on `rgb(236, 253, 245)`, wrong `rgb(254, 202, 202)`
    on `rgb(254, 242, 242)`, no ring.
  - Dark, 360 and 1280 identical: pool border `lab(15.204 0 0)` on `lab(7.78 0 0)`; selected border
    `rgb(91, 63, 217)` on `rgb(43, 35, 81)` with the ring; placed border `rgb(91, 63, 217)`,
    brand-subtle at 40%; checked right and wrong the success and destructive dark sets.
  - `scrollWidth/innerWidth` 360/360 and 1280/1280 in every state.
  Not measured: a phone, Safari, a drag (taps only). Do not put `border-border` and `border-brand`
  in one class string again: which one wins is CSS order, not intent.
- A finished lesson reads as finished (2026-12-08, PLAY-024, docs/decisions/0297), REVISING the 0270
  "Lesson sidebar: framed cards and chapter states" entry's "Do not draw a theory-only chapter as done
  without data that it was read" and the 0079 D5 strip's "score % once every exercise is answered".
  - Sidebar: a chapter with no exercises draws the done circle (screen-reader label "Done") once the
    lesson is complete, every exercise answered (0143). Mid-lesson it keeps the empty ring. A chapter
    with exercises, and a lesson with no exercises, are unchanged.
  - Strip: the figure beside the bar is always "answered/total", also after the last answer. The score
    stays labelled in the completion card ("Your score", or "This lesson: X%" on the course-complete
    card).
  Existing classes and tokens; no new colours. Measured (`scripts/theory-chapter-done-local-run.ts`,
  local stack, Edge, anonymous, old code then new): `npm run viewport360` 360/360 and 1280/1280 on the
  fresh lesson; finished, strip "100%" before and "1/1" after, the closing theory chapter `todo` before
  and `done` after, 360/360 and 1280/1280. `npm run budget:local`: true-or-false 272,210 / 272,204 B,
  applied-practice 300,914 / 300,908, every other route identical. Not measured: a phone, dark mode, a
  signed-in learner (same component). Do not put a bare percentage beside the bar, and do not mark a
  theory-only chapter done mid-lesson without a signal that it was read.
- A returning learner's answers come back; "Retake lesson" (2026-12-08, PLAY-025, docs/decisions/0298),
  REVISING the 0088 "Your best" entry (signed-in only, exercises empty) and PLAY-019's "inputs stay
  empty" (0210). Coming back to a lesson on the same version shows each exercise's LATEST answer in the
  checked state, exactly as after Check (marks, "Correct: …" notes, "Why?", controls disabled), for
  every item type; the pill turns answered and the strip counts it. "Answered before" stays only on an
  exercise whose latest answer cannot be restored. The "Your best" note now shows to signed-out
  learners too, and while the page has answers it reads "Your last answers are below. Retake the
  lesson to try to beat it: your best score is kept." with a "Retake lesson" text button under it
  (`RotateCcw`, `min-h-11`, the note's `text-brand-text`, underline on hover, the brand focus ring).
  The completed card gains an outlined "Retake lesson" (`OUTLINE_CTA_CLASS` + `cursor-pointer`,
  `RotateCcw`), centred under the yellow card or the course-complete card. Retake empties every
  exercise (fresh shuffle), scrolls to the top and focuses the lesson title; the strip reads 0/N, the
  note keeps the best, voice and writing cards are untouched, and a reload in that browser stays empty
  (`alliengll.retake.v1`). The answer review includes restored answers. English lesson chrome;
  existing classes and tokens, no new colours. Measured at 360px in WebKit and Chromium
  (`e2e/lessonRestore.spec.ts`, signed out and signed in, the seeded all-types `restore-lesson`):
  `scrollWidth/innerWidth` 360/360 returned, after Retake and reloaded; `npm run viewport360` 360/360
  fresh and restored, 1280/1280 restored. `npm run budget:local`: true-or-false 272,204 → 273,745 B of
  274,432, applied-practice 300,908 → 302,502 of 303,104, every other route identical. Not measured: a
  phone, dark mode. Do not restore the best attempt instead of the latest (the owner's choice), do not
  delete attempts on Retake, and do not fire `lesson_complete` from restored answers.
- A notebook fix opens why it was a mistake (2026-12-08, PROG-025, docs/decisions/0300, migration 123
  applied to the local stack only, not to the hosted project). On `/my/notebook`, Fixes tab, a fix
  that has an explanation gets a native `<details>` under "Better", closed on every load. Its
  `<summary>` has ExplanationDisclosure's look (`text-xs font-medium text-muted-foreground`, dotted
  underline, `min-h-11`, the brand focus ring) and reads "Why?" / «Почему?», then "Hide" / «Скрыть»
  while open (CSS `group-open/why`, no client JS). The panel is `bg-muted text-muted-foreground
  text-xs`, `lang="en"`, and keeps line breaks. A fix without one renders exactly as before. Studio's
  linked-student notebook (`/studio/learners/[userId]`) shows the same text open, as a muted "Why: …"
  line under "Better". Existing classes and tokens, no new colours. Measured with `npm run
  viewport360` on the local stack, a 300-character explanation with a 70-character unbroken word,
  signed in as the seeded learner, `/my/notebook?tab=fixes`: EN closed 360/360, EN open
  (`--open`, "opened 1") 360/360, RU closed 360/360, RU open 360/360. Studio as a temporary linked
  teacher (removed afterwards), folds opened ("opened 2"): 360/360. Not measured: a phone, dark mode,
  1280px. Do not show the explanation open on the learner's page (the partner asked for "tap and
  open", like the feedback), and do not drop the fold for a fix without one: there is nothing to
  open.
- AI feedback: the visual refresh from the partner's mockups (2026-12-08, VOICE-023,
  docs/decisions/0302), SUPERSEDING the look in the VOICE-014 entry "AI feedback under a voice take"
  and VOICE-022's notebook line. `AnalysisResult`, so the lesson panel, Studio and the before/after
  screen alike. Top to bottom: a headline chosen from stored fields (round icon; a final is a filled
  `bg-brand` panel) over the summary; count tiles with a FIXED colour each (Strong phrases success, To
  fix warning, Hesitations muted, Lesson phrases brand with a segmented bar), which never changes with
  the number, "was N" under it on a compared take; a first take then shows "One thing to fix" (amber
  card, the quote struck through, the correction with its changed words marked, "See N more to fix"),
  "What you said", the lesson phrases as chips (ticked, "almost" with what was said, dashed for not
  used); a compared take shows the goal from the first recording (amber, status pill), "Then and now",
  the fix, phrases, words; then "How it sounds", the goal or next step in a violet card. Transcript
  marks: strengths green, errors amber, lesson expressions violet, hesitations grey. The panel ends
  with "Open notebook ›" over the disclaimer. The off-task card keeps no headline, praise or counts
  (0262). Tokens only. Measured on the local stack, 360px and 1280px, light and dark, every
  disclosure open: `scrollWidth/innerWidth` 360/360 and 1280/1280 on the lesson (first, final,
  interim, partly, off-task), Studio's analysis page and `/runs`; `npm run viewport360` 360/360 on
  both lesson fixtures. `npm run budget:local`: a voice lesson with feedback 368,551 → 370,576 B,
  `/runs/…f1a1` 176,557 → 178,692 B, the free lesson unchanged. Not measured: a phone, a real
  provider's analysis. Do not recolour a tile by its value, add "fewer/more" praise, or give the
  off-task card a headline.
- The dinosaur is the owner's furry one (2026-12-09, ad hoc, owner, docs/decisions/0303), SUPERSEDING
  the outlined drawings in the hero comic (0165, 0168), the talking dino (0277), the game (0278) and
  the 2026-12-02 "Site icon is the dinosaur's head" entry. Hero comic: the open-mouth dinosaur with
  three live-text "blah" / "бла" bubbles, and the closed-mouth one with its own ground shadow (the
  dashed line under it is gone). Talking dino: the same 150 px, now 124 px tall, so the stage is `h-80` (was
  `h-72`), the bubble sits above the head (`bottom-[134px]`) and the crossed-out pill lower. Bob,
  blink, tail wag, drop and bubble pop are kept; five spikes flash, not three; the eye's glints turn
  toward the pointer. Game: 110 x 91 on the unchanged hit box. In dark mode a 1 px light edge keeps
  the black shoes visible; the fur does not change colour. Icon: the new head on the same yellow.
  Measured on the local stack (dev server, Edge), `/` and `/dino`: `scrollWidth/innerWidth` 360/360
  (EN light, RU dark) and 1280/1280 (RU light, EN dark); an 80-character phrase of ordinary words
  clears the Pause button. `npm run budget:local`: `/` 197,800 B of 202 KB, phone 190,723 of 194 KB,
  `/dino` 180,240 of 189 KB. Not measured: a real phone, Safari. Do not inline the SVGs (3,900 strokes
  each), and do not recolour the fur per theme.
- Hero comic: a big dinosaur over a tiny one, no bubbles; site icon 1.6x smaller (2026-12-09, ad hoc,
  owner, docs/decisions/0303 "Changed the same day"), CHANGING the hero comic and the icon of the
  entry above. Comic: the sizes are the joke (people overrate their English), so the upper dinosaur
  fills its cell and stands taller than "English in my head", and the lower one is tiny, its top
  below the last line of "English I speak". The "blah" and "uhh... um" bubbles are removed; the
  crossed-out pill beside the talking dino stays. Icon (tab and iOS): head and shoulders with yellow
  around them, not the head filling the tile. Measured on the dev server (hosted Supabase, Edge),
  `/`: `scrollWidth/innerWidth` 320/320, 360/360 (EN light, RU dark), 640/640, 768/768, 1024/1024 and
  1280/1280 (RU light, EN dark); at each, the upper dinosaur's top is above its caption's first line
  and its feet below the last, and the lower one's top is 5 to 22 px below its caption. Icon looked
  at at 16, 32 and 120 px. Not measured: a real phone, Safari. Do not even out the two sizes or put
  words back in the drawings.
- Bold in lesson text; a gap exercise's instruction is semibold; callout highlights take the callout's
  colour (2026-12-10, ad hoc, owner, docs/decisions/0305), CHANGING the mark buttons of the 2026-11-21
  rich-text entries (0233, 0234) and the instruction style of "Drag gaps: word bank above the text"
  (2026-12-04, 0287). Bold: a fifth mark, `<strong>` at 700, with a button before Em (lucide's Bold
  icon) and Ctrl/Cmd+B in every rich-text field; the A and B buttons carry their highlight's solid and
  dashed underline, because Bold draws as a "B" too. Gap exercises: the instruction (the prompt's
  first paragraph or line before the first gap) is its own line in `PROMPT_TEXT_CLASS` for typed and
  drag gaps alike, like the other five layouts. Callouts: inside a Tip, Note or Warning, highlights A
  and B are green, violet or amber (`app/globals.css`, "Callout highlights") with the box's `-border` token at 30% as the
  tint; elsewhere they stay violet and grey. A is still solid and B dashed. The boxes are unchanged.
  Existing tokens only. Measured on the local stack (dev server, Edge), a scratch lesson, removed
  after: `scrollWidth/innerWidth` 360/360 and 1280/1280, light and dark, and 360/360 in Studio with a
  field open; instruction 14px/600 at 360 and 16px/600 at 1280 over 400 text. Text on its tint and
  underline on the box: tip 4.86 and 5.21, note 5.67 and 5.90, warning 4.55 and 4.84 in light; 6.31 and
  7.04, 5.25 and 5.53, 6.93 and 7.70 in dark. Not measured: a real phone, Safari. `npm run
  budget:local`: every route within budget, true-or-false 273,746 → 273,783 B of 274,432. Do not raise
  the tint past 30%, and do not write `[data-mark=mark_a]` in a Tailwind class: it matches nothing
  (0305).
- Free access: an admin page in Studio and the page a pass link opens (2026-12-10, ad hoc, owner,
  docs/decisions/0307, migration 125). `/studio/access`, admin only, under Admin in the sidebar with
  lucide's Gift icon: two cards side by side from `lg`, By email and By link, then the list, live
  passes first. State pills: Has access (brand), Link not used yet (warning), Link expired and
  Revoked (muted). Revoke asks first, in the author seats page's dialog. The link is shown once, in
  the card that made it. `/pass/[token]` is the join page's layout (0148): the grid paper, one panel,
  one action, EN/RU from the saved choice with no toggle. It claims on a button, never on load, so a
  link preview cannot spend the link. Every state but the offer puts its message in the heading.
  Existing tokens and classes only. Measured at 360px on the local stack (dev server, Edge):
  `scrollWidth/innerWidth` 360/360 for Studio empty, link created, active and the Revoke dialog, and
  for the pass page signed out, signed in, claimed and revoked (RU) and used, not valid and already
  has a pass (EN). Not measured: the expired state (the revoked one's layout), dark theme, a real
  phone. The learner copy is pending owner/partner review.
- Someone signed in skips the landing (2026-12-11, ad hoc, owner, docs/decisions/0308), CHANGING where
  `/` leads in "Studio entry points" (0117) and the wordmark of the English top bar. `/` sends a
  signed-in learner to `/my` and an editor to `/studio`, after a sign-in and on every later visit.
  `/?view=landing` still shows them the landing: Studio's "View site" and the English error page's
  "Home" use it, because a plain `/` would lead an editor back to Studio and a learner back to a `/my`
  that had just failed. The "Alina Cher" wordmark goes to `/my` when signed in, for an editor too. The
  empty courses box on `/my` gains "Start for free" / «Начать бесплатно» to the onboarding quiz, as the
  landing's primary button, with "Browse courses" as the outline one beside it. Existing classes only.
  Measured on the local stack, WebKit and Chromium phones: `scrollWidth/innerWidth` 360/360 for the
  empty box, EN and RU. Not measured: dark theme, a real phone. Do not point "View site" at a plain `/`.
- Notebook rows use their width: `/my/notebook` Fixes, Phrases and To try (2026-12-11, ad hoc, owner,
  docs/decisions/0309), CHANGING the row layout of PROG-014 and PROG-016 and, from `lg` up, PROG-025's
  fold (0300). From `lg` a fix has two columns: "You said" over "Better" on the left, and on the right
  the explanation, open, in a `bg-muted` panel that starts with a semibold "Why?" / «Почему?». Below
  `lg` the explanation stays behind the "Why?" fold, closed on load. The explanation and the "Why?"
  label are `text-sm`, the explanation in `text-foreground` (both were `text-xs` muted). The quote is
  struck through, and the correction's changed words are marked `bg-brand-subtle text-brand-text`, as
  the AI feedback card marks them (0302). On Phrases and Fixes the course · lesson line shares its line
  with Edit and Delete, which stay together; it takes its own line when under 10rem is left. The
  confirmation and the edit form still open under it at the row's full width. To try is two phrases to
  a line from `lg`. The summary card is unchanged. Existing classes and tokens, no new colours, no
  client JS for the fold. Row heights on the same fixture rows, before → after: a fix with a two-line
  explanation 197 → 129 px at 1280 (with the explanation now showing) and 193 → 173 at 360; a fix
  without one 149 → 125 and 185 → 173; a 500-character explanation 197 → 289 at 1280. Measured on the
  local stack (dev server, Edge), EN and RU, light and dark: `scrollWidth/innerWidth` 360/360, 768/768,
  1024/1024 and 1280/1280 on all three tabs, and on Phrases and Fixes with every fold and confirmation
  open; the edit form 360/360 and 1280/1280, light only. `npm run budget:local` `/my/notebook`
  173,624 B of 180 KB. Not measured: a real phone, Safari, a screen reader. Do not put the explanation
  back behind a tap from `lg`, and do not open it by default below `lg`.
- Audio clips count toward done in the lesson (2026-12-11, PLAY-027, docs/decisions/0310, 0312),
  REVISING the 0297 "A finished lesson reads as finished" entry's sidebar rule and the 0079 D7
  completion card.
  - A clip counts once 80% of it has actually played (under 10 s: on `ended`); a "Listened" line then
    shows under it: `text-xs font-medium text-success` with a 14px `Check`, English only.
  - Strip and sidebar count steps, exercises plus clips; the counts' screen-reader label reads "done"
    ("all done" on a finished chapter, "Done" on a done row). A chapter with exercises or clips is
    done when all of them are; one with neither keeps the 0297 rule. A lesson with clips and no
    exercises now has a strip.
  - Completion card: until every step is done it is the neutral card, headed with what is left ("1
    exercise and 2 audio clips left", "1 audio clip left"), body "Answer every exercise and listen
    to every clip to finish the lesson." "Lesson complete", the score, "Retake lesson" and the
    sign-up offer appear only once every step is done; never a score card before completion.
  Existing classes and tokens; no new colours. Measured (`scripts/audio-done-local-run.ts`, local
  stack, Edge, anonymous and signed in): `npm run viewport360` 360/360 and 1280/1280; every state
  (fresh, after a scrub, after a listen, after the exercise, after the last clip, after a reload)
  360/360 and 1280/1280. `npm run budget:local`: true-or-false 273,900 -> 274,683 B (budget raised to
  269 KB by the owner, 0312). Not measured: a real phone, Safari's played ranges, dark mode. Do not
  count a scrub as a listen, and do not show the score before every clip is heard.
- Writing task: the AI check on the card, and the example after it hidden (2026-12-12, WRITE-010,
  docs/decisions/0313, migration 129 on the local stack only), EXTENDING the WRITE-001 and WRITE-002
  "Writing task" entries. Everything below shows only while `WRITING_ANALYSIS_MODE` is `on`; with it
  off the card and the lesson are as those entries describe.
  - Lesson and the author's preview: a `self_check` that directly follows a writing task is not drawn
    (`lib/writing/hiddenExample.ts`); a self-check with anything between it and the task stays.
  - At the foot of the card, below the practice note or the send area, and under the teacher's
    feedback once an answer is locked: a `SUBMIT_BUTTON_CLASS` "Check with AI" with a `Sparkles`
    icon, disabled while the text is empty, over a muted `text-xs` "One AI check per task. It reads
    your text as it is now." On a ticked task it sits under Send, a separate button.
  - A visitor (and the preview) gets the voice task's sign-in box instead (`bg-brand-subtle`,
    `text-brand-text`): "Sign in to check your text and get AI feedback on it.", a "Sign in to check"
    button to `/login?next=<lesson>#writing-card-<block>`, and "You'll come back to this task…".
  - Once pressed, the button is replaced by a bordered `bg-card` box with the "AI feedback" pill
    (the voice panel's): "Reading your text…" with the pulsing dot; after five minutes of polling,
    the stalled line; a failed check "We couldn't check your text. It doesn't count towards your
    limit." with "Try again"; the daily cap a `bg-muted` line naming the local time ("…after
    18:30"); the switch gone off a `bg-muted` line; a failed request the card's `destructive-subtle`
    line and the button again. A stored check is shown on reload with no button.
  - The result, in the voice feedback's look (VOICE-023, 0302) with no tiles or counts: a round-icon
    headline ("Nice work!" success / "Good start! Now finish the task" brand) over the summary; "One
    thing to fix" (amber card, the quote struck, the correction's changed words marked, "See N more to
    fix"); "Your text" in a bordered box with errors (amber, wavy underline) and strengths (green,
    solid underline) as `<mark>` runs and a key, not tappable, since every error is listed in full
    above; "What worked" (`bg-success-subtle` cards: quote and note); "Your text, corrected" in a
    `bg-muted` box; "Lesson phrases you used" as ticked green chips; the goal in the violet card; then
    the disclaimer "This feedback is made by AI from your text. It can make mistakes. It is not a
    grade." An off-task text gets one muted card, the text and the goal (0262's rule).
  Existing classes and tokens; no new colours. Strings in `lib/alliengll/writingCopy.ts` (English
  lesson chrome). Measured (`scripts/writing-check-local-run.ts`: local stack, `next build` +
  `start`, Edge, a 208-character text with a 150-character word, checks written with the service
  role, the pressed one failing on a refused key; nothing analysed or billed): visitor, empty,
  typed, checking, done, done with every disclosure open, off task, failed and daily cap all
  `scrollWidth/innerWidth` 360/360 and 1280/1280, the example not drawn in any; `npm run
  viewport360` 360/360 on the visitor and done states. `npm run budget:local`: true-or-false
  274,683 -> 274,963 B of 269 KB, applied-practice 303,440 -> 303,720 B of 297 KB, every other route
  unchanged within 50 B. With the check loaded by `next/dynamic` as its own chunk the same two routes
  were 276,911 and 305,668 B, over budget: one first-load chunk split in two. Not measured: the check
  beside Send at 360px (needs a cohort or linked route; a component test covers it), the stalled
  state, dark mode, a phone, a real provider's result. Do not load the check with `next/dynamic`
  without measuring a lesson route, and do not show the example while the check is on.
- Writing check: upgrades, and the result in Russian at A2 (2026-12-12, ad hoc, owner,
  docs/decisions/0313 Decisions 16-19, check-v2), EXTENDING the WRITE-010 entry above.
  - "To sound more natural" (B1 and B2 only), after "Your text, corrected": one `bg-brand-subtle`
    card per upgrade, the learner's words in quotes, an arrow, the better version in
    `font-semibold text-brand-text`, then the note. No amber, no strike-through, and not marked in
    "Your text", so an upgrade never reads as an error. Absent when there are none.
  - A result checked at A2 draws its box in Russian: the pill "Отзыв ИИ", the headlines
    ("Отличная работа!" / "Хорошее начало! Теперь доделай задание"), "Что исправить", "У тебя",
    "Ещё исправления: N", "Твой текст", the key "исправить" / "хорошо", "Что получилось", "Твой
    текст с исправлениями", "Фразы из урока в твоём тексте", "Цель на следующий текст" and the
    disclaimer "Этот отзыв написал ИИ по твоему тексту. Он может ошибаться. Это не оценка." The
    button and the states before a result stay English. Strings in `lib/alliengll/writingCopy.ts`
    (`checkResultCopy`); the Russian wording awaits the partner's review.
  Existing classes and tokens; no new colours. Measured with two real checks
  (`scripts/writing-check-real-run.ts`, local stack, Edge, every disclosure open): A2 (Russian box)
  and B1 (one upgrade) both `scrollWidth/innerWidth` 360/360. Not measured: 1280px, dark mode, a
  phone, a B2 text, two upgrades. Do not mark an upgrade in the learner's text or draw it in amber,
  and do not put the pre-result states in Russian without the level reaching the card.
- Studio learners: one card per person (2026-12-14, ad hoc, owner, docs/decisions/0314 Decision 1),
  SUPERSEDING the 0116 entry's "one card per learner × course × enrolment" (its filters, count,
  fields and privacy limits stand). `/studio/learners` draws one `rounded-2xl border bg-card` card
  per learner: the label linked to their page, the Linked pill, email · invite contacts, then
  "Came from: … · Last active: …" on one muted line. Under it, one line per course (and per run),
  each over a `border-t`: the course title, " · run" (or "Not in a run") muted, the Basic /
  Extended and Revoked pills inline, then a muted `text-xs` line "Opened N of M · Completed N of M
  · Recordings N sent, N answered", each stat `whitespace-nowrap` so a number never leaves its
  label (no Recordings without an enrolment, where it was "—"). The `dl` grid is gone. Existing
  classes and tokens; no new colours. Measured at 360px (local stack, the PLAY-006 editor also
  editing the COH-005 fixture; one learner in two courses and two runs of one, one in one run):
  `scrollWidth/innerWidth` 360/360 on all courses, filtered to COH-005, and a filter that matches
  nobody; 1280/1280 on all courses. Not measured: dark mode, a phone, a learner with an invite
  name, a revoked enrolment. Do not repeat a person's header per course: that is what made the
  page long.
- Studio Reviews: four tabs, and "AI · writing" (2026-12-14, ad hoc, owner, docs/decisions/0314
  Decisions 2-4), EXTENDING the WRITE-003 entry (Reviews tabs) and the VOICE-015 entry (the AI
  feedback list). `ReviewsTabs` is "Recordings | Written answers | AI · voice | AI · writing" (the
  same pill classes; at 360px the strip wraps to two rows). `/studio/voice` keeps its route; its
  tab is "AI · voice" and its `h1`, title and the detail page's back link say "AI feedback on
  recordings". The sidebar's Reviews entry is also active on `/studio/writing-checks`; its badge and
  where it opens are unchanged (a check needs no action).
  - `/studio/writing-checks`: the voice list's frame: "AI feedback on writing", one sentence, a
    muted line saying checks made before learners were told stay private, the Course Select (the
    voice list's `VoiceFilters` with a `basePath`), "Checked texts (N)", then one link row per
    finished check (`rounded-2xl border bg-card`, `hover:bg-accent`): the learner's label, course ·
    lesson, "Checked <time>". No state pill (only finished checks are listed). 25 per page with
    Newer / Older; a dashed empty box.
  - `/studio/writing-checks/[checkId]`: a back link, the learner and course · lesson header, the
    task in a card, then the learner's own result view (`WritingCheckResult`, read only, the checked
    text with its marks; at A2 its headings stay Russian, as the learner saw them) with the model and
    prompt version in a muted line. No Hide button. A check that is missing, unfinished, made before
    the cutoff or on a course the caller does not edit is a 404.
  Existing classes and tokens; no new colours. Measured at 360px (local stack, the PLAY-006 editor,
  28 finished checks copied from a real A2 check after the cutoff, one turned off-task):
  `scrollWidth/innerWidth` 360/360 on the list (page 1 "Checked texts (28)" and page 2), a course
  filter with no match, a detail, an off-task detail, and `/studio/voice` with the four-tab strip;
  1280/1280 on the list, a detail and `/studio/voice`. The real check made before the cutoff was not
  listed (28, not 29) and its detail URL answered 404. Not measured: dark mode, a phone, a B1 result
  with upgrades, the lapsed-seat banner's absence for a seat holder. Do not list a check the caller
  only owns (the course scope is explicit), and do not add a Hide control without its own card.
- In-app checkout: the buy page, the return page, and "Buy the course" on the course hero and the
  paid-lesson card (2026-12-14, PAY-006, docs/decisions/0317), EXTENDING "Gated lessons say how to
  get in" (PAY-001, 0136) and the course hero (0079, 0166). All of it shows only while
  `PAYMENTS_MODE` is on and the course is self-paced with an active `course_offers` row.
  - `/courses/[courseSlug]/buy`: the pass page's layout (0307): the grid paper, the band top bar,
    the "Checkout"/«Оплата» highlight pill and the course title as the `h1`, a one-line lead, then
    one `PAPER_PANEL_CLASS` form. In it: an error line (the onboarding quiz's destructive box) when
    `?error=` carries a known code; "Pay in" with one row per offer, EUR first and chosen (the
    quiz's option row, `has-[:checked]:bg-brand-subtle`, a native radio, the price in
    `font-display` beside "Card, PayPal or Apple Pay"); a muted line that cards issued in Russia
    aren't accepted yet; the receipt email (`paper-input`, prefilled from the account, required); a
    required consent checkbox (the sign-up form's checkbox); "Go to payment" (`OFFSET_CTA_CLASS`), a
    muted line naming lava.top, the in-app browser notice (`text-brand-text`, Instagram/Telegram
    only); "Back to the course" (`OUTLINE_CTA_CLASS`). No toggle; EN/RU from the saved choice.
    Already open to the viewer, or a pending order: the heading says so and the panel has one
    action (open the course / see the order's status) and a back link.
  - `/courses/[courseSlug]/purchase?order=`: the same frame; the state is the heading (open /
    waiting for confirmation / didn't go through / refunded); the panel shows the course title,
    "Amount:" and the price, one sentence and one action, plus "Back to the course" except when
    refunded. The pending state reloads itself every 5 seconds (a `<meta http-equiv="refresh">`, no
    client JS) and its panel is `aria-live="polite"`.
  - Course hero: "Buy the course · €19" / «Купить курс · 19 €» in `OUTLINE_CTA_CLASS`, on its own row
    under the CTA (the CTA and the anonymous "Continue" slot are untouched), wrapping, never
    truncated. Hidden when every lesson is already open to the viewer. Signed out, it goes to
    `/login?next=<buy page>`. On a course with no open lesson it replaces the "no free lesson" line.
  - Paid-lesson card: "Buy the course" (the player's `SUBMIT_BUTTON_CLASS`) leads; the author's
    "How to get access" link, when set, drops to the back button's subtle style; "Back to course"
    is unchanged. English, as all lesson chrome.
  Existing classes and tokens only; no new colours. Measured at 360px on the local stack
  (`npm run viewport360`, Edge, `next start` with payments on, the seed's play-006-smoke and
  pay006-buyer): `scrollWidth/innerWidth` 360/360 for the buy page's form (EN, RU), each of the five
  `?error=` codes (RU) and `unavailable` (EN), payment in progress (EN, RU) and already open (EN,
  RU); the return page paid, pending, failed and refunded (EN, RU each); the course hero with the
  link (EN); the paid-lesson card; the buy page with an Instagram user agent and its notice (EN, RU,
  a Playwright script). `npm run e2e` (WebKit and Chromium at 360) prints 360/360 on every page of
  the buy, cancel, pay, open, refund path. The RU course page of play-006-smoke measured 377/360
  with AND without the buy link (offers switched off for the control): the hero `h1` and CTA, a
  pre-existing overflow on that fixture, not this change. Not measured: dark theme, a real phone,
  lava's own page in the Instagram and Telegram in-app browsers. Learner copy pending owner/partner
  review; the consent line is a draft pending the adviser's wording (0317 Decision 1). Do not read
  the return page's state from lava's redirect, and do not add a "cancel and pay again" button
  (0317 Decision 2).
- Studio Sales page `/studio/sales` and "Purchased" in a linked learner's Course access
  (2026-12-15, PAY-007, docs/decisions/0319). Admin only, in the sidebar's Admin section between
  Free access and Costs (lucide `Receipt`); anyone else gets Studio's own 404. The free-access
  page's frame (0307): `h1` "Sales" and a muted lead, then two sections. **Prices**: one `CARD`
  per self-paced course (cohort courses are not listed), its title with an "On sale" pill
  (`bg-brand-subtle text-brand-text`) or "Not on sale" (muted), plus "Draft" when unpublished; a
  form of three `INPUT`s with `LABEL`s ("lava offer id" full width on a phone, then "EUR (€)" and
  "USD ($)" side by side, placeholder "Not sold"; one row of three from `sm`), "Save prices"
  (`PRIMARY_BUTTON`, disabled until something changes) and, when on sale, "Stop selling"
  (`SECONDARY_BUTTON`, the AlertDialog confirm). **Orders**: a muted "Kept so far" line (paid and
  partly refunded money per currency, net of refunds, before lava's fee), then one `CARD` per order,
  newest first, at most 200: course title and a status pill (Paid / Partly refunded brand, Awaiting
  payment / Started `bg-warning-subtle text-warning`, Refunded / Chargeback `bg-destructive-subtle
  text-destructive-text`, Failed / Cancelled muted); the amount (`formatPrice`, English), a partial
  refund's amount, the buyer's name and receipt email (`break-all`), "Deleted account" once both
  are gone; "Started <time> · paid <time>". Course access (TCH-009, 0164): an `other` row whose
  entitlement is a purchase shows a "Purchased" pill in the "Access opened" pill's look and no
  note; any other `other` row's note now reads "Already has access, given by an admin." Existing
  classes and tokens only. Measured at 360px on the local stack (`npm run viewport360`, Edge, `next
  start` against the seeded stack with payments on, one order seeded in each of the 8 statuses, a
  fixture editor made admin for the run and reverted): `/studio/sales` 360/360, with each of
  "Awaiting payment", "Chargeback", "Partly refunded", "Started", "Cancelled", "Refunded" and
  "Failed" checked present; the learner page 360/360 with "Purchased" and with "given by an admin"
  (two local teacher links, removed after). As a non-admin Studio editor `/studio/sales` answered
  404 (control: `/studio` 200). Not measured: dark theme, a real phone, the empty states ("No
  self-paced course yet.", "No orders yet."), the 1280 layout. Do not edit an offer row in place
  (retire and add, 0319 Decision 4), and do not revoke access from the reconcile (Decision 1).
- Course editor's "Delete course" section: a line for a course with payment orders
  (2026-12-15, PAY-008, docs/decisions/0320). course_delete_blockers (132) returns `orders` for any
  `payment_orders` row on the course; the muted line under "Delete course" (and the DELETE route's
  409) then reads "This course can't be deleted because a learner has started a purchase of it.",
  the existing "This course can't be deleted because <reason>." pattern (`lib/courseDelete.ts`).
  `orders` sits right after `entitlements`, so a course with a paid order (which also has an
  entitlement) still shows the entitlements line. No markup or class changes; the line is the one
  the section already renders, with new words. Not measured at 360px: the text is one more
  sentence of the same length class as "a learner has been given access to it" in the same muted
  paragraph, and no local course carries an order.
- Studio Sales page: Prices filters and collapsible price cards (2026-12-15, owner, ad hoc
  addition to PAY-007). Above the Prices list, `/studio/courses`' filter row look
  (`CourseFilters.tsx`): a full-width "Search by title" box (no search button), then two
  `Select`s, "All statuses / Published / Draft" and "On sale or not / On sale / Not on sale",
  two columns on a phone; once anything is picked, "Showing N of M" and a "Reset filters" button
  in `text-brand-text`. It filters in the browser (`lib/payments/salesFilter.ts`, the course
  list's title match) and keeps nothing in the URL: every priced course is already on the page,
  so the search follows each keystroke; the filters reset on a reload. Nothing matching shows the
  dashed empty box "No course matches these filters." The course order is unchanged (title). Each
  price card is now a native `<details>`, closed by default, in TopicsManager's "Retired" look:
  the summary is a `ChevronDown` (rotates open) with the title and the On sale / Not on sale /
  Draft pills; the form and "Stop selling" open under it. The card frame is `CARD` without its
  padding (summary `px-4 py-3`, form `px-4 pb-3`). Order cards are unchanged (owner: price cards
  only). A filtered-out card unmounts and loses unsaved edits. Existing classes and tokens only.
  Measured at 360px on the local stack (`npm run dev` against it, the fixture editor made admin
  for the run and reverted, 24 self-paced courses): `npm run viewport360` `/studio/sales` 360/360
  with "Not on sale" and "On sale or not" present; a scratch Playwright run printed collapsed
  360/360 (24 cards, 0 open, form hidden), first expanded 360/360 (form and "Save prices"
  visible), all 24 expanded 360/360, Draft 360/360 ("Showing 17 of 24", 17 Draft pills),
  Published + Not on sale 360/360 (6 cards, all `data-on-sale="no"`), no match 360/360 (empty
  box shown), Reset 360/360 (24 of 24), search "BEING" 360/360 (1 card, title matches). Not
  measured: dark theme, a real phone, the 1280 layout.
- `/my` teacher copy names written answers and the notebook (2026-12-15, PROG-021,
  docs/decisions/0321). Copy only, no layout or class change: the "Your teachers" lead on `/my`
  (`teachersLead`), the Leave confirm (`leaveConfirm`) and the join and invite statement's leave
  line now name "your answers, written answers, scores and/or notebook entries" (RU «ваши ответы,
  письменные ответы, результаты и записи из блокнота»), the list in privacy-policy.md section 5;
  the lead also says the teacher never sees the notes the learner writes. `myCopy.test.ts` fails
  when a statement bullet is added without being classified. Measured at 360px on the local stack
  (`npm run dev` against it, a teacher link and join token seeded locally for the run and deleted):
  `npm run viewport360` `/my` with the Leave confirm open (`--open="details.group"`, opened 1) EN
  360/360 and RU 360/360; `/join/<token>` signed in, EN 360/360 and RU 360/360, each with the new
  text as `--expect`. Not measured: `/invite`, `/join` signed out, dark theme, a real phone.
- Voice-exercise takes on the Studio learner page and roster (2026-12-15, VOICE-019,
  docs/decisions/0322). Amends "Studio learner page" (0119): a take of a voice exercise
  (`singleCheck`, 0261) gets AI feedback only, so its pill reads "AI feedback" in the muted pill
  classes (`bg-muted text-muted-foreground`) instead of Waiting, and in place of "No feedback yet."
  a muted line reads "A voice exercise: the learner gets AI feedback only, never written feedback.
  You see it under Reviews › AI · voice." (the lesson editor's wording). No link: the AI feedback
  page 404s for a hidden or failed analysis. The roster card's "N sent, N answered" and the lesson
  card's "Recordings: N sent · N answered" leave exercise takes out (migration 133), so the gap can
  close. Existing classes and tokens only. Measured at 360px on the local stack (`npm run dev`
  against it, a cohort learner with one weekly take and one exercise take seeded for the run and
  deleted): `npm run viewport360` `/studio/learners` 360/360 with "1 sent, 0 answered" present;
  `/studio/learners/<id>` 360/360 with the exercise line present; a scratch Playwright run printed
  the pills "AI feedback" (exercise) and "Waiting" (weekly take). Not measured: dark theme, a real
  phone, the 1280 layout.
- Visitor view on the learner's surface, `/preview/lessons/<lessonId>/visitor` (2026-12-15, AUTH-029,
  docs/decisions/0324), SUPERSEDING the AUTH-009 Visitor view inside Studio's shell in a bordered
  frame (the "Course editor: per-lesson access level" entry's last sentences) and 0276's "stays
  Studio's Visitor view". The course editor's eye link now opens it under the English root layout,
  beside the preview: grid paper, the violet tokens, Unbounded, `lang="en"`, the lesson page's own
  `LessonBand` (no account pill) and `LessonUnavailable`, full page in `<main className="grid-paper
  flex-1">`. No footer: the English layout has none since 2026-12-02. Above the band, one non-sticky
  bar (`VisitorBar.tsx`, a Server Component in PreviewBar's frame: `border-b-2 border-ink bg-card` at
  `LESSON_READING_FRAME_CLASS` width): an `Eye` icon and "Visitor view: what a visitor who isn't
  signed in sees" over a muted "<access level>. Read the way the lesson page reads it for them.",
  then a muted "Back to course in Studio" link (`min-h-11`). A lesson a visitor can open shows the
  band and one card in the paid card's frame: "A visitor who isn't signed in can open this lesson, so
  there is no screen to show.", "Preview the lesson" (`SUBMIT_BUTTON_CLASS`, the published version's
  preview) and "Open the lesson page" (the back-button class). A lesson visitors can't reach shows
  that card frame with "Visitors can't reach this lesson yet…" and no band. The sign-in, paid and
  "How to join" buttons stay real links. The old Studio URL redirects here. Existing classes and
  tokens; no new colours.

  Measured on the local stack (`scripts/lesson-visitor-view-local-run.ts`, `next build` + `start`,
  Edge, seeded rows and users removed after: left courses 0, lessons 0, versions 0, users 0;
  `scrollWidth/innerWidth`):
  - Sign-in lesson: 360/360 and 1280/1280, `data-access` `needs_sign_in`, "Lesson 2 of 3", the
    sign-in link `/login?next=%2Fcourses%2F<slug>%2Ftwo`.
  - Paid lesson: 360/360 and 1280/1280, `needs_entitlement`, "Lesson 3 of 3".
  - Cohort lesson in week 1 (in place of the scheduled card, which a visitor never gets, 0324):
    360/360 and 1280/1280, `needs_entitlement`, the "How to join" link shown.
  - Open lesson: 360/360 and 1280/1280, "Lesson 1 of 3", the can-open card; "Preview the lesson"
    goes to `/preview/lessons/<id>?version=<published version>`.
  - Draft lesson: 360/360 and 1280/1280, the can't-reach card, no band.
  - Every state: `--brand` `#5b3fd9`, the band's h1 in Unbounded (none on the draft card), the bar
    with the right access level.
  - Access: signed out goes to `/login?next=/preview/lessons/<id>/visitor`, a learner who edits
    nothing gets HTTP 404, the admin renders.
  - Rows: `lesson_attempts` 0 → 0, the admin's `lesson_opens` 0 → 0, `funnel_events` (all) 4158 →
    4158.
  - The old Studio URL lands on `/preview/lessons/<id>/visitor`; the course editor's three eye links
    point there.
  Not measured: dark theme, a real phone, the buy link (`PAYMENTS_MODE` is not set in `.env.local`, so off, and no offer was seeded).
- Studio Sales page: Orders | Prices tabs, compact orders by month, search and attention line
  (2026-12-15, owner, ad hoc, docs/decisions/0325). Amends the 0319 Sales entry and the Prices
  filters entry above. Under the lead, ReviewsTabs' link pills "Orders" | "Prices" (`?tab=prices`;
  Orders is the default). **Prices**: the lead paragraph and the filtered, collapsible price
  cards, unchanged. **Orders**, top to bottom:
  - An attention line, only when something counts, over every month: a `CARD`-framed row with a
    lucide `AlertTriangle` in `text-warning`. "N awaiting payment for over 2 days" links to
    `?status=open`; "N chargeback(s) in the last 30 days" links to `?status=reversed` (both
    `text-brand-text`); "N refund(s) held until the payment is confirmed" is plain text.
  - The course list's filter-row look: a "Buyer name or email" search box with its Search button,
    submitted on Enter, and a status `Select` ("All statuses / Paid / Open / Refunded or
    chargeback / Failed or cancelled", the pill tones), full width on a phone and `sm:w-56`.
    Either one searches every month, and the month nav and totals give way to "Showing N matching
    order(s)" ("Showing the latest 100 matching orders" at the cap) and a "Clear filters" link.
  - Costs' month arrows (`NAV_LINK`, `?month=`, UTC), opening on the current month. An arrow past
    the first order's month or past this month is the same box at `opacity-40`,
    `aria-disabled`, and not a link. "This month" sits under the heading away from it.
  - Two muted lines: "<Month Year>: €X from N orders · US$Y from M orders, before lava's fee." and
    "All time: …", each "nothing kept yet." when empty.
  - The orders in ONE `rounded-2xl border bg-card` with `divide-y`, replacing 0319's card per
    order. Each row is a native `<details>`, closed, the price cards' `ChevronDown`. The summary
    has the course title, its 0319 status pill and a muted "Refund held" pill when lava's reversal
    is waiting; under it (beside it, right-aligned, from `sm`) the amount, a partial refund, the
    buyer and the day (`LocalTime dateOnly`). The detail is a two-column `dl`: Receipt email,
    Started, Paid, Reversed, "lava invoice" (`font-mono select-all`), and Held (kind · amount ·
    time, "Applied once lava confirms the payment.").
  - Empty: the dashed box "No orders in <Month Year>." or "No order matches these filters."
  Existing classes and tokens only. Measured at 360px on the local stack (`npm run dev` against
  it, the fixture editor made admin for the run and reverted, 6 orders seeded in Oct–Dec 2026 and
  deleted after, 9 left): `npm run viewport360`, every `--expect` present:
  - `/studio/sales` 360/360, with "2 awaiting payment for over 2 days", "1 chargeback in the last
    30 days" and "1 refund held…", matching psql's counts of 2, 1 and 1; the totals lines matched
    psql's sums.
  - `?month=2026-11` 360/360; `?month=2026-09` 360/360 ("No orders in September 2026").
  - `?q=nov-buyer_x` 360/360 ("Showing 1 matching order", a November order); `?q=Student` (a
    name) 360/360 ("Showing 10 matching orders", including October's); `?status=reversed`
    360/360 ("Showing 3 matching orders").
  - With every row opened: November 360/360 (opened 3, the invoice id shown); December 360/360
    (opened 10, the held reversal shown).
  - `?tab=prices` 360/360.
  A scratch Playwright run checked the arrows (December: back to November, forward disabled;
  October, the first month: back disabled), the row counts per month (10 / 3 / 2, psql's), the
  form search landing on `?q=` with no month nav, Clear emptying the box, and the attention link
  listing pending, created and pending. As a non-admin editor both tabs answered 404 (control:
  `/studio` 200). Not measured: dark theme, a real phone, the 1280 layout.
- Checkout page `/courses/[courseSlug]/buy`, redesigned (2026-12-17, VIS-008, docs/decisions/0327),
  REPLACING the buy-page bullet of "In-app checkout: the buy page, the return page…" (PAY-006,
  0317). The closed states ("already open", "payment in progress") are unchanged. Option A of the
  owner's mockup canvas; phone first.
  - Top: "Back to the course" as `PAPER_LINK_CLASS` with an inline left chevron, above the summary.
    The `OUTLINE_CTA_CLASS` back button at the foot of the form is gone.
  - Summary, phone: one row, the cover as a `w-32` aspect-video thumbnail (`rounded-xl border-2
    border-ink shadow-offset`; no cover: the grid-paper level tile in `text-brand-text`), beside it
    the highlight pill, the title (`h1`, `font-display`) and one muted meta line ("9 lessons ·
    audio · yours to keep"). From `lg`: frame `max-w-5xl`, two columns: pill, `h1` (`text-5xl`),
    the subtitle else description (`line-clamp-2`), the cover at column width, the meta line in
    `font-semibold`; the payment panel `w-[28rem]`, not sticky. One cover element, reordered with
    `lg:order-*`. The lead line under the title is gone.
  - Panel (`PAPER_PANEL_CLASS`): the error alert; the price in `font-display text-4xl sm:text-5xl`
    on `.marker`, "One payment, no subscription" under it; beside it the currency switch, two
    joined 44px segments "€" and "$" in a `border-2 border-ink rounded-xl` box, the checked one
    `bg-brand text-white` (native radios as transparent inputs over each segment, a visually
    hidden legend, each radio named by its full price); a dashed divider; the receipt email
    (`paper-input`, no hint line); the consent checkbox; the button; the chips "Card", "PayPal",
    "Apple Pay" (`border-border text-muted-foreground`) and a lock with "Secure payment by
    lava.top. You come back here after paying."; the in-app-browser notice, unchanged. The
    Russian-cards note and "Card, PayPal or Apple Pay" in the rows are gone. One offer: the price
    and no switch.
  - The button: `OFFSET_CTA_CLASS`, full width, "Pay €19" / «Оплатить 19 €» for the checked
    currency. **It is never `disabled`.** Until the consent box is ticked it only LOOKS inactive
    (`--muted` fill, `--muted-foreground` text, no offset shadow, no lift) and "Tick the box above
    to continue" shows under it; the `required` checkbox and the route's `no_consent` are the
    guard, and it stays focusable. Do not "fix" it by adding `disabled`.
  - Price, button label and inactive look are CSS `:has()` on `.checkout-form` (`app/globals.css`),
    no client JS, inside `@supports selector(:has(*))`; without `:has()` the server's preselected
    offer shows and the button looks normal. The radio that starts checked follows the visitor's
    country (EUR in the EU, EEA and Switzerland, else USD; no country: EUR first). Buyer-facing
    prices use the short form ("$21", «21 $»): the buy page, the course hero's "Buy the course ·
    €19" and the return page's amount; Studio's sales keep "US$".
  Tokens and existing classes only; no new colour. Measured on the local stack (`next start`,
  `play-006-smoke` as `pay006-buyer`, Edge): 360/360 at 360x740 (EN light, ticked, RU light, EN
  dark, RU dark ticked with $), 390/390 at 390x844 with an Instagram user agent (EN, RU dark) and
  EN with $ ticked, 1280/1280 (EN light, RU dark ticked), 1440/1440 (EN dark, RU light with $).
  `npm run e2e -- e2e/checkout.spec.ts`: 360/360 on every page of the flow in WebKit and Chromium.
  Not measured: the no-cover tile (a published course must have a cover), a real phone, a browser
  without `:has()`. Consent copy is still a draft pending the adviser (0317 Decision 1).
- Course row "Started" chip and the Continue label's truncation (2026-12-17, PROG-027,
  docs/decisions/0330), REVISING the PROG-003 "Continue" entry's trigger. A signed-in learner's
  lesson that is started but has no exercise answered (a clip heard: an audio-only lesson part
  heard, or a mixed lesson whose clip was heard first) shows a "Started" / «Начат» chip on its
  course-page row, in the existing in-progress chip's classes (`bg-muted text-muted-foreground`);
  "N of M exercises" stays once an exercise is answered. The hero's "Continue: <title>" and
  `/my`'s Continue appear from the first clip heard, anonymous visitors included (their row
  still gets no chip, per the PROG-003 entry). The Continue label now truncates on a phone as the
  PROG-003 entry intended: the hero column and `/my`'s course `li` gained `min-w-0`, the hero
  CTA wrapper `max-w-full`. Before, a long lesson title widened the page (measured 600/360 on the
  course page and 540/360 on `/my`, local stack). No new colour or class. Measured at 360px on
  the local stack (`npm run viewport360`, `next dev`, a scratch course with an exercise lesson
  with a long title, an audio-only lesson with two clips and a mixed lesson): course page 360/360
  signed in after one clip (EN "Started", RU «Начат») and after one exercise; `/my` 360/360 for
  both learners; 1280/1280 for both pages; anonymous (browser script, listens store set) 360/360
  and 1280/1280 fresh and after one clip, the CTA 52px tall in both. Not measured: a real phone,
  an in-app browser. Do not show "0 of N exercises" for a started lesson.
- Vocabulary and Quiz design picks (2026-12-20, VIS-009 #421, docs/decisions/0336). The owner
  approved the design canvas (https://claude.ai/artifact/T1pnqQq9b4uzcHYvqY6d1S, as of
  2026-12-20) with the two notes in 0336; it is the design reference for VOC-005 to VOC-010, and
  the picks below are what it draws. Nothing is built yet.
  - Mode minimums: Study 1, Test 4, Match 6, the design's values. VOC-007 owns the final numbers
    and may change them; the pick is the pattern, a disabled mode saying "Needs N words: save M
    more".
  - The Quiz entry on `/my`: a card under the courses, beside the notebook link. Not a third
    notebook tab.
  - A word whose translation is pending shows "translation pending" with an always-open input to
    type one. Not a "Type one" link.
  - Study's buttons: "Still learning" outlined on the left, "Know it" violet on the right
    (Quizlet's order).
  - Test (0336): three question kinds. Fill the gap shows the saved sentence with one underlined
    gap and the translation as a hint; a wrong answer shows the learner's text struck through,
    then "Not quite. The answer is X" with the full sentence. True or false shows "phrase =
    translation" with True and False side by side, and the same feedback box. Pick the
    translation as drawn.
  - Match (0336): two columns, English left and Russian right. The selected tile is violet,
    matched tiles dashed and struck through, a wrong pair grey with "Not a pair".
  - Copy: the canvas's EN and RU text is the approved starting copy. Builders reuse it and change
    it only through a new entry here.
  - Kept from the canvas's rules: existing tokens only, no new colour; lesson chrome stays
    English (0080 Decision 5); no streaks, XP or leaderboards; the Test score is shown once and
    never saved; Match's best is kept in the browser.
  Not measured: nothing is built. The boards are drawn at 360px and 1280px, light and dark, EN
  and RU; each VOC card measures its own surface at 360px when it is built.
- Studio course editor: "Words", the course's word list (2026-12-20, AUTH-031 #423,
  docs/decisions/0337, migration 139). Studio only. A card under "Signature phrases", in the
  same `rounded-2xl border bg-card p-4` look:
  - Heading "Words", a muted lead, and one line counting "N words · M missing a translation · K
    not checked yet".
  - "Add word" and "Import file" (`SECONDARY_BUTTON`, `min-h-11`) in a `WriteArea`, so a lapsed
    seat sees them disabled. "Add word" opens an inline form under them (phrase, translation,
    note; three columns from `sm`).
  - The course list's filter-row look: a search box ("Search phrase or translation") with its
    square Search button, and a `ui/select` "Show" (All words / Missing translation / Not checked
    yet, each with its count), full width on a phone and `sm:w-56`. Both stay enabled on a lapsed
    seat. While narrowed: "Showing N of M" and a "Clear filters" link (`text-brand-text`,
    `min-h-11`). State is local to the card, not in the URL: the course page holds many sections.
  - The words in ONE `rounded-2xl border divide-y` list, 50 a page. A row: the phrase
    (`font-medium`), a muted "Not checked" `PILL` while no one has saved it in Studio, the
    translation, or "No translation" in italic muted, and the note in `text-xs` muted. Icon
    buttons (`ICON_BUTTON`, 44px): a tick (only for an unchecked word with a translation; saves it
    unchanged, which marks it checked), a pencil (edits translation and note in place, Save /
    Cancel) and a bin (an `AlertDialog` saying a course-file re-import won't bring the word back).
    On a phone the buttons sit under the text, `-ml-3` so the first icon lines up with it; three
    44px buttons beside the text left about 130px for the phrase at 360px. From `sm` they sit on
    the right.
  - Paging: the costs page's `NAV_LINK` box as buttons (chevrons, `disabled:opacity-40`) either
    side of "51–100 of N · page 2 of P".
  - Empty: the dashed box "No words yet. They arrive with the course file, or add them here or
    from a file."; nothing matching: the dashed box "No word matches."
  - The import is a `ui/dialog`: a file input, then the preview (N new, brought back, changed,
    unchanged, refused) and the refused rows by file line with the reason, in a bordered list
    that scrolls after 15rem; "Import N words" (`PRIMARY_BUTTON`) is disabled when nothing
    would be written.
  - `WriteArea` renders a bare fragment while the seat is active, so the layout classes sit on a
    wrapping `div`, not on `WriteArea` (found in this card's 360px run: the buttons had stacked).
  - Existing classes and tokens; no new colour.

  Measured (local stack, a teacher editing `play-006-smoke` with 5,000 seeded words, removed
  after): `next start` after `npm run budget:local`, three cold-cache loads: TTFB 108 / 83 /
  79 ms, DOMContentLoaded 200 / 142 / 134 ms; the same page with 0 words 116 / 86 / 74 ms and
  187 / 130 / 115 ms. JS: 21 files, 1,200,591 B with 0 words and with 5,000; HTML 18,278 B with 0
  and 22,933 B with 5,000 (one page of 50 rows). The RPC itself 23.4 ms (first page), 29.7 ms
  (search), 18.6 ms (page 96 of "Not checked yet"). `npm run viewport360` at 360 and 1280:
  360/360 and 1280/1280 with the expected texts. A Playwright drive on `npm run dev`, at 360 and
  at 1280, scrollWidth/innerWidth equal to the width in every state: the list, page 2, a search,
  "Missing translation", the edit form open, after Save, "Not checked yet", after the tick, the
  add form, after Add, the delete dialog, after delete ("No word matches."), the import preview
  (an unchanged re-import: 0 new, 0 changed, 3 unchanged, 2 refused, the button disabled). A
  lapsed seat at 360: Add word, Import file, Edit and Delete disabled, search works, 360/360.
  Not measured: dark theme screenshots, a real phone.
- Studio course editor, Words: "Mark this page checked" (2026-12-20, AUTH-031 follow-up #423,
  owner, docs/decisions/0337 item 13, migration 140). Studio only. Amends the "Words" entry above.
  - Under the list, above the page arrows (read the page, mark it, turn the page): a
    `SECONDARY_BUTTON` (`min-h-11`, lucide `CheckCheck`) "Mark this page checked (N)", N being the
    page's words that are not checked yet and have a translation. Absent when N is 0; in a
    `WriteArea`, so disabled on a lapsed seat. "Marking…" while it writes.
  - It asks once, in an `AlertDialog`: "Mark N words on this page checked?", saying that only
    those words are marked and that words without a translation stay under Missing translation;
    "Cancel" / "Mark checked". Then a toast "Marked N words checked." and the page reloads.
  - Existing classes and tokens; no new colour.

  Measured (local stack, `npm run dev`, the teacher on `play-006-smoke` with 120 seeded words, 12
  without a translation, removed after): at 360 and at 1280, page 1 shows "Mark this page checked
  (45)" (50 rows, 5 without a translation), the dialog "Mark 45 words on this page checked?", the
  toast "Marked 45 words checked.", the line "120 words · 12 missing a translation · 75 not
  checked yet" afterwards and no button on page 1; the database showed 75 unchecked and 0 checked
  without a translation. scrollWidth/innerWidth 360/360 and 1280/1280 in all three states. A
  lapsed seat at 360: the button disabled, 360/360. Not measured: a production build (the button
  adds no route; the page's JS was measured for the "Words" entry), a real phone.
- Studio course editor, Words: a meaning and an example per word (2026-12-22, VOC-013 #435,
  docs/decisions/0346, migration 143). Studio only. Amends the "Words" entry above.
  - A row shows, under the translation and before the note, "Meaning: …" and "Example: …" in the
    note's `text-xs text-muted-foreground`, the label `font-medium` and the example in italic; each
    line only when the word has it, so a word without them looks as before.
  - The edit form gains "Meaning in English (optional)" (max 60) and "Example sentence (optional)"
    (max 120) under the note, the same `INPUT min-h-11` fields. Save sends all four values ('' clears
    a meaning or example); the tick sends the stored ones.
  - "Add word" gains the same two fields: the meaning in the third column's row below, the example
    spanning two columns from `sm`; one column on a phone.
  - The import dialog's lead names five columns ("phrase, translation, note, meaning, example (the
    last four may be empty)") and "An empty cell keeps what the word has"; the extra-cells line
    says "more than five cells". A refused row reads "The meaning is longer than 60 characters." /
    "The example is longer than 120 characters."
  - Existing classes and tokens; no new colour.

  Measured (local stack, `npm run dev`, the teacher on `play-006-smoke` with three seeded words, one
  with a 60-character meaning and a 119-character example, removed after; a Playwright drive in
  system Edge): scrollWidth/innerWidth 360/360 at 360 and 1280/1280 at 1280 in every state: the
  list, the edit form open with a 119-character example typed, the add form filled at 60 and 112–113
  characters, after Add (read back through the API: meaning 60, example 112 / 113 characters), and
  the import preview of a five-column file ("0 new, 1 changed, 0 unchanged, 1 refused", "Line 3 ·
  The meaning is longer than 60 characters."); the list in dark at 360, 360/360. Not measured: a
  lapsed seat (the fields sit in the existing `WriteArea`s), a production build, a real phone.
- Lesson Save chip and "Add a phrase" save to Vocabulary (2026-12-20, VOC-005 #426,
  docs/decisions/0338). Builds on the VIS-009 canvas entry above and SUPERSEDES parts of the PROG-024
  "Save chip under the selection" entry: its placement, `<body>` portal, 8 s timer, violet selection
  and signed-in-only rule stand; its states and wording change, and its "edit dialog" is gone.
  - Ready: the violet button reads "Save to Vocabulary" (was `Save “phrase”`).
  - Over the word rule (more than 5 words or 40 characters, 0332 section 3): a panel "Pick up to 5
    words" with the X; nothing is saved. Replaces the 200-character "Select up to 200 characters…"
    line.
  - Saved: the panel is fixed at `min(19.5rem, 100vw - 2rem)` wide. Row 1: the green tick, "Saved to
    Vocabulary" (or "Already in your Vocabulary" for a phrase saved before) and the X. Row 2: a
    `bg-brand-subtle` box with the phrase (`font-bold text-brand-text`) and the translation, or
    "Translation on its way" (muted) until the lookup answers. While pending: "Or type your own
    translation" over a `paper-input` field, with a violet "Save" beside it once something is typed.
    Row 3: "Add a note" (`text-brand-text`), "Undo", and a "Vocabulary" link (to the notebook until
    VOC-006). No Undo on a phrase saved before.
  - "Add a note" opens in the chip: "Note (optional)", a 2-row `paper-input` textarea, "n / 500"
    (destructive text over 500), Cancel and a violet "Save note"; the action row hides meanwhile and
    the idle timer waits.
  - Full (the 1,000-word cap): "Your Vocabulary is full", "It holds 1,000 words. Delete some to save
    new ones." and an "Open Vocabulary" link.
  - No ▶ and no "No sound yet" until VOC-004 (0338 item 1).
  - The "Add a phrase" dialog: lead "Save a phrase from this lesson to your Vocabulary."; the phrase
    counter is "n / 40" with the hint "Up to 5 words and 40 characters."; note hint "Up to 500
    characters. Your Vocabulary holds up to 1,000 words."; success "Added to your Vocabulary" or
    "Already in your Vocabulary". Layout unchanged (WordForm keeps NoteForm's classes).
  - Existing classes and tokens; no new colour.

  Measured (`npm run e2e`, local stack, WebKit iPhone and Chromium Pixel at 360 with touch):
  `scrollWidth/innerWidth` 360/360 in both engines in hidden, ready, left edge, right edge, flipped
  above, over the limit, saving, saved with a translation, saved with the translation pending,
  typing a translation, the note open, the note saved, removed, already saved, full (word_cap), and
  the refusals not_readable, unauthenticated and failed; the dialog open, added, each refusal (empty,
  over 40 characters, six words, note over 500, not_readable, the 1,000-word cap, expired session).
  1280/1280 with the chip saved and with the dialog open (Chromium). `npm run budget:local`: the
  signed-out lesson 268.8 KB before and after, the signed-in lesson 344.7 KB before (352,951 B) and
  after (352,923 B). Not measured: a real phone, a real long-press, dark theme screenshots of the new
  states.
- A linked student's notebook in Studio: fixes and summaries only (2026-12-20, VOC-012 #420,
  docs/decisions/0339, migration 141), changing the PROG-020 entry above. Migration 141 stops copying
  said phrases and `linked_student_notebook` returns none, so the Notebook section's lead reads "The
  fixes and AI summaries this linked student's notebook copied from their recordings, …" and the
  count pill shows "N fixes · N summaries" (its "N phrases" part only rendered for said rows, so it
  no longer appears). The join and invite statement's notebook bullet drops "phrases" (EN) and
  «фразы» (RU). Copy only: layout, classes and tokens unchanged. The said branches in
  `LinkedNotebook.tsx` and `teacherView.ts` stay until VOC-006 removes them. Measured (local stack,
  `npm run viewport360`): `/studio/learners/<staff-student-purchased>` as staff-teacher, expecting "The
  fixes and AI summaries", 360/360; the learner's `/my/notebook?tab=fixes` (RU) and `?tab=phrases` (RU
  and EN) with no said rows, 360/360. Not measured: `/join` and `/invite` with the shorter bullet.
- Notebook: two parts, Fixes and Vocabulary (2026-12-21, VOC-006 #427, docs/decisions/0340, migration
  142). `/my/notebook`; SUPERSEDES the Phrases and To try tabs of the PROG-014 "Notebook at
  `/my/notebook`" entry, its own-note rows and edit (PROG-016), and the four-number record. Builds on
  the VIS-009 canvas entry above (its `Vocabulary` board).
  - Tabs: "Fixes | Vocabulary" (RU «Ошибки | Словарь», the canvas's names), the same tab strip;
    Vocabulary is the default (no `?tab=`), and `?tab=phrases` / `?tab=to-try` land on it. The course
    chips stay above the tabs, as before, shared by both parts, no counts (0340 item 2).
  - The record: three cells (`grid-cols-3`): lessons completed, recordings sent, words saved.
  - A Vocabulary row, in the same `PAPER_PANEL_CLASS` `divide-y` list: the phrase `font-bold
    text-brand-text` (a long note over the rule in `text-foreground`), then the translation; or
    "Translation on its way" / "No translation yet" (muted) with the always-open "Or type your own
    translation" `paper-input` field and the Save chip's violet Save once something is typed; or the
    dashed pill "Not in the Quiz: over 5 words". From `sm` the phrase column is `w-64`. Right of it
    (under it on a phone): the sentence in italics (`lang="en"`), the note in a `bg-muted` box with a
    bold "Note:", and the source line sharing its line with Edit and Delete (the EntryActions layout,
    0309). A long note has "Shorten it" (`text-brand-text`, scissors icon) in place of Edit. No ▶ (0338
    item 1).
  - Edit and Shorten it open the form in place (bordered `bg-card` box): "Word or phrase" with "n
    words of 5 · n / 40" (destructive text when over), "Translation" with "Clear it to get a new one.",
    "Note (optional)" with "n / 500", Cancel and the violet Save. Shorten it adds "Your note, saved
    before Vocabulary" with the old text and the canvas's help line, and has no translation field.
    Delete opens the destructive confirmation in place ("Delete “phrase” from Vocabulary?").
  - Paging: 50 words a page; under the list, "← Newest words" on the left (on a later page) and
    "Older words →" on the right (`PAPER_LINK_CLASS`); a stale cursor shows the dashed box "No older
    words.".
  - Empty Vocabulary: the canvas's dashed box with the bookmark icon, "Your Vocabulary is empty", the
    shortened body (no sound, no Quiz: 0340 item 7) and the "Choose a course" `OFFSET_CTA_CLASS`.
  - Fixes: beside a Better line that fits the word rule, the canvas's pill "+ Vocabulary" (RU «В
    словарь»; `rounded-full border-2 border-ink bg-card text-brand-text`); its accessible name is "Adds
    “…” to Vocabulary". A longer line shows the canvas's muted hint instead; highlighting part of it
    shows the same pill as "Save “…” to Vocabulary" under the line. After either: a green tick, "Added
    to Vocabulary" or "Already in your Vocabulary", and an "Open Vocabulary" link.
  - "Add a phrase" keeps its `<details>` panel; its form is the lesson dialog's WordForm (5 words, 40
    characters), saving to Vocabulary with no lesson.
  - Lead: "Your words, and the fixes from your recordings." (also `/my`'s notebook link line).
  - Existing classes and tokens; no new colour.

  Measured (local stack, `npm run dev` on the seeded fixtures; a long-Better-line fix seeded for
  prog007-learner for the run and deleted after): a Playwright drive at 360 and 1280, light and dark,
  EN and RU, scrollWidth/innerWidth equal to the width in every state: the Vocabulary list (4 rows: a
  long imported note, no translation, a note), the edit form open, Shorten it open, the delete
  confirmation, typing a translation (Save shown), "Add a phrase" open, 1,000 words page 1 and page 2
  (50 rows each, page 2 starting at "word 950"), Fixes with one "+" and one hint, after "+" ("Added to
  Vocabulary", then "Already in your Vocabulary"), a highlight offering "Save “I need” to Vocabulary"
  (RU «В словарь: «I need»»), and a learner's Vocabulary with one word. `npm run viewport360`: an empty
  Vocabulary (prog002-learner) EN and RU 360/360; `/studio/learners/<staff-student-purchased>` as
  staff-teacher 360/360. `npm run budget:local` (Supabase http://127.0.0.1:54321): `/my/notebook`
  169.9 KB (173,929 B) before, 173.3 KB (177,472 B) after, budget 180 KB. Not measured: a real phone,
  a real long-press, the highlight's Save tapped in a browser (the "+" path and the action's test cover
  the same call), the .txt download in a browser.
- The Quiz entry on `/my` and the hub at `/my/quiz` (2026-12-21, VOC-007 #428, docs/decisions/0341).
  Built to the VIS-009 design picks above; no new colour, no client JS.
  - `/my`: a card after the courses, beside the notebook link, not a notebook tab. With playable
    words: `PAPER_PANEL_CLASS`, the title "Quiz" / «Квиз» with the word count, a lead, three
    `PAPER_PILL_CLASS` pills (Study, Test, Match) and an `OFFSET_CTA_CLASS` "Open the Quiz". With
    none: a dashed `PAPER_EMPTY_BOX_CLASS` invitation to highlight words, no Quiz.
  - `/my/quiz`: back link to My learning, the notebook's course chips (`?course=`, one at a time,
    highlight when on), then three mode cards, one column on a phone and three from `md`. A mode is a
    panel with a "Start" button, or a dashed box with the reason: "Needs 4 words: save 1 more". Minimums
    Study 1, Test 4, Match 6, on distinct translations. Until VOC-008 to VOC-010 build their routes
    the card also says "Coming soon" and has no button.
  - Match's meta says the best is kept in this browser, in place of the canvas's "Your best: 0:41",
    which a Server Component cannot know.
  Measured (local stack, `npm run dev` on the local keys, `npm run viewport360`): `/my` as the
  vocabulary learner 360/360 EN and RU, 1280/1280; `/my` as a learner with no words (the invitation)
  360/360 EN and RU; `/my/quiz` 360/360 EN and RU, 1280/1280. `npm run budget:local` (Supabase
  http://127.0.0.1:54321): `/my` 174,504 B before and 174,504 B after (+0 B; the entry is server
  rendered); `/my/quiz` 170,556 B (166.6 KB), budget 174 KB. Not measured: dark theme, a real phone,
  a hub with enough words to enable Test or Match (the fixture learner has 2 playable words; the
  minimums are covered by lib/quiz/modes.test.ts), 360px with a 40-character course title.

- Quiz Study at `/my/quiz/study` (2026-12-21, VOC-008 #429, docs/decisions/0342). Built to the
  VIS-009 picks; English, with the saved EN/RU choice and no toggle, like `/my`.
  - A paper panel card, centred, `min-h-56`: a small uppercase side label ("English" /
    "Russian"), the phrase or its translation in the display face. The whole card is the flip
    button. Under it, before the flip, a muted hint; after it, two buttons side by side:
    "Still learning" outlined on the left, "Know it" violet on the right (`OUTLINE_CTA_CLASS`,
    `OFFSET_CTA_CLASS`). No flip animation, so nothing to reduce.
  - Above the card, a quiet line: "Round N" and "n of m". Under it, on `sm` and wider, the keys
    (Space, 1, 2); phones do not show them.
  - The end is a panel: "N words known", one sentence saying Study again resets nothing, then
    Study again (violet), the Test (outlined, only while the Test route exists and its minimum
    is met) and Back to the Quiz (outlined).
  - The ▶ the design draws on the front is not there yet: no word has a clip until VOC-004.
  - Measured at 360px on the local stack as voc002-learner: EN front, back and done panel
    360/360 each; RU front 360/360 by `npm run viewport360`; RU dark 360/360 (a scratch
    Playwright session). Light and dark were looked at in screenshots of the front only.
- Quiz Test at `/my/quiz/test` (2026-12-21, VOC-009 #430, docs/decisions/0343). Built to the
  VIS-009 picks and 0336; English, with the saved EN/RU choice and no toggle, like `/my`.
  - One paper panel per question under a quiet "Question n of m" line: a small uppercase kind
    label, the prompt in the display face, then the answer. Pick the translation: four full-width
    option buttons (`min-h-12`, ink outline). True or false: "phrase = translation" and True /
    False side by side. Fill the gap: the saved sentence with one underlined gap, the Russian
    as a "Hint" line, a text input and Check; no sentence, or a phrase that cannot take a gap,
    shows the Russian alone as "Type the English for this Russian".
  - After an answer the choice is checked at once: the right option is `brand-subtle`, a wrong
    choice `destructive-subtle`, and a feedback box says "Correct!" or "Not quite. The answer is
    X" (true or false: "Not quite. phrase means X"); a wrong typed answer is shown struck through
    first, then the full sentence. Colour never carries it alone. Then Next ("See the score" on the
    last question). No new colour.
  - The end is a panel with "N of M correct", one line saying the score is not saved, Test again
    (violet), Study and Back to the Quiz (outlined), and a "What to review" panel listing each
    wrong question with the learner's answer struck through and the right one.
  - Not measured: 360px, the keyboard-only run and the budget figure were not run (owner: "consider
    verify tasks done").
- Quiz Match at `/my/quiz/match` (2026-12-21, VOC-010 #431, docs/decisions/0344). Built to 0336
  and the VIS-009 picks; English, with the saved EN/RU choice and no toggle, like `/my`.
  - A time line ("Time: 0.0 s", with "Penalty: +N s" in the destructive text colour once a tap is
    wrong) and "Best: 12.3 s" or "No best yet" above one paper panel with two columns: English on
    the left, Russian on the right, small uppercase column labels, six tiles each. Tiles are
    full-width ink-outlined buttons (`min-h-14`, 14 px at 360 px and 16 px from `sm`, `break-words`).
    Each column has its own order, and no row holds a word and its own translation.
  - A selected left tile is `brand-subtle` with a brand border and `aria-pressed`. A wrong right
    tap flashes it and the selected tile `destructive-subtle` for 0.7 s; the status line under the
    panel says the verdict in words ("Matched!", "Not that one. +1 s"). A matched tile stays in
    place, `brand-subtle` at 60% opacity and disabled, so it leaves the tab order and the layout
    does not jump. Focus moves to the first word still in play after a match or a miss.
  - The end is a panel: "Done: 23.4 s", the line saying the time includes the penalty, "N wrong,
    +N s" when there were any, "New best!" or "Best: x", then Play again (violet), Study and Back
    to the Quiz (outlined). No new colour.
  - Measured at 360px on the local stack as voc002-learner with eight scratch words (one 40-character
    phrase, one 100-character translation, both in the round): EN and RU, light and dark, the board
    360/360 each, the done panel 360/360 (scratch Playwright session; `npm run viewport360` EN and RU
    360/360). Keyboard-only run: Tab order is the left column then the right (checked against the
    DOM order), Enter selects and Space matches, a stray right tap costs nothing, a miss costs 1 s,
    four disabled tiles after two matches. Budget: see 0344.
- Quiz Match redesigned: one tile grid that snaps together (2026-12-22, VIS-010 #436,
  docs/decisions/0347, the owner's canvas of 0345). SUPERSEDES the Match bullet of "Vocabulary and
  Quiz design picks" (VIS-009) and the "Quiz Match at `/my/quiz/match`" entry (VOC-010, 0344): no
  two columns, no clock, no best.
  - Twelve shuffled tiles in one grid, 2 columns and 4 from 760px (the page column widens to
    `max-w-5xl` from 760px, header included), every row one height (`auto-rows-fr`). Tiles are
    `bg-card`, `rounded-2xl`, a 2px border and a 3px lip of the side's colour: English `--brand`,
    Russian `--highlight`. Text centred, 14px at 360, 16px from `sm`, 18px from `lg`; at least 96px
    tall, 112px from `sm`.
  - Selected: lifted 4px with a 7px lip, `bg-brand-subtle` (English) or `bg-highlight/25`
    (Russian), `aria-pressed`. Either side may come first; the same side moves the selection; the
    selected tile clears.
  - Wrong pair: both tiles `bg-destructive-subtle` with a `--destructive-text` border and lip, a
    shake and a ✕ badge (card fill, destructive-text ring) for 0.9 s; the status line says "Not a
    pair. Try another one". Only those two ignore taps meanwhile.
  - Right pair: the two slide together (English left), `--success-subtle` with a `--success`
    border, snap, and a burst of sparks (`--highlight`, `--brand`, `--success`, `--brand-border`)
    with a ✓ over the seam; the status line says "Yes! en = ru". The other tiles fade to 45% and
    every tile is `aria-disabled` until the pair drops (1.5 s) into the tray; the found tiles then
    stay in their cells `invisible`, out of the tab order.
  - Above the grid, the status line (polite live region) on the left and "N of 6 pairs" on the
    right. Under it, the tray: six `min-h-11` slots, dashed `border-ink/20` while empty, a found
    pair as English | Russian halves in `--success-subtle` with `--success` borders; one column on
    a phone, 2 from `sm`, 3 from `lg`.
  - End: the board gives way to a yellow panel (`bg-highlight`, `text-highlight-foreground`, ink
    border, `shadow-offset`): "Everything fits!", "K of 6 on the first try.", "Look again at: …"
    when any English word was in a wrong pair, then Play again (violet, a new seed), Study and Back
    to the Quiz (outlined). Focus goes to its heading. The tray stays under it, full.
  - Reduced motion: no slide, snap, shake, pop, sparks or transitions; the green tiles show a ✓
    badge each in place until they join the tray. Colour, ✕, ✓ and the tray carry every change.
  - The hub's Match card reads "12 tiles, 6 pairs: tap a word, then its translation." and "No
    clock, nothing saved" (RU «12 плиток, 6 пар: нажмите слово, затем его перевод.», «Без таймера,
    ничего не сохраняется»); the RU entry lead drops «на время».
  - Keyframes in `app/globals.css` ("Quiz Match motion"); existing tokens only, no new colour.

  Measured (local stack, `npm run dev`, voc002-learner with seven scratch words, one a 40-character
  phrase and one a 100-character translation, both in the round at `?t=3`; deleted after, 0 left):
  a Playwright drive in system Edge, 166 checks, 0 failed: at 360 and 1280, light and dark, EN and
  RU, scrollWidth/innerWidth 360/360 and 1280/1280 on the board, the wrong pair, the snap and the end
  card; 2 columns at 759px and 4 at 760px (759/759, 760/760); every tile's text inside its box; the
  tap rules, the 0.9 s ✕, a tap ignored mid-animation, the tray and count, "4 of 6 on the first
  try." / «4 из 6 с первой попытки.» with "Look again at" listing the two missed words once each,
  Play again giving a new grid. Keyboard: DOM order equals the grid's visual order, Tab runs it,
  Enter selects and clears, Space matches, focus moves to a tile in play after the drop, found tiles
  leave the tab order. Reduced motion: no animation or translate, ✕ and ✓ shown, no sparks, the tray
  fills. The old `alliengll.quiz.matchBest.v1` key, set first, was gone after load. `npm run
  viewport360`: `/my/quiz/match?t=3` 360/360 and 1280/1280 EN and RU; `/my/quiz` 360/360 and
  1280/1280 EN and RU with the new copy. `npm run budget:local` (Supabase http://127.0.0.1:54321):
  `/my/quiz/match` 170.5 KB (174,570 B), budget 174 KB (0344: 173,277 B). Not measured: a real phone,
  a touch screen's tap timing, dark theme through `viewport360` (it has no theme option; the drive
  covers dark).
- Quiz Study redesigned: a card with the lesson sentence (2026-12-22, VIS-011 #437,
  docs/decisions/0348, the owner's canvas of 0345). SUPERSEDES the Study bullet of "Vocabulary and
  Quiz design picks" (VIS-009) and the "Quiz Study at `/my/quiz/study`" entry (VOC-008, 0342): no
  side label, no keys line, a 3D flip. The round rules and the box writes are unchanged.
  - Above the card, one row: "Round N" left, the dots centred (one per card of the round, 12px,
    ink outline; the current one 32px wide; known `--brand`, still learning `--highlight`, to come
    `--card`; they wrap in a long round), "n of m" right.
  - The card: `rounded-2xl`, a 2px ink border, at least 288px tall (320px from `sm`) and as tall as
    its taller face. Front `bg-card`: the phrase in the display face (30/48/60px, one size down
    over 24 characters) and, under it, the lesson sentence (18px, 20px from `sm`, muted) with the
    phrase in a `<mark>`: `bg-brand-subtle`, a 3px `--brand` underline, semibold. A sentence the
    gap rule cannot mark shows unmarked; no sentence, the phrase alone. Back `bg-brand-subtle`:
    the translation in the display face (24/30/36px, one size down over 40 characters), the
    meaning (muted), and the second example in a `bg-card` box with a 2px ink border. The phrase is
    not repeated on the back; a missing meaning or example leaves no box.
  - The source pill, top left over the card: the lesson title, else the course name, `bg-ink`
    `text-paper`, truncated. No pill when neither exists. The ▶ is not drawn until VOC-004.
  - Behind the card while more remain, a stack: a `--highlight` card turned 1.5° (two or more
    left) and a violet card turned −1.2° (one or more), `--brand` mixed 35% into `--card`.
  - Under the card, the hint "Tap the card or press Space to flip", then after the flip "Still
    learning" (outlined) and "Know it" (violet), side by side, each with its key (1, 2) in a badge
    from `sm`. The flip turns 0.5 s on the Y axis; a tap on the back turns it back. A new card
    starts on its front with no turn.
  - Round pause and end: the yellow panel of Match's end card (`bg-highlight`, ink border,
    `shadow-offset`). Pause: "Round N is done", "Still learning: a, b", "Start round N+1" (violet).
    End: "You know them all", "N words marked known. Study again plays every word and resets
    nothing: …", then Study again (violet), the Test (when open) and Back to the Quiz (outlined).
    RU: «Круг N пройден», «Ещё учу: …», «Начать круг N+1», «Вы знаете их все». Focus goes to the
    panel's heading; after an answer or a new round it returns to the card.
  - Reduced motion: no turn (the side swaps at once). Existing tokens only, no new colour.

  Measured (local stack at migration 143, `npm run dev`, voc010-quiz with four words carrying a
  meaning and three an example, `?again=1` so all eight play; boxes reset to 0 after): a Playwright
  drive in system Edge, 588 checks, 0 failed: at 360 and 1280, light and dark, EN and RU,
  scrollWidth/innerWidth 360/360 and 1280/1280 on every front, every back, the round pause and the
  end; every face's text inside its face; no empty box on a back; the stack 2, 2, …, 1, 0; 1 before
  the flip ignored; Space and Enter flip; the status region announces the back; focus on the card
  after each answer and on the heading at the pause; round 2 has the two cards marked Still
  learning. Transition 0.5s with motion and 0s under reduced motion; a second tap turns the card
  back. After an answer the next card's turn is the identity on every sample for 300 ms (7 answers,
  0 turned; control: 120 ms into a flip the turn is mid-rotation). `npm run viewport360`:
  `/my/quiz/study?again=1` 360/360 and 1280/1280, EN and RU. `npm run budget:local` (Supabase
  http://127.0.0.1:54321): `/my/quiz/study` 170.2 KB (174,271 B), budget 174 KB (0342: 172,965 B).
  Not measured: a real phone, WebKit's 3D flip, dark theme through `viewport360` (no theme
  option; the drive covers dark).
- Writing check: honest headlines, fifteen of them, in two parts (2026-12-22, ad hoc, owner,
  WRITE-012, docs/decisions/0313 Decisions 20-23, check-v3), SUPERSEDING the WRITE-010 and
  check-v2 entries' headlines ("Nice work!" / "Good start! Now finish the task", «Отличная
  работа!» / «Хорошее начало! …») and the off-task card's "This text doesn't answer the task" /
  «Этот текст не отвечает на задание». Everything else in those entries stands.
  - Five results, three lines each, the variant fixed by the check id (same after a reload and in
    Studio): no errors, one error, has errors (chosen from the stored errors and `improved`,
    `lib/writing/analysis/headline.ts`), partly, off task. English is the owner's wording; the
    Russian, for a result checked at A2, is a draft for the partner's review and never says the
    text has no mistakes (A2 leaves small errors out on purpose):
    - No errors: «Отличная работа! Всё, что нужно, в тексте есть.» · «В точку! Всё понятно, и
      всё задание раскрыто.» · «Блестяще! Именно это и нужно было в задании.»
    - One error: «Отлично! Осталось исправить одну мелочь.» · «Почти идеально! Осталось поправить
      одну деталь.» · «Очень хорошо! Исправь одну мелочь, и будет идеально.»
    - Has errors: «Здорово, в тексте есть всё, что нужно! Теперь поработаем над языком.» ·
      «Хорошая работа! Все мысли на месте. Вот что исправить.» · «Задание получилось! Давай
      посмотрим на детали.»
    - Partly: «Хорошо получается! Вот чего ещё не хватает.» · «Ты на верном пути! Осталось
      кое-что добавить.» · «Эта часть получилась! Теперь добавим остальное.»
    - Off task: «Спасибо за ответ! Но давай вернёмся к заданию. Вот что в нём нужно.» ·
      «Спасибо, что делишься! Это немного не по теме, поэтому давай ещё раз посмотрим на
      задание.» · «Спасибо за текст! Он ушёл в другую сторону, поэтому давай попробуем задание
      ещё раз.»
  - On task and partly: the round icon as before; the headline is one h4 in two lines, the first
    sentence `block text-lg font-bold`, the rest `block text-base font-medium`, then the summary.
    Off task: the muted card keeps one `text-sm font-semibold` line, the whole headline.
  - The lines are worded and split on the server and sent with the check; the card holds none of
    them (`lib/alliengll/writingHeadlineCopy.ts`, server code only).
  Existing classes and tokens; no new colours. Measured (`WRITING_LOCAL_RUN_HEADLINES=1
  scripts/writing-check-local-run.ts`: local stack, `next build` + `start`, Edge, rows written
  with the service role, nothing analysed; each result's longest line, A2 and B1, the theme set
  in the profile): `scrollWidth/innerWidth` 360/360 in light and dark, html.dark true in dark;
  the lead 1-2 lines at 18px/700, the rest 1-3 at 16px/500, the off-task line 3-4 at 14px/600;
  `npm run viewport360` 360/360 for both learners. Unsplit at `text-lg font-bold` the longest
  lines took 4 lines in the 212px column. `npm run budget:local`: applied-practice 304,129 ->
  304,128 B of 304,128 (0 B left), true-or-false 275,303 -> 275,302 B, every other route
  unchanged. Eight real check-v3 results drew their headlines at 360/360. Not measured: 1280px,
  a phone, Studio's detail page in a browser. Do not put the headline strings back in the
  client copy, and do not split a headline in the browser.
- Vocabulary ▶: the Save chip, the notebook row and the Study card front (2026-12-23, VOC-004 #425,
  docs/decisions/0350), SUPERSEDING the "No ▶ (and no "No sound yet") until VOC-004" lines of the
  VOC-005, VOC-006 and VIS-011 entries (0338 item 1, 0340, 0348 item 10). Everything else in those
  entries stands.
  - One button, `app/components/VocabPlayButton.tsx`, the VIS-009 canvas's (0336): 44 px round
    (`size-11 rounded-full`), `border-2 border-ink bg-card text-foreground`, a filled 16 px
    triangle, the brand focus ring. A plain audio element on the clip's public URL, made on the
    first tap; a tap while it plays starts it again. No playing state is drawn.
  - Save chip: ▶ at the right of the violet word box once the word has a clip; the box becomes a
    row (`items-center gap-2`, the text column `flex-1`). Name "Play <phrase>". The chip looks for
    the clip at about 2, 4 and 8 s and shows nothing extra if none arrives: no spinner and NO "No
    sound yet" (owner, 2026-12-22, over the canvas's pending state).
  - Notebook row: ▶ to the right of the phrase and translation in the left column
    (`items-start gap-2.5`); while a word that could be voiced has no clip, "No sound yet" /
    «Звука пока нет» in its place (`w-16 text-right text-xs leading-tight text-muted-foreground`).
    A long own note and a Russian phrase show neither (lib/vocabulary/speech/soundState.ts). Name
    "Play: <phrase>" / «Послушать: <phrase>».
  - Study: ▶ at the card's top right (`absolute right-3 top-3`, `sm:right-4 sm:top-4`) on the front
    only, as the card's sibling so a tap never flips it; the source pill's max width becomes
    `calc(100%-6rem)` beside it. Nothing when the word has no clip (0345). Name "Play: <phrase>" /
    «Послушать: <phrase>».
  Existing classes and tokens; no new colour. Measured at 360px (local stack, real Google clips,
  Edge headless, 2026-12-23): chip 360/360, ▶ present and plays; notebook EN and RU 360/360, 4 ▶,
  names "Play: for later" / «Послушать: for later»; Study EN and RU 360/360, ▶ on the front only,
  a tap on ▶ plays and leaves the front, a tap on the card flips it, Enter and Space on a focused
  ▶ play without flipping. The chip's ▶ arriving after save (2,365 ms) and the notebook's "No
  sound yet" were measured 2026-12-22 (VOC-004 handoff). Cold-load JS (budget:local), 15937b7 →
  after: signed-in lesson 311,791 → 311,791 B, /my/notebook 177,472 → 177,788 B, /my/quiz/study
  174,271 → 174,721 B; no budget raised. Real phones (iOS Safari, Android Chrome): not tested.
- English surface renamed Alina Cher to Floyd (2026-12-23, SHELL-043 #441, docs/decisions/0351),
  superseding the SHELL-025 entry's name and 0156 Decision 11's tagline. The wordmark (landing
  header, course and lesson bands, the sign-in frame, the share cards), the tab-title suffix
  (`· Floyd`), og:site_name, the share texts, the `/my/quiz` tab titles, the calendar feed's name
  and the notebook text file's first line read "Floyd"; the tagline under the wordmark (landing
  header, sign-in frame) reads "born to speak" in both languages. Alina's bio, photo and social
  links are unchanged. Text only: no new classes, tokens or layout; the logo is VIS-012. Both new
  strings are shorter than the old ones ("Floyd" 5 characters vs 10, "born to speak" 13 vs 17).
  Measured (local stack, `npm run dev`, `npm run viewport360`, 2026-12-23): `/` EN and RU and
  `/login?next=/` with "born to speak", `/courses/play-006-smoke`, and signed in `/my`, `/courses`,
  `/my/quiz`, `/my/quiz/study`, `/my/notebook` with "Floyd": all `scrollWidth/innerWidth` 360/360.
  Rendered `<title>`: "Floyd", "Courses · Floyd", "PLAY-006 smoke course · Floyd"; og:site_name
  "Floyd". `npm run e2e -- e2e/signedInHome.spec.ts`: 8 passed. Not measured: dark mode, a real
  phone, the share-card images.
  Do not rename `surface-alina`, `lib/alliengll/*`, `AlinaMarks` or the storage keys.
- The Floyd logo in every English header (2026-12-23, VIS-012 #442, docs/decisions/0352), the
  owner's pick, option 7b, REPLACING the text wordmark of the SHELL-043 entry (and the landing
  header's separate tagline). `FloydLogo`: the furry dinosaur (`public/images/dino/logo.webp`)
  with three violet sound waves, "Floyd" in the display face whose "o" is a recording timer (a
  rainbow ring, `public/images/floyd/timer-ring.svg`, over a `--brand-border` track, with a
  `--destructive-text` dot), and in `full` "born to speak" under the name. `full` on the landing
  header and the sign-in frame (dinosaur 44 / 62 px, name 30 / 44 px, phone / `sm`), `compact` in
  `BandTopBar` (26 / 40 px, 19 / 28 px). One link named exactly "Floyd": `/` signed out, `/my`
  signed in; the landing's logo is now a link. On hover or keyboard focus the spikes turn yellow
  (`logo-spikes.webp` fades in), the dinosaur bobs twice, the waves flicker, the timer runs from 0
  every 7 s and the dot pulses; under prefers-reduced-motion only the spikes change, at once. CSS
  only, no client JS. On a phone the landing header's second row is the toggle and "Courses",
  right-aligned. No new token or hex literal. Measured (local stack, `npm run dev`, Edge,
  `npm run viewport360` with the new `--dark`): `/`, `/login?next=/`, `/courses`,
  `/courses/play-006-smoke`, `/courses/future-imperfect/true-or-false` signed out, and
  `/?view=landing`, `/courses`, the course, the lesson and `/my` signed in, EN and RU, light and
  dark: 40 of 40 `scrollWidth/innerWidth` 360/360 (the compact logo at 30 / 21 px gave 364/360 on
  the signed-out course page). The logo's box is the same on `/` and `/login?next=/` (360: 160 x 47
  at 16,16; 1280: 233 x 64 at 144,20). `npm run budget:local` (local stack): every route within an unchanged budget, `/`
  188.6 KB of 202. Not measured: a real phone, Safari, Firefox.
  Do not inline the dinosaur, do not drop the `aria-label`, and do not grow the compact phone
  size without re-measuring the signed-out course page.
- A learner with no course yet sees the landing (2026-12-23, ad hoc, owner, docs/decisions/0353),
  CHANGING "Someone signed in skips the landing" (0308) for that learner. Their `/`, and a sign-in
  with no deeper `next`, show the landing, with the "My learning" / «Кабинет» pill in the header
  instead of "Log in"; a learner with a course still goes to `/my`, an editor to `/studio`. `/my` is
  unchanged, its empty courses box included. No new markup: the landing already rendered the pill at
  `/?view=landing`. Measured on the local stack, WebKit and Chromium phones: `scrollWidth/innerWidth`
  360/360 on `/` signed in with no course, EN and RU. Not measured: dark theme, a real phone. Do not
  send a courseless learner back to `/my`.
- The Floyd logo takes a learner to `/` (2026-12-23, ad hoc, owner, docs/decisions/0353 Decision 5),
  CHANGING where the logo links in "Someone signed in skips the landing" (0308 Decision 5) and "The
  Floyd logo in every English header" (0352) for a signed-in learner. In `BandTopBar` and the landing
  header it links to `/`, and the landing sends a learner with a course on to `/my`; a learner with
  none stays on the landing. Signed out it is still `/`; an editor's is still `/my`. No visual change.
  Measured on the local stack, WebKit and Chromium phones (`e2e/signedInHome.spec.ts`): the logo's
  `href` on a course page is `/` for both learners and `/my` for the editor; the new learner lands on
  `/`, the learner with a course on `/my`. Do not point a learner's logo straight at `/my`.
- The bundle checkout and return pages (2026-12-23, PAY-011 #412, docs/decisions/0355): new
  `/packages/[bundleSlug]/buy` and `/packages/[bundleSlug]/purchase?order=`, the course checkout's
  shape (PAY-006, VIS-008). The payment panel is the course buy page's, moved unchanged into
  `app/(english)/courses/[courseSlug]/BuyForm.tsx` and shared; the course buy page renders the same
  markup. In place of the course summary: a "Package" / «Пакет» pill, the bundle's EN or RU title
  (the saved choice, no toggle), "N courses · yours to keep", and "This opens" over one bordered row
  per course of the package in its order, a course the buyer already owns at 70% opacity with
  "already yours" / «уже ваш» instead of its level. The price is `bundle_quote` (the offer for the
  buyer's owned count); no struck-through figure here (the What's next band, PROG-028, carries
  it). Closed states as for a course: every course owned -> "Go to My learning"; a pending bundle
  order -> its return page. A paid bundle's return page leads to `/my`, where its courses are.
  Nothing on the English surface links here yet. No new token or hex literal. Measured on the local
  stack (`e2e/bundleCheckout.spec.ts`, WebKit and Chromium phones, EN): `scrollWidth/innerWidth`
  360/360 on the buy page owning none, owning one, owning all, and the return page paid and
  refunded. Not measured: RU, dark theme, a real phone, the pending return state (the course
  page's code path, measured in `e2e/checkout.spec.ts`).
- The Sales page's Packages tab (2026-12-23, PAY-011 #412, docs/decisions/0355): a third tab,
  "Packages" (`?tab=packages`), after Orders and Prices. One card per bundle in PriceEditor's
  look (a closed `<details>`; the summary has the EN title with its key, Active/Inactive, "N
  courses" and "No price" pills), then a "New package" card. Inside: Package key (read-only once
  saved), Title (English), Title (Russian), "Courses, in order" as bordered rows with up, down and
  remove icon buttons and a Draft pill, an "Add a course" select of self-paced courses, the Active
  checkbox and Save. Under a saved package, one price row per owned count (0 to courses − 1:
  "Owns none: full price for N", "Owns k of N: price for N − k"), each PriceEditor's lava id,
  EUR and USD fields with Save prices and Stop selling (the same dialog). Studio classes only; no
  new token. Measured on the local stack (`npm run dev`, Edge, 360 wide, staff-admin): the tab
  closed, `local-package` open with its two rows, the new-package form filled, and a created and
  priced package: `scrollWidth/innerWidth` 360/360 each. Not measured: dark theme, the stop
  dialog.
- The "What's next?" page (2026-12-23, PROG-028 #443, docs/decisions/0354):
  `/courses/<slug>/next`, server-rendered on the grid paper in the saved RU/EN choice with no toggle
  (its `<html lang>` follows the saved choice: `pageLangForPath`'s checkout pattern now takes
  `next`). Reading-frame column, the bundle buy page's look. Top bar with "Back to course" / «К
  курсу»; a marker-yellow pill "Course finished: <title>" / «Курс пройден: <title>»; the spec's
  headline for the finished course as the h1. Then, in order: (1) signed in with both takes still
  stored, a panel "Listen to the difference" with a Before (plain pill) and After (yellow pill)
  `SignedAudio` each (the browser's own controls, no drawn waveform, 0354 Decision 8) and, while
  VOICE_ANALYSIS_MODE is on and the final analysis exists, its `summary` on `bg-brand-subtle`;
  (2) the next-course card, a static paper panel: the course cover (aspect-video, ink rule under
  it; none drawn without a cover), a pill "Next course · A2", the course title, the spec's pitch
  for the TARGET course, the violet offset button with the spec's button text (the learner's next
  open lesson; lesson 1 when not started), and under it "The first lesson is free" or, when no
  lesson of the package needs a purchase, "Already in your package"; (3) the package band, only
  with a bundle offer for the learner's owned count and a saving: pill "<name> package" / «Пакет
  «<name>»», "Three more courses" / «Ещё три курса» (count in words up to five), the courses'
  titles joined by " · ", the top-up large, the sum of the single-course prices struck through
  (screen readers hear "instead of"), a yellow "Save €20" / «Выгода 20 €» pill, and an outline
  "Get the full package" button to `/packages/<key>/buy` (`/login` with that `next` when signed
  out); (4) the other-direction text link, hidden when the package is owned or its course is not
  live; (5) "Help me choose" to `/start`. Package complete (every live course of the package
  done): pill "Package finished", the spec's package headline, the package's courses as bordered
  rows with a violet tick, then the same card labelled "Next level · B1" (after A2) or "Next
  package · B1", with "The first lesson is free. See if this level is right for you" after A2; a
  songs target is a card "Catalogue" / "Song courses" to `/courses?topic=songs`. The practice link
  is PROG-029's. Courses outside the packages: the same card for the film target, or the songs
  card, then the "I want to sound more natural" link to Tricky Pairs. No new token or hex literal.
  Measured on the local stack (`npm run viewport360`, Edge, 360 wide, `scripts/seed-whats-next-local.ts`):
  `scrollWidth/innerWidth` 360/360 for the course screen signed out (band, EN and RU), signed in
  with recordings and summary (EN, RU), package owned (EN, RU; the band's button text absent,
  checked as a failing `--expect`), package complete (EN, RU), and a song course signed out (EN,
  RU). Not measured: dark theme, a real phone, a film course, a B1 package screen.
- "What's next?" replaces "Next course" for the courses the spec lists (2026-12-23, PROG-028 #443,
  docs/decisions/0354 Decision 2). On the lesson's course-complete card and on the finished course
  hero, the violet "Next course: <title>" (card) and the outline "Next course: <title>" (hero) read
  "What's next?" (card, lesson chrome is English) / «Что дальше?» (hero, saved choice) and open
  `/courses/<slug>/next`, for every package course and every song or film course
  (`lib/whatsNext/entry.ts`); every other course keeps PROG-008's link unchanged. Position, classes,
  Share and the notebook line are as they were. Measured on the local stack: the hero, signed in and
  finished, 360/360 in EN and RU; the card (Edge at 360, the lesson reopened by its finisher) links
  to `/courses/fine-thanks-and-you/next`, 360/360.
- The practice picker and its link (2026-12-24, PROG-029 #444, docs/decisions/0354 Decisions 6, 19-22):
  the package-complete screen of `/courses/<slug>/next` gains a text link after the next card,
  "I want more practice at A2" / «Хочу ещё потренироваться на A2» (B1 after a B1 or B1+ package),
  shown only while a package of that level has a live course the learner has not completed. It
  opens `/practice/a2` or `/practice/b1`: the What's next page's look (grid paper, reading-frame
  column, top bar with "Catalogue" / «Каталог» back to `/courses`), the h1 "What would you like to
  practise?" / «Что хотите потренировать?», or "Here’s what else we have at A2" / «Вот что ещё есть
  на A2» when one card is left. One card per such package, stacked, a static paper panel in the
  mockups' order: the cover of the card's course (aspect-video, none drawn without one), a pill
  "4 courses · A2" / «4 курса · A2» (the spec's size and tag, "B1+" for English for Work), the
  package name, the spec's practice-card text, then the price: a small "Full package" / «Весь
  пакет» label (or "One more course" / «Ещё один курс» etc. when part of it is owned, the top-up),
  over the band's price row (now one component, `PriceRow`: price large, the single-course sum
  struck through, the yellow "Save €10" pill), only with a bundle offer for the owned count and a
  saving; then the violet offset "Try it for free" / «Попробовать бесплатно» to the course's next
  open lesson; a package the learner fully owns has no price and "Already in your package" under
  the button. "Help me choose" to `/start` closes the page. No new token or hex literal.
  Measured on the local stack (`npm run viewport360`, Edge, 360 wide, `scripts/seed-whats-next-local.ts`
  with PAYMENTS_MODE=on): `scrollWidth/innerWidth` 360/360 for `/practice/a2` signed out with two
  cards and the full price (EN, RU), `/practice/b1` signed out with one card and the changed heading
  (EN, RU), `/practice/a2` for the package learner with one card (EN, RU), for the top-up learner
  (EN, RU) and for the owner (EN, RU), and the package screen with the practice link (EN, RU).
  Not measured: dark theme, a real phone, a B1 package screen's link, a card with both a cover and a
  price on hosted data.
- Dino Doors at `/my/quiz/doors`, and the hub's four cards (2026-12-24, factory run
  `factory/dino-doors`, docs/decisions/0357, the owner's prototype in `docs/design/dino-doors/`).
  - The hub: a fourth card, "Dino Doors" / «Двери Дино», mark "D", "A word on a cloud, two doors
    with translations: fly through the right one." and "6 words a flight, no timer, nothing saved"
    (RU «Слово на облаке и две двери с переводами: пролетите в верную.», «6 слов за полёт, без
    таймера, ничего не сохраняется»). Minimum 6 distinct translations, the dashed "Needs 6 words:
    save N more" box below it. The list is one column on a phone, two from `sm`, four from `lg`
    (it was three from `md`). The `/my` entry gets a fourth pill and the lead "Practise the words
    you saved: flip cards, a mixed test, match the pairs, or fly through the right door." / «…:
    карточки, смешанный тест, пары или двери Дино.».
  - The route: Match's header (back to the Quiz, the Quiz pill, "Dino Doors", the lead "Read the
    word on the cloud and tap the door with its translation. No rush, the dino will wait.") in one
    `mx-auto max-w-5xl px-4` column at every width. Above the scene, the status line (polite live
    region, two lines' height kept so a verdict does not push the scene down) and six progress
    segments, `bg-muted` until they light in rainbow order, with "N of 6".
  - The scene: the prototype's night sky, theme-invariant (the same in light and dark), 2:1 above
    640px and square at 640px and below; `rounded-[24px]`. The moon and its glow, the stars, two
    hills that scroll; the dino on a jetpack with a six-colour trail; the English word on a white
    cloud with a `--rainbow-6` stroke in the display face; two doors on lilac clouds, a
    `--highlight` frame, a white leaf with a `--brand` knob, the rainbow passage behind it.
    Positions per phase from the prototype's tables, in CSS. Exception: the doors stand in one
    column, so a door with a long label grows and pushes the bottom door down instead of
    overlapping it (0357 decision 1); on the 2:1 scene a door is at least 112px wide.
  - Right: the door swings open (✓ badge, `--door-right` frame), the other fades to 45%, the dino
    looks happy and flies in. Wrong: the tapped door turns `--door-wrong` with a `--door-wrong-fill`
    leaf, a ✕ badge and a shake, the dino shuts its eyes and tilts, the trail fades; then it flies
    to the right door, which opens with ✓. Doors are native buttons, keys 1 and 2, a white focus
    ring.
  - End, inside the scene: the night disc, six rainbow rings and a hill, the moon hidden (0357
    decision 4); "All doors open!", the result line, the happy dino taking the space left, and a
    `--highlight` "Fly again" (a new seed, `?t=`). Under the scene Study and Back to the Quiz,
    outlined. Focus goes to the heading.
  - Reduced motion: no transitions, keyframes or loop; the same states as jumps.
  - Tokens: `--night-*`, `--door-*`, `--rainbow-1..6` in `:root` and `.dark` with the same values
    (0357 lists them); no hex literal outside `app/globals.css`.

  Measured on the local stack (`npm run dev` on the local keys): `npm run viewport360`
  `/my/quiz/doors` 360/360 EN and RU, `/my/quiz` 360/360 EN and RU (voc010-quiz) and EN
  (voc002-learner, "Needs 6 words: save 4 more"), `/my` 360/360 (voc002-learner). `npm run e2e --
  e2e/dinoDoors.spec.ts`: 12 passed on webkit-iphone and chromium-pixel, 360/360 at ask, end and
  RU ask, every ask of flights t=0 and t=1 with the cloud word and both labels inside their boxes
  (cloud 12 to 19.68px, labels 11 to 12.136px). A scratch Edge drive at 641, 700, 760, 1024 and
  1280px: labels inside their doors, the doors not overlapping. Screenshots in
  `.factory/dino-doors/shots/` at 360 and 1280: ask, 300 ms after a right tap, 800 ms after a
  wrong tap, the end with a miss and with none, RU dark, reduced motion, the hub for both learners
  and `/my`. Not measured: a real phone, a screen reader, a `?course=` filter.
- Quiz hub: the Start buttons on one line (2026-12-24, factory run `factory/quiz-hub-start-align`,
  the owner: "Start buttons aren't aligned and it looks bad"). On `/my/quiz` an enabled mode
  card's meta line carries `mt-auto`, so the meta line and Start form the card's foot, pinned to
  the bottom as the catalogue card's foot is (`app/(english)/CourseCard.tsx`). The grid already
  stretches the cards in a row to one height; the spare height now sits between the description
  and the meta line instead of under the button. Titles and descriptions stay at the top, the
  meta-to-Start gap stays 12px (the card's `gap-2` plus the button's `mt-1`), and a two-line meta
  (Dino Doors) grows upwards. Dashed cards (below their minimum) are unchanged: the reason stays
  8px under the description, no button, spare height at the bottom of the box. On a phone (one
  column) nothing changes, since each card is as tall as its content. No new class, colour or copy.

  Measured on the local stack (`npm run dev` on the local keys, scratch Edge drive, pointer off the
  cards): Start bottoms before the change 571/551/531/571 at 1150px and 1280px (EN), 551/591/551/591
  at 1280px (RU dark), 547/547 and 779/819 at 700px; after it 571/571/571/571 (EN 1150 and 1280),
  591/591/591/591 (RU dark 1280), 547/547 and 819/819 (700). 360px identical before and after
  (587.5/819.5/1051.5/1283.5 EN). `npm run e2e -- e2e/quizHub.spec.ts`: 12 passed (two setup sign-ins, five
  tests on each of webkit-iphone and chromium-pixel): every foot 18px, meta to Start 12px at 1280
  and 360, dashed reasons 8px under the description. `npm run viewport360` `/my/quiz` 360/360 EN
  ("Start"), RU ("Начать"), RU dark, and voc002-learner ("Needs 4 words"). Screenshots in
  `.factory/quiz-hub-start-align/shots/`. Not measured: a real phone, a `?course=` filter.
- Notebook Vocabulary: a new word's translation arrives by itself (2026-12-24, ad hoc, owner:
  "translation doesn't come live"). A word added with "Add a phrase", or re-phrased with Edit, is
  translated after the action answers (0338), so the row came up as "Translation on its way" and
  stayed so until a reload. `PendingTranslations` refreshes the page at about 2, 4 and 8 s after a
  word turns pending while the page is open, the Save chip's series for a clip (0350 Decision 7),
  and stops once it has its translation. Words already pending when the page opens start nothing.
  No new markup, class, colour or copy; the row changes from the pending line to the translation
  it always showed after a reload. Not measured: 360px (nothing new is drawn), the page's JS bytes.
- Quiz result: course rows show the price and buy link (2026-12-24, PAY-012, factory run
  `factory/pay-012-quiz-result-prices`, docs/decisions/0358, 0323 Decision 5). This amends the
  2026-11-28 "Onboarding quiz at `/start`" entry's "No price, buy button or sign-in ask": the result
  still asks for no sign-in, but a course row on sale carries the course hero's buy link. It shows
  while `PAYMENTS_MODE` is on, on a live, self-paced course with an active offer that is not open to
  the viewer in full (the course page's `!allOpen`). It sits at the bottom of the row, under the
  badges: a `PAPER_LINK_CLASS` link, `-ml-1` so its text lines up with the title (the buy page's
  way), `self-start`, wrapping and never truncated, the hero's label "Buy the course · €20" /
  «Купить курс · 20 €» (EUR when there is one, else USD), `aria-describedby` the row's title. Signed
  out it goes to `/login?next=/courses/<slug>/buy`, signed in to the buy page, as on the hero. The
  songs card's rows follow the same rule; the "also fits", next-step and "nothing playable" lines are
  text and show no price. "Start for free" stays the one filled button. A row with no price is
  unchanged, with no title id. No new class, colour or copy.

  Measured on the local stack (`npm run dev` on the local keys, the What's next fixture listed, then
  unlisted again): `npm run viewport360` `/start?g=talk&l=1&talk=3` 360/360 with `PAYMENTS_MODE=on`
  signed out EN ("Buy the course · €20") and RU («Купить курс»), signed in as
  `whatsnext-learner@` (buy links to `/courses/<slug>/buy`) and as `whatsnext-owner@` (both paid
  courses granted, no buy link); with `PAYMENTS_MODE=off` `/start?g=talk&l=1&talk=1` and `talk=3`
  360/360 EN and `talk=1` RU, no buy link. The links measured 178x44px (EN) and 163x44px (RU) at 360
  and 1280. `npm run budget:local` (Supabase http://127.0.0.1:54321): `/start` and
  `/start?g=talk&l=1&talk=1`, desktop and phone, 166.6 KB (170583 B) before and after. Screenshots
  in `.factory/pay-012-quiz-result-prices/shots/` at 360 and 1280. Not measured: a real phone, a
  screen reader, dark mode, a priced song course on the running app (unit tests only).
- Studio course editor, Words: "Download CSV" (2026-12-24, VOC-014 #438, factory run
  `factory/voc-014-word-extras-exports`, docs/decisions/0359). Studio only. Amends the "Words" entry
  above.
  - A third button in the "Add word" / "Import file" row, after them and outside their `WriteArea`,
    so it stays enabled on a lapsed seat (reading is open, 0337 item 9): the same
    `SECONDARY_BUTTON min-h-11`, lucide `Download` icon, "Download CSV". It shows only while the
    list has words (`counts.all > 0`); an empty list has no button. The row wraps, so at 360px it
    sits on a second line under "Add word".
  - It always downloads the whole list, whatever the search box or the menu shows. While it waits
    the label reads "Downloading…" and the button is disabled; any failure is the toast "Could not
    download the words. Try again." and saves nothing.
  - The Studio Guide's `course-words` article gains the step and two tips in the same commit.
  - Existing classes and tokens; no new colour.

  Measured (local stack, `npm run dev` on the local keys, a scratch Edge drive, the scratch course
  `voc014-words-smoke` as `staff-admin@example.com`): `npm run viewport360` `/studio/courses/<id>`
  with `--expect="Download CSV"` 360/360 at `--width=360` and 1280/1280 at `--width=1280`; the
  re-import dialog 360/360 and 1280/1280; `play-006-smoke` as `staff-teacher@example.com` with
  `--expect="No words yet"` 360/360 and 1280/1280, no Download button. Screenshots in
  `.factory/voc-014-word-extras-exports/shots/` at 360 and 1280: the button row, the busy label,
  the failure toast, the re-import preview (0 new, 0 changed), the empty list. Not measured: a
  lapsed seat, dark mode, a production build, a real phone, Excel opening the file.
- Buy pages: a deleted account's closed state (2026-12-24, PAY-013 #415, docs/decisions/0360).
  Amends the checkout entries above (0317, 0327, 0355).
  - `/courses/[courseSlug]/buy` and `/packages/[bundleSlug]/buy` gain a third closed state beside
    "already open" and "payment in progress", the same layout (one panel, one action): the title
    "This account was deleted" / «Этот аккаунт удалён», a body saying nothing was charged and to
    sign in with another account, and a "Sign out" / «Выйти» button (`OFFSET_CTA_CLASS`, a plain
    POST to `/auth/sign-out` with `next` = the buy page). No checkout form. `data-checkout-state`
    is `account_deleted`.
  - Shown only when the route sent the buyer back with `?error=account_deleted` AND the caller's
    `profiles.deleted_at` is set (or unreadable). A live account ignores the code and sees the
    form, with no inline error.
  - Existing classes and tokens; no new colour.

  Measured (local stack, `npm run dev` on the local keys with `PAYMENTS_MODE=on`, a local account
  `pay013-deleted@example.com` with `deleted_at` set): `npm run viewport360` on
  `/courses/play-006-smoke/buy?error=account_deleted` 360/360 EN and 360/360 RU. A scratch Edge
  drive at 360: a real form POST as that account landed on `?error=account_deleted` with the state
  shown and no checkout form, the dev log printed `lava checkout: order_account_deleted`, and
  `payment_orders` held 0 rows for it; "Sign out" landed on
  `/login?next=%2Fcourses%2Fplay-006-smoke%2Fbuy`; `pay006-buyer@` on the same crafted URL saw
  the form and no deleted text. Not measured: the bundle page (migration 145 is not on the local
  stack), dark mode, a real phone, a production build.
- My learning redesign: one header with the EN/RU switch and a Settings gear, a greeting and one main block (2026-12-25, factory run `factory/my-learning-redesign`, docs/decisions/0361, 0362; owner: "The language switch on every page is approved").
  SUPERSEDES the "Tabs across the personal area" entry (0251), the "My learning" / «Кабинет» pill
  entry's never-hidden label and its "no `<details>`" (0252), the editor's Studio row on `/my`,
  the "Learner home" layout (0120, 0179's Continue row on `/my`, 0242's notebook link row), and the
  "Quiz entry on `/my`" card (0341). The owner's spec and mockups are in `docs/design/my-learning/`.
  - Header on every My learning page (`/my`, the Notebook, the Quiz hub and its four modes,
    Settings, Messages, a thread), `MyHeader.tsx`: the compact Floyd logo; on the right "All
    courses" (from `sm`), the shared `LanguageToggle` ("Language" / «Язык», 44px high through its
    new `tall` prop, this header only), the pill, and a 44px round gear link (`border-2 border-ink
    bg-card`, lucide `Settings`) to `/my/settings`, named "Settings" / «Настройки», filled
    `bg-highlight` with `aria-current="page"` on Settings. One row at 360px. The tab row is gone.
    Back links move under the header as plain links: the hub "← My learning", a mode "← Quiz", a
    thread "← Messages". The Notebook's download icon moves to its title row.
  - The pill on every English page: "My learning" / «Моё обучение»; below `sm` the circle only
    (now `size-9` in a 44px frame); an editor's pill is a `<details>` menu (`border-2 border-ink
    bg-card shadow-offset` panel) with "My learning" and "Studio".
  - `/my`, a column of at most 1040px: the greeting h1 ("Hi, {name}!" / "Welcome back, {name}!"),
    then the main block, a lilac `bg-night-cloud` block (2px ink outline, `rounded-[20px]`, the
    offset shadow): New (title, line, "Start for free" + "Browse courses", the flying dino with a
    rainbow trail on a `brand-subtle-hover` disc), Continue (the 4:3 cover, "Lesson n of N", the
    title, one segment per lesson: complete `bg-brand`, current `bg-highlight`, the rest `bg-card`,
    "Continue the lesson"), Start (cover, title, "Start the course"), Choose ("Choose your next
    course", the dino, "Browse courses").
  - Keep Talking: open (`bg-night-sky`, white title, `text-night-text`, a "Coming soon" pill in
    `bg-highlight`, the record visual: six rainbow arcs, a `destructive-text` centre, a white mic,
    rainbow bars) right after the main block for a learner with a purchase; locked (`bg-muted`,
    `border-muted-foreground`, two outlined pills "Coming soon" and "Opens with any course", grey
    ring with a `Lock`, "Choose a course" `OUTLINE_CTA_CLASS`) after Notebook + Quiz otherwise.
    Nothing in the open block is focusable.
  - Notebook (`bg-highlight`) and Quiz (`bg-card`) side by side from 860px: the Notebook's page
    (`bg-card`, four ring holes) under two tabs (Vocabulary on `night-cloud`, Fixes on
    `--door-wrong-fill`, the selected one `bg-card`), 4 newest words (phrase left, translation
    right) or 3 newest fixes (the quote struck in `text-muted-foreground`, the correction's changed
    words on `bg-success-subtle` with a 3px `border-success` underline); "Open Notebook". The Quiz:
    Dino Doors' sky in an outlined frame with the floating dino (New: a `night-white` cloud with a
    `rainbow-6` stroke and "hello"), four mode links 2×2 on `bg-brand-subtle-hover`, "Open the
    Quiz". With 0 words only the invitation text.
  - My courses: a 150px-minimum grid (two per row at 360), each card a 4:3 cover, the title, a
    thin bar (`bg-brand` / `bg-muted`) and "Lesson n of N", "Not started" or "Finished". The
    average score is not on `/my` any more (it stays on the course page).
  - Then Up next (no Continue row), Next call, Homework, Calendar, Messages, Teachers, Reminders,
    Feedback, unchanged.
  - Russian titles keep the names: Notebook, Quiz, Study, Test, Match, Dino Doors (page titles and
    the hub's mode titles), Keep Talking. This changes the "Vocabulary and Quiz design picks"
    copy for those titles only.
  - Existing classes and tokens; no new token, keyframe or hex value. In dark mode the invariant
    fills (`highlight`, `night-*`, `--door-wrong-fill`) keep `text-highlight-foreground`.

  Measured (local stack, `http://127.0.0.1:54321`, seeded):
  - `npm run viewport360` (dev server on the local keys): `/my` 360/360 in all five main-block
    states (onb-new-learner, myl-free, myl-three, myl-start, myl-done), EN and RU, each with
    `--expect` on its state's own text; `/my/quiz`, `/my/quiz/study`, `/my/quiz/test`,
    `/my/quiz/match`, `/my/quiz/doors`, `/my/notebook`, `/my/settings`, `/my/messages` and a thread
    360/360, EN and RU.
  - `npm run e2e -- e2e/myLearning.spec.ts`: 56 passed (WebKit and Chromium at 360). The header in
    order on all ten routes; every header row "need 302 / box 328, slack 26" (EN and RU); RU
    pressed, reloaded, `<html lang="ru">` on each; Study kept "2 of N", Test "Question 2" and its
    final score, Match "1 of 6 pairs", Doors "1 of 6" across the switch; the pill 44x44 at 360
    (EN/RU, `/my`, `/courses`, `/my/notebook`); the editor's menu; locked Keep Talking text
    contrast light 4.62:1, dark 5.86:1; the dino's `animation-name` `dd-bob`, and `none` under
    reduced motion; the `/my` column 1040px at 1280. Full `npm run e2e`: 207 passed, 3 skipped.
  - `npm run budget:local`: `/my` 171.4 KB (budgets 180/182/182), `/my/notebook` 174.2 (180),
    `/my/quiz` 167.2 (174), study 171.0, test 170.2, match 171.0 (174), doors 174.6 (178),
    `/my/messages` 167.2 (184), `/my/settings` 200.4 (208); "All routes within budget."
  - Screenshots at 1280 EN and 360 RU in `.factory/my-learning-redesign/shots/`, and `/my`
    Continue in dark mode.
  Not measured: course covers on the local stack (the image optimiser refuses `127.0.0.1`, "resolved
  to private ip", so every local cover is a broken frame; hosted covers are unaffected), a real
  phone, an in-app browser, a Notebook preview with more than 3 fixes on screen (no fixture has more
  than 1; the 3-fix and 4-word caps and the newest-first order are proven by
  `lib/myLearning/preview.test.ts`, which fails with either `.slice` removed), the landing, catalogue and course headers beyond the pill's avatar-only change (their e2e passed).
- EN/RU switch on /start, /dino, /practice, checkout, What's next, /completed, /join, /pass and /invite; the invite page in Russian (2026-12-25, factory run `factory/language-switch-pages`, docs/decisions/0363, 0361).
  SUPERSEDES the "Cohort invites" entry's "English, no toggle" for `/invite/<token>` (0107), and
  the "no toggle" of `/start` (0257), `/dino` (0278), `/practice` and What's next (0354), the
  checkout and return pages (0317, 0327, 0355), `/completed` (0209) and `/join`, `/pass`.
  - Each page's `BandTopBar` gets the shared `LanguageToggle` ("Language" / «Язык», from the new
    `app/(english)/languageLabel.ts`) with `tall` (44px, as My learning; the course page,
    catalogue and landing keep their size). Placement is the course page's: from `sm`, logo,
    switch, back link, pill.
  - Signed in: the existing two-row phone bar (row 1 logo and pill; row 2 the back link and the
    switch, or the switch alone at the right where the page has no back link: checkout, return
    pages, `/join`, `/pass`, `/invite`). Signed out: one row, logo, switch, back link.
    `/completed` has no pill.
  - New `BandTopBar` prop `backIconOnPhone`: below `sm` the signed-out row's back link is its
    arrow only, the label kept as `aria-label`. Passed by `/start`, `/dino` and What's next only,
    whose rows measured under 8px of slack at 360px (0363 Decision 3). Do not add it where the row
    fits: `/practice` measured exactly 8 and keeps its label.
  - `/invite/<token>` follows the saved choice in all eight states, with new Russian copy
    (pending partner review); the pill and `LinkStatementCard` follow it. The tab title, link
    preview and share card stay English. `<html lang>` now follows the choice on `/invite`,
    `/join` and `/pass`.
  - Switching keeps the page as it was: the URL, `/start`'s unsent Q1 ticks, a `/dino` run, the
    buy form's consent tick and currency (all uncontrolled or ref-held state; nothing keyed by
    language). Course titles and content never change.
  - No new class, token, colour or hex value.

  Measured (local stack, `http://127.0.0.1:54321`, seeded): header slack at 360px signed out
  `/start`, `/dino`, What's next 84 (EN and RU), `/practice` 8 EN / 23 RU, `/completed`,
  `/join`, `/pass`, `/invite` 122; as prog002 every row 60 or more; the switch 44px high; at
  1280px left of the back link and the pill (`e2e/languageSwitch.spec.ts`, WebKit and Chromium).
  `npm run viewport360` 360/360 on every route, EN and RU, signed out, as prog002 and as the
  buyer (42 runs). `npm run budget:local`: "All routes within budget." (`/dino` 171.8 KB of 189,
  every other route here 167.2 or 167.6 of 174 to 184). Screenshots at 360 and 1280 in
  `.factory/language-switch-pages/shots/`.
  Not measured: What's next signed in and its recordings (no local fixture has finished
  `no-way`), a pending return page, the invite's non-404 states in a browser (render-tested in
  `invite/[token]/page.test.tsx`), a real phone.
- Lesson chrome in the saved language, with the EN/RU switch on lessons, the lesson preview and /runs (2026-12-25, factory run `factory/lesson-language-switch`, docs/decisions/0364, 0361).
  SUPERSEDES "Lesson chrome is English" (2026-10-07, 0080 Decision 5): every interface string on
  `/courses/<c>/<lesson>`, the author's preview `/preview/lessons/<id>` and its Visitor view, and
  `/runs/<run>` follows the saved EN/RU choice, and each of them has the switch.
  - `LessonBand` and `/runs` pass the shared `LanguageToggle` ("Language" / «Язык», `tall`, 44px)
    to `BandTopBar`. Signed in: the two-row phone bar (row 1 logo and pill, row 2 back link and
    switch). Signed out, the preview and the Visitor view: one row, logo, switch, back link, with
    `backIconOnPhone` (the back link is its arrow below `sm`): that row measured -25px of slack in
    English at 360px without it. From `sm`: logo, switch, back link, pill. The Visitor view's
    "can't reach this lesson" state, which has no band, gets a bar with the switch alone.
  - What follows the choice: the player's buttons and hints, "Exercise N of M", the band's
    "Lesson N of M · K min · J exercises" (Russian plurals), the strip's names, the completion and
    course-complete cards (points `ru-RU`, "1,5 из 2"), the sign-up offer, the paid, sign-in and
    scheduled screens (the date in `ru-RU`), the voice and writing cards and their AI feedback
    panels, the sidebar, the Save chip, its panel and the "Add a phrase" dialog, the voice task's
    limit ("До 2 мин"). The writing result box is Russian at A2 under either choice (0313 D17)
    and follows the choice at B1/B2, its headline too. The Notebook's Russian empty Vocabulary
    line names «В словарь».
  - What never changes: authored content, course and lesson titles, the AI's own text, the tab
    title and share cards, the 404 and error boundary, the preview's and Visitor view's Studio
    bars and editor cards, the ask-the-teacher attachment card, `LessonPlayerError`.
  - Switching keeps the lesson as it was: typed and checked answers, the strip and completion
    numbers, a writing draft, voice takes on the device, the sign-up offer's typed email; no
    second `lesson_start` (the player keeps its first attempt per lesson version, 0364 D6).
  - Russian is sent with the server render and read through `LessonCopyProvider`; English stays
    each component's default, so Studio and the lesson-player demo are unchanged. No new class,
    token, colour or hex value.

  Measured (local stack, `http://127.0.0.1:54321`, seeded): header slack at 360px 84 signed out
  (EN and RU, lesson, `/runs`, preview, Visitor view), 69 EN / 119 RU signed in; the switch 44px
  high, at 1280px left of the back link and the pill (`e2e/lessonLanguage.spec.ts`, WebKit and
  Chromium). `npm run viewport360` 360/360 on 22 route, language and account runs. `npm run
  budget:local`: "All routes within budget."; the free lesson signed out 234,979 B against the
  base commit's 234,190 B. Screenshots at 360 and 1280 in
  `.factory/lesson-language-switch/shots/`.
  Not measured: WebKit recording a take, a Russian AI feedback panel or B1 writing result in a
  browser (render-tested), the scheduled screen in a browser, a real phone; screen-reader-only
  English left in the drag and carousel controls (0364 "Not verified").
- Sign-in, sign-up and password reset in the saved language, with the EN/RU switch (2026-12-25, factory runs `factory/auth-language-switch` and `factory/auth-language-switch-2`, docs/decisions/0365, 0361).
  SUPERSEDES, for the Floyd entry only, "Sign-in from the English surface" (0135: English, fixed,
  no cookie read) and extends "Sign-in screens in the landing's paper look" (0222). The Floyd entry
  (`/login` or `/signup` with a `next` outside `/app`, and `/reset-password` for everyone) follows
  the saved EN/RU choice; the Colloquiz entry (no `next`, or one under `/app`) stays English with
  no switch and its form panel's HTML unchanged.
  - `PaperAuthFrame`'s header is one row: the Floyd logo on the left where it was (x 144, y 20 at
    1280), the shared `LanguageToggle` ("Language" / «Язык», `tall`, 44px) on the right, at every
    width. No pill, gear or back link.
  - What follows the choice: every heading, sub-line, label, placeholder (the Russian examples are
    «Анна Смирнова» and «Берлин»), button and loading label, both consent lines, the toggle and
    forgot lines, the footnote, "Check your email" and its two buttons, the `?error=` and
    `?notice=` messages, the screens' own errors and seven Supabase errors (any other shows
    Supabase's English), and both `/reset-password` states. `<html lang>` follows it.
  - Switching keeps the mode, every typed field, the consent tick, the forgot view, "Check your
    email" with its address, a shown error or notice and the reset form. `/signup` is served by the
    login route (a `next.config.ts` rewrite) so "Sign up" then a switch keeps the fields (0365 D8).
  - "Back to sign in" after "Check your email" keeps `next`.
  - Strings in `app/(colloquiz)/(auth)/authCopy.ts` (English, the default) and `authCopyRu.ts`
    (server only, pending the partner's review, «вы»). No new class, token, colour or hex value.

  Measured (local stack, `http://127.0.0.1:54321`): header slack at 360px 93 (EN and RU, the four
  routes, `e2e/authLanguage.spec.ts`, WebKit and Chromium, all 32 passing in the full e2e run);
  `npm run viewport360` 360/360 on 14 route and language runs; plain `/login` and `/signup`'s form
  panel byte-identical to the base build at 360 and 1280, with and without `ru`. Budget: `/login`
  +1,680 B (300,979 B) and the signed-out free lesson +187 B (235,167 B) against the base, `/`
  unchanged; the owner accepted these figures (2026-12-25, 0365 "Budget"). Screenshots at 360 and
  1280 in `.factory/auth-language-switch-2/shots/`.
  Not measured: a real phone, OAuth in Russian past the button. Do not draw the Floyd entry's
  strings from `authCopyRu.ts` in a client module (it must stay out of `.next/static`), and do not
  give `/signup` its own page again without re-running 8(b).
- Keep Talking at `/my/keep-talking`, and the `/my` block's "Start talking" link (2026-12-25,
  factory run `factory/keep-talking`, docs/decisions/0366, run 1 of 2; the owner's mock-up and its
  screenshots in `docs/design/keep-talking/`).
  - `/my`: the open block's "Coming soon" pill is a "Start talking" / «Начать говорить» link to the
    game (`highlight`, an `ink` border, 44px, a `night-white` focus ring on `night-sky`); the record
    visual is the same link, `tabIndex={-1}` and `aria-hidden`, so the block has one tab stop. The
    locked block loses its "Coming soon" pill and keeps "Opens with any course". Both looks read
    `getKeepTalkingAccess` (any live grant or run enrolment), no longer the listed courses.
  - The route: `MyHeader`, "← My learning", the "Speaking game" pill, the h1 "Keep Talking" (never
    translated) and the intro, in Dino Doors' `mx-auto max-w-5xl px-4` column. Locked (no
    purchase): the line "Keep Talking opens with any course." and an outlined "Choose a course",
    nothing else. Open: the level row, the scene, the panel.
  - The level row: "Your level", five joined native buttons A2, B1, B1+, B2, C1 in one `ink`
    outline (`aria-pressed`, the chosen one `highlight`, an inset `brand` focus ring), disabled in
    `spin` and `rec`, then "Up to 90 seconds to talk" in `muted-foreground`; at 640px or less the
    buttons fill the row and the time line wraps under it. Pressing another level ends the round
    (back to `start`, the takes gone); pressing the level that is already pressed, in any phase,
    keeps the question and the takes (round 2 of the code review, docs/decisions/0366 Decision 4).
  - The scene: Dino Doors' night sky (`DoorsSky`, the same hills scrolling), 2:1, 4:5 at 640px or
    less, `rounded-[24px]`. A white cloud with a `rainbow-6` stroke at the mock-up's place carries
    the question in bold ink (smaller above 52 characters), or "Your question will land here". The
    jetpack dino (`fly`, `happy` while recording) and a six-band rainbow from its nozzle, drawn from
    the voice; the dino leans back in a pause and the hills slow. Bonus words, "Bonus words" over
    up to three `rainbow-6`-outlined pills, a column on the right (at most 25% wide) or a row at the
    bottom at 640px or less; shown in `think` and `rec` only.
  - The result, inside the scene on the night sky at 93%: "That was your voice" or "Two takes, one
    question" in the display face, the question, then per take a round white Play/Pause button, the
    take's rainbow, and "Take N", "N seconds", "N long pauses" (no bonus-word count). The scene grows
    with it, never below 2:1 or 4:5.
  - The panel under the scene: an `ink`-outlined card. `start`: "A random question for your level"
    and "Spin a question" (`brand`). `spin`: "Spinning…". `think`: "Think for a moment: N", then
    "Ready when you are"; "Another question" and "Start talking" with a `--door-wrong` dot, both
    outlined. `rec`: the `m:ss` clock in the display face, a `brand` bar over 90 s on `muted`, and
    "Finish" with a `--door-wrong` square. `done`: "Say it again, better" (`brand`) and "New
    question" (outlined). Notices sit on top of the panel in `destructive-text`. At 640px or less
    the buttons fill the width.
  - Not ported from the mock-up: its hex values and font link, "How the game works", the "Mock-up:"
    note, "Get feedback" and its panel, "Hold to pause the voice" and "Skip to the end".
  - Reduced motion: the spin lands at once; the hills, the idle sway and the trail outside `rec`
    keep still; in `rec` the trail and the height still follow the voice.

  Measured: see docs/decisions/0366, "Measured" (the e2e, `npm run viewport360` and the budget, on
  the local stack). Screenshots in `.factory/keep-talking/shots/` at 360 and 1280. Not measured: a
  real phone, a real room's noise, a screen reader, Safari's recorder.
- Keep Talking's small fixes after run 1 (2026-12-25, PROG-031 #459, docs/decisions/0367).
  - The locked page's intro is its own line, naming no control the page lacks: "A speaking game: a
    random question for your level, up to 90 seconds to answer it out loud, and a dino that flies
    while you speak." / «Разговорная игра: случайный вопрос для вашего уровня, до 90 секунд на ответ
    вслух и динозавр, который летит, пока вы говорите.» The open page keeps "Choose your level, spin
    a question…".
  - A take whose `play()` the browser refuses shows "Your browser couldn't play this take." /
    «Браузер не смог воспроизвести эту попытку.» under its facts, in `night-white` semibold (the
    take's bold name colour), `role="status"`; Play stays Play, and a later successful play clears
    the line. No new class beyond `.kt-play-failed`, no token, colour or hex value.
  - Panel buttons' `hover:bg-muted` is unchanged and is NOT a touch-screen bug: Tailwind v4's
    `hover:` compiles inside `@media (hover:hover)` (the built CSS, 0367). Do not add
    `[@media(hover:hover)]:` to it; it would emit the same rule twice.

  Measured (local stack, `http://127.0.0.1:54321`): `npm run viewport360` 360/360 on
  `/my/keep-talking` locked (myl-free) and open (kt-player), EN and RU, each with `--expect` on its
  intro; in `e2e/keepTalking.spec.ts` (35 passed, 7 skipped: WebKit's microphone tests) think after
  a tap 360/360 on WebKit and Chromium, the play-refused result 360/360 EN and RU on Chromium.
  Not measured: a real phone, an Android phone that reports `hover: hover`.
