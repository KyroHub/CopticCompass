import { describe, expect, it } from "vitest";

import {
  getGrammarApiConceptById,
  getGrammarApiIndex,
  getGrammarApiLessonBySlug,
  getGrammarApiManifest,
  getGrammarApiSourceById,
  isGrammarLessonStatus,
  listGrammarApiConcepts,
  listGrammarApiExamples,
  listGrammarApiExercises,
  listGrammarApiFootnotes,
  listGrammarApiLessons,
  listGrammarApiSources,
  resolveGrammarLessonFilter,
} from "./grammarApi";

describe("grammar API helpers", () => {
  it("returns the canonical manifest and published lesson index", () => {
    const manifest = getGrammarApiManifest();
    const publishedLessons = listGrammarApiLessons("published");

    expect(manifest.lessons.map((lesson) => lesson.slug)).toEqual(["lesson-1"]);
    expect(publishedLessons).toMatchObject({
      schemaVersion: manifest.schemaVersion,
      datasetVersion: manifest.datasetVersion,
      data: [
        {
          slug: "lesson-1",
          status: "published",
        },
      ],
    });
  });

  it("resolves lesson filters from either slug or canonical lesson id", () => {
    expect(resolveGrammarLessonFilter("lesson-1")).toBe("grammar.lesson.01");
    expect(resolveGrammarLessonFilter("grammar.lesson.01")).toBe(
      "grammar.lesson.01",
    );
    expect(resolveGrammarLessonFilter("lesson-2")).toBeNull();
    expect(resolveGrammarLessonFilter("missing-lesson")).toBeNull();
  });

  it("validates supported lesson statuses for route parsing", () => {
    expect(isGrammarLessonStatus("published")).toBe(true);
    expect(isGrammarLessonStatus("draft")).toBe(false);
    expect(isGrammarLessonStatus("archived")).toBe(false);
    expect(isGrammarLessonStatus("preview")).toBe(false);
    expect(isGrammarLessonStatus(null)).toBe(false);
  });

  it("builds a versioned lesson bundle for a lesson slug", () => {
    const lessonBundle = getGrammarApiLessonBySlug("lesson-1");

    expect(lessonBundle).not.toBeNull();
    expect(lessonBundle?.data.lesson.slug).toBe("lesson-1");
    expect(lessonBundle?.data.concepts).toHaveLength(9);
    expect(lessonBundle?.data.examples).toHaveLength(12);
    expect(lessonBundle?.data.footnotes).toHaveLength(5);
    expect(lessonBundle?.data.sources).toHaveLength(2);
    expect(getGrammarApiLessonBySlug("lesson-2")).toBeNull();
  });

  it("filters lesson-scoped collections by resolved lesson id", () => {
    const lessonId = resolveGrammarLessonFilter("lesson-1") ?? undefined;

    expect(lessonId).toBe("grammar.lesson.01");
    expect(listGrammarApiConcepts(lessonId).data).toHaveLength(9);
    expect(listGrammarApiExamples(lessonId).data).toHaveLength(12);
    expect(
      listGrammarApiExercises(lessonId).data.map((exercise) => exercise.id),
    ).toEqual(["grammar.exercise.lesson01.001"]);
    expect(listGrammarApiFootnotes(lessonId).data).toHaveLength(5);
    expect(
      listGrammarApiSources(lessonId).data.map((source) => source.id),
    ).toEqual([
      "grammar.source.basisgrammatica-bohairisch-koptisch",
      "grammar.source.bohairic-coptic-alphabet-worksheet",
    ]);
  });

  it("returns detail records for canonical concept and source ids", () => {
    expect(
      getGrammarApiConceptById("grammar.concept.significant-letters"),
    )?.toMatchObject({
      data: {
        id: "grammar.concept.significant-letters",
        title: {
          en: "Significant Letters",
        },
      },
    });

    expect(
      getGrammarApiSourceById(
        "grammar.source.basisgrammatica-bohairisch-koptisch",
      ),
    )?.toMatchObject({
      data: {
        id: "grammar.source.basisgrammatica-bohairisch-koptisch",
        title: "Inleiding tot het Bohairisch Koptisch: Basisgrammatica",
      },
    });

    expect(
      getGrammarApiSourceById(
        "grammar.source.bohairic-coptic-alphabet-worksheet",
      ),
    )?.toMatchObject({
      data: {
        id: "grammar.source.bohairic-coptic-alphabet-worksheet",
        publicationId: "bohairic-coptic-alphabet-worksheet",
        title: "The Bohairic Coptic Alphabet",
      },
    });

    expect(getGrammarApiConceptById("grammar.concept.missing")).toBeNull();
    expect(getGrammarApiSourceById("grammar.source.missing")).toBeNull();
  });

  it("describes the public API surface for outside developers", () => {
    const manifest = getGrammarApiManifest();
    const apiIndex = getGrammarApiIndex();

    expect(apiIndex).toMatchObject({
      name: "Coptic Compass Grammar API",
      apiBasePath: "/api/v1/grammar",
      staticDataBasePath: "/data/grammar/v1",
      schemaVersion: manifest.schemaVersion,
      datasetVersion: manifest.datasetVersion,
      lessonCounts: {
        published: 1,
        draft: 0,
        archived: 0,
        total: 1,
      },
    });
    expect(apiIndex.endpoints.map((endpoint) => endpoint.path)).toEqual([
      "/api/v1/grammar/manifest",
      "/api/v1/grammar/lessons",
      "/api/v1/grammar/lessons/[slug]",
      "/api/v1/grammar/examples",
      "/api/v1/grammar/exercises",
      "/api/v1/grammar/concepts",
      "/api/v1/grammar/concepts/[id]",
      "/api/v1/grammar/footnotes",
      "/api/v1/grammar/sources",
      "/api/v1/grammar/sources/[id]",
    ]);
    expect(apiIndex.examples.map((example) => example.path)).toEqual(
      expect.arrayContaining([
        "/api/v1/grammar/lessons/lesson-1",
        "/api/v1/grammar/concepts/grammar.concept.significant-letters",
        "/api/v1/grammar/footnotes?lesson=grammar.lesson.01",
        "/api/v1/grammar/sources/grammar.source.basisgrammatica-bohairisch-koptisch",
        "/data/grammar/v1/manifest.json",
      ]),
    );
  });
});
