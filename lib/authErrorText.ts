/**
 * The words for an error on the sign-in, sign-up and reset screens (docs/decisions/0365).
 *
 * The screens keep an error by name, not by its text, so one already on screen re-renders in the
 * new language after an EN/RU switch: either one of their own keys (a mismatch, the consent, a
 * `?error=`), or Supabase's `{ code, text }`. A language words the Supabase codes it lists; an
 * unknown code, or a language that lists none (English), shows Supabase's own text, as the screens
 * always did.
 *
 * Pure, no React: tested in the "unit" project, imported by the client screens.
 */

/** An error as the screens hold it. */
export type AuthErrorState<K extends string = string> = { key: K } | { code: string | undefined; text: string };

/** What a language's copy brings for errors. */
export type AuthErrorCopy<K extends string = string> = {
  errors: Record<K, string>;
  supabaseErrors: Partial<Record<string, string>>;
};

/** The copy's line for Supabase's `code`, or Supabase's `text`. Own keys only: a code named
 * `toString` must not find Object.prototype's. */
export function supabaseErrorText(error: { code: string | undefined; text: string }, supabaseErrors: Partial<Record<string, string>>): string {
  const { code } = error;
  if (code !== undefined && Object.hasOwn(supabaseErrors, code)) {
    const line = supabaseErrors[code];
    if (line) return line;
  }
  return error.text;
}

/** The text to show for `error` in `copy`'s language. */
export function authErrorText<K extends string>(error: AuthErrorState<K>, copy: AuthErrorCopy<K>): string {
  return "key" in error ? copy.errors[error.key] : supabaseErrorText(error, copy.supabaseErrors);
}
