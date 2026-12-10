import { describe, expect, it } from "vitest";

import { resolveLessonLayoutState } from "./lessonLayoutState";

describe("resolveLessonLayoutState", () => {
  it("prioritizes pdf_capture whenever renderMode is pdf", () => {
    expect(
      resolveLessonLayoutState({
        canUseStudyMode: true,
        hasSemanticSidebar: true,
        isLeftRailCollapsed: false,
        isRightRailCollapsed: true,
        renderMode: "pdf",
        workspaceMode: "study",
      }),
    ).toEqual({ mode: "pdf_capture" });
  });

  it("activates web_study only when wide viewport and semantic sidebar are available", () => {
    expect(
      resolveLessonLayoutState({
        canUseStudyMode: true,
        hasSemanticSidebar: true,
        isLeftRailCollapsed: true,
        isRightRailCollapsed: false,
        renderMode: "web",
        workspaceMode: "study",
      }),
    ).toEqual({
      hasSemanticSidebar: true,
      isLeftRailCollapsed: true,
      isRightRailCollapsed: false,
      mode: "web_study",
    });

    expect(
      resolveLessonLayoutState({
        canUseStudyMode: false,
        hasSemanticSidebar: true,
        isLeftRailCollapsed: true,
        isRightRailCollapsed: false,
        renderMode: "web",
        workspaceMode: "study",
      }),
    ).toEqual({
      hasSemanticSidebar: true,
      mode: "web_reading",
    });
  });
});
