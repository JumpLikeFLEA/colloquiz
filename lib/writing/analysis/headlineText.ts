import { headlineParts } from "../../alliengll/writingHeadlineCopy";
import { writingHeadline } from "./headline";
import type { StoredWritingCheck } from "./schema";
import type { HeadlineParts, WritingCheckView } from "./view";

/**
 * The headline's words, put in on the server (WRITE-012, docs/decisions/0313): the lesson page
 * (lib/writingCheckContext.ts), GET /api/writing/checks/<id> and Studio's detail page, already split
 * into its first sentence and the rest. The card only renders the parts, so the thirty lines never
 * ship to the browser. Server code only, for writingHeadlineCopy.ts's reason.
 */
export function checkHeadline(checkId: string, body: string, result: StoredWritingCheck): HeadlineParts {
  return headlineParts(result.level, writingHeadline(body, result, checkId));
}

/** The view with its headline; a view with no result gets none. */
export function withHeadline(view: WritingCheckView): WritingCheckView {
  return { ...view, headline: view.result ? checkHeadline(view.id, view.body, view.result) : null };
}
