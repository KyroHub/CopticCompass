import { describe, expect, it } from "vitest";

import {
  detectReadableSourceType,
  getFileExtension,
  isPdfSourceFile,
} from "@/lib/sourceFiles";

describe("source file primitives", () => {
  it("extracts lowercase file extensions", () => {
    expect(getFileExtension("lesson.JSON")).toBe("json");
    expect(getFileExtension("README")).toBe("readme");
  });

  it("classifies supported DOCX, image, and text files while excluding PDF", () => {
    expect(
      detectReadableSourceType({
        name: "scan",
        type: "image/png",
      }),
    ).toBe("image");
    expect(
      detectReadableSourceType({
        name: "notes.md",
        type: "",
      }),
    ).toBe("text");
    expect(
      detectReadableSourceType({
        name: "lexicon.docx",
        type: "",
      }),
    ).toBe("docx");
    expect(
      isPdfSourceFile({
        name: "grammar.pdf",
        type: "",
      }),
    ).toBe(true);
    expect(
      detectReadableSourceType({
        name: "grammar.pdf",
        type: "application/pdf",
      }),
    ).toBeNull();
  });

  it("rejects unsupported source files", () => {
    expect(
      detectReadableSourceType({
        name: "archive.zip",
        type: "application/zip",
      }),
    ).toBeNull();
  });
});
