export function createVectorLiteral(embedding: readonly number[]) {
  return `[${embedding.join(",")}]`;
}

function renormalizeL2(values: readonly number[]): number[] {
  let sumOfSquares = 0;
  for (const value of values) {
    sumOfSquares += value * value;
  }

  const magnitude = Math.sqrt(sumOfSquares);
  if (!Number.isFinite(magnitude) || magnitude <= 0) {
    return [...values];
  }

  return values.map((value) => value / magnitude);
}

/**
 * Fits provider embeddings to the pgvector width expected by the active schema,
 * L2-renormalizing Matryoshka-truncated vectors so cosine similarity stays unit-scaled.
 */
export function normalizeEmbeddingDimensions(
  embedding: readonly number[],
  targetDimensions: number,
) {
  if (embedding.length === targetDimensions) {
    return [...embedding];
  }

  if (embedding.length > targetDimensions) {
    return renormalizeL2(embedding.slice(0, targetDimensions));
  }

  return [
    ...embedding,
    ...new Array(targetDimensions - embedding.length).fill(0),
  ];
}
