import type { Clause, Inline, StandardTerms } from "./types";

// Inline markup used in the Common Paper templates: **bold**,
// <span class="coverpage_link">Variable</span> and [text](url).
const INLINE_PATTERN =
  /\*\*(.+?)\*\*|<span class="coverpage_link">(.+?)<\/span>|\[([^\]]+)\]\(([^)\s]+)\)/g;

const CLAUSE_PATTERN = /^(\d+)\.\s+\*\*(.+?)\*\*\.\s+(.*)$/;

/** Splits one line of template markdown into typed inline runs. */
export function parseInline(source: string): Inline[] {
  const result: Inline[] = [];
  let lastIndex = 0;

  for (const match of source.matchAll(INLINE_PATTERN)) {
    if (match.index > lastIndex) {
      result.push({ kind: "text", text: source.slice(lastIndex, match.index) });
    }
    const [, bold, variable, linkText, href] = match;
    if (bold !== undefined) result.push({ kind: "bold", text: bold });
    else if (variable !== undefined) result.push({ kind: "variable", text: variable });
    else result.push({ kind: "link", text: linkText, href });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < source.length) {
    result.push({ kind: "text", text: source.slice(lastIndex) });
  }
  return result;
}

/**
 * Parses templates/Mutual-NDA.md: a "# Title" line, numbered clauses of the
 * form "1. **Heading**. Body", and a closing attribution paragraph.
 */
export function parseStandardTerms(markdown: string): StandardTerms {
  const blocks = markdown
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.replace(/\s*\r?\n\s*/g, " ").trim())
    .filter(Boolean);

  let title = "";
  const clauses: Clause[] = [];
  const footerBlocks: string[] = [];

  for (const block of blocks) {
    const clause = block.match(CLAUSE_PATTERN);
    if (block.startsWith("# ")) {
      title = block.slice(2).trim();
    } else if (clause) {
      clauses.push({
        number: Number(clause[1]),
        heading: clause[2],
        body: parseInline(clause[3]),
      });
    } else {
      footerBlocks.push(block);
    }
  }

  if (!title || clauses.length === 0) {
    throw new Error("Mutual NDA template is not in the expected format");
  }
  return { title, clauses, footer: parseInline(footerBlocks.join(" ")) };
}
