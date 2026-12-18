# 0333 — The new domain on the same stack; the move to new projects is dropped

2026-12-18, owner in the project chat, drafted by a Claude thread at the owner's request ("Since
we can upgrade to Vercel's Pro plan and keep the existing infrastructure, let's refactor/close MIG
cards"). Changes 0226 Stage 2; Stage 1 (the quiz removal) stands.

## Context

0226 planned two stages: remove the quiz product in place, then copy the English product
like-for-like into a new GitHub organisation, repo, Supabase project and Vercel project on a new
domain. Most of Stage 2's cards (MIG-013, MIG-015..MIG-020) exist only because data moves between
projects: a freeze, copy tooling, address rewriting, a parity report and two rehearsals.

On 2026-12-17 the owner decided the team moves to Vercel Pro, which includes one domain free for
its first year (Vercel's "Free Domain with Pro" page, read 2026-12-17: paid Pro teams only, not a
trial, one per team, the choice final, renews at the normal price). The repo, the Supabase
project and the environment stay as they are; only the web address and the name change.

## Decision

1. **No move to a new organisation, repo, Supabase project or Vercel project.** The English
   product moves to NEW-DOMAIN on the existing `colloquiz` Vercel project and the existing
   Supabase project. colloquiz.app redirects path for path (0226 assumed decision B stands).
2. **The quiz removal stays** as planned in 0226 Stage 1 (MIG-003..MIG-012, behind MIG-004), as
   cleanup, with no date: the owner said the quiz app is archived "sooner or later". The domain
   switch does not wait for it.
3. **Cards.** Dropped, kept in `backlog.mjs` as the record and closed as not planned: MIG-013,
   MIG-015, MIG-016, MIG-017, MIG-018, MIG-019, MIG-020, MIG-025. Rewritten for the switch:
   MIG-014 (one build, either domain, and either Supabase address), MIG-021 (switch runbook),
   MIG-022 (legal revision: name and domain; operator unchanged unless the owner says), MIG-023
   (switch day), MIG-024 (the old domain only redirects). Narrowed: MIG-004 and MIG-012 lose
   their Stage 2 lines. New: MIG-026, an optional Supabase custom domain so the sign-in screens
   stop showing the project's supabase.co address (owner, 2026-12-17). Unchanged: MIG-001,
   MIG-002, MIG-003, MIG-005..MIG-011. M6 and the MIG epic are renamed.
4. **0226 facts that still bind the switch:** the same Telegram bot (fact 9); the ICS UID keeps
   `@colloquiz.app` (assumed decision C); 14 days' notice of the legal change (fact 16).
   Saved lesson images and avatars carry the project's supabase.co address (fact 12, measured
   2026-11-12); with no copy they stay valid, and MIG-014 keeps that host allowed if the client
   moves to a custom Supabase domain.

## What changes for learners

Everyone signs in once more after the switch (cookies belong to a domain). Old links keep working
through the redirect. Anonymous progress held in the browser on colloquiz.app does not follow
(localStorage is per origin); MIG-021 states what, if anything, is done about it.

## Revisit if

- The owner again wants a separate organisation or Supabase project (for an operator change, a
  partner's share, or storage limits): 0226 Stage 2 and the dropped cards are the starting point.
- Vercel's free-domain terms change before the domain is claimed.
