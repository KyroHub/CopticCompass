import { describe, expect, it } from "vitest";

import { createGrammarStaticExportFiles } from "./build";
import { getGrammarManifest } from "./registry";

describe("grammar static export files", () => {
  const files = createGrammarStaticExportFiles();
  const manifest = getGrammarManifest();

  it("creates manifest, collection, and lesson export payloads", () => {
    expect(files.map((file) => file.outputPath)).toEqual([
      "grammar/v1/manifest.json",
      "grammar/v1/concepts.json",
      "grammar/v1/examples.json",
      "grammar/v1/exercises.json",
      "grammar/v1/flashcards.json",
      "grammar/v1/footnotes.json",
      "grammar/v1/sources.json",
      "grammar/v1/lessons/lesson-1.json",
    ]);
  });

  it("wraps non-manifest exports with version metadata", () => {
    const lessonExport = files.find(
      (file) => file.outputPath === "grammar/v1/lessons/lesson-1.json",
    );

    expect(lessonExport?.payload).toMatchObject({
      schemaVersion: manifest.schemaVersion,
      datasetVersion: manifest.datasetVersion,
      generatedAt: manifest.generatedAt,
      data: {
        lesson: {
          id: "grammar.lesson.01",
          slug: "lesson-1",
        },
      },
    });
  });

  it("exports populated concept and source collections", () => {
    const conceptsExport = files.find(
      (file) => file.outputPath === "grammar/v1/concepts.json",
    );
    const sourcesExport = files.find(
      (file) => file.outputPath === "grammar/v1/sources.json",
    );

    const conceptsData =
      conceptsExport?.payload &&
      typeof conceptsExport.payload === "object" &&
      "data" in conceptsExport.payload
        ? conceptsExport.payload.data
        : undefined;
    const sourcesData =
      sourcesExport?.payload &&
      typeof sourcesExport.payload === "object" &&
      "data" in sourcesExport.payload
        ? sourcesExport.payload.data
        : undefined;

    expect(conceptsData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "grammar.concept.bare-noun",
        }),
        expect.objectContaining({
          id: "grammar.concept.nomina-sacra",
        }),
      ]),
    );
    expect(sourcesData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "grammar.source.basisgrammatica-bohairisch-koptisch",
          title: "Inleiding tot het Bohairisch Koptisch: Basisgrammatica",
        }),
      ]),
    );
  });

  it("omits draft lessons from the public static export", () => {
    const manifestExport = files.find(
      (file) => file.outputPath === "grammar/v1/manifest.json",
    );

    expect(
      files.some(
        (file) => file.outputPath === "grammar/v1/lessons/lesson-2.json",
      ),
    ).toBe(false);
    expect(manifestExport?.payload).toMatchObject({
      lessons: [
        {
          slug: "lesson-1",
          status: "published",
        },
      ],
    });
  });
});
