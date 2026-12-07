// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_KEY } from "@/lib/auth/session";
import { AuthGate } from "./AuthGate";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

describe("AuthGate", () => {
  beforeEach(() => {
    sessionStorage.clear();
    replace.mockReset();
  });

  it("sends signed-out users to the login page without showing the content", () => {
    render(
      <AuthGate>
        <p>Secret content</p>
      </AuthGate>,
    );
    expect(screen.queryByText("Secret content")).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith("/login/");
  });

  it("shows the content to signed-in users", () => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ email: "jane@example.com" }));
    render(
      <AuthGate>
        <p>Secret content</p>
      </AuthGate>,
    );
    expect(screen.getByText("Secret content")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
