# 0282 — profiles: no INSERT or DELETE from a user session (OPS-052)

Date: 2026-12-03. Card: OPS-052 (#363). Migration 119. Verify script
`supabase/verify/119_profiles_no_reinsert.sql`.

## Context

The 2026-12-03 audit (docs/audits/2026-12-03-C.md, C1) found that any signed-in
user could make themselves admin. Migration 006 revoked table-level UPDATE on
`profiles` and granted a column allow-list without `role`, but left INSERT and
DELETE granted to `anon` and `authenticated`. The policy
`profiles: owner read/write` is `FOR ALL USING (auth.uid() = id)` with no
`WITH CHECK`, so its USING clause also admitted an insert of the caller's own
id. DELETE of the own row, then INSERT with `role = 'admin'`, made
`is_admin()` true.

Measured before the fix: the verify script stopped at
`OPS-052 FAIL: (c) u deletes its own profile row` on the local stack; hosted
printed 2 for `authenticated`'s INSERT and DELETE grants on `profiles`, and the
owner policy's `WITH CHECK` read `null`.

`rg` over `app/` and `lib/` for `from("profiles")` followed by `.insert`,
`.upsert` or `.delete` found nothing; the same search for `.update(` found the
settings and author-enrol writes (the positive control). Rows are created by
`handle_new_user()` (SECURITY DEFINER, latest body in 054) and anonymised by
`delete_my_account()` (SECURITY DEFINER, latest body in 112), which run as
their owner and need neither grant.

## Options

1. `REVOKE INSERT, DELETE` from `authenticated` only.
2. `REVOKE INSERT, DELETE` from `anon` and `authenticated`, and state the
   policy's `WITH CHECK (auth.uid() = id)` explicitly.
3. Option 2 plus a trigger refusing any change to `role` outside the service
   role.

## Decision

Option 2.

- `anon` is included: it never writes a profile, and RLS (`auth.uid()` is NULL)
  was the only thing stopping it.
- The policy is changed with `ALTER POLICY`, not `DROP` + `CREATE`, so there is
  no moment without it. The `WITH CHECK` is the same expression as `USING`, so
  UPDATE behaves exactly as before; it stops USING from silently doubling as
  the insert check if a grant ever comes back.
- A role trigger (option 3) was not added: with no INSERT grant and `role` out
  of the UPDATE allow-list, there is no user-session path left to write `role`,
  and a trigger would be a second mechanism to keep in step with seeds and the
  service-role scripts that set `role` for local runs.

Left out (proposed as their own card, not absorbed): `anon` still has
table-level UPDATE on `profiles` (blocked only by RLS), and `TRUNCATE`, which
ignores RLS, is granted to `authenticated` on 21 public tables (local count).
PostgREST cannot issue TRUNCATE, so neither is reachable through the API today.

## Evidence

- Local: 119 applied twice (`REVOKE`, `ALTER POLICY` both times); the verify
  script prints `OPS-052 PASS: 119 full protocol` and leaves 0 `@verify.test`
  users. A scripted PostgREST run with a fresh local user printed
  `patchRoleStatus 403, deleteStatus 403, insertStatus 403, after role user,
  is_admin false`, with an allow-listed city PATCH at 200 as the control; the
  admin-API deletion of that user returned 200 (the auth.users cascade still
  works).
- Hosted (the gate): before, `migration list` 118/118 with 119 pending; after,
  119/119; INSERT/DELETE grants for `authenticated` 0, for `anon` 0; the policy
  reads `USING (auth.uid() = id) WITH CHECK (auth.uid() = id)`. The verify script ran
  without error, and a copy whose PASS line raises printed
  `P0001: OPS-052 PASS: 119 full protocol`; 0 `@verify.test` users afterwards.
- Hosted admin check (read-only, counts): 1 profile with `role = 'admin'`
  (1 active), 0 admin profiles whose row is newer than its auth account. The
  second count is a weak signal only: the hole also let an INSERT set
  `created_at`. The owner compares the 1 with the admins they expect.

## Revisit if

- The app ever needs to create or delete a `profiles` row from a user session:
  do it through a SECURITY DEFINER function, not by granting INSERT or DELETE
  back.
- `profiles` gains a column that must never be user-written and is not covered
  by the UPDATE allow-list; the trigger of option 3 becomes worth its cost.
