import * as z from "../zod";
import { authoredString } from "../authoredString";
import { InlineContentSchema, SingleLineInlineContentSchema } from "./inline";

/**
 * The Alliengll theory-block set (0018 Decision 2; field shapes decided here,
 * recorded in docs/decisions/0020-cnt003-lesson-blocks.md). Deliberately NOT
 * the retired Colloquiz `TheoryBlock` union (`lib/courseContent.ts`, deleted
 * by CNT-001) — that type had a `formula` block pulling KaTeX, which is
 * banned from every English route (docs/handoff.md, performance boundary).
 * No block type defined in this file imports KaTeX, directly or transitively
 * — see lib/lessons/katexFree.test.ts.
 *
 * Every block is a `z.strictObject`: an authoring typo that adds an
 * unrecognized field is a parse error, not a silently-dropped key.
 */

export const THEORY_BLOCK_TYPES = [
  "heading",
  "prose",
  "example",
  "callout",
  "list",
  "image",
  "video",
  "audio",
  "self_check",
  "table",
] as const;
export type TheoryBlockType = (typeof THEORY_BLOCK_TYPES)[number];

const TheoryBlockBase = {
  id: z.string().min(1),
  kind: z.literal("theory"),
};

export const HeadingBlockSchema = z.strictObject({
  ...TheoryBlockBase,
  type: z.literal("heading"),
  /** Two levels only: a lesson runs 10-15 minutes, not a document needing a
   * deep outline. 1 = section heading, 2 = subheading. */
  level: z.union([z.literal(1), z.literal(2)]).default(1),
  /** Single-line: a level-1 heading is a chapter title (docs/decisions/0233). */
  text: SingleLineInlineContentSchema,
});

export const ProseBlockSchema = z.strictObject({
  ...TheoryBlockBase,
  type: z.literal("prose"),
  /** One paragraph. A second paragraph is a second `prose` block — this
   * keeps every block independently addressable by id, matching "short
   * theory block, then practice, repeated" (docs/handoff.md). */
  text: InlineContentSchema,
});

export const ExampleBlockSchema = z.strictObject({
  ...TheoryBlockBase,
  type: z.literal("example"),
  /** Optional heading over the example, e.g. "Example: past tense". Defaults
   * to a generic "Example" label at render time when absent — this schema
   * only records whether the author gave one. */
  label: authoredString().optional(),
  text: InlineContentSchema,
});

export const CALLOUT_VARIANTS = ["tip", "note", "warning"] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];

export const CalloutBlockSchema = z.strictObject({
  ...TheoryBlockBase,
  type: z.literal("callout"),
  variant: z.enum(CALLOUT_VARIANTS),
  text: InlineContentSchema,
});

export const ListBlockSchema = z.strictObject({
  ...TheoryBlockBase,
  type: z.literal("list"),
  ordered: z.boolean(),
  /** Each item is itself inline content (its own run sequence), so a list
   * item can carry emphasis/English-span exactly like a paragraph. */
  items: z.array(InlineContentSchema).min(1),
});

/** How wide an image shows (docs/decisions/0218): a maximum width, never
 * wider than the column. Absent means the full column, so a block saved
 * before sizes existed keeps its width. */
export const IMAGE_SIZES = ["small", "medium", "large"] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];

export const ImageBlockSchema = z
  .strictObject({
    ...TheoryBlockBase,
    type: z.literal("image"),
    /** A public URL into the "lesson-images" bucket (migration 041) — that
     * bucket is public specifically so a free-sample image loads for an
     * anonymous visitor, so storing the resolved URL (not a bare object path)
     * needs no extra resolution step at render time. Not restricted to that
     * bucket's hostname here: doing so would hard-code an environment (local
     * vs. hosted Supabase URL differ), which is exactly the kind of
     * environment-specific literal this module must not carry. */
    url: z.string().url(),
    /** Optional (owner, docs/decisions/0259, reversing 0020's "required"):
     * the editor has no alt field. An image with none renders as decorative
     * (`alt=""`); its caption carries any meaning. A stored alt still renders. */
    alt: authoredString().optional(),
    caption: InlineContentSchema.optional(),
    /** The image's own pixel size, recorded by the editor (docs/decisions/
     * 0218) so the player reserves the right height before the image loads
     * and shows it at its own shape. Optional: a block saved before 0218 has
     * neither, and still renders at its own shape once it loads. */
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    size: z.enum(IMAGE_SIZES).optional(),
  })
  .superRefine((image, ctx) => {
    if ((image.width === undefined) !== (image.height === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: [image.width === undefined ? "width" : "height"],
        message: "width and height go together: give both or neither",
      });
    }
  });

/** YouTube's video id format: 11 characters, URL-safe base64 alphabet. This
 * is deliberately narrower than "looks like a URL" — see CNT-003's
 * acceptance line: "accepts only a YouTube video id, not an arbitrary URL."
 * The STORED value is always the id. The Studio editor accepts a pasted link
 * and keeps only its id (docs/decisions/0269, `lib/lessons/youtubeLink.ts`);
 * whatever it could not read reaches this check and fails here. */
export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export const VideoBlockSchema = z
  .strictObject({
    ...TheoryBlockBase,
    type: z.literal("video"),
    youtubeId: z.string().regex(YOUTUBE_ID_RE, "Paste a YouTube link or video id"),
    /** The clip to play, in whole seconds (docs/decisions/0269). Absent means
     * from the start / to the end. YouTube's own `start` and `end` embed
     * parameters play it, so the learner can still scrub outside it: a
     * convenience, not a lock (video is decorative, docs/handoff.md). */
    start: z.number().int().nonnegative().optional(),
    end: z.number().int().positive().optional(),
    caption: InlineContentSchema.optional(),
  })
  .superRefine((video, ctx) => {
    if (video.start !== undefined && video.end !== undefined && video.end <= video.start) {
      ctx.addIssue({ code: "custom", path: ["end"], message: "The end must be after the start" });
    }
  });

/** A sound clip (docs/decisions/0217): a public URL into the same
 * "lesson-images" bucket as `image`, which migration 108 lets hold MP3 and
 * M4A, so course delete, duplicate and the orphan sweep cover it with the
 * images (lib/lessonImages.ts). Played by the browser's own controls. Like
 * video, it never gates anything: an item after it can be answered without
 * playing it. `caption` is what the learner reads beside the player: the line
 * being spoken, or what the clip is. */
export const AudioBlockSchema = z.strictObject({
  ...TheoryBlockBase,
  type: z.literal("audio"),
  url: z.string().url(),
  caption: InlineContentSchema.optional(),
});

/** 0022 Decision 2: an unscored theory-side block for open writing / "check
 * your thinking" reveals. Never passes through `parseItem` — it is a THEORY
 * block, not a practice one, so it contributes nothing to `parseLessonDocument`'s
 * practice-item handling, nothing to `aggregateLessonScore`'s Σearned/Σpossible
 * (docs/decisions/0016), and nothing to `countPracticeBlocks`
 * (parseLessonDocument.ts), which the future publish path uses for
 * `published_item_count` — see lib/lessons/parseLessonDocument.test.ts. */
export const SELF_CHECK_RESPONSES = ["none", "short", "long"] as const;
export type SelfCheckResponse = (typeof SELF_CHECK_RESPONSES)[number];

export const SelfCheckBlockSchema = z.strictObject({
  ...TheoryBlockBase,
  type: z.literal("self_check"),
  prompt: InlineContentSchema,
  /** Whether the learner sees a response box, and how big — 'none' covers a
   * "check your thinking" reveal with no writing prompt at all. */
  response: z.enum(SELF_CHECK_RESPONSES),
  /** Required, not optional: a self-check with no model answer gives the
   * learner nothing to check against. Revealed on request, per 0022. */
  modelAnswer: InlineContentSchema,
  checklist: z.array(authoredString()).min(1).optional(),
});

/** 0022 Decision 3: vocabulary tables, form/question tables, rubrics. Cells
 * carry the same inline markup as prose. `rows[i].length` must equal
 * `header.length` — checked here via `superRefine` (not per-cell schema)
 * so the error names the offending ROW, per CNT-007's acceptance line, and
 * appears at path `rows[i]`, which `parseLessonDocument`'s existing
 * `formatIssuePath` + block-label prefixing already turns into
 * "<blockId>: rows[i]" with no extra plumbing. */
export const TableBlockSchema = z
  .strictObject({
    ...TheoryBlockBase,
    type: z.literal("table"),
    header: z.array(InlineContentSchema).min(1),
    rows: z.array(z.array(InlineContentSchema)).min(1),
    caption: InlineContentSchema.optional(),
    /** Hidden until the learner opens it (docs/decisions/0220): an audio
     * script the learner should listen to before reading. Absent means open,
     * so a table saved before 0220 renders as it did. The editor removes the
     * key rather than storing `false`. */
    collapsed: z.boolean().optional(),
  })
  .superRefine((table, ctx) => {
    table.rows.forEach((row, index) => {
      if (row.length !== table.header.length) {
        ctx.addIssue({
          code: "custom",
          path: ["rows", index],
          message: `row has ${row.length} cell(s), header has ${table.header.length} — every row must match the header's column count`,
        });
      }
    });
  });

export const TheoryBlockSchema = z.discriminatedUnion("type", [
  HeadingBlockSchema,
  ProseBlockSchema,
  ExampleBlockSchema,
  CalloutBlockSchema,
  ListBlockSchema,
  ImageBlockSchema,
  VideoBlockSchema,
  AudioBlockSchema,
  SelfCheckBlockSchema,
  TableBlockSchema,
]);

export type TheoryBlock = z.infer<typeof TheoryBlockSchema>;
