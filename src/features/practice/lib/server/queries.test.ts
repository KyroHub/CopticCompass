import { describe, expect, it, vi } from "vitest";

import { createInitialFlashcardSchedulerState } from "@/features/practice/lib/fsrsScheduler";
import { recordUserPracticeReview } from "@/features/practice/lib/server/queries";
import type {
  PracticeItemRow,
  PracticeReviewRow,
} from "@/features/practice/types";
import type { AppSupabaseClient } from "@/lib/supabase/queryTypes";

const ITEM_ID = "00000000-0000-4000-8000-000000000001";
const REVIEW_ID = "00000000-0000-4000-8000-000000000002";

function createStoredPracticeItem(
  now = new Date("2026-05-26T10:00:00.000Z"),
): PracticeItemRow {
  const initial = createInitialFlashcardSchedulerState(now);
  return {
    created_at: now.toISOString(),
    display_dialect: "B",
    due_at: initial.dueAt,
    id: ITEM_ID,
    locale: "en",
    scheduler_card: initial.card,
    source_id: "10",
    source_type: "dictionary",
    suspended_at: null,
    template: "coptic_to_meaning",
    updated_at: now.toISOString(),
    user_id: "user-123",
    variant_key: "B",
  };
}

function createStoredReviewRow(
  reviewedAt = "2026-05-26T10:05:00.000Z",
): PracticeReviewRow {
  return {
    id: REVIEW_ID,
    locale: "en",
    practice_item_id: ITEM_ID,
    rating: "good",
    reviewed_at: reviewedAt,
    scheduler_card: {},
    scheduler_log: {},
    source_id: "10",
    source_type: "dictionary",
    template: "coptic_to_meaning",
    user_id: "user-123",
    variant_key: "B",
  };
}

describe("recordUserPracticeReview", () => {
  it("short-circuits idempotently when expectedLastReviewedAt detects an already-committed retry", async () => {
    const item = createStoredPracticeItem();
    const committedReview = createStoredReviewRow("2026-05-26T10:05:00.000Z");
    const updateSpy = vi.fn();
    const insertSpy = vi.fn();

    const supabaseMock = {
      from: (table: string) => {
        if (table === "practice_reviews") {
          return {
            insert: insertSpy,
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({
                        data: committedReview,
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }

        return {
          update: updateSpy,
        };
      },
    } as unknown as AppSupabaseClient;

    const result = await recordUserPracticeReview(
      supabaseMock,
      "user-123",
      item,
      "good",
      {
        expectedLastReviewedAt: null,
        now: new Date("2026-05-26T10:06:00.000Z"),
      },
    );

    expect(result.error).toBeNull();
    expect(result.data?.review.id).toBe(REVIEW_ID);
    expect(result.data?.reviewedAt).toBe("2026-05-26T10:05:00.000Z");
    expect(updateSpy).not.toHaveBeenCalled();
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("prevents concurrent double-stepping when optimistic updated_at guard matches 0 rows", async () => {
    const item = createStoredPracticeItem();
    const updatedItem = {
      ...item,
      due_at: "2026-05-27T10:05:00.000Z",
      updated_at: "2026-05-26T10:05:00.000Z",
    };
    const committedReview = createStoredReviewRow("2026-05-26T10:05:00.000Z");
    const insertSpy = vi.fn();

    const supabaseMock = {
      from: (table: string) => {
        if (table === "practice_items") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: updatedItem,
                    error: null,
                  }),
                }),
              }),
            }),
            update: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    select: () => ({
                      // Simulates concurrent update having already modified updated_at
                      maybeSingle: async () => ({ data: null, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }

        return {
          insert: insertSpy,
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: committedReview,
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      },
    } as unknown as AppSupabaseClient;

    const result = await recordUserPracticeReview(
      supabaseMock,
      "user-123",
      item,
      "good",
      new Date("2026-05-26T10:05:01.000Z"),
    );

    expect(result.error).toBeNull();
    expect(result.data?.dueAt).toBe("2026-05-27T10:05:00.000Z");
    expect(result.data?.review.id).toBe(REVIEW_ID);
    expect(insertSpy).not.toHaveBeenCalled();
  });
});
