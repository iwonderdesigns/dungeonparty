"use client";
import { fromMarkdown } from "mdast-util-from-markdown";
import { memo, useId, useRef, type ReactNode } from "react";
import {
  TextBIcon,
  TextItalicIcon,
  TextHIcon,
  ListBulletsIcon,
  QuotesIcon,
  ArrowsOutIcon,
  ArrowsInIcon,
} from "@phosphor-icons/react";
import "./markdown-field.css";

// Paint source ranges without changing the glyph metrics of the native input.
type Node = {
  type: string;
  position?: { start: { offset?: number }; end: { offset?: number } };
  children?: Node[];
};
const Highlight = memo(function Highlight({ value }: { value: string }) {
  function paint(node: Node): ReactNode {
    let cursor = node.position?.start.offset ?? 0;
    const parts: ReactNode[] = [];
    for (const child of node.children ?? []) {
      const start = child.position?.start.offset;
      const end = child.position?.end.offset;
      if (start === undefined || end === undefined) continue;
      parts.push(
        value.slice(cursor, start),
        <span key={start} className={"md-" + child.type}>
          {paint(child)}
        </span>,
      );
      cursor = end;
    }
    parts.push(
      value.slice(
        cursor,
        node.type === "root" ? undefined : node.position?.end.offset,
      ),
    );
    return parts;
  }
  return (
    <>
      {paint(fromMarkdown(value))}
      {"\n"}
    </>
  );
});

const actions = [
  ["Bold", TextBIcon, "**", "bold text"],
  ["Italic", TextItalicIcon, "_", "italic text"],
  ["Heading", TextHIcon, "## ", "Heading"],
  ["Bullet list", ListBulletsIcon, "- ", "List item"],
  ["Quote", QuotesIcon, "> ", "Quote"],
] as const;

export function MarkdownField({
  label,
  value,
  maxLength,
  onChange,
  rows = 4,
}: {
  label: string;
  value: string;
  maxLength: number;
  rows?: number;
  onChange: (e: { target: { value: string } }) => void;
}) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  function sync() {
    mirror.current!.scrollTop = input.current!.scrollTop;
  }
  function expand(full: boolean) {
    const dialog = panel.current!;
    const field = input.current!;
    const { selectionStart, selectionEnd, scrollTop } = field;
    // Keep the same textarea (and its undo history) in both modes.
    dialog.close();
    if (full) dialog.showModal();
    else dialog.show();
    field.focus({ preventScroll: true });
    field.setSelectionRange(selectionStart, selectionEnd);
    field.scrollTop = scrollTop;
    sync();
  }
  function format(marker: string, placeholder: string) {
    const field = input.current!;
    field.focus();
    let start = field.selectionStart;
    const end = field.selectionEnd;
    const block = marker.endsWith(" ");
    if (block) start = value.slice(0, start).lastIndexOf("\n") + 1;
    const atLineStart =
      block && start === end && value[end] && value[end] !== "\n";
    const selected =
      value.slice(start, end) || (atLineStart ? "" : placeholder);
    const body = block ? selected.replace(/\n(?!$)/g, "\n" + marker) : selected;
    const text = marker + body + (block ? "" : marker);
    if (value.length + text.length - (end - start) > maxLength) {
      field.setCustomValidity("Formatting would exceed the character limit.");
      field.reportValidity();
      field.setCustomValidity("");
      return;
    }
    field.setSelectionRange(start, end);
    // Native insertion participates in browser undo and emits the input event.
    if (!document.execCommand("insertText", false, text)) {
      field.setRangeText(text, start, end);
      onChange({ target: field });
    }
    field.setSelectionRange(
      start + marker.length,
      start + marker.length + body.length,
    );
  }
  return (
    <dialog
      open
      ref={panel}
      className="markdown-field"
      aria-labelledby={id}
      onKeyDown={(e) => {
        if (panel.current?.matches(":modal")) e.stopPropagation();
      }}
      onCancel={(e) => {
        e.preventDefault();
        expand(false);
      }}
    >
      <label id={id} htmlFor={id + "-input"}>
        {label}
      </label>
      <div className="md-tools">
        {actions.map(([name, Icon, marker, placeholder]) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            title={name}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => format(marker, placeholder)}
          >
            <Icon size={18} />
          </button>
        ))}
        <button
          type="button"
          className="md-expand"
          aria-label={"Expand " + label}
          title="Expand editor"
          onClick={() => expand(true)}
        >
          <ArrowsOutIcon size={18} />
        </button>
        <button
          type="button"
          className="md-collapse"
          aria-label="Return to form"
          title="Return to form (Esc)"
          onClick={() => expand(false)}
        >
          <ArrowsInIcon size={18} />
        </button>
      </div>
      <div className="md-source">
        <div aria-hidden="true" ref={mirror}>
          <Highlight value={value} />
        </div>
        <textarea
          ref={input}
          id={id + "-input"}
          rows={rows}
          value={value}
          maxLength={maxLength}
          onChange={onChange}
          onScroll={sync}
          onKeyDown={(e) => {
            if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
            const action =
              e.key === "b"
                ? actions[0]
                : e.key === "i"
                  ? actions[1]
                  : undefined;
            if (action) {
              e.preventDefault();
              format(action[2], action[3]);
            }
          }}
        />
      </div>
    </dialog>
  );
}
