"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import {
  createInitialAdminRagRunState,
  reduceAdminRagRunState,
} from "@/features/admin/lib/adminRagRunMachine";
import {
  createAdminRagFileIngestionRequest,
  getAdminRagLiveLogTargets,
  requestAdminRagBulkJsonIngestion,
  requestAdminRagFileIngestion,
  requestAdminRagLiveLogs,
  requestAdminRagStatus,
} from "@/features/admin/lib/client/ragDashboardApi";
import {
  collectAdminRagBulkLogs,
  collectAdminRagDashboardLogs,
  getFailedAdminRagBulkJsonResults,
  type AdminRagBulkJsonIngestionResponse,
  type AdminRagLogEntry,
  type AdminRagStatusResponse,
} from "@/features/admin/lib/ragDashboard";
import type { AdminRagEmbeddingProvider } from "@/features/admin/lib/ragRequestPayload";

import type { RagIngestionState } from "../lib/ragIngestionTypes";
import type { Dispatch, FormEvent, SetStateAction } from "react";

type AdminRagControllerMessages = {
  jsonError: string;
  loadError: string;
  unknownRequestError: string;
  uploadError: string;
};

type AdminRagControllerDependencies = {
  createIngestId: () => string;
  fetch: typeof fetch;
  now: () => number;
  warn: (message: string) => void;
};

type AdminRagIngestionController = {
  activeIngestId: string | null;
  bulkJsonPending: boolean;
  bulkJsonState: AdminRagBulkJsonIngestionResponse | null;
  dashboardLogs: AdminRagLogEntry[];
  embeddingProvider: AdminRagEmbeddingProvider;
  failedBulkJsonResults: ReturnType<typeof getFailedAdminRagBulkJsonResults>;
  handleIngestJsonSources: () => Promise<void>;
  handleSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  isPending: boolean;
  loadRagStatus: () => Promise<void>;
  ragStatus: AdminRagStatusResponse | null;
  ragStatusError: string | null;
  setEmbeddingProvider: Dispatch<SetStateAction<AdminRagEmbeddingProvider>>;
  statusLoading: boolean;
  state: RagIngestionState | null;
};

const LIVE_LOG_POLL_DELAY_MS = 1400;
const defaultCreateIngestId = () => crypto.randomUUID();
const defaultFetch: typeof fetch = (input, init) =>
  globalThis.fetch(input, init);
const defaultNow = () => performance.now();
const defaultWarn = (message: string) => console.warn(message);

export function useAdminRagIngestionController(
  messages: AdminRagControllerMessages,
  dependencies: Partial<AdminRagControllerDependencies> = {},
): AdminRagIngestionController {
  const fetcher = dependencies.fetch ?? defaultFetch;
  const createIngestId = dependencies.createIngestId ?? defaultCreateIngestId;
  const now = dependencies.now ?? defaultNow;
  const warn = dependencies.warn ?? defaultWarn;
  const [runState, dispatchRunEvent] = useReducer(
    reduceAdminRagRunState,
    undefined,
    createInitialAdminRagRunState,
  );
  const runInFlightRef = useRef(false);
  const [bulkJsonState, setBulkJsonState] =
    useState<AdminRagBulkJsonIngestionResponse | null>(null);
  const [embeddingProvider, setEmbeddingProvider] =
    useState<AdminRagEmbeddingProvider>("hf");
  const [ragStatus, setRagStatus] = useState<AdminRagStatusResponse | null>(
    null,
  );
  const [ragStatusError, setRagStatusError] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [state, setState] = useState<RagIngestionState | null>(null);

  const isPending = runState.phase === "running" && runState.kind === "file";
  const bulkJsonPending =
    runState.phase === "running" && runState.kind === "bulk_json";
  const trackedIngestId =
    runState.phase === "running" ? runState.ingestId : null;
  const activeIngestId = isPending ? trackedIngestId : null;
  const activeBulkIngestId = bulkJsonPending ? trackedIngestId : null;
  const bulkLogs = collectAdminRagBulkLogs(bulkJsonState);
  const dashboardLogs = collectAdminRagDashboardLogs(
    state?.logs,
    bulkLogs,
    runState.liveLogs,
  );
  const failedBulkJsonResults = getFailedAdminRagBulkJsonResults(bulkJsonState);

  const loadRagStatus = useCallback(async () => {
    setStatusLoading(true);
    setRagStatusError(null);

    try {
      const result = await requestAdminRagStatus({
        fetcher,
        messages: {
          loadError: messages.loadError,
        },
      });
      setRagStatus(result.status);
      setRagStatusError(result.error);
    } finally {
      setStatusLoading(false);
    }
  }, [fetcher, messages.loadError]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadRagStatus();
    });
  }, [loadRagStatus]);

  useEffect(() => {
    if (runState.phase !== "running" || !trackedIngestId) {
      return;
    }

    const currentIngestId = trackedIngestId;
    const targets = getAdminRagLiveLogTargets({
      activeBulkIngestId,
      activeIngestId,
      bulkJsonPending,
      isPending,
    });

    if (targets.length === 0) {
      return;
    }

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let activeAbortController: AbortController | null = null;

    async function pollSequentially() {
      activeAbortController = new AbortController();
      try {
        const logs = await requestAdminRagLiveLogs({
          fetcher,
          signal: activeAbortController.signal,
          targets,
        });

        if (!cancelled && logs.length > 0) {
          dispatchRunEvent({
            ingestId: currentIngestId,
            logs,
            type: "LIVE_LOGS_RECEIVED",
          });
        }
      } catch {
        // Preserve previously streamed live logs across transient network or timeout errors.
      } finally {
        if (!cancelled) {
          timeoutId = setTimeout(() => {
            void pollSequentially();
          }, LIVE_LOG_POLL_DELAY_MS);
        }
      }
    }

    void pollSequentially();

    return () => {
      cancelled = true;
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      activeAbortController?.abort();
    };
  }, [
    activeBulkIngestId,
    activeIngestId,
    bulkJsonPending,
    fetcher,
    isPending,
    runState.phase,
    trackedIngestId,
  ]);

  const handleIngestJsonSources = useCallback(async () => {
    if (runInFlightRef.current) {
      return;
    }

    runInFlightRef.current = true;
    const ingestId = createIngestId();
    setBulkJsonState(null);
    dispatchRunEvent({
      ingestId,
      kind: "bulk_json",
      type: "RUN_STARTED",
    });

    try {
      const result = await requestAdminRagBulkJsonIngestion({
        embeddingProvider,
        fetcher,
        ingestId,
        messages: {
          jsonError: messages.jsonError,
          unknownRequestError: messages.unknownRequestError,
        },
      });

      setBulkJsonState(result.state);

      if (result.shouldRefreshStatus) {
        void loadRagStatus();
      }
    } finally {
      runInFlightRef.current = false;
      dispatchRunEvent({
        ingestId,
        type: "RUN_FINISHED",
      });
    }
  }, [
    createIngestId,
    embeddingProvider,
    fetcher,
    loadRagStatus,
    messages.jsonError,
    messages.unknownRequestError,
  ]);

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (runInFlightRef.current) {
        return;
      }

      runInFlightRef.current = true;
      const ingestId = createIngestId();
      setState(null);
      dispatchRunEvent({
        ingestId,
        kind: "file",
        type: "RUN_STARTED",
      });

      try {
        const startedAt = now();
        const { formData, selectedProvider } =
          createAdminRagFileIngestionRequest(event.currentTarget, ingestId);
        setEmbeddingProvider(selectedProvider);
        warn(
          `[RAG] Starting ingestion ${ingestId} with provider=${selectedProvider}. Watch server logs for stage timings.`,
        );

        const result = await requestAdminRagFileIngestion({
          fetcher,
          formData,
          ingestId,
          messages: {
            unknownRequestError: messages.unknownRequestError,
            uploadError: messages.uploadError,
          },
        });

        setState(result.state);

        if (result.state.success) {
          warn(
            `[RAG] Completed ingestion request ${result.state.ingestId ?? "(no id)"} in ${Math.round(now() - startedAt)} ms.`,
          );
        }

        if (result.shouldRefreshStatus) {
          void loadRagStatus();
        }
      } catch (error) {
        setState({
          success: false,
          error: error instanceof Error ? error.message : messages.uploadError,
        });
      } finally {
        runInFlightRef.current = false;
        dispatchRunEvent({
          ingestId,
          type: "RUN_FINISHED",
        });
      }
    },
    [
      createIngestId,
      fetcher,
      loadRagStatus,
      messages.unknownRequestError,
      messages.uploadError,
      now,
      warn,
    ],
  );

  return {
    activeIngestId,
    bulkJsonPending,
    bulkJsonState,
    dashboardLogs,
    embeddingProvider,
    failedBulkJsonResults,
    handleIngestJsonSources,
    handleSubmit,
    isPending,
    loadRagStatus,
    ragStatus,
    ragStatusError,
    setEmbeddingProvider,
    statusLoading,
    state,
  };
}
