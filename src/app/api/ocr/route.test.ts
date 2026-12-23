import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function createOcrUploadRequest(options?: {
  fields?: Record<string, string>;
  file?: File | null;
  headers?: HeadersInit;
  url?: string;
}) {
  const formData = new FormData();

  if (options?.file !== null) {
    formData.set(
      "file",
      options?.file ??
        new File(["fake image bytes"], "sample.png", { type: "image/png" }),
    );
  }

  for (const [key, value] of Object.entries(options?.fields ?? {})) {
    formData.set(key, value);
  }

  return new Request(
    options?.url ?? "https://www.copticcompass.com/api/ocr?lang=cop",
    {
      method: "POST",
      body: formData,
      headers: options?.headers,
    },
  );
}

async function loadOcrRoute(options?: { ocrServiceUrl?: string | null }) {
  vi.resetModules();
  vi.stubEnv(
    "OCR_SERVICE_URL",
    options?.ocrServiceUrl === null
      ? ""
      : (options?.ocrServiceUrl ?? "https://ocr.example/upload"),
  );

  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ text: "ⲡⲉ" }), {
      headers: { "content-type": "application/json" },
      status: 200,
    }),
  );
  const consumeRateLimitMock = vi.fn().mockResolvedValue({
    ok: true,
    retryAfterMs: 60_000,
  });

  vi.stubGlobal("fetch", fetchMock);
  vi.doMock("@/lib/rateLimit", () => ({
    consumeRateLimit: consumeRateLimitMock,
    getClientRateLimitIdentifier: vi.fn().mockResolvedValue("test-client"),
    hasAvailableRateLimitProtection: vi.fn(() => true),
  }));

  const mod = await import("./route");

  return { ...mod, consumeRateLimitMock, fetchMock };
}

describe("OCR proxy route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    {
      label: "OCR is not configured",
      ocrServiceUrl: null,
      request: () =>
        new Request("https://www.copticcompass.com/api/ocr", {
          method: "POST",
        }),
    },
    {
      label: "OCR service URL is non-HTTPS",
      ocrServiceUrl: "http://ocr.example/upload",
      request: () => createOcrUploadRequest(),
    },
  ])(
    "returns sanitized 503 unavailable copy when $label",
    async ({ ocrServiceUrl, request }) => {
      const { consumeRateLimitMock, fetchMock, POST } = await loadOcrRoute({
        ocrServiceUrl,
      });

      const response = await POST(request());
      const payload = await response.json();

      expect(response.status).toBe(503);
      expect(payload).toMatchObject({
        success: false,
        code: "external_service_unavailable",
        error: "OCR could not read this image right now. Please try again.",
      });
      expect(payload.requestId).toMatch(/^ocr_/);
      expect(JSON.stringify(payload)).not.toContain("OCR_SERVICE_URL");
      expect(fetchMock).not.toHaveBeenCalled();
      expect(consumeRateLimitMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      label: "malformed multipart requests",
      status: 400,
      error: "Please choose a readable image and try again.",
      request: () =>
        new Request("https://www.copticcompass.com/api/ocr", {
          method: "POST",
          body: "not multipart",
          headers: { "content-type": "text/plain" },
        }),
    },
    {
      label: "uploads exceeding 8 MB",
      status: 413,
      error: "OCR uploads are limited to 8 MB.",
      request: () =>
        createOcrUploadRequest({
          headers: { "content-length": String(9 * 1024 * 1024) },
        }),
    },
    {
      label: "unsupported executable or SVG uploads",
      status: 400,
      error: "Please choose a readable image and try again.",
      request: () =>
        createOcrUploadRequest({
          file: new File(["<svg onload=alert(1)>"], "payload.svg", {
            type: "image/svg+xml",
          }),
        }),
    },
  ])(
    "rejects $label before proxying upstream",
    async ({ error, request, status }) => {
      const { fetchMock, POST } = await loadOcrRoute();

      const response = await POST(request());
      const payload = await response.json();

      expect(response.status).toBe(status);
      expect(payload).toEqual({
        success: false,
        code: "validation_failed",
        error,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      label: "upstream error responses",
      mockFailure: (fetchMock: ReturnType<typeof vi.fn>) =>
        fetchMock.mockResolvedValueOnce(
          new Response("raw upstream stack trace", {
            status: 500,
            statusText: "Internal Server Error",
          }),
        ),
      leakedText: "raw upstream stack trace",
    },
    {
      label: "thrown upstream transport errors",
      mockFailure: (fetchMock: ReturnType<typeof vi.fn>) =>
        fetchMock.mockRejectedValueOnce(
          new Error("OCR_SERVICE_URL upstream connection refused"),
        ),
      leakedText: "connection refused",
    },
  ])(
    "sanitizes $label into a 502 error",
    async ({ leakedText, mockFailure }) => {
      const { fetchMock, POST } = await loadOcrRoute();
      mockFailure(fetchMock);

      const response = await POST(createOcrUploadRequest());
      const payload = await response.json();

      expect(response.status).toBe(502);
      expect(payload).toMatchObject({
        success: false,
        code: "external_service_unavailable",
        error: "OCR could not read this image right now. Please try again.",
      });
      expect(payload.requestId).toMatch(/^ocr_/);
      expect(payload).not.toHaveProperty("upstreamStatus");
      expect(payload.error).not.toContain("500");
      expect(JSON.stringify(payload)).not.toContain("OCR_SERVICE_URL");
      expect(JSON.stringify(payload)).not.toContain(leakedText);
    },
  );

  it("hides upload-field retry details when no upstream field is accepted", async () => {
    const { fetchMock, POST } = await loadOcrRoute();
    fetchMock.mockImplementation(
      () => new Response("MulterError: Unexpected field", { status: 400 }),
    );

    const response = await POST(createOcrUploadRequest());
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload).toMatchObject({
      success: false,
      code: "external_service_unavailable",
      error: "OCR could not read this image right now. Please try again.",
    });
    expect(JSON.stringify(payload)).not.toContain("OCR_UPLOAD_FIELD");
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("continues proxying successful upstream OCR responses", async () => {
    const { POST } = await loadOcrRoute();

    const response = await POST(createOcrUploadRequest());

    expect(response.status).toBe(200);
    expect(response.headers.get("x-ocr-proxy")).toBe("coptic-compass");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({ text: "ⲡⲉ" });
  });

  it("neutralizes upstream text/html responses to non-executable plain text", async () => {
    const { fetchMock, POST } = await loadOcrRoute();
    fetchMock.mockResolvedValueOnce(
      new Response("<script>alert(1)</script>", {
        headers: { "content-type": "text/html; charset=utf-8" },
        status: 200,
      }),
    );

    const response = await POST(createOcrUploadRequest());

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'none'; sandbox",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("does not forward unexpected OCR query params or text fields upstream", async () => {
    const { fetchMock, POST } = await loadOcrRoute();

    await POST(
      createOcrUploadRequest({
        fields: { debug: "true", lang: "boh", notes: "do not forward" },
        url: "https://www.copticcompass.com/api/ocr?lang=cop&debug=true&trace=1",
      }),
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [upstreamUrl, init] = fetchMock.mock.calls[0] ?? [];

    expect(upstreamUrl).toBe("https://ocr.example/upload?lang=cop");
    expect(init?.body).toBeInstanceOf(FormData);
    expect(Array.from((init?.body as FormData).keys())).toEqual(["file"]);
  });
});
