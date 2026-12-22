"use client";

import { useRef } from "react";
import { vocabClipUrl } from "@/lib/vocabulary/speech/clipUrl";

/**
 * VOC-004 (docs/decisions/0350) — ▶ for a Vocabulary word: a plain audio element on the clip's
 * public URL, created on the first tap so nothing loads before it (0331 G). The VIS-009 canvas's
 * button: 44 px round, a 2 px ink border, the card ground and a filled triangle. A tap while it
 * plays starts it again. Renders nothing without a clip; the caller decides what shows instead
 * (lib/vocabulary/speech/soundState.ts).
 *
 * The element is made inside the tap, which is what iOS Safari needs to allow playback.
 */
export function VocabPlayButton({ audioKey, label, className = "" }: { audioKey: string | null; label: string; className?: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = vocabClipUrl(audioKey);
  if (!url) return null;

  function play() {
    if (!audio.current || audio.current.dataset.src !== url) {
      audio.current = new Audio(url!);
      audio.current.dataset.src = url!;
    }
    const el = audio.current;
    el.currentTime = 0;
    el.play().catch(() => {
      // A refused play (autoplay rules, a network error) leaves the button as it is.
    });
  }

  return (
    <button
      type="button"
      onClick={play}
      aria-label={label}
      data-vocab="play"
      className={`inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-2 border-ink bg-card text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${className}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M7 4.5v15l13-7.5z" />
      </svg>
    </button>
  );
}
