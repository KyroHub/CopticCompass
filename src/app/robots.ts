import { siteConfig } from "@/lib/site";

import type { MetadataRoute } from "next";

/**
 * Known bulk AI foundation-model training and corpus scrapers. Search engine
 * crawlers (`Googlebot`, `bingbot`, `Applebot`, `DuckDuckBot`) and ChatGPT
 * search/citation agents (`OAI-SearchBot`, `ChatGPT-User`) remain allowed.
 */
export const AI_TRAINING_SCRAPER_USER_AGENTS = [
  "Amazonbot",
  "anthropic-ai",
  "Applebot-Extended",
  "Bytespider",
  "CCBot",
  "Claude-Web",
  "ClaudeBot",
  "cohere-ai",
  "cohere-training-data-crawler",
  "Diffbot",
  "FacebookBot",
  "Google-Extended",
  "GPTBot",
  "ImagesiftBot",
  "meta-externalagent",
  "meta-externalfetcher",
  "meta-webindexer",
  "Omgilibot",
] as const;

export const ALLOWED_AI_SEARCH_CITATION_USER_AGENTS = [
  "ChatGPT-User",
  "OAI-SearchBot",
] as const;

/**
 * Returns the production crawl policy and sitemap location for search engines.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: [...AI_TRAINING_SCRAPER_USER_AGENTS],
        disallow: "/",
      },
      {
        userAgent: [...ALLOWED_AI_SEARCH_CITATION_USER_AGENTS],
        allow: "/",
      },
      {
        userAgent: "*",
        allow: "/",
      },
    ],
    sitemap: `${siteConfig.liveUrl}/sitemap.xml`,
    host: siteConfig.liveUrl,
  };
}
