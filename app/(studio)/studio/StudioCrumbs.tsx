import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Crumb } from "@/lib/studio/crumbs";

/**
 * The trail in Studio's top bar (docs/decisions/0259 Decision 3), rendered by
 * the @crumbs slot on the server, so titles are there on first paint. Every
 * item truncates; below `sm` only the last two show, so it fits beside the
 * sidebar trigger at 360px.
 */
export function StudioCrumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {trail.map((crumb, i) => {
          const hiddenOnPhone = i < trail.length - 2;
          return (
            <li
              key={`${i}-${crumb.label}`}
              // The first crumb is a short section name and never truncates; titles after it do.
              className={cn("flex min-w-0 items-center gap-1.5", i === 0 && "shrink-0", hiddenOnPhone && "hidden sm:flex")}
            >
              {i > 0 && (
                <ChevronRight
                  size={14}
                  aria-hidden
                  className={cn("shrink-0 text-muted-foreground", i === trail.length - 2 && "hidden sm:block")}
                />
              )}
              {crumb.href ? (
                <Link
                  href={crumb.href}
                  prefetch={false}
                  className="truncate text-muted-foreground transition-colors hover:text-foreground"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="truncate font-medium text-foreground">
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
