# 0284 — ANON-020: one "local path" rule for client-side redirects

Card: ANON-020 (#364). Source: docs/audits/2026-12-03-C.md, C2.

## Context

`authDest` (lib/authRedirect.ts) accepted any `next` that starts with "/" and
not "//". AuthScreen `router.push`es that value after a password sign-in, and
the URL parser reads "/\host" as "//host", so `/login?next=/%5Cevil.example/x`
sent the visitor to https://evil.example/x. The new test in
`lib/authRedirect.test.ts` failed on the old code: "Tests 3 failed | 13 passed
(16)", `expected 'https://evil.example' to be 'https://colloquiz.app'`.

proxy.ts repeated the same check for a signed-in visit to /login or /signup,
but assigned the value to `url.pathname`. A node check of the old code:
`"/\\evil.example/x"` gave `https://colloquiz.app//evil.example/x` (the host was
kept), and `"/courses/x?y=1#z"` gave `https://colloquiz.app/courses/x%3Fy=1%23z`
(the query and hash were encoded into the path).

## Options

1. Build `authDest` on `safeNext(next, origin)`, as the audit suggested.
   AuthScreen picks its destination during render, and on the server render it
   has no `window.location.origin`. `safeNext` also returns a normalised path,
   and normalising does not always keep the path local: `new URL("/.//evil.example",
   base).pathname` is `"//evil.example"` (node, printed while working this card),
   which a later `router.push` would read as a host.
2. Extend the string check with backslashes and control characters. This is a
   blocklist, which is the class of bug `safeNext` was written against (0068).
3. Ask the parser whether the string stays on its base's origin, with no origin
   needed: resolve it against two different throwaway origins and require both
   to hold. A path resolves to its base's origin for any base; a scheme-relative
   or absolute URL names a host of its own, so it cannot match both.

## Decision

Option 3. It is `isLocalPath()` in lib/safeNext.ts, beside `safeNext`. It
returns a verdict, never a rewritten string, so the value that was checked is
the value that gets used. Callers:

- `authDest` returns the `next` it was given when it passes, and "/" when it
  does not. Strings that were already local are returned unchanged, so
  `isEnglishSurfaceEntry`'s `authDest(x) === x` test behaves as before.
- proxy.ts uses it in both places that repeated the inline check: keeping
  `next` on the bounce to /login, and redirecting a signed-in visitor off
  /login. The second now redirects to `new URL(next, request.url)`
  instead of assigning to `pathname`. As a side effect, a signed-in visitor sent
  to /login with a `next` that has a query string now keeps that query.

The server routes (`/auth/callback`, `/auth/confirm`, `/auth/after-sign-in`,
`/auth/sign-out`) are unchanged. They join `safeNext`'s result to their own
origin, so a leading "//" stays a path there (0068).

## Measured

Local stack (`http://127.0.0.1:54321`), `next build` + `next start -p 3100`,
system Edge headless, a throwaway user created and deleted through the Admin
API. Requests to any other host were aborted and logged. Output, 2026-12-04:

```
password, next=/%5Cevil.example/x -> http://localhost:3100/
proxy, signed in, next=/%5Cevil.example/x -> http://localhost:3100/
proxy, signed in, next=%2Fcourses%2Ffuture-imperfect%3Fa%3D1%23lessons -> http://localhost:3100/courses/future-imperfect?a=1#lessons
password, next=/courses/future-imperfect/true-or-false -> http://localhost:3100/courses/future-imperfect/true-or-false
  h1: True or false?
off-site requests: none
test user deleted
```

The hostile run's control is the deep-`next` run with the same user, which
signed in and landed on its lesson. The second line shows the session was live
when the proxy bounced it off /login. The old code was not rebuilt for a
browser run: the vitest failure on it is the evidence that it left the origin.

## Revisit if

- A caller needs the normalised path itself and not just a verdict. It then
  needs both `safeNext` and `isLocalPath` on the result, not `safeNext` alone.
- AuthScreen gets the origin at render (e.g. passed from the server page). Then
  `safeNext(next, origin)` plus `isLocalPath` would read more directly.
