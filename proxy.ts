import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { authUserFrom } from '@/lib/auth'
import { PATHNAME_HEADER } from '@/lib/requestPath'
import { isLocalPath } from '@/lib/safeNext'

export async function proxy(request: NextRequest) {
  // Forwarded to Server Components; see lib/requestPath.ts. Set before the
  // first NextResponse.next({ request }) so every response built below,
  // including the one setAll rebuilds, carries it.
  request.headers.set(PATHNAME_HEADER, request.nextUrl.pathname)
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          )
        },
      },
    }
  )

  // Resolve the caller and refresh the session — must happen before any response
  // is returned. authUserFrom verifies the JWT locally, but it still calls
  // getSession() underneath, so a near-expiry token is refreshed and the new
  // cookies are written through setAll above exactly as before.
  const user = await authUserFrom(supabase)

  const { pathname } = request.nextUrl

  // Public routes are readable by everyone, signed IN or OUT. They must NOT go
  // through authRoutes: that list also bounces signed-in users away (see the
  // `user && isAuthRoute` guard below), which would make a signed-in user unable
  // to open the Terms or Privacy pages. Return early after the session refresh
  // above so the legal surface never touches the auth gates.
  // `/robots.txt` is served by app/robots.ts. It must be here or the
  // unauthenticated bounce below 307s it to /login and no crawler ever reads it.
  const publicRoutes = ['/terms', '/privacy', '/subprocessors', '/robots.txt']
  if (publicRoutes.includes(pathname)) {
    return supabaseResponse
  }

  // The English course/lesson path prefix (SHELL-005, docs/decisions/0044
  // Decision 2), admitted the same way as publicRoutes above — readable
  // signed IN or OUT, since after SHELL-012 signed-in learners live on these
  // routes day to day, not just anonymous visitors. The session refresh above
  // still runs unconditionally (Decision 2: not skipped for this prefix).
  if (pathname === '/courses' || pathname.startsWith('/courses/')) {
    return supabaseResponse
  }

  const authRoutes = ['/login', '/signup', '/auth/callback', '/auth/confirm']
  const isAuthRoute = authRoutes.includes(pathname)

  // The unauthenticated bounce below only protects /app — the sole gated
  // namespace since SHELL-001 moved every Colloquiz route under it. It used
  // to apply to every non-public, non-auth path, which meant an anonymous
  // request to ANY unmatched URL (a typo, a stale link) was 307'd to /login
  // before Next's own router ever saw it — silently swallowing the 404
  // (checked while building SHELL-007: /icon and /opengraph-image, which
  // carry no auth requirement of their own, were already being bounced this
  // way). Narrowing this to /app lets an anonymous request to anything else
  // fall through to Next's routing, which serves the real page if one
  // exists or app/global-not-found.tsx (docs/decisions/0046) if not — the
  // only way that 404 is ever reachable by the anonymous visitors the
  // English surface exists for (docs/decisions/0049).
  //
  // /studio (SHELL-020, docs/decisions/0109) is the second gated namespace:
  // author-only, so a signed-out visitor goes to /login with `next` the same
  // way. Whether a signed-in user may use it is app/(studio)/studio/layout.tsx's
  // call (404 for a non-editor), not this proxy's.
  //
  // /my (PROG-002, docs/decisions/0120) is the learner home on the English
  // surface: any signed-in user, so a signed-out visitor goes to
  // /login?next=/my. TCH-004 (docs/decisions/0151) puts /my/messages under it,
  // so /my and everything below it is gated.
  //
  // /preview (docs/decisions/0276) is the author's lesson preview on the
  // English surface: a signed-out author goes to /login with `next` like
  // /studio. Whether a signed-in user may see it is the page's call
  // (can_edit_course on the lesson's course, else a 404).
  const isProtectedRoute =
    pathname === '/app' ||
    pathname.startsWith('/app/') ||
    pathname === '/studio' ||
    pathname.startsWith('/studio/') ||
    pathname === '/my' ||
    pathname.startsWith('/my/') ||
    pathname === '/preview' ||
    pathname.startsWith('/preview/')

  if (!user && !isAuthRoute && isProtectedRoute && request.nextUrl.searchParams.has('code')) {
    // A Supabase OAuth/PKCE code landed on a non-callback path (e.g. Supabase
    // fell back to the Site URL root because redirectTo wasn't allow-listed).
    // Forward it to the callback handler — keeping the query intact so
    // code/state/next survive — so the code is exchanged instead of lost to
    // the /login bounce below. Site URL is / (SHELL-013 currently redirects
    // it to /app, preserving the query string), so this still catches the
    // real case despite the new isProtectedRoute guard.
    const url = request.nextUrl.clone()
    url.pathname = '/auth/callback'
    return NextResponse.redirect(url)
  }

  if (!user && !isAuthRoute && isProtectedRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    // Preserve where the user was headed (e.g. an invite link) so they land
    // there after signing in. Only relative, single-slash paths are kept.
    url.search = ''
    const dest = request.nextUrl.pathname + request.nextUrl.search
    if (dest !== '/' && isLocalPath(dest)) {
      url.searchParams.set('next', dest)
    }
    return NextResponse.redirect(url)
  }

  if (user && isAuthRoute) {
    // ANON-020: the same rule as AuthScreen's authDest (lib/safeNext.ts
    // isLocalPath). Resolved, not assigned to `pathname`, which kept the host
    // but encoded a next's "?" and "#" into the path (docs/decisions/0284).
    const next = request.nextUrl.searchParams.get('next')
    return NextResponse.redirect(new URL(next && isLocalPath(next) ? next : '/', request.url))
  }

  // Legacy paths merged into the Progress route. Canonicalize them HERE rather
  // than with a redirecting page under (main): a redirect() from a Server
  // Component cannot stream, so it pays the full authenticated shell render + its
  // DB round trips before it can emit the 307 (measured ~415ms in prod vs ~210ms
  // for real streamed pages). Doing it in the proxy returns an instant redirect
  // with no rendering and no queries. Placed after the unauth->login bounce, so a
  // stale bookmark hit while signed out still lands on /login with `next`
  // preserved before it is canonicalized.
  // Keyed on the /app-prefixed paths (SHELL-001): next.config.ts redirects()
  // runs before this proxy, so a bare /dashboard or /achievements bookmark is
  // already rewritten to /app/dashboard or /app/achievements by the time this
  // code sees it.
  const legacyRedirects: Record<string, string> = {
    '/app/dashboard': '/app/progress?tab=stats',
    '/app/achievements': '/app/progress?tab=achievements',
  }
  const legacyTarget = legacyRedirects[pathname]
  if (user && legacyTarget) {
    const url = request.nextUrl.clone()
    const [targetPath, targetQuery] = legacyTarget.split('?')
    url.pathname = targetPath
    url.search = targetQuery ? `?${targetQuery}` : ''
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

// /api is excluded deliberately. Route handlers authenticate themselves and
// return 401 JSON; running the proxy in front of them added a second auth pass
// per request AND meant an unauthenticated fetch() got a 307 to /login and an
// HTML login page instead of that 401. Handlers can write cookies, so session
// refresh still happens there.
export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
