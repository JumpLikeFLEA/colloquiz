"use client";

import { useState } from "react";
import { optionalInlineContent, type TheoryBlock } from "@/lib/lessons";
import type { BlockFieldErrors } from "@/lib/lessonEditorErrors";
import { formatTimecode, parseTimecode, parseYouTubeInput } from "@/lib/lessons/youtubeLink";
import { InlineField, errorsFor, inputClass, labelClass } from "./BlockForm";

type VideoBlock = Extract<TheoryBlock, { type: "video" }>;

/** The block with `key` set, or without it when `value` is undefined, so an
 * empty field never stores `start: undefined` or `0`-for-nothing. */
function withTime(block: VideoBlock, key: "start" | "end", value: number | undefined): VideoBlock {
  const next = { ...block };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

/**
 * The video block's form (docs/decisions/0269): the author pastes the
 * YouTube link as it is, and may set the clip's start and end. Only the id
 * and the seconds are stored (`VideoBlockSchema`); the link text lives in
 * this form. A link with `t=` fills an empty Start.
 */
export function VideoBlockForm({
  block,
  onChange,
  errors,
}: {
  block: VideoBlock;
  onChange: (next: VideoBlock) => void;
  errors?: BlockFieldErrors;
}) {
  const [link, setLink] = useState(() =>
    parseYouTubeInput(block.youtubeId) ? `https://youtu.be/${block.youtubeId}` : block.youtubeId,
  );
  const linkErrors = errorsFor(errors, "youtubeId");

  function changeLink(text: string) {
    setLink(text);
    const parsed = parseYouTubeInput(text);
    if (!parsed) {
      onChange({ ...block, youtubeId: text.trim() });
      return;
    }
    let next: VideoBlock = { ...block, youtubeId: parsed.id };
    if (block.start === undefined && parsed.start !== undefined) next = withTime(next, "start", parsed.start);
    onChange(next);
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className={labelClass} htmlFor={`${block.id}-link`}>
          YouTube link
        </label>
        <input
          id={`${block.id}-link`}
          value={link}
          onChange={(e) => changeLink(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=…"
          inputMode="url"
          aria-invalid={linkErrors ? true : undefined}
          className={inputClass}
        />
        {linkErrors?.map((m, i) => (
          <p key={i} className="text-xs text-destructive-text">
            {m}
          </p>
        ))}
        <p className="text-xs text-muted-foreground">Paste the video&apos;s link from YouTube.</p>
      </div>
      <div className="space-y-1">
        <div className="grid grid-cols-2 gap-3">
          <TimecodeField
            id={`${block.id}-start`}
            label="Start (optional)"
            value={block.start}
            onChange={(v) => onChange(withTime(block, "start", v))}
            errors={errorsFor(errors, "start")}
          />
          <TimecodeField
            id={`${block.id}-end`}
            label="End (optional)"
            value={block.end}
            onChange={(v) => onChange(withTime(block, "end", v))}
            errors={errorsFor(errors, "end")}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          As 1:05 or 1:02:05. The learner&apos;s video plays only this part; leave both empty for the whole video.
        </p>
      </div>
      <InlineField
        label="Caption (optional)"
        value={block.caption ?? []}
        onChange={(caption) => onChange({ ...block, caption: optionalInlineContent(caption) })}
        errors={errors}
        path="caption"
      />
    </div>
  );
}

/**
 * A timecode box. Its text is local, so a half-typed "1:0" stays on screen;
 * the stored seconds follow whatever it reads as (unset while unreadable).
 * An outside change (the link's `t=`) replaces the text.
 */
function TimecodeField({
  id,
  label,
  value,
  onChange,
  errors,
}: {
  id: string;
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  errors?: string[];
}) {
  const [text, setText] = useState(value === undefined ? "" : formatTimecode(value));
  const [seen, setSeen] = useState(value);
  const [focused, setFocused] = useState(false);
  if (value !== seen) {
    setSeen(value);
    if ((parseTimecode(text) ?? undefined) !== value) setText(value === undefined ? "" : formatTimecode(value));
  }

  const unreadable = text.trim() !== "" && parseTimecode(text) === null;
  const messages = unreadable && !focused ? ["Enter a time like 1:05"] : (errors ?? []);

  return (
    <div className="space-y-1 min-w-0">
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseTimecode(e.target.value) ?? undefined);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="0:00"
        aria-invalid={messages.length > 0 ? true : undefined}
        className={`${inputClass} tabular-nums`}
      />
      {messages.map((m, i) => (
        <p key={i} className="text-xs text-destructive-text">
          {m}
        </p>
      ))}
    </div>
  );
}
