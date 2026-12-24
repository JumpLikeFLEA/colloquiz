import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const { PendingTranslations } = await import("./PendingTranslations");

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("PendingTranslations", () => {
  it("looks three times for a word that turned pending, the first word ever included", () => {
    const { rerender } = render(<PendingTranslations ids={[]} />);
    rerender(<PendingTranslations ids={["w1"]} />);
    vi.advanceTimersByTime(1999);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("stops once the translation is there", () => {
    const { rerender } = render(<PendingTranslations ids={["old"]} />);
    rerender(<PendingTranslations ids={["w1", "old"]} />);
    vi.advanceTimersByTime(2000);
    rerender(<PendingTranslations ids={["old"]} />);
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("a second word starts the looks again; the first one's answer does not stop them", () => {
    const { rerender } = render(<PendingTranslations ids={[]} />);
    rerender(<PendingTranslations ids={["w1"]} />);
    vi.advanceTimersByTime(1000);
    rerender(<PendingTranslations ids={["w2", "w1"]} />);
    rerender(<PendingTranslations ids={["w2"]} />);
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("does nothing for words already pending when the page opened, or after it closes", () => {
    const { rerender, unmount } = render(<PendingTranslations ids={["old"]} />);
    vi.advanceTimersByTime(60_000);
    expect(refresh).not.toHaveBeenCalled();
    rerender(<PendingTranslations ids={["w1", "old"]} />);
    unmount();
    vi.advanceTimersByTime(60_000);
    expect(refresh).not.toHaveBeenCalled();
  });
});
