import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { alliengllCopy } from "@/lib/alliengll/copy";
import type { ImageBlock } from "@/lib/lessonPlayer/imageRuns";
import { CarouselStepButton } from "./CarouselStepButton";
import { ImageCarouselView } from "./ImageCarousel";

/** docs/decisions/0260: adjacent images as one carousel, numbered per slide. */

const image = (id: string, caption?: string): ImageBlock => ({
  id,
  kind: "theory",
  type: "image",
  url: `https://example.com/${id}.png`,
  width: 800,
  height: 600,
  ...(caption ? { caption: [{ text: caption }] } : {}),
});

const images = [image("a", "First"), image("b"), image("c", "Third")];

afterEach(cleanup);

describe("ImageCarouselView", () => {
  it("numbers every slide out of the total and keeps each caption", () => {
    render(<ImageCarouselView images={images} />);
    const slides = screen.getAllByRole("group");
    expect(slides.map((s) => s.getAttribute("aria-label"))).toEqual(["1 of 3", "2 of 3", "3 of 3"]);
    expect(within(slides[0]).getByText("1 / 3")).toBeTruthy();
    expect(within(slides[2]).getByText("3 / 3")).toBeTruthy();
    expect(within(slides[0]).getByText("First")).toBeTruthy();
    expect(within(slides[2]).getByText("Third")).toBeTruthy();
  });

  it("draws no arrows without a StepButton (the sign-in teaser)", () => {
    render(<ImageCarouselView images={images} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("gives the first slide only Next, the last only Previous, the middle both", () => {
    render(<ImageCarouselView images={images} StepButton={CarouselStepButton} />);
    const [first, middle, last] = screen.getAllByRole("group");
    const names = (el: HTMLElement) => within(el).queryAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(names(first)).toEqual([alliengllCopy.theory.carouselNext]);
    expect(names(middle)).toEqual([alliengllCopy.theory.carouselPrevious, alliengllCopy.theory.carouselNext]);
    expect(names(last)).toEqual([alliengllCopy.theory.carouselPrevious]);
  });

  it("Next scrolls the next slide into view and moves focus onto its arrow", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    render(<ImageCarouselView images={images} StepButton={CarouselStepButton} />);
    const [first, middle] = screen.getAllByRole("group");
    fireEvent.click(within(first).getByRole("button", { name: alliengllCopy.theory.carouselNext }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(middle);
    expect(document.activeElement).toBe(within(middle).getByRole("button", { name: alliengllCopy.theory.carouselNext }));
  });
});
