import { parseInline } from "./inline";
import type { TermsDocument, TermsItem } from "./types";

// One list item: indentation, its number or letter, and the rest of the line.
const ITEM = /^( *)(\d+|[a-z]+)\.\s+(.*)$/;
// A section or clause heading at the start of an item.
const HEADING = /^<span class="header_[23]"[^>]*>(.*?)<\/span>\s*/;

/**
 * Parses a Common Paper template in the nested-list format used by every
 * document except the Mutual NDA:
 *
 *   # Title
 *   1. <span class="header_2">Section</span>
 *       1. <span class="header_3">Clause.</span>  Body
 *           a. Sub-clause
 *               i. Sub-sub-clause (roman numerals)
 *
 * Any other non-blank line is an error, so a template change cannot silently
 * drop text from the agreement.
 */
export function parseNestedTemplate(markdown: string, name = "template"): TermsDocument {
  let title = "";
  const items: TermsItem[] = [];
  // The open item at each depth, so a line can find its parent.
  const open: TermsItem[] = [];

  markdown.split(/\r?\n/).forEach((line, index) => {
    if (line.trim() === "") return;
    if (line.startsWith("# ")) {
      title = line.slice(2).trim();
      return;
    }
    const match = line.match(ITEM);
    if (!match) {
      throw new Error(`${name}, line ${index + 1}: unexpected text "${line.trim().slice(0, 60)}"`);
    }
    const [, indent, marker, rest] = match;
    const depth = Math.floor(indent.length / 4);
    const parent = depth === 0 ? undefined : open[depth - 1];
    if (depth > 0 && !parent) {
      throw new Error(`${name}, line ${index + 1}: item has no parent`);
    }

    const siblings = parent ? parent.children : items;
    const heading = rest.match(HEADING);
    const label = itemLabel(depth, siblings.length + 1, parent, marker);
    // A section's whole line is its title, even without the header markup
    // (e.g. "11. Definitions" in the Software License Agreement).
    const item: TermsItem =
      depth === 0 && !heading
        ? { label, heading: rest.trim(), body: [], children: [] }
        : {
            label,
            ...(heading && { heading: heading[1].trim() }),
            body: parseInline((heading ? rest.slice(heading[0].length) : rest).trim()),
            children: [],
          };
    siblings.push(item);
    open[depth] = item;
    open.length = depth + 1;
  });

  if (!title || items.length === 0) {
    throw new Error(`${name} is not in the expected format`);
  }
  return { title, items };
}

/** "1." for sections, "1.2" for clauses, then the template's own "(a)" or "(iv)". */
function itemLabel(depth: number, position: number, parent: TermsItem | undefined, marker: string) {
  if (depth === 0) return `${position}.`;
  if (depth === 1) return `${parent!.label.replace(/\.$/, "")}.${position}`;
  return /^[a-z]+$/.test(marker) ? `(${marker})` : `(${position})`;
}
