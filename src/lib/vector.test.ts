import { describe, expect, it } from "vitest";

import { createVectorLiteral, normalizeEmbeddingDimensions } from "./vector";

describe("normalizeEmbeddingDimensions", () => {
  it("L2-renormalizes truncated Matryoshka embeddings to unit length", () => {
    const truncated = normalizeEmbeddingDimensions([0.3, 0.4, 0.866], 2);
    const norm = Math.hypot(...truncated);

    expect(truncated).toHaveLength(2);
    expect(norm).toBeCloseTo(1, 6);
    expect(truncated[0]).toBeCloseTo(0.6, 6);
    expect(truncated[1]).toBeCloseTo(0.8, 6);
  });

  it("pads shorter embeddings and serializes vector literals cleanly", () => {
    const padded = normalizeEmbeddingDimensions([1, 2], 4);
    expect(padded).toEqual([1, 2, 0, 0]);
    expect(createVectorLiteral(padded)).toBe("[1,2,0,0]");
  });
});
