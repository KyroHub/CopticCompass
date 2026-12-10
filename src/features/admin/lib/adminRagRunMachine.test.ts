import { describe, expect, it } from "vitest";

import {
  canStartAdminRagRun,
  createInitialAdminRagRunState,
  reduceAdminRagRunState,
} from "./adminRagRunMachine";

describe("adminRagRunMachine", () => {
  it("enforces single-flight mutual exclusion between file and bulk_json runs", () => {
    const initial = createInitialAdminRagRunState();
    expect(canStartAdminRagRun(initial)).toBe(true);

    const fileRun = reduceAdminRagRunState(initial, {
      ingestId: "file-1",
      kind: "file",
      type: "RUN_STARTED",
    });
    expect(fileRun).toEqual({
      ingestId: "file-1",
      kind: "file",
      liveLogs: [],
      phase: "running",
    });
    expect(canStartAdminRagRun(fileRun)).toBe(false);

    const blockedBulkRun = reduceAdminRagRunState(fileRun, {
      ingestId: "bulk-1",
      kind: "bulk_json",
      type: "RUN_STARTED",
    });
    expect(blockedBulkRun).toBe(fileRun);
  });

  it("preserves streamed live logs when a run finishes or times out and clears them only when the next run starts", () => {
    const running = reduceAdminRagRunState(createInitialAdminRagRunState(), {
      ingestId: "file-1",
      kind: "file",
      type: "RUN_STARTED",
    });
    const streamedLogs = [
      {
        line: "12:00:00 — Embedding batch 1/4",
        message: "Embedding batch 1/4",
        timestamp: "2026-12-10T12:00:00.000Z",
      },
    ];

    const withLogs = reduceAdminRagRunState(running, {
      ingestId: "file-1",
      logs: streamedLogs,
      type: "LIVE_LOGS_RECEIVED",
    });
    expect(withLogs.liveLogs).toEqual(streamedLogs);

    const emptyPollIgnored = reduceAdminRagRunState(withLogs, {
      ingestId: "file-1",
      logs: [],
      type: "LIVE_LOGS_RECEIVED",
    });
    expect(emptyPollIgnored.liveLogs).toEqual(streamedLogs);

    const finishedAfterTimeout = reduceAdminRagRunState(emptyPollIgnored, {
      ingestId: "file-1",
      type: "RUN_FINISHED",
    });
    expect(finishedAfterTimeout).toEqual({
      liveLogs: streamedLogs,
      phase: "idle",
    });

    const nextRun = reduceAdminRagRunState(finishedAfterTimeout, {
      ingestId: "bulk-2",
      kind: "bulk_json",
      type: "RUN_STARTED",
    });
    expect(nextRun).toEqual({
      ingestId: "bulk-2",
      kind: "bulk_json",
      liveLogs: [],
      phase: "running",
    });
  });
});
