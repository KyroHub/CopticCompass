import { describe, expect, it } from "vitest";

import {
  getAdminPathsToRevalidate,
  getDashboardPathsToRevalidate,
  getGrammarLessonPathsToRevalidate,
} from "./revalidation";

describe("server revalidation helpers", () => {
  it("includes the base and localized dashboard paths", () => {
    expect(getDashboardPathsToRevalidate()).toEqual([
      "/dashboard",
      "/en/dashboard",
      "/nl/dashboard",
    ]);
  });

  it("includes the base and localized admin paths", () => {
    expect(getAdminPathsToRevalidate()).toEqual([
      "/admin",
      "/en/admin",
      "/nl/admin",
    ]);
  });

  it("includes the base and localized grammar lesson paths", () => {
    expect(getGrammarLessonPathsToRevalidate("lesson-1")).toEqual([
      "/grammar/lesson-1",
      "/en/grammar/lesson-1",
      "/nl/grammar/lesson-1",
    ]);
  });
});
