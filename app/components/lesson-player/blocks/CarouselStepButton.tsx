"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { useLessonCopy } from "../LessonCopyContext";
import type { CarouselStepProps } from "./ImageCarousel";

/**
 * docs/decisions/0260: the carousel's previous / next arrow, from `sm` up (a
 * phone swipes). Each slide draws its own pair, so there is no index state: a
 * press scrolls the neighbouring slide into view and moves focus onto that
 * slide's arrow, so a keyboard user's next press keeps going.
 */
export function CarouselStepButton({ direction }: CarouselStepProps) {
  const next = direction === "next";
  const Icon = next ? ChevronRight : ChevronLeft;
  const theory = useLessonCopy("theory", alliengllCopy.theory);
  return (
    <button
      type="button"
      data-carousel-step={direction}
      aria-label={next ? theory.carouselNext : theory.carouselPrevious}
      onClick={(event) => {
        const slide = event.currentTarget.closest("[data-carousel-slide]");
        const target = next ? slide?.nextElementSibling : slide?.previousElementSibling;
        if (!(target instanceof HTMLElement)) return;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest", inline: "start" });
        const focusTo =
          target.querySelector<HTMLElement>(`[data-carousel-step="${direction}"]`) ??
          target.querySelector<HTMLElement>("[data-carousel-step]");
        focusTo?.focus({ preventScroll: true });
      }}
      className={`absolute top-1/2 hidden size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-ink bg-card text-foreground shadow-offset outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand sm:flex ${
        next ? "right-2" : "left-2"
      }`}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}
