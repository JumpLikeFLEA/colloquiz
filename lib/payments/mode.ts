/**
 * The payments kill switch (docs/decisions/0316), read from PAYMENTS_MODE: the pattern of
 * COURSE_IMPORT_MODE (0203 Decision 6). Anything but `on` is `off`, so a missing or misspelt
 * value fails closed: in-app payments stay off until the legal revision and the live pilot
 * (lava plan, "Risks and open questions").
 */
export type PaymentsMode = "off" | "on";

export function parsePaymentsMode(raw: string | null | undefined): PaymentsMode {
  return raw?.trim().toLowerCase() === "on" ? "on" : "off";
}
