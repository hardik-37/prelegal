// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { todayIso, formatDate } from "@/lib/nda/coverPage";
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

function preview() {
  return within(screen.getByRole("region", { name: "Preview" }));
}

/** The value shown under a Cover Page heading in the preview. */
function previewField(heading: string) {
  const term = preview().getByText(heading, { selector: "dt" });
  return term.nextElementSibling?.textContent;
}

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/^Governing law/), "Delaware");
  await user.type(screen.getByLabelText(/^Jurisdiction/), "New Castle, DE");
  const party1 = within(screen.getByRole("group", { name: "Party 1" }));
  await user.type(party1.getByLabelText("Company"), "Acme, Inc.");
  await user.type(party1.getByLabelText("Print name"), "Jane Doe");
  const party2 = within(screen.getByRole("group", { name: "Party 2" }));
  await user.type(party2.getByLabelText("Company"), "Globex");
}

describe("NdaCreator", () => {
  beforeEach(() => {
    pdfMock.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:nda");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the template with today's date and flags blank required fields", async () => {
    render(<NdaCreator terms={terms} />);

    expect(screen.getByRole("heading", { name: "Mutual Non-Disclosure Agreement" })).toBeInTheDocument();
    expect(preview().getAllByRole("listitem")).toHaveLength(11);

    await waitFor(() => expect(previewField("Effective Date")).toBe(formatDate(todayIso())));
    expect(previewField("Governing Law")).toBe("[Governing Law]");
    expect(screen.getByText(/Still blank: Governing Law, Jurisdiction/)).toBeInTheDocument();
  });

  it("updates the preview as the user fills in the form", async () => {
    const user = userEvent.setup();
    render(<NdaCreator terms={terms} />);

    await fillRequiredFields(user);
    await user.selectOptions(screen.getByLabelText("MNDA term in years"), "3");
    await user.click(screen.getByRole("radio", { name: "In perpetuity" }));

    expect(previewField("Governing Law")).toBe("Delaware");
    expect(previewField("Jurisdiction")).toBe("New Castle, DE");
    expect(previewField("MNDA Term")).toBe("Expires 3 years from Effective Date.");
    expect(previewField("Term of Confidentiality")).toBe("In perpetuity.");
    expect(screen.queryByText(/Still blank/)).not.toBeInTheDocument();

    const companyRow = preview().getByRole("rowheader", { name: "Company" }).closest("tr")!;
    expect(within(companyRow).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Acme, Inc.", "Globex"]);
  });

  it("disables the years dropdown when the open-ended option is chosen", async () => {
    const user = userEvent.setup();
    render(<NdaCreator terms={terms} />);

    await user.click(screen.getByRole("radio", { name: "Continues until terminated" }));

    expect(screen.getByLabelText("MNDA term in years")).toBeDisabled();
    expect(previewField("MNDA Term")).toBe(
      "Continues until terminated in accordance with the terms of the MNDA.",
    );
  });

  it("downloads the completed NDA as a PDF named after both companies", async () => {
    const user = userEvent.setup();
    const blob = new Blob(["%PDF-1.3"], { type: "application/pdf" });
    pdfMock.mockReturnValue({ toBlob: () => Promise.resolve(blob) });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<NdaCreator terms={terms} />);

    await fillRequiredFields(user);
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
