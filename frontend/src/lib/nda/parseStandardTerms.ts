import { parseInline } from "@/lib/documents/inline";
import type { Clause, StandardTerms } from "./types";

export { parseInline } from "@/lib/documents/inline";

const CLAUSE_PATTERN = /^(\d+)\.\s+\*\*(.+?)\*\*\.\s+(.*)$/;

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
