/// <reference types="vite/client" />

import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { MAX_DICTIONARY_SEARCH_QUERY_LENGTH } from "@/features/dictionary/search";

import { GET as getDictionarySearch } from "./v1/dictionary/search/route";

type RouteHandlerModule = {
  GET?: (...args: unknown[]) => Response | Promise<Response>;
  OPTIONS?: (...args: unknown[]) => Response | Promise<Response>;
};

const discoveredPublicApiRouteModules: Record<string, RouteHandlerModule> =
  import.meta.glob<RouteHandlerModule>("./**/route.ts*", { eager: true });

const publicReadOnlyApiRouteModules = Object.entries(
  discoveredPublicApiRouteModules,
).filter(
  ([path]) =>
    path === "./openapi.json/route.ts" ||
    path.startsWith("./v1/dictionary/") ||
    path.startsWith("./v1/grammar/"),
);

const ZERO_ARG_ROUTES = new Set([
  "./openapi.json/route.ts",
  "./v1/dictionary/search-index/route.ts",
  "./v1/grammar/manifest/route.ts",
  "./v1/grammar/route.ts",
]);

const QUERY_ROUTE_PATHS: Record<string, string> = {
  "./v1/dictionary/search/route.ts":
    "/api/v1/dictionary/search?q=ⲙⲟⲓ&dialect=B&limit=10",
  "./v1/grammar/concepts/route.ts": "/api/v1/grammar/concepts?lesson=lesson-1",
  "./v1/grammar/examples/route.ts": "/api/v1/grammar/examples?lesson=lesson-1",
  "./v1/grammar/exercises/route.ts":
    "/api/v1/grammar/exercises?lesson=lesson-1",
  "./v1/grammar/footnotes/route.ts":
    "/api/v1/grammar/footnotes?lesson=lesson-1",
  "./v1/grammar/lessons/route.ts": "/api/v1/grammar/lessons?status=published",
  "./v1/grammar/sources/route.ts": "/api/v1/grammar/sources?lesson=lesson-1",
};

const PARAM_ROUTE_FIXTURES: Record<
  string,
  [urlPath: string, params: Record<string, string>]
> = {
  "./v1/grammar/concepts/[id]/route.ts": [
    "/api/v1/grammar/concepts/grammar.concept.significant-letters",
    { id: "grammar.concept.significant-letters" },
  ],
  "./v1/grammar/lessons/[slug]/route.ts": [
    "/api/v1/grammar/lessons/lesson-1",
    { slug: "lesson-1" },
  ],
  "./v1/grammar/sources/[id]/route.ts": [
    "/api/v1/grammar/sources/grammar.source.basisgrammatica-bohairisch-koptisch",
    { id: "grammar.source.basisgrammatica-bohairisch-koptisch" },
  ],
};

function expectCorsHeaders(response: Response) {
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  expect(response.headers.get("Access-Control-Allow-Methods")).toBe(
    "GET, HEAD, OPTIONS",
  );
  expect(response.headers.get("Access-Control-Allow-Headers")).toContain(
    "Content-Type",
  );
  expect(response.headers.get("Access-Control-Allow-Headers")).not.toContain(
    "Authorization",
  );
}

function getRouteGetArgs(path: string): unknown[] {
  const baseUrl = "https://example.com";
  if (ZERO_ARG_ROUTES.has(path)) {
    return [];
  }
  const queryPath = QUERY_ROUTE_PATHS[path];
  if (queryPath) {
    return [new NextRequest(`${baseUrl}${queryPath}`)];
  }
  const paramFixture = PARAM_ROUTE_FIXTURES[path];
  if (paramFixture) {
    const [urlPath, params] = paramFixture;
    return [
      new Request(`${baseUrl}${urlPath}`),
      { params: Promise.resolve(params) },
    ];
  }
  throw new Error(`Unhandled public API route fixture for ${path}`);
}

describe("public API CORS", () => {
  it("applies CORS headers to GET and OPTIONS responses", async () => {
    expect(publicReadOnlyApiRouteModules.length).toBeGreaterThan(0);

    for (const [path, routeModule] of publicReadOnlyApiRouteModules) {
      expect(typeof routeModule.GET).toBe("function");
      expect(typeof routeModule.OPTIONS).toBe("function");

      const getResponse = await routeModule.GET?.(...getRouteGetArgs(path));

      expect(getResponse).toBeInstanceOf(Response);

      if (getResponse) {
        expectCorsHeaders(getResponse);
        expect(getResponse.headers.get("Cache-Control")).toContain("public");
        expect(getResponse.headers.get("Cache-Control")).toContain("s-maxage=");
      }

      const optionsResponse = await routeModule.OPTIONS?.();

      expect(optionsResponse).toBeInstanceOf(Response);

      if (optionsResponse) {
        expect(optionsResponse.status).toBe(204);
        expectCorsHeaders(optionsResponse);
      }
    }
  });

  it.each([
    {
      label: "oversized dictionary queries",
      query: `q=${"a".repeat(MAX_DICTIONARY_SEARCH_QUERY_LENGTH + 1)}`,
      expectedError: `Search query is too long. Maximum length is ${MAX_DICTIONARY_SEARCH_QUERY_LENGTH} characters.`,
    },
    {
      label: "invalid dictionary etymology filters",
      query: "etymology=Greek",
      expectedError: "Invalid etymology filter: Greek",
    },
    {
      label: "invalid dictionary advanced facet flags",
      query: "hasGreek=maybe",
      expectedError: "Invalid hasGreek flag: maybe",
    },
  ])(
    "rejects $label with an uncached 400 error",
    async ({ expectedError, query }) => {
      const response = await getDictionarySearch(
        new NextRequest(
          `https://example.com/api/v1/dictionary/search?${query}`,
        ),
      );

      expect(response.status).toBe(400);
      expect(response.headers.get("Cache-Control")).toBeNull();
      await expect(response.json()).resolves.toEqual({
        error: expectedError,
      });
    },
  );
});
