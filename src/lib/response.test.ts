import { describe, expect, it } from "vitest";

import { readJsonResponse, summarizeResponseText } from "./response";

describe("readJsonResponse", () => {
  it("parses valid JSON responses and returns null data for invalid JSON", async () => {
    await expect(
      readJsonResponse<{ success: boolean }>(
        new Response('{ "success": true }', {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      ),
    ).resolves.toEqual({
      data: { success: true },
      text: '{ "success": true }',
    });

    await expect(
      readJsonResponse(new Response("An error occurred", { status: 500 })),
    ).resolves.toEqual({
      data: null,
      text: "An error occurred",
    });
  });
});

describe("summarizeResponseText", () => {
  it("strips HTML wrappers and falls back when empty", () => {
    expect(
      summarizeResponseText(
        "<html><body><h1>An error occurred.</h1><p>Please retry later.</p></body></html>",
        "Fallback message",
      ),
    ).toBe("An error occurred. Please retry later.");
    expect(summarizeResponseText("   ", "Fallback message")).toBe(
      "Fallback message",
    );
  });
});
