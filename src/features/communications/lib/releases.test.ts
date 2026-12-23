import { describe, expect, it } from "vitest";

import { listContentReleaseCandidates } from "./releaseCandidates";
import {
  compareContentReleasePriority,
  deriveContentReleaseType,
  getAllowedContentReleaseTransitions,
  getContentReleaseDeliverySummary,
  STALE_CONTENT_RELEASE_SENDING_LEASE_MS,
  type AdminContentRelease,
} from "./releases";

describe("content release helpers", () => {
  it("lists published lesson and publication candidates", () => {
    const candidates = listContentReleaseCandidates();

    expect(candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "lesson:lesson-1",
          itemId: "lesson-1",
          itemType: "lesson",
          title: "Lesson 01",
          url: "/grammar/lesson-1",
        }),
        expect.objectContaining({
          id: "publication:holy-bible-coptic",
          itemId: "holy-bible-coptic",
          itemType: "publication",
        }),
      ]),
    );
  });

  it("derives mixed release types when both content kinds are present", () => {
    expect(deriveContentReleaseType(["lesson", "publication"])).toBe("mixed");
  });

  it("orders releases by operational urgency and most recent update", () => {
    const createRelease = (
      id: string,
      status: AdminContentRelease["status"],
      updated_at: string,
    ) =>
      ({
        id,
        items: [],
        status,
        targets: [],
        updated_at,
      }) as unknown as AdminContentRelease;

    const sorted = [
      createRelease("cancelled", "cancelled", "2026-03-28T15:00:00.000Z"),
      createRelease("sent", "sent", "2026-03-28T14:00:00.000Z"),
      createRelease("draft-older", "draft", "2026-03-28T09:00:00.000Z"),
      createRelease("approved", "approved", "2026-03-28T12:00:00.000Z"),
      createRelease("draft-newer", "draft", "2026-03-28T13:00:00.000Z"),
      createRelease(
        "partially_failed",
        "partially_failed",
        "2026-03-28T10:00:00.000Z",
      ),
      createRelease("sending", "sending", "2026-03-28T11:00:00.000Z"),
      createRelease("queued", "queued", "2026-03-28T08:00:00.000Z"),
    ].sort(compareContentReleasePriority);

    expect(sorted.map((release) => release.id)).toEqual([
      "queued",
      "sending",
      "partially_failed",
      "approved",
      "draft-newer",
      "draft-older",
      "sent",
      "cancelled",
    ]);
  });

  it("reads delivery counts and filters saved broadcast summaries without Topic IDs", () => {
    expect(
      getContentReleaseDeliverySummary({
        delivery_summary: {
          broadcasts: {
            en: {
              id: "broadcast_en",
              recipient_count: 12,
              segment_id: "segment_lessons_en",
              status: "sent",
              subject: "New lesson",
              topic_id: "topic_lessons",
            },
            nl: {
              id: "broadcast_nl",
              recipient_count: 9,
              segment_id: "segment_lessons_nl",
              status: "sent",
              subject: "Nieuwe les",
            },
          },
          eligible_recipient_count: 12,
          failed_count: 1,
          processed_recipient_count: 12,
          remaining_recipient_count: 0,
          sent_count: 10,
          skipped_count: 1,
        },
      }),
    ).toEqual({
      broadcasts: [
        {
          id: "broadcast_en",
          language: "en",
          recipientCount: 12,
          segmentId: "segment_lessons_en",
          subject: "New lesson",
          topicId: "topic_lessons",
        },
      ],
      eligibleRecipientCount: 12,
      failedCount: 1,
      processedRecipientCount: 12,
      remainingRecipientCount: 0,
      sentCount: 10,
      skippedCount: 1,
    });
  });

  it("maps every content release status to explicit review, delete, and delivery recovery transitions", () => {
    const nowMs = Date.parse("2026-12-10T12:00:00.000Z");

    expect(
      getAllowedContentReleaseTransitions({ status: "draft" }, nowMs),
    ).toEqual({
      canDelete: true,
      canEditReviewStatus: true,
      deliveryAction: "approve_first",
      isStaleSendingLease: false,
    });

    expect(
      getAllowedContentReleaseTransitions({ status: "approved" }, nowMs),
    ).toEqual({
      canDelete: false,
      canEditReviewStatus: true,
      deliveryAction: "queue",
      isStaleSendingLease: false,
    });

    expect(
      getAllowedContentReleaseTransitions(
        { status: "partially_failed" },
        nowMs,
      ),
    ).toEqual({
      canDelete: false,
      canEditReviewStatus: false,
      deliveryAction: "retry_failed_targets",
      isStaleSendingLease: false,
    });

    expect(
      getAllowedContentReleaseTransitions(
        {
          delivery_started_at: new Date(nowMs - 60_000).toISOString(),
          status: "sending",
        },
        nowMs,
      ),
    ).toEqual({
      canDelete: false,
      canEditReviewStatus: false,
      deliveryAction: "in_flight",
      isStaleSendingLease: false,
    });

    expect(
      getAllowedContentReleaseTransitions(
        {
          delivery_started_at: new Date(
            nowMs - STALE_CONTENT_RELEASE_SENDING_LEASE_MS,
          ).toISOString(),
          status: "sending",
        },
        nowMs,
      ),
    ).toEqual({
      canDelete: false,
      canEditReviewStatus: false,
      deliveryAction: "recover_stale_sending",
      isStaleSendingLease: true,
    });
  });
});
