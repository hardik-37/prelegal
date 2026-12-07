// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ChatMessage } from "@/lib/documents/chat";
import { loadDocuments } from "@/lib/documents/loadDocuments";
import { DocumentChat } from "./DocumentChat";

const { documents } = loadDocuments();
const psa = documents.find((d) => d.id === "professional-services-agreement")!;

function renderChat(props: Partial<Parameters<typeof DocumentChat>[0]> = {}) {
  const onSend = vi.fn().mockResolvedValue(true);
  const onSwitch = vi.fn();
  render(
    <DocumentChat
      messages={[{ role: "assistant", content: "Hello!" }]}
      pending={false}
      error={null}
      onSend={onSend}
      documents={documents}
      currentDocument="mutual-nda"
      onSwitch={onSwitch}
      {...props}
    />,
  );
  return { user: userEvent.setup(), onSend, onSwitch };
}

const log = () => within(screen.getByRole("log", { name: "Conversation" }));

describe("DocumentChat", () => {
  it("sends with Enter and clears the box", async () => {
    const { user, onSend } = renderChat();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    await user.type(screen.getByLabelText("Message"), "  Acme and Globex {Enter}");

    expect(onSend).toHaveBeenCalledWith("Acme and Globex");
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("adds a new line with Shift+Enter instead of sending", async () => {
    const { user, onSend } = renderChat();
    await user.type(screen.getByLabelText("Message"), "Line one{Shift>}{Enter}{/Shift}Line two");
    expect(screen.getByLabelText("Message")).toHaveValue("Line one\nLine two");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("gives the text back when sending fails", async () => {
    const { user, onSend } = renderChat({ error: "The assistant could not respond. Please try again." });
    onSend.mockResolvedValue(false);

    await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

    expect(screen.getByLabelText("Message")).toHaveValue("Hello");
    expect(screen.getByRole("alert")).toHaveTextContent("could not respond");
  });

  it("shows a typing indicator and blocks sending while waiting", async () => {
    const { user, onSend } = renderChat({ pending: true });
    expect(screen.getByText("Assistant is typing…")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Message"), "Again{Enter}");
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("shows app notices and offers to switch to a suggested document", async () => {
    const messages: ChatMessage[] = [
      { role: "user", content: "I need an employment contract" },
      { role: "assistant", content: "We can't make that; the closest is a PSA.", suggestion: "professional-services-agreement" },
      { role: "assistant", content: "Switched to the Pilot Agreement.", notice: true },
    ];
    const { user, onSwitch } = renderChat({ messages });

    expect(log().getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "You: I need an employment contract",
      `Assistant: We can't make that; the closest is a PSA.Switch to ${psa.shortName}`,
      "Switched to the Pilot Agreement.",
    ]);
    await user.click(screen.getByRole("button", { name: /^Switch to/ }));
    expect(onSwitch).toHaveBeenCalledWith("professional-services-agreement");
  });

  it("hides the switch button for the current document", () => {
    renderChat({
      messages: [{ role: "assistant", content: "Pilot it is.", suggestion: "pilot-agreement" }],
      currentDocument: "pilot-agreement",
    });
    expect(screen.queryByRole("button", { name: /^Switch to/ })).not.toBeInTheDocument();
  });

  it("limits how much the user can type", () => {
    renderChat();
    expect(screen.getByLabelText("Message")).toHaveAttribute("maxLength", "4000");
  });
});
