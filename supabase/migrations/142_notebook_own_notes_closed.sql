-- ============================================================
-- 142_notebook_own_notes_closed.sql — VOC-006 (#427, docs/decisions/0332 section 4.1, 0340)
--
-- Own notes move into Vocabulary (136). From this migration a learner session can no longer add
-- or edit an own note in notebook_entries: EXECUTE on notebook_add_note and notebook_edit_note is
-- revoked from authenticated. Both functions are kept (0332 4.1: "revoked, kept"); the service
-- role keeps EXECUTE through its default privileges, and nothing in the app calls them after
-- VOC-006 (the notebook page and the lesson save to Vocabulary through vocab_add / vocab_edit).
-- notebook_delete_entry is unchanged: it still deletes fixes.
--
-- The owner then runs _vocab_import_own_notes() (136, service role) on hosted, which copies the
-- own rows into vocab_words and deletes each one it copied (0332 4.2).
--
-- Applied to hosted WITH the push that ships VOC-006 (the card), not before: until that push the
-- live /my/notebook "Add a phrase" form still calls notebook_add_note.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time:
--   latest migration before this one        -> 141_notebook_said_retired.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: no table or
--                                              row changes here)
-- REQUIRES 112 (notebook_add_note(text,text,uuid), notebook_edit_note(uuid,text,text)).
--
-- Not destructive: no table, column or row changes, no role or key rotation. Safe to re-apply:
-- REVOKE of a privilege that is not held is a no-op.
-- ============================================================

BEGIN;

REVOKE EXECUTE ON FUNCTION notebook_add_note(TEXT, TEXT, UUID) FROM authenticated;
REVOKE EXECUTE ON FUNCTION notebook_edit_note(UUID, TEXT, TEXT) FROM authenticated;

COMMIT;
