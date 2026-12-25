import { isEnglishSurfaceEntry } from "@/lib/authRedirect";
import { loginNotice } from "@/lib/loginNotice";
import { AuthScreen } from "../AuthScreen";
import { LOGIN_QUERY_ERRORS, type LoginQueryError } from "../authCopy";
import { floydAuthProps } from "../floydAuthProps";

/** A `?error=` the screen words, by name (docs/decisions/0365); anything else shows nothing. */
function queryError(error: string | undefined): LoginQueryError | null {
  return (LOGIN_QUERY_ERRORS as readonly string[]).includes(error ?? "") ? (error as LoginQueryError) : null;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string; next?: string; mode?: string }>;
}) {
  // `mode=register` is /signup, rewritten here (next.config.ts, docs/decisions/0365): one route
  // segment for both URLs, so an EN/RU switch after "Sign up" keeps what was typed.
  const { error, notice, next, mode } = await searchParams;
  // The Floyd entry follows the saved EN/RU choice and has the switch; the
  // Colloquiz entry (no `next`, or one under /app) stays English (0365).
  const floyd = isEnglishSurfaceEntry(next) ? await floydAuthProps() : null;
  // The English entry gets its own wording (docs/decisions/0181 Decision 6).
  const initialNotice = loginNotice(notice, next, floyd?.lang);

  return (
    <AuthScreen
      initialMode={mode === "register" ? "register" : "login"}
      initialError={queryError(error)}
      initialNotice={initialNotice}
      redirectTo={next}
      {...floyd}
    />
  );
}
