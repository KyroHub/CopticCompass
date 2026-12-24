import {
  getPublicSitemapShardById,
  getPublicSitemapShards,
  renderSitemapUrlSetXml,
} from "@/features/seo/lib/server/sitemaps";

export const dynamicParams = false;
export const revalidate = false;

export function generateStaticParams() {
  return getPublicSitemapShards().map((shard) => ({ id: shard.id }));
}

/**
 * Prerenders each public sitemap shard at build time so search engine sitemap
 * fetches are served statically from the CDN without invoking Functions.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const resolvedParams = await params;
  const shard = getPublicSitemapShardById(resolvedParams.id);

  if (!shard) {
    return new Response("Not Found", {
      status: 404,
    });
  }

  return new Response(renderSitemapUrlSetXml(shard.entries), {
    headers: {
      "Cache-Control":
        "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
}
