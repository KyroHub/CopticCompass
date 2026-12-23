import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildAudienceOptInConfirmationUrl,
  confirmAudienceOptInRequest,
  createAudienceOptInRequest,
  getAudienceOptInRequestPreview,
} from "./optInRequests";

const mocks = vi.hoisted(() => ({
  createServiceRoleClient: vi.fn(),
  syncAudienceContactByIdToProvider: vi.fn(),
}));

vi.mock("./audience", () => ({
  COMMUNICATIONS_POLICY_VERSION: "privacy-2026-06-22",
  syncAudienceContactByIdToProvider: mocks.syncAudienceContactByIdToProvider,
}));

vi.mock("@/lib/supabase/serviceRole", () => ({
  createServiceRoleClient: mocks.createServiceRoleClient,
}));

const pendingRequest = {
  books_requested: true,
  confirmed_at: null,
  created_at: "2026-03-29T00:00:00.000Z",
  email: "reader@example.com",
  expires_at: "2099-04-05T00:00:00.000Z",
  full_name: "Reader Name",
  general_updates_requested: false,
  id: "request_2",
  lessons_requested: true,
  locale: "nl",
  source: "contact_form",
  token_hash: "hashed",
  updated_at: "2026-03-29T00:00:00.000Z",
};

function configureOptInHarness(options?: {
  confirmedRequest?: Record<string, unknown> | null;
  existingRequestByEmail?: Record<string, unknown> | null;
  insertData?: Record<string, unknown>;
  rpcResult?: Record<string, unknown>;
  tokenLookupRequest?: Record<string, unknown> | null;
  updateData?: Record<string, unknown>;
}) {
  mocks.syncAudienceContactByIdToProvider.mockResolvedValue({
    id: "audience_123",
  });

  const lookupByColumn: Record<string, Record<string, unknown> | null> = {
    email: options?.existingRequestByEmail ?? null,
    id: options?.confirmedRequest ?? null,
    token_hash: options?.tokenLookupRequest ?? null,
  };

  const selectEqMock = vi.fn((column: string) => ({
    maybeSingle: vi.fn().mockResolvedValue({
      data: lookupByColumn[column] ?? null,
      error: null,
    }),
  }));
  const updateEqMock = vi.fn(() => ({
    select: vi.fn(() => ({
      single: vi.fn().mockResolvedValue({
        data: options?.updateData ?? null,
        error: null,
      }),
    })),
  }));
  const updateMock = vi.fn(() => ({ eq: updateEqMock }));
  const insertMock = vi.fn(() => ({
    select: vi.fn(() => ({
      single: vi.fn().mockResolvedValue({
        data: options?.insertData ?? null,
        error: null,
      }),
    })),
  }));
  const rpcMock = vi.fn().mockResolvedValue({
    data: [
      options?.rpcResult ?? {
        audience_contact_id: null,
        request_id: null,
        status: "invalid",
      },
    ],
    error: null,
  });
  const fromMock = vi.fn(() => ({
    insert: insertMock,
    select: vi.fn(() => ({ eq: selectEqMock })),
    update: updateMock,
  }));

  mocks.createServiceRoleClient.mockReturnValue({
    from: fromMock,
    rpc: rpcMock,
  });

  return {
    fromMock,
    insertMock,
    rpcMock,
    selectEqMock,
    updateEqMock,
    updateMock,
  };
}

describe("opt-in request helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds a localized confirmation URL", () => {
    expect(buildAudienceOptInConfirmationUrl("nl", "abc123")).toBe(
      "https://www.copticcompass.com/nl/communications/confirm?token=abc123",
    );
  });

  it("creates a pending request with lowercased email and SHA-256 hashed token", async () => {
    const { fromMock, insertMock } = configureOptInHarness({
      insertData: pendingRequest,
    });

    const result = await createAudienceOptInRequest({
      booksRequested: true,
      email: " READER@Example.com ",
      fullName: "  Reader Name ",
      generalUpdatesRequested: false,
      lessonsRequested: true,
      locale: "nl",
      source: "contact_form",
    });

    expect(result.request).toEqual(pendingRequest);
    expect(result.token.length).toBeGreaterThan(10);
    expect(fromMock).toHaveBeenCalledWith("audience_opt_in_requests");
    const insertedPayload = (
      insertMock.mock.calls as unknown as Array<[Record<string, unknown>]>
    )[0]?.[0];
    expect(insertedPayload).toMatchObject({
      books_requested: true,
      confirmed_at: null,
      email: "reader@example.com",
      full_name: "Reader Name",
      general_updates_requested: false,
      lessons_requested: true,
      locale: "nl",
      source: "contact_form",
    });
    expect(insertedPayload?.token_hash).not.toBe(result.token);
    expect(insertedPayload?.token_hash).toBe(
      createHash("sha256").update(result.token).digest("hex"),
    );
  });

  it("refreshes an existing pending request for the same normalized email", async () => {
    const updatedRequest = { ...pendingRequest, token_hash: "new_hash" };
    const { selectEqMock, updateEqMock, updateMock } = configureOptInHarness({
      existingRequestByEmail: pendingRequest,
      updateData: updatedRequest,
    });

    const result = await createAudienceOptInRequest({
      booksRequested: true,
      email: " READER@Example.com ",
      fullName: "Reader Name",
      generalUpdatesRequested: false,
      lessonsRequested: true,
      locale: "nl",
      source: "contact_form",
    });

    expect(result.request).toEqual(updatedRequest);
    expect(selectEqMock).toHaveBeenCalledWith("email", "reader@example.com");
    expect(updateEqMock).toHaveBeenCalledWith("id", pendingRequest.id);
    const updatedPayload = (
      updateMock.mock.calls as unknown as Array<[Record<string, unknown>]>
    )[0]?.[0];
    expect(updatedPayload).toMatchObject({
      email: "reader@example.com",
      full_name: "Reader Name",
    });
    expect(updatedPayload?.token_hash).not.toBe(result.token);
    expect(updatedPayload?.token_hash).toBe(
      createHash("sha256").update(result.token).digest("hex"),
    );
  });

  it("previews a valid token without calling a mutation RPC", async () => {
    const { rpcMock } = configureOptInHarness({
      tokenLookupRequest: pendingRequest,
    });

    await expect(
      getAudienceOptInRequestPreview("scanner-prefetched-token"),
    ).resolves.toEqual({
      request: pendingRequest,
      status: "pending",
      success: true,
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("rejects malformed confirmation POSTs before database access", async () => {
    const { rpcMock } = configureOptInHarness();
    await expect(confirmAudienceOptInRequest("  ")).resolves.toEqual({
      request: null,
      status: "invalid",
      success: false,
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("confirms through the atomic RPC and then syncs the committed contact", async () => {
    const confirmedRequest = {
      ...pendingRequest,
      confirmed_at: "2026-03-29T12:00:00.000Z",
    };
    const { rpcMock } = configureOptInHarness({
      confirmedRequest,
      rpcResult: {
        audience_contact_id: "audience_123",
        request_id: "request_2",
        status: "confirmed",
      },
    });

    await expect(confirmAudienceOptInRequest("valid-token")).resolves.toEqual({
      request: confirmedRequest,
      status: "confirmed",
      success: true,
    });
    expect(rpcMock).toHaveBeenCalledWith(
      "confirm_audience_opt_in_request",
      expect.objectContaining({
        p_policy_version: "privacy-2026-06-22",
      }),
    );
    expect(mocks.syncAudienceContactByIdToProvider).toHaveBeenCalledWith(
      "audience_123",
    );
  });
});
