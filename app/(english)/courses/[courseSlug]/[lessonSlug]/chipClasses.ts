/**
 * The Save chip's shared button class (PROG-024, 0256), in its own module so the chip and its
 * lazily loaded saved panel (VOC-005, docs/decisions/0338) share it without the chip importing the
 * panel's chunk.
 */
export const CHIP_BUTTON =
  "inline-flex min-h-11 flex-none cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-default disabled:opacity-60";
