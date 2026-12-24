import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PAYMENT_ORDERS_EXPORT_SELECT, readAccountExportSections } from "./accountExportReads";

/**
 * A client that answers every query with no rows and records each table's select string, so
 * the test reads what readAccountExportSections actually sends, not a copy of it.
 */
function recordingClient() {
  const selects = new Map<string, string[]>();
  const result = { data: [], error: null, count: 0 };
  const chain = (table: string | null): unknown =>
    new Proxy(function () {}, {
      get(_t, prop) {
        if (prop === "then") return (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok);
        return (...args: unknown[]) => {
          if (prop === "from") return chain(String(args[0]));
          if (prop === "select" && table) selects.set(table, [...(selects.get(table) ?? []), String(args[0] ?? "")]);
          if (prop === "maybeSingle" || prop === "single") return Promise.resolve({ data: null, error: null });
          return chain(table);
        };
      },
    });
  return { client: chain(null) as SupabaseClient, selects };
}

describe("the account export's payment_orders read (145's ambiguity)", () => {
  it("embeds courses by its foreign key name, never bare", async () => {
    const { client, selects } = recordingClient();
    await readAccountExportSections(client, "00000000-0000-4000-8000-000000000001");
    const sent = selects.get("payment_orders") ?? [];
    expect(sent.length).toBeGreaterThan(0);
    for (const s of sent) {
      expect(s).toContain("courses!payment_orders_course_id_fkey(");
      // Positive control on the matcher: a bare embed is what this must catch.
      expect(/(^|[,\s])courses\(/.test(s)).toBe(false);
    }
    expect(/(^|[,\s])courses\(/.test("id, courses(slug, title)")).toBe(true);
    expect(sent[0]).toBe(PAYMENT_ORDERS_EXPORT_SELECT);
  });
});
