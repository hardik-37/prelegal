import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseInline } from "./inline";
import { parseNestedTemplate } from "./parseTemplate";
import type { DocumentDef, TermsItem } from "./types";

const REPO = path.join(__dirname, "../../../..");
const registry: { documents: DocumentDef[] } = JSON.parse(
  fs.readFileSync(path.join(REPO, "backend/app/documents/registry.json"), "utf-8"),
);
const nested = registry.documents.filter((d) => d.layout === "key-terms");

function walk(items: TermsItem[]): TermsItem[] {
  return items.flatMap((item) => [item, ...walk(item.children)]);
}

describe("parseInline", () => {
  it("reads every variable class, anchors and autolinks", () => {
    expect(
      parseInline(
        'If <span class="orderform_link" id="3.2.a">Uptime Credit</span> applies, <span id="5.3.a">if</span> ' +
          '<span class="keyterms_link">Customer’s</span> see <https://commonpaper.com/x/>.',
      ),
    ).toEqual([
      { kind: "text", text: "If " },
      { kind: "variable", text: "Uptime Credit" },
      { kind: "text", text: " applies, " },
      { kind: "text", text: "if" },
      { kind: "text", text: " " },
      { kind: "variable", text: "Customer’s" },
      { kind: "text", text: " see " },
      { kind: "link", text: "https://commonpaper.com/x/", href: "https://commonpaper.com/x/" },
      { kind: "text", text: "." },
    ]);
  });

  it("keeps bold text inside anchors and drops empty anchors", () => {
    expect(parseInline('<span id="4.1">**"SLA"**</span> means x.<span id="2.1.a"></span>')).toEqual([
      { kind: "bold", text: '"SLA"' },
      { kind: "text", text: " means x." },
    ]);
  });
});

describe("parseNestedTemplate", () => {
  it("builds sections, clauses and sub-clauses", () => {
    const doc = parseNestedTemplate(
      [
        "# Sample Agreement",
        "",
        '1. <span class="header_2" id="1">Service</span>',
        '    1. <span class="header_3" id="1.1">Access.</span>  Customer may use it.',
        "    2. Restrictions:",
        "        a. no copying;",
        "        b. no resale.",
        "",
        '2. <span class="header_2">Fees</span>',
        '    1. <span id="2.1">**"Fees"**</span> means the fees.',
      ].join("\n"),
    );

    expect(doc.title).toBe("Sample Agreement");
    expect(doc.items.map((i) => [i.label, i.heading])).toEqual([
      ["1.", "Service"],
      ["2.", "Fees"],
    ]);
    const [access, restrictions] = doc.items[0].children;
    expect(access).toMatchObject({ label: "1.1", heading: "Access.", body: [{ kind: "text", text: "Customer may use it." }] });
    expect(restrictions.children.map((c) => c.label)).toEqual(["(a)", "(b)"]);
    expect(doc.items[1].children[0]).toMatchObject({ label: "2.1", body: [{ kind: "bold", text: '"Fees"' }, { kind: "text", text: " means the fees." }] });
  });

  it("refuses text it does not recognise", () => {
    expect(() => parseNestedTemplate("# T\n\n1. One\n\nA stray paragraph.", "T.md")).toThrow(/T.md, line 5/);
    expect(() => parseNestedTemplate("# T\n\n    1. Orphan")).toThrow(/no parent/);
  });

  it.each(nested.map((d) => [d.id, d] as const))("parses the real %s template", (_, doc) => {
    const parsed = parseNestedTemplate(fs.readFileSync(path.join(REPO, doc.template), "utf-8"), doc.template);

    expect(parsed.title).not.toBe("");
    expect(parsed.items.length).toBeGreaterThan(2);
    // Every section has a title: the preview and PDF show only the title at that level.
    for (const section of parsed.items) expect(section.heading).toMatch(/\w/);
    const all = walk(parsed.items);
    // No raw markup left behind in the text.
    for (const item of all) {
      for (const run of item.body) expect(run.text).not.toMatch(/<span|<\/span>|\*\*/);
    }
    // Every variable in the text is one the registry knows: a role, party detail or field.
    const known = new Set([
      ...doc.roles.map((r) => r.label),
      ...(doc.partyVariables ?? []),
      ...doc.fields.flatMap((f) => f.variables ?? []),
    ]);
    const variables = all.flatMap((i) => i.body).filter((r) => r.kind === "variable");
    expect(variables.length).toBeGreaterThan(0);
    for (const v of variables) expect(known).toContain(v.text.trim().replace(/['’]s$/, ""));
  });
});
