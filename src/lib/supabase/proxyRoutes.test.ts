import { describe, expect, it } from "vitest";

import {
  hasSupabaseAuthCookies,
  requiresAuthSessionProxy,
  usesOptionalAuthSessionProxy,
} from "./proxyRoutes";

describe("requiresAuthSessionProxy", () => {
  it("matches protected dashboard and admin routes", () => {
    expect(requiresAuthSessionProxy("/dashboard")).toBe(true);
    expect(requiresAuthSessionProxy("/admin")).toBe(true);
    expect(requiresAuthSessionProxy("/nl/dashboard")).toBe(true);
    expect(requiresAuthSessionProxy("/en/admin")).toBe(true);
  });

  it("matches the password update route", () => {
    expect(requiresAuthSessionProxy("/update-password")).toBe(true);
  });

  it("skips public API, data, and content routes", () => {
    expect(requiresAuthSessionProxy("/api/v1/grammar")).toBe(false);
    expect(requiresAuthSessionProxy("/data/dictionary.json")).toBe(false);
    expect(requiresAuthSessionProxy("/en/dictionary")).toBe(false);
    expect(requiresAuthSessionProxy("/en/grammar/lesson-1")).toBe(false);
    expect(requiresAuthSessionProxy("/en/practice")).toBe(false);
    expect(requiresAuthSessionProxy("/admin/extra-text")).toBe(false);
    expect(requiresAuthSessionProxy("/nl/admin/extra-text")).toBe(false);
    expect(requiresAuthSessionProxy("/en/dashboard/settings")).toBe(false);
  });
});

describe("usesOptionalAuthSessionProxy", () => {
  it("matches localized and legacy practice routes without forcing auth redirects", () => {
    expect(usesOptionalAuthSessionProxy("/practice")).toBe(true);
    expect(usesOptionalAuthSessionProxy("/en/practice")).toBe(true);
    expect(usesOptionalAuthSessionProxy("/nl/practice")).toBe(true);
    expect(usesOptionalAuthSessionProxy("/en/dictionary")).toBe(false);
  });

  it("detects Supabase auth cookies cleanly", () => {
    expect(hasSupabaseAuthCookies([{ name: "app-language" }])).toBe(false);
    expect(
      hasSupabaseAuthCookies([
        { name: "app-language" },
        { name: "sb-project-auth-token" },
      ]),
    ).toBe(true);
  });
});
