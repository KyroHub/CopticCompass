import { describe, expect, it } from "vitest";

import {
  getSafeInternalRedirectPath,
  resolveSafeRedirectPath,
  resolveSafeRedirectUrl,
} from "./safeRedirect";

describe("safeRedirect helpers", () => {
  it("preserves valid localized internal paths with query and hash", () => {
    expect(getSafeInternalRedirectPath("/nl/practice?deck=bohairic#top")).toBe(
      "/nl/practice?deck=bohairic#top",
    );
    expect(resolveSafeRedirectPath("/en/dashboard")).toBe("/en/dashboard");
  });

  it("rejects scheme-relative, backslash, and control-character open redirects", () => {
    for (const payload of [
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/\n//evil.example",
      "https://evil.example/steal",
      "javascript:alert(1)",
      "",
      null,
    ]) {
      expect(getSafeInternalRedirectPath(payload)).toBeNull();
      expect(resolveSafeRedirectPath(payload, "/dashboard")).toBe("/dashboard");
    }
  });

  it("resolves exact same-origin URLs while rejecting cross-origin and backslash URLs", () => {
    expect(
      resolveSafeRedirectUrl(
        "https://www.copticcompass.com/en/practice?mode=review",
        "https://www.copticcompass.com",
      ).toString(),
    ).toBe("https://www.copticcompass.com/en/practice?mode=review");

    expect(
      resolveSafeRedirectUrl(
        "/\\evil.example",
        "https://www.copticcompass.com",
      ).toString(),
    ).toBe("https://www.copticcompass.com/dashboard");
  });
});
