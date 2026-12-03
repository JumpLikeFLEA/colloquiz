-- ============================================================
-- 119_profiles_no_insert_delete.sql
--
-- OPS-052. Closes a privilege escalation found by the 2026-12-03 audit
-- (docs/audits/2026-12-03-C.md, C1; reproduced in supabase/verify/
-- 119_profiles_no_reinsert.sql, which printed FAIL before this file).
--
-- 006 revoked table-level UPDATE on profiles and granted a column allow-list
-- without role, but left INSERT and DELETE granted to authenticated (and anon).
-- "profiles: owner read/write" is FOR ALL USING (auth.uid() = id) with no
-- WITH CHECK, so its USING clause also admitted an insert of the caller's own
-- id. A user could DELETE their own row and INSERT it back with
-- role = 'admin', and is_admin() then returned true.
--
-- Nothing in the app inserts or deletes a profiles row from a user session
-- (rg over app/ and lib/, OPS-052). Rows are created by handle_new_user()
-- (SECURITY DEFINER, 054) and anonymised, never deleted, by
-- delete_my_account() (SECURITY DEFINER, 037). Both run as the function
-- owner, so neither needs these grants. The service role keeps its own.
--
-- Not destructive: no row is changed. Safe to re-apply.
-- ============================================================

REVOKE INSERT, DELETE ON public.profiles FROM anon, authenticated;

-- Belt and braces: state the insert/update check explicitly instead of
-- relying on USING doubling as one. Same expression, so UPDATE behaves as
-- before. ALTER, not DROP + CREATE, so there is no moment without the policy.
ALTER POLICY "profiles: owner read/write" ON public.profiles
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
