import { describe, expect, it } from "vitest";

import {
  collectAdminRagBulkLogs,
  collectAdminRagDashboardLogs,
  formatAdminRagLogTimestamp,
  type AdminRagBulkJsonIngestionResponse,
} from "./ragDashboard";

describe("admin RAG dashboard primitives", () => {
  it("formats valid log timestamps and preserves invalid values", () => {
    expect(formatAdminRagLogTimestamp("not-a-date", "en")).toBe("not-a-date");
    expect(
      formatAdminRagLogTimestamp("2026-01-02T03:04:05.000Z", "en"),
    ).toMatch(/\d/);
  });

  it("collects bulk JSON logs with their source path", () => {
    const state: AdminRagBulkJsonIngestionResponse = {
      chunksInserted: 2,
      embeddingProvider: "hf",
      filesDiscovered: 1,
      filesFailed: 0,
      filesSucceeded: 1,
      ingestId: "bulk-1",
      message: "ok",
      results: [
        {
          chunksInserted: 2,
          logs: [
            {
              message: "Inserted chunks",
              timestamp: "2026-01-02T03:04:05.000Z",
            },
          ],
          sourcePath: "JSON Source: data/dictionary.json",
          success: true,
        },
      ],
      success: true,
    };

    expect(collectAdminRagBulkLogs(state)).toEqual([
      {
        message: "Inserted chunks",
        sourcePath: "JSON Source: data/dictionary.json",
        timestamp: "2026-01-02T03:04:05.000Z",
      },
    ]);
  });

  it("dedupes dashboard logs and sorts valid timestamps", () => {
    const duplicate = {
      message: "started",
      timestamp: "2026-01-02T03:04:05.000Z",
    };

    expect(
      collectAdminRagDashboardLogs(
        [duplicate],
        [
          {
            message: "later",
            timestamp: "2026-01-02T03:04:06.000Z",
          },
        ],
        [duplicate],
      ),
    ).toEqual([
      duplicate,
      {
        message: "later",
        timestamp: "2026-01-02T03:04:06.000Z",
      },
    ]);
  });
});
