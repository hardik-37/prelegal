import type { Inline } from "@/lib/nda/types";

// Inline markup used in the Common Paper templates:
//   **bold**
//   <span class="coverpage_link">Variable</span>   (any *_link class, maybe with an id)
//   <span id="4.1">...</span>                     (an anchor: keep what is inside)
//   [text](url) and <https://autolink>
const INLINE_PATTERN =
  /\*\*(.+?)\*\*|<span class="\w+_link"[^>]*>(.*?)<\/span>|<span[^>]*>(.*?)<\/span>|\[([^\]]+)\]\(([^)\s]+)\)|<(https?:\/\/[^>\s]+)>/g;

/** Splits one line of template markdown into typed inline runs. */
export function parseInline(source: string): Inline[] {
  const result: Inline[] = [];
  let lastIndex = 0;

  for (const match of source.matchAll(INLINE_PATTERN)) {
    if (match.index > lastIndex) {
      result.push({ kind: "text", text: source.slice(lastIndex, match.index) });
    }
    const [, bold, variable, anchored, linkText, href, autolink] = match;
    if (bold !== undefined) {
      // Bold text can contain variables: keep them, and make the plain text bold.
      result.push(...parseInline(bold).map((run) => (run.kind === "text" ? { kind: "bold" as const, text: run.text } : run)));
    }
    else if (variable !== undefined) result.push({ kind: "variable", text: variable });
    else if (anchored !== undefined) result.push(...parseInline(anchored));
    else if (autolink !== undefined) result.push({ kind: "link", text: autolink, href: autolink });
    else result.push({ kind: "link", text: linkText, href });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < source.length) {
    result.push({ kind: "text", text: source.slice(lastIndex) });
  }
  return result.filter((run) => run.text !== "");
}
