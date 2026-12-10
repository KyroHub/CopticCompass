import { describe, expect, it } from "vitest";

import {
  getGrammarLessonBundleBySlug,
  listPublishedGrammarLessons,
} from "./grammarDataset";

describe("grammar dataset adapter", () => {
  it("lists only published lessons for public lesson hubs", () => {
    const lessons = listPublishedGrammarLessons();

    expect(lessons.map((lesson) => lesson.slug)).toEqual(["lesson-1"]);
  });

  it("builds a lesson bundle by slug", () => {
    const bundle = getGrammarLessonBundleBySlug("lesson-1");

    expect(bundle).not.toBeNull();
    expect(bundle?.lesson.id).toBe("grammar.lesson.01");
    expect(bundle?.lesson.sections).toHaveLength(9);
    expect(bundle?.exercises.map((exercise) => exercise.id)).toEqual([
      "grammar.exercise.lesson01.001",
    ]);
  });
});
