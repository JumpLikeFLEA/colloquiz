"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Bold } from "lucide-react";
import { INLINE_MARKS, type InlineContent, type InlineMark } from "@/lib/lessons";
import { docToRuns, normalizeRuns, runsToDoc, type RichTextDoc } from "@/lib/lessons/richTextDoc";
import { MARK_SHORTCUT, richTextExtensions } from "./richTextExtensions";

/** Shortcut hints for a button (AUTH-026, docs/decisions/0234 Decision 1),
 * written for the platform: ⌘ and ⌥ on macOS, Ctrl and Alt elsewhere. */
const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);

function shortcutHint(mark: InlineMark, mac: boolean): { label: string; aria: string } {
  const [, ...mods] = MARK_SHORTCUT[mark].split("-").reverse();
  const key = MARK_SHORTCUT[mark].split("-").pop() as string;
  const alt = mods.includes("Alt");
  return {
    label: mac ? `⌘${alt ? "⌥" : ""}${key.toUpperCase()}` : `Ctrl+${alt ? "Alt+" : ""}${key.toUpperCase()}`,
    aria: `${mac ? "Meta" : "Control"}+${alt ? "Alt+" : ""}${key.toUpperCase()}`,
  };
}

/**
 * One rich-text field for one stored `InlineContent` value (AUTH-025,
 * docs/decisions/0233), replacing the run-by-run InlineEditor (0033
 * Decision 3). The author types prose, Enter starts a new line, and Bold / Em /
 * EN / A / B apply to the selection (or to what is typed next) and show whether the
 * cursor sits in them. What is stored does not change: runs of text and marks,
 * a line break a `\n` inside a run (0224 Option A), an empty field
 * `[{ text: "" }]` so validation behaves as before.
 *
 * Studio only. Tiptap stays out of every English route (the budget check in
 * 0233): nothing under app/(english) or app/components/lesson-player imports
 * this file.
 */

/** Bold draws as a "B" too, so A and B carry their highlight's own underline
 * (solid, dashed) to tell Highlight B from Bold (0305). */
const MARK_LABEL: Record<InlineMark, ReactNode> = {
  strong: <Bold aria-hidden className="my-0.5 size-3" strokeWidth={3} />,
  emphasis: "Em",
  english: "EN",
  mark_a: <span className="underline decoration-2 underline-offset-2">A</span>,
  mark_b: <span className="underline decoration-dashed decoration-2 underline-offset-2">B</span>,
};

const MARK_TITLE: Record<InlineMark, string> = {
  strong: "Bold",
  emphasis: "Emphasis",
  english: "English span",
  mark_a: "Highlight A",
  mark_b: "Highlight B",
};

const FIELD_CLASS =
  "min-h-8 w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-sm text-foreground outline-none whitespace-pre-wrap break-words focus:border-brand";

function sameRuns(a: InlineContent, b: InlineContent): boolean {
  return JSON.stringify(normalizeRuns(a)) === JSON.stringify(normalizeRuns(b));
}

export function RichTextField({
  value,
  onChange,
  fieldErrors,
  placeholder,
  label,
  singleLine = false,
}: {
  value: InlineContent;
  onChange: (next: InlineContent) => void;
  fieldErrors?: string[];
  placeholder?: string;
  /** The field's accessible name (the visible label beside it is not a
   * `<label for>`: a contenteditable is not labelable). */
  label?: string;
  /** A heading: Enter does nothing and a pasted line break becomes a space. */
  singleLine?: boolean;
}) {
  // The last value this field reported, so a parent re-render with that same
  // value doesn't reset the editor (and its cursor) to the stored document.
  const lastEmitted = useRef<InlineContent>(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const errorId = useId();
  const hasErrors = (fieldErrors?.length ?? 0) > 0;

  // useEditor compares every option on each render and calls setOptions when
  // one differs (only the on* callbacks are exempt), so each option is held
  // still here (docs/decisions/0234, "Context"). Later values reach the
  // editor through the sync effect below, never through `content`.
  const extensions = useMemo(() => richTextExtensions({ singleLine }), [singleLine]);
  const [initialContent] = useState(() => runsToDoc(value));
  const editorProps = useMemo(
    () => ({
      attributes: {
        class: FIELD_CLASS,
        role: "textbox",
        "aria-multiline": singleLine ? "false" : "true",
        ...(label ? { "aria-label": label } : {}),
        ...(hasErrors ? { "aria-invalid": "true", "aria-describedby": errorId } : {}),
      },
    }),
    [singleLine, label, hasErrors, errorId],
  );

  const editor = useEditor({
    extensions,
    content: initialContent,
    // The field only ever mounts inside an expanded block (BlockList's
    // expandedId starts null), so it is never server-rendered; building the
    // view at once puts the box and its text in the first commit instead of
    // one empty frame later (docs/decisions/0234 Decision 4).
    immediatelyRender: true,
    editorProps,
    onUpdate: ({ editor: current }) => {
      // A single-line field's paste is flattened by the schema's paste plugin
      // (richTextExtensions, docs/decisions/0234 Decision 5), not here.
      const next = docToRuns(current.getJSON() as RichTextDoc);
      lastEmitted.current = next;
      onChangeRef.current(next);
    },
  });

  // A value changed from outside (another control, a reset): show it.
  useEffect(() => {
    if (!editor || sameRuns(value, lastEmitted.current)) return;
    lastEmitted.current = value;
    // Not an undo step (docs/decisions/0234 Decision 3): Tiptap's setContent
    // records one unless told not to, so Ctrl+Z would bring the old value
    // back and save it. History from before this change maps to nothing.
    editor.chain().setMeta("addToHistory", false).setContent(runsToDoc(value), { emitUpdate: false }).run();
  }, [editor, value]);

  const mac = isMac();

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      empty: current ? current.isEmpty : true,
      active: Object.fromEntries(INLINE_MARKS.map((mark) => [mark, current ? current.isActive(mark) : false])) as Record<
        InlineMark,
        boolean
      >,
    }),
  });

  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-1.5">
        <div className="relative min-w-0 flex-1">
          <EditorContent editor={editor} />
          {state?.empty && placeholder && (
            <span
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1.5 text-sm text-muted-foreground"
            >
              {placeholder}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5 pt-1">
          {INLINE_MARKS.map((mark) => {
            const active = state?.active[mark] ?? false;
            return (
              <button
                key={mark}
                type="button"
                // Keep the selection in the field while the button is pressed.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleMark(mark).run()}
                disabled={!editor}
                title={`${MARK_TITLE[mark]} (${shortcutHint(mark, mac).label})`}
                aria-label={MARK_TITLE[mark]}
                aria-keyshortcuts={shortcutHint(mark, mac).aria}
                aria-pressed={active}
                className={`cursor-pointer rounded px-1.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  active ? "bg-brand text-white" : "border border-border text-muted-foreground hover:bg-accent"
                }`}
              >
                {MARK_LABEL[mark]}
              </button>
            );
          })}
        </div>
      </div>
      {hasErrors && (
        <div id={errorId}>
          {fieldErrors?.map((message, i) => (
            <p key={i} className="text-xs text-destructive-text">
              {message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
