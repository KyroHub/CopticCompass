export type LessonLayoutState =
  | { mode: "pdf_capture" }
  | { hasSemanticSidebar: boolean; mode: "web_reading" }
  | {
      hasSemanticSidebar: boolean;
      isLeftRailCollapsed: boolean;
      isRightRailCollapsed: boolean;
      mode: "web_study";
    };

export function resolveLessonLayoutState({
  canUseStudyMode,
  hasSemanticSidebar,
  isLeftRailCollapsed,
  isRightRailCollapsed,
  renderMode,
  workspaceMode,
}: {
  canUseStudyMode: boolean;
  hasSemanticSidebar: boolean;
  isLeftRailCollapsed: boolean;
  isRightRailCollapsed: boolean;
  renderMode: "pdf" | "web";
  workspaceMode: "reading" | "study";
}): LessonLayoutState {
  if (renderMode === "pdf") {
    return { mode: "pdf_capture" };
  }

  if (hasSemanticSidebar && workspaceMode === "study" && canUseStudyMode) {
    return {
      hasSemanticSidebar,
      isLeftRailCollapsed,
      isRightRailCollapsed,
      mode: "web_study",
    };
  }

  return {
    hasSemanticSidebar,
    mode: "web_reading",
  };
}
