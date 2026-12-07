// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiNdaFields } from "@/lib/nda/chat";
import { formatDate, todayIso } from "@/lib/nda/coverPage";
import { parseStandardTerms } from "@/lib/nda/parseStandardTerms";
import { NdaCreator } from "./NdaCreator";

// The PDF renderer is exercised for real in NdaPdfDocument.test.tsx; here we
// only check that the creator hands it the right data and downloads the result.
const pdfMock = vi.hoisted(() => vi.fn());
vi.mock("@react-pdf/renderer", () => ({ pdf: pdfMock }));
vi.mock("./NdaPdfDocument", () => ({ NdaPdfDocument: () => null }));

const terms = parseStandardTerms(
  fs.readFileSync(path.join(__dirname, "../../../templates/Mutual-NDA.md"), "utf-8"),
);

const party = (company: string, name: string | null = null) => ({
  name,
  title: null,
  company,
  noticeAddress: null,
});

/** What the AI returns after the user describes the deal. */
const aiFields: ApiNdaFields = {
  purpose: null,
  effectiveDate: null,
  mndaTermType: "expires",
  mndaTermYears: 3,
  confidentialityTermType: "perpetuity",
  confidentialityTermYears: null,
  governingLaw: "Delaware",
  jurisdiction: "New Castle, DE",
  modifications: null,
  party1: party("Acme, Inc.", "Jane Doe"),
  party2: party("Globex"),
};

function preview() {
  return within(screen.getByRole("region", { name: "Preview" }));
}

/** The value shown under a Cover Page heading in the preview. */
function previewField(heading: string) {
  const term = preview().getByText(heading, { selector: "dt" });
  return term.nextElementSibling?.textContent;
}

async function chatTheDealThrough(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Message"), "Acme and Globex, 3 years, Delaware{Enter}");
  await screen.findByText("All set. You can download the PDF.");
}

describe("NdaCreator", () => {
  beforeEach(() => {
    pdfMock.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:nda");
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ reply: "All set. You can download the PDF.", fields: aiFields })),
      ),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows the chat and the template with today's date, flagging blank fields", async () => {
    render(<NdaCreator terms={terms} />);

    expect(screen.getByRole("log", { name: "Conversation" })).toBeInTheDocument();
    expect(screen.queryByRole("group")).not.toBeInTheDocument(); // the old form is gone
    expect(screen.getByRole("heading", { name: "Mutual Non-Disclosure Agreement" })).toBeInTheDocument();
    expect(preview().getAllByRole("listitem")).toHaveLength(11);

    await waitFor(() => expect(previewField("Effective Date")).toBe(formatDate(todayIso())));
    expect(previewField("Governing Law")).toBe("[Governing Law]");
    expect(screen.getByText(/Still blank: Governing Law, Jurisdiction/)).toBeInTheDocument();
  });

  it("fills in the preview from the AI's answers", async () => {
    const user = userEvent.setup();
    render(<NdaCreator terms={terms} />);

    await chatTheDealThrough(user);

    expect(previewField("Governing Law")).toBe("Delaware");
    expect(previewField("Jurisdiction")).toBe("New Castle, DE");
    expect(previewField("MNDA Term")).toBe("Expires 3 years from Effective Date.");
    expect(previewField("Term of Confidentiality")).toBe("In perpetuity.");
    // Fields the AI left as null keep their values.
    expect(previewField("Effective Date")).toBe(formatDate(todayIso()));
    expect(previewField("Purpose")).toMatch(/^Evaluating whether/);
    expect(screen.queryByText(/Still blank/)).not.toBeInTheDocument();

    const companyRow = preview().getByRole("rowheader", { name: "Company" }).closest("tr")!;
    expect(within(companyRow).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Acme, Inc.", "Globex"]);
  });

  it("downloads the completed NDA as a PDF named after both companies", async () => {
    const user = userEvent.setup();
    const blob = new Blob(["%PDF-1.3"], { type: "application/pdf" });
    pdfMock.mockReturnValue({ toBlob: () => Promise.resolve(blob) });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<NdaCreator terms={terms} />);

    await chatTheDealThrough(user);
    await user.click(screen.getByRole("button", { name: "Download PDF" }));

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe("Mutual-NDA-Acme-Inc-and-Globex.pdf");
    expect(link.href).toBe("blob:nda");
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);

    // The PDF is built from the same Cover Page the preview shows.
    const { coverPage, terms: pdfTerms } = pdfMock.mock.calls[0][0].props;
    expect(coverPage.fields.find((f: { heading: string }) => f.heading === "Governing Law").value).toBe("Delaware");
    expect(pdfTerms).toBe(terms);
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });

  it("shows an error if the PDF cannot be created", async () => {
    const user = userEvent.setup();
    pdfMock.mockReturnValue({ toBlob: () => Promise.reject(new Error("boom")) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<NdaCreator terms={terms} />);

    await user.click(screen.getByRole("button", { name: "Download PDF" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The PDF could not be created");
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });
});
