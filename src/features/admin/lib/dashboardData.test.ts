import { describe, expect, it } from "vitest";

import {
  buildAdminNotificationMetrics,
  buildAdminOperationalAlerts,
  countActionableContentReleases,
  countOpenContactMessages,
  countOpenEntryReports,
  countPendingSubmissions,
  type AdminNotificationOperations,
} from "./dashboardData";

function createNotificationOperations(
  overrides: Partial<AdminNotificationOperations> = {},
): AdminNotificationOperations {
  return {
    activeSuppressionCount: 0,
    audienceSyncErrorCount: 0,
    bouncedNotificationCount: 0,
    complainedNotificationCount: 0,
    deadLetterEmailJobCount: 0,
    expiredProcessingEmailJobCount: 0,
    failedEmailJobCount: 0,
    failedWebhookEventCount: 0,
    latestAcceptedEmailJobAt: null,
    latestExerciseSubmissionNotificationAt: null,
    latestExerciseSubmissionNotificationStatus: null,
    latestSignupNotificationAt: null,
    latestSignupNotificationStatus: null,
    nextRetryEmailJobAt: null,
    oldestEligibleEmailJobAt: null,
    oldestReceivedWebhookAt: null,
    operationalAlerts: [],
    processingEmailJobCount: 0,
    queuedEmailJobCount: 0,
    receivedWebhookEventCount: 0,
    recentSignupMissingNotificationCount: 0,
    retryScheduledEmailJobCount: 0,
    staleContentReleaseCount: 0,
    totalAudienceContactCount: 0,
    ...overrides,
  };
}

describe("admin dashboard data helpers", () => {
  it("builds notification metrics from status counts", () => {
    expect(
      buildAdminNotificationMetrics([
        { status: "failed" },
        { status: "bounced" },
        { status: "complained" },
        { status: "delayed" },
        { status: "delivered" },
        { status: "processing" },
        { status: "sent" },
        { status: "suppressed" },
        { status: "queued" },
      ]),
    ).toEqual({
      acceptedNotificationCount: 1,
      bouncedNotificationCount: 1,
      complainedNotificationCount: 1,
      delayedNotificationCount: 1,
      deliveredNotificationCount: 1,
      failedNotificationCount: 4,
      queuedNotificationCount: 2,
      recentNotificationCount: 9,
      sentNotificationCount: 2,
      suppressedNotificationCount: 1,
    });
  });

  it("builds operational alerts from bounded system metrics", () => {
    const alerts = buildAdminOperationalAlerts({
      metrics: {
        bouncedNotificationCount: 1,
        recentNotificationCount: 20,
      },
      now: new Date("2026-06-24T10:10:00.000Z"),
      operations: createNotificationOperations({
        audienceSyncErrorCount: 2,
        complainedNotificationCount: 1,
        deadLetterEmailJobCount: 1,
        expiredProcessingEmailJobCount: 1,
        failedWebhookEventCount: 1,
        oldestEligibleEmailJobAt: "2026-06-24T10:00:00.000Z",
        recentSignupMissingNotificationCount: 1,
        staleContentReleaseCount: 1,
        totalAudienceContactCount: 10,
      }),
    });

    expect(alerts.map((alert) => alert.id)).toEqual([
      "stale-email-queue",
      "expired-processing-email-jobs",
      "dead-letter-email-jobs",
      "failed-provider-webhooks",
      "missing-signup-alerts",
      "complaint-events",
      "stale-content-releases",
      "audience-sync-error-rate",
      "recent-bounce-rate",
    ]);
  });

  it("counts pending submissions", () => {
    expect(
      countPendingSubmissions([
        { status: "pending" },
        { status: "reviewed" },
        { status: "pending" },
      ]),
    ).toBe(2);
  });

  it("counts open contact messages", () => {
    expect(
      countOpenContactMessages([
        { status: "new" },
        { status: "in_progress" },
        { status: "answered" },
        { status: "archived" },
      ]),
    ).toBe(2);
  });

  it("counts open entry reports", () => {
    expect(
      countOpenEntryReports([
        { status: "open" },
        { status: "reviewed" },
        { status: "resolved" },
        { status: "open" },
      ]),
    ).toBe(2);
  });

  it("counts actionable content releases", () => {
    expect(
      countActionableContentReleases([
        { status: "draft" },
        { status: "approved" },
        { status: "queued" },
        { status: "sending" },
        { status: "sent" },
      ]),
    ).toBe(3);
  });
});
