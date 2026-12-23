import { describe, expect, it } from "vitest";

import { createGrammarExportSnapshot } from "./build";
import {
  getGrammarDatasetSnapshot,
  getGrammarLessonDocumentBySlug,
  getGrammarManifest,
} from "./registry";

function collectAstRefs(
  node: unknown,
  refs: {
    conceptRefs: string[];
    exampleRefs: string[];
    exerciseRefs: string[];
    footnoteRefs: string[];
  },
) {
  if (Array.isArray(node)) {
    node.forEach((child) => collectAstRefs(child, refs));
    return;
  }
  if (!node || typeof node !== "object") {
    return;
  }

  const record = node as { ref?: string; refs?: string[]; type?: string };
  if (record.type === "conceptRef" && record.ref) {
    refs.conceptRefs.push(record.ref);
  } else if (record.type === "footnoteRef" && record.ref) {
    refs.footnoteRefs.push(record.ref);
  } else if (record.type === "exampleGroup" && record.refs) {
    refs.exampleRefs.push(...record.refs);
  } else if (record.type === "exerciseGroup" && record.refs) {
    refs.exerciseRefs.push(...record.refs);
  }

  Object.values(node).forEach((value) => collectAstRefs(value, refs));
}

describe("grammar content registry", () => {
  it("indexes lessons by slug", () => {
    const lesson = getGrammarLessonDocumentBySlug("lesson-1");

    expect(lesson?.id).toBe("grammar.lesson.01");
    expect(lesson?.sections).toHaveLength(9);
  });

  it("keeps manifest lessons aligned with canonical lesson documents", () => {
    const manifest = getGrammarManifest();
    const snapshot = getGrammarDatasetSnapshot();

    expect(manifest.lessons).toHaveLength(snapshot.lessons.length);
    expect(manifest.lessons.map((lesson) => lesson.slug)).toEqual(
      snapshot.lessons.map((lesson) => lesson.slug),
    );
  });

  it("ensures section ids are unique within a lesson", () => {
    const snapshot = getGrammarDatasetSnapshot();

    snapshot.lessons.forEach((lesson) => {
      const sectionIds = lesson.sections.map((section) => section.id);
      expect(new Set(sectionIds).size).toBe(sectionIds.length);
      expect(lesson.sectionOrder).toEqual(sectionIds);
    });
  });

  it("maintains referential integrity across lessons, sections, examples, exercises, concepts, footnotes, and sources", () => {
    const snapshot = getGrammarDatasetSnapshot();
    const lessonIds = new Set(snapshot.lessons.map((lesson) => lesson.id));
    const sectionIds = new Set(
      snapshot.lessons.flatMap((lesson) =>
        lesson.sections.map((section) => section.id),
      ),
    );
    const conceptIds = new Set(snapshot.concepts.map((concept) => concept.id));
    const exampleIds = new Set(snapshot.examples.map((example) => example.id));
    const exerciseIds = new Set(
      snapshot.exercises.map((exercise) => exercise.id),
    );
    const footnoteIds = new Set(
      snapshot.footnotes.map((footnote) => footnote.id),
    );
    const sourceIds = new Set(snapshot.sources.map((source) => source.id));

    const refs = {
      conceptRefs: [
        ...snapshot.lessons.flatMap((lesson) => [
          ...lesson.conceptRefs,
          ...lesson.sections.flatMap((section) => section.conceptRefs),
        ]),
        ...snapshot.concepts.flatMap((concept) => concept.relatedConceptRefs),
        ...snapshot.examples.flatMap((example) => example.conceptRefs),
        ...snapshot.flashcardSeeds.flatMap((seed) => seed.conceptRefs),
      ],
      exampleRefs: [
        ...snapshot.lessons.flatMap((lesson) =>
          lesson.sections.flatMap((section) => section.exampleRefs),
        ),
        ...snapshot.flashcardSeeds.flatMap((seed) =>
          seed.exampleRef ? [seed.exampleRef] : [],
        ),
      ],
      exerciseRefs: [
        ...snapshot.lessons.flatMap((lesson) => [
          ...lesson.exerciseRefs,
          ...lesson.sections.flatMap((section) => section.exerciseRefs),
        ]),
        ...snapshot.flashcardSeeds.flatMap((seed) =>
          seed.exerciseRef ? [seed.exerciseRef] : [],
        ),
      ],
      footnoteRefs: [] as string[],
      lessonRefs: [
        ...snapshot.concepts.flatMap((concept) => concept.lessonRefs),
        ...snapshot.examples.map((example) => example.lessonId),
        ...snapshot.exercises.map((exercise) => exercise.lessonId),
        ...snapshot.footnotes.map((footnote) => footnote.lessonId),
        ...snapshot.flashcardSeeds.map((seed) => seed.lessonId),
      ],
      sectionRefs: [
        ...snapshot.examples.map((example) => example.sectionId),
        ...snapshot.exercises.flatMap((exercise) =>
          exercise.sectionId ? [exercise.sectionId] : [],
        ),
        ...snapshot.flashcardSeeds.flatMap((seed) =>
          seed.sectionId ? [seed.sectionId] : [],
        ),
      ],
      sourceRefs: [
        ...snapshot.lessons.flatMap((lesson) => lesson.sourceRefs),
        ...snapshot.concepts.flatMap((concept) => concept.sourceRefs),
        ...snapshot.footnotes.flatMap((footnote) => footnote.sourceRefs),
        ...snapshot.flashcardSeeds.flatMap((seed) => seed.sourceRefs),
      ],
    };
    collectAstRefs(snapshot, refs);

    expect(refs.lessonRefs.filter((id) => !lessonIds.has(id))).toEqual([]);
    expect(refs.sectionRefs.filter((id) => !sectionIds.has(id))).toEqual([]);
    expect(refs.conceptRefs.filter((id) => !conceptIds.has(id))).toEqual([]);
    expect(refs.exampleRefs.filter((id) => !exampleIds.has(id))).toEqual([]);
    expect(refs.exerciseRefs.filter((id) => !exerciseIds.has(id))).toEqual([]);
    expect(refs.footnoteRefs.filter((id) => !footnoteIds.has(id))).toEqual([]);
    expect(refs.sourceRefs.filter((id) => !sourceIds.has(id))).toEqual([]);
  });

  it("assembles published lesson bundles with concepts, examples, exercises, flashcards, footnotes, and sources", () => {
    const exportSnapshot = createGrammarExportSnapshot();
    const lessonBundle = exportSnapshot.lessons["lesson-1"];

    expect(Object.keys(exportSnapshot.lessons)).toEqual(["lesson-1"]);
    expect(lessonBundle.concepts.map((concept) => concept.id)).toEqual(
      lessonBundle.lesson.conceptRefs,
    );
    expect(lessonBundle.sources.map((source) => source.id)).toEqual(
      lessonBundle.lesson.sourceRefs,
    );
    expect(lessonBundle.exercises.map((exercise) => exercise.id)).toEqual(
      expect.arrayContaining(lessonBundle.lesson.exerciseRefs),
    );
    expect(lessonBundle.examples.map((example) => example.id)).toEqual(
      expect.arrayContaining(
        lessonBundle.lesson.sections.flatMap((section) => section.exampleRefs),
      ),
    );
    expect(lessonBundle.footnotes.length).toBeGreaterThan(0);
    expect(lessonBundle.flashcardSeeds.length).toBeGreaterThan(0);
    expect(lessonBundle.lesson.rights).toMatchObject({
      author: "Kyrillos Wannes",
      copyrightHolder: "Kyrillos Wannes",
      license: "all-rights-reserved",
    });
  });
});
