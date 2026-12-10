import { readFileSync } from "fs";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { CalloutVariant } from "@/lib/lessons";
import { CalloutBlockView } from "./CalloutBlock";
import { ProseBlockView } from "./ProseBlock";

/** docs/decisions/0305: highlights inside a callout take the callout's colour.
 * The colours are CSS (app/globals.css, "Callout highlights"), measured in a
 * browser; this checks that the hooks its selectors need are there. */

const text = [
  { text: "plain " },
  { text: "solid", marks: ["mark_a" as const] },
  { text: "dashed", marks: ["mark_b" as const, "strong" as const] },
];

afterEach(cleanup);

describe("CalloutBlockView", () => {
  it.each<CalloutVariant>(["tip", "note", "warning"])("%s: the stylesheet's rule for it finds both highlights", (variant) => {
    const { container } = render(<CalloutBlockView block={{ id: "c", kind: "theory", type: "callout", variant, text }} />);
    const box = container.firstElementChild as HTMLElement;
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(`[data-callout="${variant}"] {`);
    expect(box.matches(`[data-callout="${variant}"]`)).toBe(true);
    for (const mark of ["mark_a", "mark_b"]) {
      const selector = `[data-callout] [data-mark="${mark}"]`;
      expect(css).toContain(selector);
      expect(container.querySelectorAll(selector)).toHaveLength(1);
    }
    // Still told apart without colour (0024 Decision 2).
    expect(box.querySelector("[data-mark=mark_a]")?.className).not.toContain("border-dashed");
    expect(box.querySelector("[data-mark=mark_b]")?.className).toContain("border-dashed");
  });

  it("strong renders as <strong>, inside a highlight too", () => {
    render(<CalloutBlockView block={{ id: "c", kind: "theory", type: "callout", variant: "tip", text }} />);
    const strong = screen.getByText("dashed");
    expect(strong.tagName).toBe("STRONG");
    expect(strong.closest("[data-mark]")?.getAttribute("data-mark")).toBe("mark_b");
  });

  it("control: a highlight outside a callout keeps its own classes and nothing recolours it", () => {
    const { container } = render(<ProseBlockView block={{ id: "p", kind: "theory", type: "prose", text }} />);
    expect(container.querySelector("[data-callout]")).toBeNull();
    expect(container.querySelector("[data-mark=mark_a]")?.className).toContain("border-brand");
  });
});
