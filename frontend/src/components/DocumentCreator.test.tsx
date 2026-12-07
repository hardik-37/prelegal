// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GREETING } from "@/lib/documents/chat";
import { initialFields } from "@/lib/documents/fields";
import { loadDocuments } from "@/lib/documents/loadDocuments";
import type { DocumentFields } from "@/lib/documents/types";
import { formatDate, todayIso } from "@/lib/nda/coverPage";
import { DocumentCreator } from "./DocumentCreator";

// The PDF renderer is exercised for real in the *PdfDocument tests; here we
// only check that the creator hands it the right data and downloads the result.
const pdfMock = vi.hoisted(() => vi.fn());
vi.mock("@react-pdf/renderer", () => ({ pdf: pdfMock }));
vi.mock("./NdaPdfDocument", () => ({ NdaPdfDocument: () => null }));
vi.mock("./KeyTermsPdfDocument", () => ({ KeyTermsPdfDocument: () => null }));

const loaded = loadDocuments();
const doc = (id: string) => loaded.documents.find((d) => d.id === id)!;

const party = (company: string | null, name: string | null = null) => ({
  name,
  title: null,
  company,
  noticeAddress: null,
});

/** The NDA fields after the user describes the deal. */
function ndaDeal(): DocumentFields {
  const fields = initialFields(doc("mutual-nda"), todayIso());
  fields.values = {
    ...fields.values,
    mndaTermYears: 3,
    confidentialityTerm: "perpetuity",
    confidentialityTermYears: null,
    governingLaw: "Delaware",
    chosenCourts: "New Castle, DE",
  };
  fields.parties = { party1: party("Acme, Inc.", "Jane Doe"), party2: party("Globex") };
  return fields;
}

function respond(body: object) {
  return new Response(JSON.stringify({ suggestedDocument: null, ...body }));
}

const fetchMock = vi.fn();
const preview = () => within(screen.getByRole("region", { name: "Preview" }));
const log = () => within(screen.getByRole("log", { name: "Conversation" }));

/** The value shown under a cover page heading in the preview. */
function previewField(heading: string) {
  return preview().getByText(heading, { selector: "dt" }).nextElementSibling?.textContent;
}

function lastRequest() {
  return JSON.parse(fetchMock.mock.calls.at(-1)![1].body);
}

async function say(user: ReturnType<typeof userEvent.setup>, text: string, reply: string) {
  await user.type(screen.getByLabelText("Message"), `${text}{Enter}`);
  await log().findByText(reply);
}

describe("DocumentCreator", () => {
  beforeEach(() => {
    pdfMock.mockReset();
    fetchMock.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:doc");
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("starts with the Mutual NDA, today's date and blank fields flagged", async () => {
    render(<DocumentCreator {...loaded} />);

    expect(log().getByText(GREETING)).toBeInTheDocument();
    expect(screen.getByLabelText("Document type")).toHaveValue("mutual-nda");
    expect(screen.getAllByRole("option")).toHaveLength(11);
    expect(screen.getByRole("heading", { name: "Mutual Non-Disclosure Agreement" })).toBeInTheDocument();
    await waitFor(() => expect(previewField("Effective Date")).toBe(formatDate(todayIso())));
    expect(previewField("Governing Law")).toBe("[Governing Law]");
    expect(screen.getByText(/Still blank: Governing Law, Jurisdiction\./)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fills in the NDA from the AI's answers", async () => {
    fetchMock.mockResolvedValue(respond({ reply: "All set.", documentId: "mutual-nda", fields: ndaDeal() }));
    const user = userEvent.setup();
    render(<DocumentCreator {...loaded} />);

    await say(user, "Acme and Globex, 3 years, Delaware", "All set.");

    expect(lastRequest()).toMatchObject({
      documentId: "mutual-nda",
      messages: [
        { role: "assistant", content: GREETING },
        { role: "user", content: "Acme and Globex, 3 years, Delaware" },
      ],
    });
    expect(previewField("Governing Law")).toBe("Delaware");
    expect(previewField("Jurisdiction")).toBe("New Castle, DE");
    expect(previewField("MNDA Term")).toBe("Expires 3 years from Effective Date.");
    expect(previewField("Term of Confidentiality")).toBe("In perpetuity.");
    expect(screen.queryByText(/Still blank/)).not.toBeInTheDocument();
    const companyRow = preview().getByRole("rowheader", { name: "Company" }).closest("tr")!;
    expect(within(companyRow).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Acme, Inc.", "Globex"]);
  });

  it("switches document from the picker, carrying shared answers over", async () => {
    fetchMock.mockResolvedValue(respond({ reply: "All set.", documentId: "mutual-nda", fields: ndaDeal() }));
    const user = userEvent.setup();
    render(<DocumentCreator {...loaded} />);
    await say(user, "Acme and Globex", "All set.");

    await user.selectOptions(screen.getByLabelText("Document type"), "pilot-agreement");

    const pilot = doc("pilot-agreement");
    expect(screen.getByRole("heading", { name: pilot.name, level: 1 })).toBeInTheDocument();
    expect(previewField("Governing Law")).toBe("Delaware");
    expect(log().getByText(/^Switched to the Pilot Agreement\. Carried over: Governing Law/)).toBeInTheDocument();

    // The next turn is about the Pilot Agreement, without the app's notice.
    const pilotFields = initialFields(pilot);
    pilotFields.values.governingLaw = "Delaware";
    fetchMock.mockResolvedValue(respond({ reply: "Who is the customer?", documentId: "pilot-agreement", fields: pilotFields }));
    await say(user, "Next", "Who is the customer?");
    const request = lastRequest();
    expect(request.documentId).toBe("pilot-agreement");
    expect(request.fields.values.governingLaw).toBe("Delaware");
    expect(request.messages.map((m: { content: string }) => m.content)).not.toContain(
      expect.stringMatching(/^Switched/),
    );

    // Switching back finds the NDA as it was.
    await user.selectOptions(screen.getByLabelText("Document type"), "mutual-nda");
    expect(previewField("Jurisdiction")).toBe("New Castle, DE");
  });

  it("offers the closest document when asked for one it cannot make", async () => {
    fetchMock.mockResolvedValue(
      respond({
        reply: "Prelegal can't generate an employment contract. The closest is a Professional Services Agreement.",
        documentId: "mutual-nda",
        fields: initialFields(doc("mutual-nda")),
        suggestedDocument: "professional-services-agreement",
      }),
    );
    const user = userEvent.setup();
    render(<DocumentCreator {...loaded} />);

    await say(user, "I need an employment contract", "Prelegal can't generate an employment contract. The closest is a Professional Services Agreement.");
    await user.click(screen.getByRole("button", { name: `Switch to ${doc("professional-services-agreement").shortName}` }));

    expect(screen.getByLabelText("Document type")).toHaveValue("professional-services-agreement");
    expect(screen.queryByRole("button", { name: /^Switch to/ })).not.toBeInTheDocument();
  });

  it("on a failed turn, shows the error and gives the message back", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 503 }));
    const user = userEvent.setup();
    render(<DocumentCreator {...loaded} />);

    await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("not set up on this server");
    expect(log().getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByLabelText("Message")).toHaveValue("Hello");
  });

  it("disables the picker while the assistant is replying", async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    const user = userEvent.setup();
    render(<DocumentCreator {...loaded} />);

    await user.type(screen.getByLabelText("Message"), "Hello{Enter}");
    expect(screen.getByLabelText("Document type")).toBeDisabled();

    resolve(respond({ reply: "Hi!", documentId: "mutual-nda", fields: initialFields(doc("mutual-nda")) }));
    await log().findByText("Hi!");
    expect(screen.getByLabelText("Document type")).toBeEnabled();
  });

  it("downloads the NDA as a PDF named after both companies", async () => {
    fetchMock.mockResolvedValue(respond({ reply: "All set.", documentId: "mutual-nda", fields: ndaDeal() }));
    const blob = new Blob(["%PDF-1.3"], { type: "application/pdf" });
    pdfMock.mockReturnValue({ toBlob: () => Promise.resolve(blob) });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<DocumentCreator {...loaded} />);

    await say(user, "Acme and Globex", "All set.");
    await user.click(screen.getByRole("button", { name: "Download PDF" }));

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("Mutual-NDA-Acme-Inc-and-Globex.pdf");
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    const { coverPage, terms } = pdfMock.mock.calls[0][0].props;
    expect(coverPage.fields.find((f: { heading: string }) => f.heading === "Governing Law").value).toBe("Delaware");
    expect(terms).toBe(loaded.ndaTerms);
  });

  it("downloads other documents with their key terms", async () => {
    pdfMock.mockReturnValue({ toBlob: () => Promise.resolve(new Blob(["%PDF"])) });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<DocumentCreator {...loaded} />);

    await user.selectOptions(screen.getByLabelText("Document type"), "cloud-service-agreement");
    await user.click(screen.getByRole("button", { name: "Download PDF" }));

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      `${doc("cloud-service-agreement").shortName.replace(/\s+/g, "-")}.pdf`,
    );
    const { cover, terms } = pdfMock.mock.calls[0][0].props;
    expect(cover.title).toBe("Cloud Service Agreement");
    expect(terms).toBe(loaded.terms["cloud-service-agreement"]);
  });

  it("shows an error if the PDF cannot be created", async () => {
    pdfMock.mockReturnValue({ toBlob: () => Promise.reject(new Error("boom")) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<DocumentCreator {...loaded} />);

    await user.click(screen.getByRole("button", { name: "Download PDF" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The PDF could not be created");
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });
});
