// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GREETING, type ApiNdaFields } from "@/lib/nda/chat";
import { defaultFormData } from "@/lib/nda/coverPage";
import { NdaChat } from "./NdaChat";

const unknownParty = { name: null, title: null, company: null, noticeAddress: null };
const fields: ApiNdaFields = {
  purpose: null,
  effectiveDate: null,
  mndaTermType: null,
  mndaTermYears: null,
  confidentialityTermType: null,
  confidentialityTermYears: null,
  governingLaw: "Delaware",
  jurisdiction: null,
  modifications: null,
  party1: { ...unknownParty, company: "Acme" },
  party2: { ...unknownParty },
};

function reply(content: string, status = 200) {
  return new Response(JSON.stringify(status === 200 ? { reply: content, fields } : { detail: content }), {
    status,
  });
}

function messages() {
  return within(screen.getByRole("log", { name: "Conversation" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

describe("NdaChat", () => {
  const fetchMock = vi.fn();
  const onDataChange = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    onDataChange.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderChat() {
    render(<NdaChat data={defaultFormData()} onDataChange={onDataChange} />);
    return userEvent.setup();
  }

  it("greets the user without calling the AI", () => {
    renderChat();
    expect(messages()).toEqual([`Assistant: ${GREETING}`]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("sends the conversation, shows the reply and applies the fields", async () => {
    fetchMock.mockResolvedValue(reply("Great. Who signs for Acme?"));
    const user = renderChat();

    await user.type(screen.getByLabelText("Message"), "Acme and Globex, Delaware law{Enter}");

    expect(await screen.findByText("Great. Who signs for Acme?")).toBeInTheDocument();
    expect(messages()).toEqual([
      `Assistant: ${GREETING}`,
      "You: Acme and Globex, Delaware law",
      "Assistant: Great. Who signs for Acme?",
    ]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.messages).toEqual([
      { role: "assistant", content: GREETING },
      { role: "user", content: "Acme and Globex, Delaware law" },
    ]);
    expect(body.fields.purpose).toBe(defaultFormData().purpose);

    // The fields are applied as an update to the latest form data.
    const update = onDataChange.mock.calls[0][0];
    const next = update(defaultFormData());
    expect(next.governingLaw).toBe("Delaware");
    expect(next.party1.company).toBe("Acme");
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("shows a typing indicator and blocks sending while waiting", async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    const user = renderChat();

    await user.type(screen.getByLabelText("Message"), "Hello{Enter}");
    expect(screen.getByText("Assistant is typing…")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Message"), "Again{Enter}");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolve(reply("Hi!"));
    await waitFor(() => expect(screen.queryByText("Assistant is typing…")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("adds a new line with Shift+Enter instead of sending", async () => {
    const user = renderChat();
    await user.type(screen.getByLabelText("Message"), "Line one{Shift>}{Enter}{/Shift}Line two");
    expect(screen.getByLabelText("Message")).toHaveValue("Line one\nLine two");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("on failure, shows an error and hands the message back to retry", async () => {
    fetchMock.mockResolvedValueOnce(reply("AI chat is not configured.", 503));
    const user = renderChat();

    await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("not set up on this server");
    expect(messages()).toEqual([`Assistant: ${GREETING}`]);
    expect(screen.getByLabelText("Message")).toHaveValue("Hello");
    expect(onDataChange).not.toHaveBeenCalled();

    // Retrying sends the message once, not twice.
    fetchMock.mockResolvedValueOnce(reply("Hi!"));
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Hi!")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.messages).toEqual([
      { role: "assistant", content: GREETING },
      { role: "user", content: "Hello" },
    ]);
  });

  it("limits how much the user can type", () => {
    renderChat();
    expect(screen.getByLabelText("Message")).toHaveAttribute("maxLength", "4000");
  });
});
