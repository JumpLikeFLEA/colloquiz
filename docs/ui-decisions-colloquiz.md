# UI decisions — Colloquiz (legacy quiz platform)

Entries moved verbatim from `docs/ui-decisions.md` on 2026-12-08, in their
original order. They record deliberate UI decisions on the quiz platform under
`/app`, which is legacy and frozen (docs/decisions/0280) and removed under M6.
Read them when a breakage or security fix touches one of these surfaces (see
`docs/colloquiz-legacy.md`). They are not loaded into any session, and no new
entry is added here: the platform gets no new UI.

Shared surfaces (the sign-in screens, the legal pages, account export and
deletion, error boundaries) stay in `docs/ui-decisions.md`.

## Entries
- SubjectGrid (app/components/SubjectGrid.tsx): the per-card difficulty pills 
  are GONE (2026-07-26), superseding the 2026-07-13 entry that added a 
  preselected "Any difficulty" pill and removed the "Choose a difficulty above 
  to start" warning. Twelve subjects × four pills was ~48 controls for one 
  decision, so difficulty became a single page-level segmented control (Any · 
  Easy · Medium · Hard) in the filter row, right of the search field, driven by 
  `?difficulty=` — allow-listed in lib/difficultyFilter.ts, anything 
  unrecognized falls back to "any", which still sends "mixed" to the quiz API 
  like Random Quiz does. Search stays client-side and instant: difficulty is 
  structural and shareable, search is not — the asymmetry is deliberate. Card 
  counts come from getSubjectStats().byDifficulty (one grouped RPC, migration 
  008) so the number always matches what a quiz at that difficulty would serve. 
  The segmented control uses the --brand / --brand-subtle tokens, not literal 
  hex. Do not restore the per-card pills or the warning
- SubjectGrid: subjects below the 10-question quiz size at the selected 
  difficulty render as unavailable (2026-07-26) — dimmed to opacity-50, 
  `disabled` on the card button (so unclickable and out of the tab order), the 
  affordance omitted, and the count line replaced by the reason with the real 
  number: "Only 3 questions · needs 10". Deliberately DIMMED, NOT HIDDEN: 
  hiding makes the catalogue look smaller than it is, dimming says the subject 
  exists and is worth returning to at another difficulty. The page therefore 
  filters subjects only on their all-difficulty total (a subject with zero 
  questions anywhere is still absent) — difficulty never removes a card. When 
  search + difficulty leaves nothing playable, a notice sits ABOVE the grid 
  (not in place of it) naming the reason and offering "Try any difficulty" / 
  "Clear search". Availability is derived from questionCount, which is already 
  difficulty-aware, so it needs no state of its own
- SubjectGrid: the per-card "Start Quiz" button is GONE (2026-07-26) and the 
  card itself is the start action — twelve identical primary buttons on one 
  screen was the whole problem. The card root is a real `<button type="button">` 
  (not a div with onClick), so keyboard focus, Enter and Space come from the 
  platform; its accessible name is an aria-label naming the subject, count and 
  difficulty. Inner `<p>`/`<div>` became `<span className="block …">` because a 
  button's content model is phrasing content — same rendering, valid HTML, and 
  it keeps the tree free of nested interactives. Hover/focus reveals a "Start →" 
  affordance and shifts the border; focus-visible draws a brand ring. The 
  page-level Random Quiz button and the Deep Dive link are untouched. Do not 
  restore the per-card button
- NotificationBell (app/components/NotificationBell.tsx): the Topbar's 
  decorative Bell button (with its hardcoded unread dot) was replaced 
  (2026-07-17) by a working notification-center popover. No Figma source 
  exists for this surface; it is composed entirely from classes already used 
  in Topbar/cards (like the AuthScreen "Check your email" precedent). The 
  unread dot is unchanged but now rendered only when unread > 0; do not 
  restore the static button
- Groups (app/(main)/groups/**): the whole collaborative-group surface added 
  (2026-07-22) — group list, group detail (invite link, roster, quiz list), 
  peer review queue, per-question quiz builder, and the join-by-link page. 
  No Figma source exists for any of it; composed entirely from classes 
  already used in StudentsView.tsx (invite-link block, roster rows, 
  empty states), MyQuizzesView.tsx (quiz rows, confirm dialogs) and 
  my-quizzes/builder (question editor fields), same precedent as 
  NotificationBell. Do not remove
- Leaderboard (app/(main)/leaderboard/**): the casual XP ranking surface added
  (2026-07-22) — global and per-subject boards over 7-day / 30-day / all-time
  windows, a one-time privacy notice, and a hide-me toggle. A "Standings"
  section was added to groups/[id]/GroupDetailView.tsx (as a section, not a
  tab — that view is a stack of sections, it has no tab bar), and a rank strip
  plus a "Public name" field to dashboard/DashboardView.tsx. No Figma source
  exists for any of it; composed entirely from classes already used in
  AchievementsView.tsx (filter pills), StudentsView.tsx (roster rows, empty
  states) and the Dashboard cards — same precedent as NotificationBell and
  Groups. The sidebar entry uses `Medal` because `Trophy` is Achievements.
  Do not remove
- Duels (app/(main)/leaderboard/ Competitive tab, app/api/duels/**): async
  1v1 duels between group co-members added (2026-07-22), rated with Glicko-2.
  A duel is metadata over an ordinary shared quiz, so both players play it
  through the existing /quiz/[id] flow and it earns XP like any other quiz.
  The challenge dialog lives in GroupDetailView's member rows (Swords icon).
  No Figma source; composed from the existing dialog, pill and row classes.
  The rating number is NEVER rendered — player_ratings has RLS on with no
  policies and no grants, so it is unreadable even by its owner; only the
  tier reaches the client. Do not add a rating display
- Public name (2026-07-22): leaderboards render profiles.display_name and
  never full_name. The app elsewhere resolves `full_name || display_name`, and
  full_name is what the Dashboard form writes — typically a real name — so
  display_name was repurposed as the public handle rather than publishing it.
  Keep leaderboard surfaces on display_name only
- AppSidebar (app/components/AppSidebar.tsx): "Groups" added to navItems and 
  the Author section hidden (2026-07-22) behind the `SHOW_AUTHOR_NAV = false` 
  constant, because the tutor/author flow is dormant while Groups is the 
  active collaboration surface. The authorItems array, the /students and 
  /my-quizzes/builder routes, and all tutor RLS/data code are deliberately 
  left intact — flip the constant to restore the nav. Do not delete the 
  author code
- Settings > Account made functional (2026-07-27, migration 022 + lib/avatar.ts +
  lib/profileFields.ts + settings/AccountSection.tsx + settings/ProvidersSection.tsx):
  the pencil-toggle edit form from the identity move became a real labelled form
  with per-field validation, dirty tracking and a Save/Discard pair. REQUIRES
  MIGRATIONS 022 AND 023 (profiles.avatar_url + a public "avatars" storage bucket
  with owner-scoped policies; then the column-level GRANT that makes the new
  column writable). 006 revoked blanket UPDATE on profiles in favour of a column
  ALLOW-LIST, so EVERY new profiles column the app writes from a user session
  needs its own GRANT — without it the write fails with "permission denied for
  table profiles", which is a grant error checked BEFORE RLS, not a policy
  failure. Avatar limits (2 MB; PNG/JPEG/WebP) are declared once in
  lib/avatar.ts, stated in the UI BEFORE the picker opens, and enforced again on
  the bucket — the client check is a courtesy, the bucket is the enforcement.
  Objects are "<user_id>/<uuid>.<ext>": the first segment is what the storage
  policy checks, and the uuid means a replacement never reuses a URL, so no CDN
  cache-busting is needed; the previous object is deleted after a successful
  replace. EMAIL IS DELIBERATELY READ-ONLY with a note — changing it needs a
  confirmation round trip to the new address, which is not built; do not turn the
  field into an editable control without that. Sign-in methods are read from
  Supabase IDENTITIES (never inferred from the profile), fetched SERVER-side in
  page.tsx so the list is right on first paint and a fetch failure leaves the
  "last method" guard ON rather than off. THE HARD RULE: when identities.length
  <= 1 the Disconnect action is disabled with the reason in the row — Supabase
  also rejects it server-side, but a control that always fails is not a control.
  Provider icons moved from AuthScreen to app/components/ProviderIcons.tsx (a
  move, not a redraw) so Settings does not import the whole auth screen. Avatars
  render through next/image; next.config derives the allowed remote host from
  NEXT_PUBLIC_SUPABASE_URL rather than hardcoding a project ref
- Progress > History tab (2026-07-27, migration 021 + lib/history.ts +
  lib/historyFilters.ts + progress/HistoryView.tsx + progress/QuizResultsTable.tsx):
  the Figma "View all" control beside Recent Quizzes was a dead `<button>`; it is
  now a Link to ?tab=history, and Progress has a third tab. The row markup was
  extracted VERBATIM from DashboardView into QuizResultsTable so Stats (latest 10)
  and History (paginated 25/page) cannot drift; the two grid templates are written
  out in full rather than composed, because Tailwind only sees complete class
  names in source. State is entirely in the URL
  (?tab=history&subject=&difficulty=&page=), all four params allow-listed.
  REQUIRES MIGRATION 021: a result's subject is derived from
  quizzes.question_ids[1] -> questions.subject, and question_ids is a TEXT[] with
  no FK, so PostgREST cannot filter through it — you cannot take page 3 of a
  filter you can only evaluate after loading every row. get_quiz_history() does
  that lookup in SQL and returns one page plus the filtered total (the count
  rides on every row, so page and count share a snapshot);
  get_quiz_history_subjects() feeds the dropdown only the subjects the user has
  actually played, so no option is a dead end. Both SECURITY INVOKER, so RLS
  still scopes them. Do not "simplify" this back to a PostgREST select
- Subject Mastery split in two (2026-07-27, lib/subjectStats.ts +
  progress/SubjectScoreBars.tsx): the Figma radar plotted EVERY attempted subject,
  so labels ran off the SVG — "Motion Desi…", "Comput…", and two axes both reading
  "History" (one of them Sports/Science/Esports History). The radar now shows only
  the 8 most-played subjects, in a half-width card (the row went from
  [1fr_280px] to lg:grid-cols-2) at h-80, with a fixed 0–100 PolarRadiusAxis —
  auto-scaling let a flat 45% profile fill the polygon. Axis labels are pre-wrapped
  server-side into `lines[]` and rendered as one `<tspan>` per line by a custom
  tick, so NOTHING is ever truncated; only SHORT_NAMES may shorten a name, and any
  label collision falls back to the full name (unique by catalogue construction).
  Under 3 subjects the radar is replaced by an encouragement state — a 2-axis
  radar is a line. A second card, "Average Score by Subject", lists every attempted
  subject strongest-first and collapses past BAR_COLLAPSED_ROWS behind "Show all N
  subjects"; it is hand-built HTML, NOT a Recharts BarChart, because a category
  axis has a fixed pixel width and clips the long names this work exists to fix.
  One hue for every bar (a value-ramp would re-encode bar length as brightness);
  the number at the tip carries the value in text colour. Both charts are slices of
  ONE aggregate computed in page.tsx from the results already fetched — no new
  query. Do not restore the uncapped radar
- Identity moved out of Progress (2026-07-27): the Figma profile card that
  opened Progress › Stats (avatar, name, email, location, member-since, level,
  total XP, XP bar, "View Achievements") was split. Identity — avatar, name,
  email, location, member-since and the pencil edit affordance with its
  full_name / public-name / city form — moved verbatim into Settings › Account,
  replacing that section's "Coming soon." placeholder; this supersedes the
  Leaderboard entry's "Public name field in dashboard/DashboardView.tsx", which
  now lives in settings/SettingsView.tsx unchanged. Level and total XP became a
  fifth stat card ("Current Level" / "Level N", XP in the card's footnote slot),
  and the stat row widened to the full page (grid-cols-2 sm:3 lg:5). DELETED,
  do not restore: the XP progress bar (the sidebar profile block already shows
  level and progress to next level), the "View Achievements" button (the
  Achievements tab three lines above does the same thing), and the duplicate
  city line under the email — the MapPin row is the one that survived, and it
  is now rendered only when a city is set. DashboardView no longer takes
  userId/email and holds no profile state
- Duel live UX (2026-07-24, migration 018 + app/components/DuelRealtime.tsx +
  app/(main)/duels/**): made the duel loop live and navigable. The app's FIRST
  realtime usage — a single global channel (DuelRealtime, mounted in the (main)
  layout) subscribes to the user's own notifications INSERTs and, per row, lights
  the bell, fires a sonner toast, and calls router.refresh() so every open server
  surface re-renders. Every duel transition already writes a notification to the
  user who cares, so one channel drives everything; delivery is scoped by the
  notifications owner-read RLS policy. Duels moved to their own surface: a /duels
  list (inbox) and /duels/[id] detail, added to the sidebar (Swords icon) with an
  action-needed count badge fed by isActionableDuel() from the (main) layout. The
  duel inbox was REMOVED from the Leaderboard Competitive tab (now rankings-only,
  with a link to /duels); all four duel notifications now deep-link to /duels/[id]
  instead of /leaderboard?tab=competitive. A lapsed pending challenge now emits a
  duel_expired notification, and declined/expired duels render explicit pills
  instead of silent dead rows. The quiz page shows a "Duel vs X" banner + a
  server-anchored countdown while playing a duel leg (start_duel_leg_for_quiz now
  returns the leg context as JSONB) and auto-submits at zero; the results screen
  links back to the duel. No Figma source for any of it; composed from existing
  classes — same precedent as Groups/Leaderboard. The rating number is still
  NEVER rendered. Do not remove
- Settings > Notifications made functional (2026-07-27, migration 024 +
  lib/notificationPrefs.ts + settings/NotificationsSection.tsx): the "Coming soon."
  placeholder became an event x channel matrix (5 events, in-app + email).
  REQUIRES MIGRATION 024. THE GATE IS AT WRITE TIME, in notify(), NOT at read
  time in the bell's query — because the bell is not the only consumer:
  DuelRealtime subscribes to notifications INSERTs and fires a sonner toast plus
  router.refresh() per row, so a read-time filter would leave the toast popping
  for an event the user just muted. No row means no bell entry, no unread count,
  no toast, no refresh. The trade is that muting is not retroactive — nothing is
  queued and replayed — which the section copy states outright. 024 REDEFINES
  notify() FROM 013; re-applying 013 silently restores the ungated version.
  DEFAULTS ARE IMPLIED BY ABSENCE: no row means in-app on, so a new user is
  correct with zero rows and existing users need no backfill; the signup trigger
  is untouched. notification_pref_key() in SQL is the source of truth for which
  notification types a preference covers, and the `covers` lists in
  lib/notificationPrefs.ts mirror it for UI copy only. A type mapping to NULL is
  ungated and ALWAYS delivered — that is deliberate for question_reviewed,
  invite_accepted, assignment_completed, group_question_pending and
  report_resolved (which additionally bypasses notify() entirely, INSERTing
  direct from resolve_question_reports() in 010, so adding it to the map would
  NOT gate it). THE EMAIL COLUMN IS RENDERED DISABLED, and there is deliberately
  NO email column in the table: the app sends no transactional email for these
  events (no mail dependency, no edge function, no webhook — the only mail is
  Supabase Auth's own confirmation/reset), so a stored email preference would be
  a value nothing reads. Add the BOOLEAN column and enable the UI column
  together when delivery exists. The matrix is a real <table> with scope="col" /
  scope="row" headers so a screen reader can say which channel a switch belongs
  to; the Radix switches are textless buttons and carry their own aria-label. No
  Figma source; composed from existing card/switch classes — same precedent as
  NotificationBell. Do not remove
- AppSidebar: a "Course editing" section added (2026-09-24, AUTH-007,
  docs/decisions/0041) for a signed-in user who holds a `course_editors` grant
  but is NOT an admin — a single "Courses" link to `/app/admin/courses`,
  reusing the same route and icon (`Library`) as the existing Admin section's
  "Courses" entry rather than a second component. An admin who is also an
  editor sees only the Admin section's Courses link; the two are mutually
  exclusive (`isCourseEditor && !isAdmin`) so nobody gets the entry twice.
  Modelled on the existing Author section's structure (its own `NavItem[]`,
  its own conditional block in `RoleSections`), not on the Admin section's
  multi-item list — course editing is one link, not a sub-app. `isCourseEditor`
  is a head+count query against `course_editors` scoped to the caller's own
  `user_id`, resolved through the same `sidebarPromise` as the duels badge and
  unread count so all three streamed slots settle together. Do not add
  Quiz Builder / Review Queue / Feedback to this section — those stay
  admin-only per docs/decisions/0025/0041.
