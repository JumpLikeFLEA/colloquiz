import Link from "next/link";
import { cn } from "@/lib/utils";
import { salesHref, type SalesTab } from "@/lib/payments/salesQuery";

// Orders | Prices on the Sales page (docs/decisions/0325). Real navigations (`?tab=`), so links
// with aria-current, not an ARIA tablist; the pill classes are ReviewsTabs'.

const TABS: { tab: SalesTab; label: string }[] = [
  { tab: "orders", label: "Orders" },
  { tab: "prices", label: "Prices" },
  { tab: "packages", label: "Packages" },
];

export function SalesTabs({ tab }: { tab: SalesTab }) {
  return (
    <nav className="flex flex-wrap items-center gap-2" aria-label="Sales">
      {TABS.map((t) => (
        <Link
          key={t.tab}
          href={salesHref({ tab: t.tab })}
          prefetch={false}
          aria-current={t.tab === tab ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-xl px-4 py-2 text-sm font-medium transition-colors",
            t.tab === tab ? "bg-brand-subtle text-brand-text" : "text-muted-foreground hover:bg-accent",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
