import {
  getPublicSitemapIndexEntries,
  renderSitemapIndexXml,
} from "@/features/seo/lib/server/sitemaps";

export const revalidate = false;

/**
 * Serves the public sitemap index that points crawlers at the content and
 * dictionary sitemap shards.
 */
export function GET() {
  return new Response(renderSitemapIndexXml(getPublicSitemapIndexEntries()), {
    headers: {
      "Cache-Control":
        "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
}
