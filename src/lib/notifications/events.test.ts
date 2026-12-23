import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  dispatchLoggedNotificationEmail,
  queueLoggedNotificationEmail,
  queueLoggedOwnerAlertEmail,
} from "./events";

const mocks = vi.hoisted(() => ({
  createServiceRoleClient: vi.fn(),
  enqueueNotificationEmailJobRpc: vi.fn(),
  getNotificationEmailEnv: vi.fn(),
  hasSupabaseServiceRoleEnv: vi.fn(),
  notificationDeliveriesInsert: vi.fn(),
  notificationEventsInsert: vi.fn(),
  notificationEventsUpdateEq: vi.fn(),
  sendNotificationEmail: vi.fn(),
  wakeNotificationEmailWorker: vi.fn(),
}));

vi.mock("@/lib/notifications/config", () => ({
  getNotificationEmailEnv: mocks.getNotificationEmailEnv,
}));
vi.mock("@/lib/notifications/email", () => ({
  sendNotificationEmail: mocks.sendNotificationEmail,
}));
vi.mock("@/lib/supabase/serviceRole", () => ({
  createServiceRoleClient: mocks.createServiceRoleClient,
  hasSupabaseServiceRoleEnv: mocks.hasSupabaseServiceRoleEnv,
}));
vi.mock("@/lib/notifications/worker", () => ({
  wakeNotificationEmailWorker: mocks.wakeNotificationEmailWorker,
}));

describe("logged notification events", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.notificationEventsInsert.mockResolvedValue({
      data: { id: "event_123" },
      error: null,
    });
    mocks.notificationDeliveriesInsert.mockResolvedValue({ error: null });
    mocks.notificationEventsUpdateEq.mockResolvedValue({ error: null });
    mocks.enqueueNotificationEmailJobRpc.mockResolvedValue({
      data: [
        {
          event_id: "event_123",
          event_status: "queued",
          job_already_existed: false,
          job_id: "job_123",
          job_status: "queued",
        },
      ],
      error: null,
    });
    mocks.createServiceRoleClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "notification_events") {
          return {
            insert: vi.fn(() => ({
              select: vi.fn(() => ({
                single: mocks.notificationEventsInsert,
              })),
            })),
            update: vi.fn(() => ({
              eq: mocks.notificationEventsUpdateEq,
            })),
          };
        }

        if (table === "notification_deliveries") {
          return { insert: mocks.notificationDeliveriesInsert };
        }

        throw new Error(`Unexpected notification table: ${table}`);
      }),
      rpc: vi.fn((functionName: string, args: Record<string, unknown>) => {
        if (functionName === "enqueue_notification_email_job") {
          return mocks.enqueueNotificationEmailJobRpc(args);
        }

        throw new Error(`Unexpected notification RPC: ${functionName}`);
      }),
    });
    mocks.hasSupabaseServiceRoleEnv.mockReturnValue(true);
    mocks.sendNotificationEmail.mockResolvedValue({
      id: "email_123",
      success: true,
    });
    mocks.wakeNotificationEmailWorker.mockResolvedValue({
      data: { jobId: "job_123", queued: true, success: true },
      status: 202,
      success: true,
    });
    mocks.getNotificationEmailEnv.mockReturnValue({
      notificationFromEmail: "notifications@example.com",
      ownerAlertEmail: "owner@example.com",
      resendApiKey: "re_123",
    });
  });

  it("sends email even when the service-role client is unavailable", async () => {
    mocks.hasSupabaseServiceRoleEnv.mockReturnValue(false);

    await expect(
      dispatchLoggedNotificationEmail({
        aggregateId: "submission_123",
        aggregateType: "submission",
        eventType: "exercise_submission_received",
        subject: "New submission",
        text: "A new submission arrived.",
        to: "owner@example.com",
      }),
    ).resolves.toEqual({ id: "email_123", success: true });

    expect(mocks.createServiceRoleClient).not.toHaveBeenCalled();
    expect(mocks.notificationEventsInsert).not.toHaveBeenCalled();
    expect(mocks.notificationDeliveriesInsert).not.toHaveBeenCalled();
    expect(mocks.sendNotificationEmail).toHaveBeenCalledOnce();
  });

  it("stores the event and successful delivery when the email sends", async () => {
    await expect(
      dispatchLoggedNotificationEmail({
        aggregateId: "contact_123",
        aggregateType: "contact_message",
        eventType: "contact_message_received",
        payload: { inquiry_type: "publication_inquiry" },
        subject: "New contact",
        text: "A new contact message arrived.",
        to: "owner@example.com",
      }),
    ).resolves.toEqual({ id: "email_123", success: true });

    expect(mocks.notificationEventsInsert).toHaveBeenCalledOnce();
    expect(mocks.sendNotificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining("Coptic Compass"),
        subject: "New contact",
        to: "owner@example.com",
      }),
    );
    expect(mocks.sendNotificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining("A new contact message arrived."),
      }),
    );
    expect(mocks.notificationDeliveriesInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        event_id: "event_123",
        provider_message_id: "email_123",
        recipient: "ow***@example.com",
        status: "sent",
      }),
    );
    expect(mocks.notificationEventsUpdateEq).toHaveBeenCalledWith(
      "id",
      "event_123",
    );
  });

  it("stores a failed delivery when the email send fails", async () => {
    mocks.sendNotificationEmail.mockResolvedValue({
      error: "Provider unavailable",
      success: false,
    });

    await expect(
      dispatchLoggedNotificationEmail({
        aggregateId: "submission_123",
        aggregateType: "submission",
        eventType: "submission_reviewed",
        subject: "Feedback ready",
        text: "Your feedback is ready.",
        to: "student@example.com",
      }),
    ).resolves.toEqual({ error: "Provider unavailable", success: false });

    expect(mocks.sendNotificationEmail).toHaveBeenCalledOnce();
    expect(mocks.notificationDeliveriesInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        error: "Provider unavailable",
        recipient: "st***@example.com",
        status: "failed",
      }),
    );
  });

  it("atomically enqueues the notification job and starts the worker", async () => {
    await expect(
      queueLoggedNotificationEmail({
        aggregateId: "contact_123",
        aggregateType: "contact_message",
        eventType: "contact_message_received",
        subject: "New contact",
        text: "A new contact message arrived.",
        to: "owner@example.com",
      }),
    ).resolves.toEqual({
      eventId: "event_123",
      jobId: "job_123",
      success: true,
    });

    expect(mocks.notificationEventsInsert).not.toHaveBeenCalled();
    expect(mocks.enqueueNotificationEmailJobRpc).toHaveBeenCalledOnce();
    expect(mocks.enqueueNotificationEmailJobRpc).toHaveBeenCalledWith(
      expect.objectContaining({
        p_event_type: "contact_message_received",
        p_payload: expect.objectContaining({
          notification_classification: { required_transactional: true },
        }),
        p_to_recipients: ["owner@example.com"],
      }),
    );
    expect(mocks.wakeNotificationEmailWorker).toHaveBeenCalledWith({
      jobId: "job_123",
    });
  });

  it("queues owner alerts with the configured owner recipient and fails closed when missing", async () => {
    await expect(
      queueLoggedOwnerAlertEmail({
        aggregateId: "submission_123",
        aggregateType: "submission",
        eventType: "exercise_submission_received",
        subject: "New submission",
        text: "A new submission arrived.",
      }),
    ).resolves.toEqual({
      eventId: "event_123",
      jobId: "job_123",
      success: true,
    });

    expect(mocks.enqueueNotificationEmailJobRpc).toHaveBeenCalledOnce();
    expect(mocks.enqueueNotificationEmailJobRpc).toHaveBeenCalledWith(
      expect.objectContaining({
        p_to_recipients: ["owner@example.com"],
      }),
    );

    mocks.getNotificationEmailEnv.mockReturnValue({
      notificationFromEmail: "notifications@example.com",
      ownerAlertEmail: null,
      resendApiKey: "re_123",
    });

    await expect(
      queueLoggedOwnerAlertEmail({
        aggregateId: "submission_456",
        aggregateType: "submission",
        eventType: "exercise_submission_received",
        subject: "New submission",
        text: "A new submission arrived.",
      }),
    ).resolves.toEqual({
      error: "Owner alert email service is not configured.",
      success: false,
    });
    expect(mocks.enqueueNotificationEmailJobRpc).toHaveBeenCalledOnce();
  });
});
