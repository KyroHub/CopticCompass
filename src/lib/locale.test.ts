import { describe, expect, it } from "vitest";

import { appendSearchAndHash, getPublicLocaleFromPathname } from "./locale";

describe("locale helpers", () => {
  it("normalizes and appends search and hash fragments when present", () => {
    expect(
      appendSearchAndHash("/nl/grammar/lesson-1", "?q=test", "#section-2"),
    ).toBe("/nl/grammar/lesson-1?q=test#section-2");
    expect(
      appendSearchAndHash("nl/grammar/lesson-1", "q=test", "section-2"),
    ).toBe("/nl/grammar/lesson-1?q=test#section-2");
    expect(appendSearchAndHash("/en/grammar")).toBe("/en/grammar");
  });

  it("extracts the locale only for localized public routes", () => {
    expect(getPublicLocaleFromPathname("/en")).toBe("en");
    expect(getPublicLocaleFromPathname("/nl/privacy")).toBe("nl");
    expect(getPublicLocaleFromPathname("/login")).toBeNull();
    expect(getPublicLocaleFromPathname("/dashboard")).toBeNull();
    expect(getPublicLocaleFromPathname(null)).toBeNull();
  });
});
