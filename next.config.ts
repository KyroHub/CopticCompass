import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./src/lib/securityHeaders";

const securityHeaders = buildSecurityHeaders({
  includeContentSecurityPolicy: false,
});
const localizedStaticSecurityHeaders = buildSecurityHeaders();
const publicAssetCacheHeaders = [
  {
    key: "Cache-Control",
    value:
      "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
  },
];
const dictionaryEntryVercelCdnHeaders = [
  {
    key: "Vercel-CDN-Cache-Control",
    value: "public, s-maxage=2592000, stale-while-revalidate=86400",
  },
];
const dictionaryEntryDownstreamHtmlCdnHeaders = [
  {
    key: "CDN-Cache-Control",
    value: "public, s-maxage=86400, stale-while-revalidate=604800",
  },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    globalNotFound: true,
  },
  images: {
    localPatterns: [
      {
        pathname: "/publications/**",
        search: "?v=3",
      },
      {
        pathname: "/**",
        search: "",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:locale(en|nl)",
        headers: localizedStaticSecurityHeaders,
      },
      {
        source: "/:locale(en|nl)/:path*",
        headers: localizedStaticSecurityHeaders,
      },
      {
        source: "/:locale(en|nl)/entry/:id(\\d+)",
        headers: dictionaryEntryVercelCdnHeaders,
      },
      {
        source: "/:locale(en|nl)/entry/:id(\\d+)",
        missing: [
          { type: "header", key: "rsc" },
          { type: "header", key: "next-router-prefetch" },
          { type: "query", key: "_rsc" },
        ],
        headers: dictionaryEntryDownstreamHtmlCdnHeaders,
      },
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/logo/:path*",
        headers: publicAssetCacheHeaders,
      },
      {
        source: "/publications/:path*",
        headers: publicAssetCacheHeaders,
      },
      {
        source: "/team/:path*",
        headers: publicAssetCacheHeaders,
      },
      {
        source: "/readme/:path*",
        headers: publicAssetCacheHeaders,
      },
      {
        source: "/data/:path*",
        headers: publicAssetCacheHeaders,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:locale(en|nl)/ocr",
        destination: "/shenute",
        permanent: false,
      },
      {
        source: "/contributors",
        destination: "/team",
        permanent: true,
      },
      {
        source: "/:locale(en|nl)/contributors",
        destination: "/:locale/team",
        permanent: true,
      },
    ];
  },
  outputFileTracingIncludes: {
    "/api/og": ["public/publications/**/front-cover.webp"],
    "/(.*)": ["public/data/**/*"],
  },
  serverExternalPackages: ["mammoth", "sharp"],
};

export default nextConfig;
