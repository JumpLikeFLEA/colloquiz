/**
 * Resolves a caller-supplied `next` redirect target against `origin`, and
 * refuses anything that doesn't resolve same-origin. Found in ANON-004
 * pre-push review: `/auth/confirm` and `/auth/callback` both built their
 * redirect as `${origin}${next}` with `next` read straight off the request
 * (or, after ANON-004, unwrapped from inside `emailRedirectTo`) — no
 * validation at all. `next = "@evil.com"` makes that concatenation
 * `"http://site.com@evil.com"`, which the WHATWG URL parser reads as
 * userinfo `site.com` followed by host `evil.com` — a real open redirect,
 * not a hypothetical one (confirmed by parsing it). `//evil.com` and
 * `/\evil.com` are NOT exploitable through that specific concatenation
 * pattern (the fixed `origin` prefix keeps them as a same-origin path), but
 * this function doesn't special-case that — see docs/decisions/0068.
 *
 * Deliberately resolves with `new URL(next, origin)` rather than
 * pattern-matching the string for `//`, `@`, backslashes, control
 * characters, etc. A blocklist of shapes is always incomplete — this is
 * exactly the class of bug being fixed. Handing the string to the same URL
 * parser a browser uses, then checking the RESULT's origin, means the
 * question answered is "where would this actually navigate to," not "does
 * it look dangerous."
 */
/**
 * ANON-020 (docs/audits/2026-12-03-C.md, C2): true when `next` is a path that
 * stays on whatever origin it is resolved against, so a client-side
 * `router.push(next)` or a `new URL(next, request.url)` cannot leave the site.
 * For a caller with no origin to hand (AuthScreen picks its destination during
 * render, before `window` exists on the server).
 *
 * Same idea as `safeNext`: ask the URL parser, don't pattern-match. A path
 * resolves to its base's origin for ANY base; a scheme-relative or absolute URL
 * ("/\host" is read as "//host") names a host of its own, so it cannot match
 * two different bases. Returns the input's verdict, never a normalised copy:
 * normalising "/.//host" gives the pathname "//host", which does leave.
 */
const PATH_PROBE_BASES = ["https://a.local-path.invalid", "http://b.local-path.invalid:8080"] as const;

export function isLocalPath(next: string): boolean {
  if (!next.startsWith("/")) return false;
  return PATH_PROBE_BASES.every((base) => {
    try {
      return new URL(next, base).origin === base;
    } catch {
      return false;
    }
  });
}

export function safeNext(next: string, origin: string): string {
  let resolved: URL;
  try {
    resolved = new URL(next, origin);
  } catch {
    return "/";
  }
  if (resolved.origin !== origin) return "/";
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}
