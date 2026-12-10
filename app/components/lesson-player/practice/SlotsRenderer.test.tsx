import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SlotsItem } from "@/lib/items";
import { slotsModule } from "@/lib/items/slots";
import { SlotsRenderer } from "./SlotsRenderer";

/**
 * Drag gaps (`input: "drag"`), docs/decisions/0288: one tap (or Delete /
 * Backspace) on a placed word sends it back to the bank and selects its gap;
 * "Clear all" empties every gap; there is no per-gap "Clear".
 */

function dragItem(): SlotsItem {
  const r = slotsModule.parse({
    id: "slots-drag",
    type: "slots",
    payload: {
      prompt: "Fill the gaps.\nThe ___ cat sat on the ___ mat by the ___ door.",
      input: "drag",
      gaps: [
        { id: "g1", acceptedAnswers: ["red"], explanationRef: "e" },
        { id: "g2", acceptedAnswers: ["blue"], explanationRef: "e" },
        { id: "g3", acceptedAnswers: ["green"], explanationRef: "e" },
      ],
      explanations: { e: "Colours." },
      fallbackExplanation: "see above",
    },
  });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.item;
}

function renderDrag() {
  return render(<SlotsRenderer item={dragItem()} attemptId="a1" onScore={() => {}} />);
}

const bankChip = (text: string) => screen.getByRole("button", { name: text });
const placedChip = (text: string, gap: number) =>
  screen.getByRole("button", { name: `"${text}" in gap ${gap}. Tap to remove, or drag to move` });
const emptyGap = (gap: number) => screen.getByRole("button", { name: `Gap ${gap}, empty` });
const clearAll = () => screen.getByRole("button", { name: "Clear all" }) as HTMLButtonElement;

/** Fills gap 1, 2, 3 with red, blue, green by tapping gap then chip. */
function placeAll() {
  for (const [gap, text] of [[1, "red"], [2, "blue"], [3, "green"]] as const) {
    fireEvent.click(emptyGap(gap));
    fireEvent.click(bankChip(text));
  }
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("drag gaps: removing a placed word", () => {
  it("one tap on a placed chip returns it to the bank, selects and focuses the emptied gap; the next bank tap refills that gap", () => {
    renderDrag();
    placeAll();
    expect(screen.queryByRole("button", { name: "red" })).toBeNull(); // not in the bank

    fireEvent.click(placedChip("blue", 2));

    expect(bankChip("blue")).toBeDefined(); // back in the bank
    const gap2 = emptyGap(2);
    expect(gap2.getAttribute("aria-pressed")).toBe("true"); // selected
    // Unaffected gaps keep their chips.
    expect(placedChip("red", 1)).toBeDefined();
    expect(placedChip("green", 3)).toBeDefined();
    expect(document.activeElement).toBe(gap2);

    // The next bank tap fills gap 2 again, not the first empty gap elsewhere.
    fireEvent.click(bankChip("blue"));
    expect(placedChip("blue", 2)).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Gap \d, empty$/ })).toBeNull();
  });

  it("with another empty gap earlier in the text, the refill still goes to the gap just emptied", () => {
    renderDrag();
    fireEvent.click(emptyGap(2));
    fireEvent.click(bankChip("blue"));
    fireEvent.click(emptyGap(3));
    fireEvent.click(bankChip("green"));
    // gap 1 is empty; removing green from gap 3 selects gap 3
    fireEvent.click(placedChip("green", 3));
    fireEvent.click(bankChip("red"));
    expect(placedChip("red", 3)).toBeDefined();
    expect(emptyGap(1)).toBeDefined();
  });

  it("Delete and Backspace on a focused placed chip remove it and focus the emptied gap", () => {
    renderDrag();
    placeAll();
    const red = placedChip("red", 1);
    expect(red.getAttribute("aria-keyshortcuts")).toBe("Delete Backspace");
    red.focus();
    fireEvent.keyDown(red, { key: "Delete", code: "Delete" });
    expect(bankChip("red")).toBeDefined();
    expect(document.activeElement).toBe(emptyGap(1));

    const green = placedChip("green", 3);
    green.focus();
    fireEvent.keyDown(green, { key: "Backspace", code: "Backspace" });
    expect(bankChip("green")).toBeDefined();
    expect(document.activeElement).toBe(emptyGap(3));
  });

  it("no button named \"Clear\" exists in any state", () => {
    renderDrag();
    const noClear = () => expect(screen.queryByRole("button", { name: /^clear$/i })).toBeNull();
    noClear();
    fireEvent.click(emptyGap(1));
    noClear();
    fireEvent.click(bankChip("red"));
    noClear();
    fireEvent.click(placedChip("red", 1));
    noClear();
    placeAll();
    noClear();
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    noClear();
  });
});

describe("drag gaps: Clear all", () => {
  it("is disabled with nothing placed, even with a gap selected", () => {
    renderDrag();
    expect(clearAll().disabled).toBe(true);
    fireEvent.click(emptyGap(1));
    expect(clearAll().disabled).toBe(true);
  });

  it("returns every chip, clears the selection and focuses the first gap", () => {
    renderDrag();
    placeAll();
    fireEvent.click(placedChip("blue", 2)); // gap 2 now selected
    expect(clearAll().disabled).toBe(false);

    fireEvent.click(clearAll());

    const bank = ["red", "blue", "green"].map((t) => bankChip(t));
    expect(bank).toHaveLength(3);
    const gaps = [1, 2, 3].map((n) => emptyGap(n));
    for (const gap of gaps) expect(gap.getAttribute("aria-pressed")).toBe("false");
    expect(clearAll().disabled).toBe(true);
    expect(document.activeElement).toBe(gaps[0]);
  });

  it("sits in one row with Check, and is gone after Check", () => {
    renderDrag();
    const check = screen.getByRole("button", { name: "Check" });
    expect(check.parentElement).toBe(clearAll().parentElement);
    fireEvent.click(emptyGap(1));
    fireEvent.click(bankChip("red"));
    fireEvent.click(check);
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
  });
});

describe("drag gaps: a drag does not also remove", () => {
  /**
   * A mouse drag that ends on its own gap (MouseSensor; touch is the TouchSensor's, PLAY-023) (no `over` change): the click the
   * browser fires after mouseup lands on the chip itself. dnd-kit swallows it
   * (a capture-phase click listener on the document, kept 50 ms after the drag
   * ends), so the word stays.
   */
  it("a mouse drag past the 5px activation distance, then the trailing click, keeps the word placed", async () => {
    renderDrag();
    placeAll();
    const red = placedChip("red", 1);
    act(() => {
      fireEvent.mouseDown(red, { button: 0, clientX: 10, clientY: 10 });
    });
    act(() => {
      fireEvent.mouseMove(document, { clientX: 30, clientY: 10 });
    });
    act(() => {
      fireEvent.mouseUp(document, { clientX: 30, clientY: 10 });
    });
    fireEvent.click(placedChip("red", 1));
    expect(placedChip("red", 1)).toBeDefined();
    expect(screen.queryByRole("button", { name: "red" })).toBeNull();
    // dnd-kit keeps its click-swallowing listener on the document for 50 ms
    // after the drag; let it go so it doesn't eat the next test's clicks.
    await act(() => new Promise((resolve) => setTimeout(resolve, 80)));
  });

  it("control: a press that moves under 5px is a tap and removes the word", () => {
    renderDrag();
    placeAll();
    const red = placedChip("red", 1);
    fireEvent.mouseDown(red, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.mouseMove(document, { clientX: 12, clientY: 10 });
    fireEvent.mouseUp(document, { clientX: 12, clientY: 10 });
    fireEvent.click(red);
    expect(bankChip("red")).toBeDefined();
  });

  it("Enter on a placed chip starts a keyboard drag, not a removal", () => {
    renderDrag();
    placeAll();
    const red = placedChip("red", 1);
    red.focus();
    const event = fireEvent.keyDown(red, { key: "Enter", code: "Enter" });
    expect(event).toBe(false); // preventDefault: no implicit click
    expect(placedChip("red", 1)).toBeDefined();
  });
});

describe("the instruction is its own line, in the prompt style (docs/decisions/0305)", () => {
  function typedItem(prompt: string): SlotsItem {
    const r = slotsModule.parse({
      id: "slots-typed",
      type: "slots",
      payload: {
        prompt,
        input: "typed",
        gaps: [{ id: "g1", acceptedAnswers: ["call"], explanationRef: "e" }],
        explanations: { e: "Why." },
        fallbackExplanation: "see above",
      },
    });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return r.item;
  }

  it("typed gaps: semibold instruction, then the text without it", () => {
    render(<SlotsRenderer item={typedItem("Write the word.\nIf you feel sick, ___ the doctor.")} attemptId="a1" onScore={() => {}} />);
    const lead = screen.getByText("Write the word.");
    expect(lead.tagName).toBe("P");
    expect(lead.className).toContain("font-semibold");
    const text = screen.getByLabelText("Gap 1").closest("p");
    expect(text).not.toBe(lead);
    expect(text?.textContent).toBe("If you feel sick,  the doctor.");
    expect(text?.className).not.toContain("font-semibold");
  });

  it("drag gaps: semibold instruction above the bank", () => {
    renderDrag();
    const lead = screen.getByText("Fill the gaps.");
    expect(lead.className).toContain("font-semibold");
    expect(lead.compareDocumentPosition(bankChip("red")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("a prompt with no line break before its first gap has no instruction line", () => {
    const { container } = render(
      <SlotsRenderer item={typedItem("If you feel sick, ___ the doctor.")} attemptId="a1" onScore={() => {}} />,
    );
    expect(screen.getByLabelText("Gap 1").closest("p")?.textContent).toBe("If you feel sick,  the doctor.");
    expect(container.querySelector("p.font-semibold")).toBeNull();
  });
});
