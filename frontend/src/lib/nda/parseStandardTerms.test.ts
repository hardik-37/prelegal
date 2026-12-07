import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseInline, parseStandardTerms } from "./parseStandardTerms";

describe("parseInline", () => {
  it("splits bold text, cover page variables and links", () => {
    expect(
      parseInline(
        'the laws of <span class="coverpage_link">Governing Law</span> (“**MNDA**”) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).',
      ),
    ).toEqual([
      { kind: "text", text: "the laws of " },
      { kind: "variable", text: "Governing Law" },
      { kind: "text", text: " (“" },
      { kind: "bold", text: "MNDA" },
      { kind: "text", text: "”) under " },
      { kind: "link", text: "CC BY 4.0", href: "https://creativecommons.org/licenses/by/4.0/" },
      { kind: "text", text: "." },
    ]);
  });

  it("returns plain text unchanged", () => {
    expect(parseInline("No markup here.")).toEqual([{ kind: "text", text: "No markup here." }]);
  });
});

describe("parseStandardTerms", () => {
  it("parses the title, numbered clauses and footer", () => {
    const terms = parseStandardTerms(
      [
        "# Standard Terms",
        "",
        "1. **Introduction**. Uses the <span class=\"coverpage_link\">Purpose</span>.",
        "",
        "2. **Disclaimer**. AS IS.",
        "",
        "Free to use under [CC BY 4.0](https://example.com).",
      ].join("\r\n"),
    );

    expect(terms.title).toBe("Standard Terms");
    expect(terms.clauses).toEqual([
      {
        number: 1,
        heading: "Introduction",
        body: [
          { kind: "text", text: "Uses the " },
          { kind: "variable", text: "Purpose" },
          { kind: "text", text: "." },
        ],
      },
      { number: 2, heading: "Disclaimer", body: [{ kind: "text", text: "AS IS." }] },
    ]);
    expect(terms.footer).toEqual([
      { kind: "text", text: "Free to use under " },
      { kind: "link", text: "CC BY 4.0", href: "https://example.com" },
      { kind: "text", text: "." },
    ]);
  });

  it("rejects text that is not a Standard Terms template", () => {
    expect(() => parseStandardTerms("Just a paragraph.")).toThrow(/expected format/);
  });

  it("parses the real Mutual NDA template from the templates dataset", () => {
    const markdown = fs.readFileSync(
      path.join(__dirname, "../../../../templates/Mutual-NDA.md"),
      "utf-8",
    );
    const terms = parseStandardTerms(markdown);

    expect(terms.title).toBe("Standard Terms");
    expect(terms.clauses.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(terms.clauses[8].heading).toBe("Governing Law and Jurisdiction");

    const variables = new Set(
      terms.clauses.flatMap((c) => c.body).filter((r) => r.kind === "variable").map((r) => r.text),
    );
    expect([...variables].sort()).toEqual(
      ["Effective Date", "Governing Law", "Jurisdiction", "MNDA Term", "Purpose", "Term of Confidentiality"].sort(),
    );

    // No raw template markup should leak into the rendered text.
    const allText = terms.clauses.flatMap((c) => c.body).map((r) => r.text).join("");
    expect(allText).not.toMatch(/<span|\*\*|\]\(/);
  });
});
