/**
 * A section title on the English surface's page background: optional
 * uppercase brand eyebrow, `h2`, optional subtitle (docs/decisions/0078).
 * Moved out of LandingContent.tsx so the course page (docs/decisions/0079)
 * uses the same one. No hooks, so it renders inside the client
 * `LandingContent` and in Server Components alike.
 *
 * `display` is the Alina Cher look (SHELL-027, docs/decisions/0165): a
 * handwritten eyebrow and a display-face title. Off by default, so the course
 * page keeps its heading until SHELL-028 restyles it.
 *
 * `as="h1"` when the heading is the page's title (`/courses`, docs/decisions/0277).
 */
export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  display = false,
  as: Heading = "h2",
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  display?: boolean;
  as?: "h1" | "h2";
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {eyebrow &&
        (display ? (
          <span className="font-accent text-xl leading-none text-brand-text">{eyebrow}</span>
        ) : (
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-text">{eyebrow}</span>
        ))}
      <Heading
        className={
          display
            ? "font-display text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-3xl"
            : "text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl"
        }
      >
        {title}
      </Heading>
      {subtitle && <p className="text-sm text-muted-foreground sm:text-base">{subtitle}</p>}
    </div>
  );
}
