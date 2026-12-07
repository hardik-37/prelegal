// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { SESSION_KEY, getSession, signIn } from "./session";

describe("fake session", () => {
  beforeEach(() => sessionStorage.clear());

  it("has no session until the user signs in", () => {
    expect(getSession()).toBeNull();
  });

  it("signs in with any non-empty email and password and trims the email", async () => {
    await expect(signIn("  jane@example.com ", "anything")).resolves.toEqual({
      email: "jane@example.com",
    });
    expect(getSession()).toEqual({ email: "jane@example.com" });
  });

  it.each([
    ["", "secret"],
    ["   ", "secret"],
    ["jane@example.com", ""],
  ])("rejects email %j with password %j", async (email, password) => {
    await expect(signIn(email, password)).rejects.toThrow("Enter your email and password.");
    expect(getSession()).toBeNull();
  });

  it("treats corrupt stored data as signed out", () => {
    sessionStorage.setItem(SESSION_KEY, "{not json");
    expect(getSession()).toBeNull();
  });
});
