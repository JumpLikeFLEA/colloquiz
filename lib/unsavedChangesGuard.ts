/**
 * Whether a click on a link should first ask "leave without saving?"
 * (docs/decisions/0259 Decision 2). Pure, so the lesson editor's guard is
 * testable without a browser: the hook reads these fields off the click and
 * the closest `<a>`.
 *
 * Only an in-app navigation of this tab is guarded: a modified click, a
 * middle click, `target`/`download` and another origin leave the page open,
 * and a same-page `#hash` link doesn't leave it at all.
 */
export type LeaveClick = {
  /** MouseEvent.button: 0 is the main button. */
  button: number;
  modified: boolean;
  /** The anchor's resolved `href`, or null when it has none. */
  href: string | null;
  target: string | null;
  download: boolean;
};

export function shouldConfirmLeave(click: LeaveClick, currentHref: string): boolean {
  if (click.button !== 0 || click.modified || click.download) return false;
  if (click.target && click.target !== "_self") return false;
  if (!click.href) return false;
  let next: URL;
  let current: URL;
  try {
    next = new URL(click.href, currentHref);
    current = new URL(currentHref);
  } catch {
    return false;
  }
  if (next.origin !== current.origin) return false;
  // Same document, only the fragment differs: nothing is lost.
  if (next.pathname === current.pathname && next.search === current.search) return false;
  return true;
}

export const UNSAVED_CHANGES_MESSAGE = "You have unsaved changes. Leave without saving them?";
