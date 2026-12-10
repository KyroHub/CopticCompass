import "server-only";

import { NextResponse } from "next/server";

import { requireAdminRagRouteAccess } from "@/features/admin/lib/server/ragRouteGuards";
import {
  buildAdminRagStatusAccessFailureResponses,
  buildAdminRagStatusResponse,
  type AdminRagStatusFailurePayload,
} from "@/features/admin/lib/server/ragStatusRouteResponses";
import { getAiProviderTokenStatus } from "@/lib/ai/providerStatus";
import { getRagJsonSourceStatuses } from "@/lib/server/ragJsonSourceStatus";
import { getCopticDocumentVectorStatus } from "@/lib/supabase/copticDocumentVectorStatus";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;

export async function handleAdminRagStatusGet() {
  try {
    const access =
      await requireAdminRagRouteAccess<AdminRagStatusFailurePayload>(
        buildAdminRagStatusAccessFailureResponses(),
      );

    if (!access.success) {
      return NextResponse.json(access.response.payload, {
        ...access.response.init,
        headers: PRIVATE_NO_STORE_HEADERS,
      });
    }

    const providerTokenStatus = getAiProviderTokenStatus(process.env);
    const {
      chunkCount,
      healthy: vectorDbHealthy,
      note: vectorDbNote,
    } = await getCopticDocumentVectorStatus();
    const { dictionaryJsonRag, grammarJsonRag } =
      await getRagJsonSourceStatuses();

    return NextResponse.json(
      buildAdminRagStatusResponse({
        providerTokenStatus,
        vectorStatus: {
          chunkCount,
          healthy: vectorDbHealthy,
          note: vectorDbNote,
        },
        jsonSourceStatuses: {
          dictionaryJsonRag,
          grammarJsonRag,
        },
      }),
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Could not load RAG status.",
      },
      { headers: PRIVATE_NO_STORE_HEADERS, status: 500 },
    );
  }
}
