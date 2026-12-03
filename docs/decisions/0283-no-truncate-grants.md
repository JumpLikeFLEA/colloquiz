# 0283 — No TRUNCATE for anon or authenticated; no UPDATE on profiles for anon (OPS-053)

Date: 2026-12-03. Card: OPS-053 (#365). Migration 120. Verify script
`supabase/verify/120_no_truncate_grants.sql`. Proposed by OPS-052
(docs/decisions/0282, "Left out").

## Context

Supabase's default privileges for tables `postgres` creates in `public` grant
`anon` and `authenticated` every table privilege, TRUNCATE included
(`pg_default_acl`, printed on both stacks:
`anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres`). Every migration
since the quiz era revokes what it does not want on its own tables; the early
ones did not. TRUNCATE ignores row-level security, so a direct database
session as either role could empty those tables. PostgREST issues no TRUNCATE,
so it was not reachable through the API.

Counts before (`information_schema.role_table_grants`, schema `public`,
privilege TRUNCATE): local 21 for `anon` and 21 for `authenticated`; hosted
22 and 22. All tables, on both, are owned by `postgres` (77 of 77).

- The hosted extra is `player_ratings`. Locally its ACL is
  `{postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres}`, as 017's
  `REVOKE ALL ... FROM anon, authenticated` leaves it. On hosted it was
  `anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres`. RLS is on there with
  0 policies, so SELECT, INSERT, UPDATE and DELETE are refused by RLS; TRUNCATE
  was not. Why hosted lacks 017's REVOKE was not established.
- `anon` held table-level UPDATE on `profiles` on both stacks (006 revoked it
  from `authenticated` only). RLS stopped it: `auth.uid()` is NULL for anon.

Audit of uses (the card's first acceptance line):
`rg -n -i "truncate" app lib scripts e2e supabase` printed 164 lines. None is a
TRUNCATE statement: Tailwind's `truncate` class, string fields named
`truncated`, the board scripts' `notTruncated`, "no TRUNCATE" comments in
migrations, and two verify scripts that assert the privilege is absent
(112, 116). In the database, the only function whose source contains
"truncate" is `record_funnel_event` (SECURITY DEFINER), and the match is the
comment "HOUR-TRUNCATED" (local and hosted). So nothing truncates as anon or
authenticated.

## Options

1. Revoke TRUNCATE on the 21/22 tables by name.
2. `REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public` from both roles, revoke
   `anon`'s UPDATE on `profiles`, and change `postgres`'s default privileges in
   `public` so new tables do not get TRUNCATE.
3. Option 2, and also change `supabase_admin`'s default privileges.

## Decision

Option 2.

- `ALL TABLES` instead of a list: the list differs between local and hosted,
  and a list written today misses nothing only by luck.
- Default privileges: `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA
  public REVOKE TRUNCATE ON TABLES FROM anon, authenticated`. The rest of the
  default (`arwdxtm`) is untouched; changing it would change what every future
  migration has to grant, which is a larger decision than this card.
- `supabase_admin`'s default privileges are left alone (option 3 rejected):
  `postgres` is not a superuser on either stack (`rolsuper` false, printed) and
  cannot alter another role's defaults, and every table in `public` was created
  by `postgres`.
- `player_ratings`'s other hosted grants (arwd) are not revoked here: that is
  scope growth, proposed as its own card.

## Evidence

- Local, before 120: the verify script stopped at
  `OPS-053 FAIL: public tables where anon or authenticated holds TRUNCATE (got 42, want 0)`.
  Scratch copies without the earlier sections each stopped at their first
  check: `anon TRUNCATE profiles (got ERR:0A000, want ERR:42501)` (the grant let
  it reach the foreign-key check), `anon TRUNCATE notification_preferences
  (got OK, want ERR:42501)` (it went through), `anon UPDATE profiles SET city
  (got OK, want ERR:42501)`.
- Local, after: 120 applied twice (`REVOKE`, `REVOKE`, `ALTER DEFAULT
  PRIVILEGES`, both times); `OPS-053 PASS: 120 full protocol`; TRUNCATE count
  0; `anon` on `profiles` `REFERENCES,SELECT,TRIGGER`; 0 `@verify.test` users.
  All 49 earlier verify scripts re-run: 48 print PASS, identical to a run
  before 120. 082 fails both times at
  `TCH-007 FAIL: backfill: every existing editor holds a seat (got 1, want 0)`:
  the local seed's `play006-editor` (created 2026-11-29, after 082) holds an
  editor grant and no seat. A copy with only that assertion commented out
  printed `TCH-007 PASS: 082 full protocol` with 120 applied.
- Hosted (the gate): `migration list --linked` matched 001-119 with 120
  pending before, 120 of 120 after. After: TRUNCATE count 0; `anon` on
  `profiles` `REFERENCES,SELECT,TRIGGER`; the default ACL reads
  `anon=arwdxtm/postgres,authenticated=arwdxtm/postgres`. The verify script ran
  without error, and a copy whose PASS line raises printed
  `P0001: OPS-053 PASS: 120 full protocol`; afterwards 0 `@verify.test` users,
  0 `notification_preferences` rows (0 before), 21 profiles (21 before), no
  `v120_probe` table.

## Revisit if

- A feature needs to empty a table from a user session: do it through a
  SECURITY DEFINER function, not by granting TRUNCATE back.
- A migration starts creating tables as a role other than `postgres`: its
  default privileges need the same change.
- Supabase changes its default grants, or the default ACL above is found
  re-widened on hosted.
