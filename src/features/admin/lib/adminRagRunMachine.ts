import type { AdminRagLogEntry } from "@/features/admin/lib/ragDashboard";

type AdminRagRunKind = "bulk_json" | "file";

type AdminRagRunState =
  | {
      liveLogs: AdminRagLogEntry[];
      phase: "idle";
    }
  | {
      ingestId: string;
      kind: AdminRagRunKind;
      liveLogs: AdminRagLogEntry[];
      phase: "running";
    };

type AdminRagRunEvent =
  | {
      ingestId: string;
      logs: AdminRagLogEntry[];
      type: "LIVE_LOGS_RECEIVED";
    }
  | {
      ingestId: string;
      type: "RUN_FINISHED";
    }
  | {
      ingestId: string;
      kind: AdminRagRunKind;
      type: "RUN_STARTED";
    };

export function createInitialAdminRagRunState(): AdminRagRunState {
  return {
    liveLogs: [],
    phase: "idle",
  };
}

export function canStartAdminRagRun(state: AdminRagRunState) {
  return state.phase === "idle";
}

/**
 * Enforces single-flight mutual exclusion between single-file and bulk-JSON RAG
 * runs while preserving streamed live logs when a run finishes or times out so
 * operators never lose diagnostic logs on `504` gateway timeouts.
 */
export function reduceAdminRagRunState(
  state: AdminRagRunState,
  event: AdminRagRunEvent,
): AdminRagRunState {
  switch (event.type) {
    case "RUN_STARTED": {
      if (state.phase === "running") {
        return state;
      }

      return {
        ingestId: event.ingestId,
        kind: event.kind,
        liveLogs: [],
        phase: "running",
      };
    }
    case "LIVE_LOGS_RECEIVED": {
      if (state.phase !== "running" || state.ingestId !== event.ingestId) {
        return state;
      }

      if (event.logs.length === 0) {
        return state;
      }

      return {
        ...state,
        liveLogs: event.logs,
      };
    }
    case "RUN_FINISHED": {
      if (state.phase !== "running" || state.ingestId !== event.ingestId) {
        return state;
      }

      return {
        liveLogs: state.liveLogs,
        phase: "idle",
      };
    }
  }
}
