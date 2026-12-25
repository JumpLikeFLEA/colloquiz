/**
 * The name in /my's greeting (docs/decisions/0362). Pure. The first word of `profiles.full_name`;
 * else of `display_name`, unless that is the placeholder `handle_new_user()` stores when no name was
 * given ("Student", supabase/migrations/054_current_terms_version.sql) or the one
 * `delete_my_account()` leaves ("Deleted user", 037). No fallback from the email or the username.
 */
const PLACEHOLDERS = new Set(["Student", "Deleted user"]);

function firstWord(s: string | null | undefined): string | null {
  const w = (s ?? "").trim().split(/\s+/)[0];
  return w ? w : null;
}

export function greetingName(fullName: string | null | undefined, displayName: string | null | undefined): string | null {
  const full = firstWord(fullName);
  if (full) return full;
  const display = (displayName ?? "").trim();
  if (PLACEHOLDERS.has(display)) return null;
  return firstWord(display);
}

/** "Hi" while the home lists no course, "Welcome back" once it lists one. */
export type GreetingKind = "hi" | "welcome_back";

export function greetingKind(courseCount: number): GreetingKind {
  return courseCount === 0 ? "hi" : "welcome_back";
}
