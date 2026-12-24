import { describe, expect, it } from "vitest";

import robots, {
  AI_TRAINING_SCRAPER_USER_AGENTS,
  ALLOWED_AI_SEARCH_CITATION_USER_AGENTS,
} from "./robots";

describe("robots policy", () => {
  it("disallows bulk AI training scrapers while allowing search engines and ChatGPT search citations", () => {
    const manifest = robots();
    const rules = Array.isArray(manifest.rules)
      ? manifest.rules
      : [manifest.rules];

    const blockedRule = rules.find(
      (rule) =>
        Array.isArray(rule.userAgent) && rule.userAgent.includes("GPTBot"),
    );
    const citationRule = rules.find(
      (rule) =>
        Array.isArray(rule.userAgent) &&
        rule.userAgent.includes("OAI-SearchBot"),
    );
    const defaultRule = rules.find((rule) => rule.userAgent === "*");

    expect(blockedRule).toEqual({
      disallow: "/",
      userAgent: [...AI_TRAINING_SCRAPER_USER_AGENTS],
    });
    expect(AI_TRAINING_SCRAPER_USER_AGENTS).not.toContain("Googlebot");
    expect(AI_TRAINING_SCRAPER_USER_AGENTS).not.toContain("bingbot");
    expect(AI_TRAINING_SCRAPER_USER_AGENTS).not.toContain("OAI-SearchBot");
    expect(AI_TRAINING_SCRAPER_USER_AGENTS).not.toContain("ChatGPT-User");

    expect(citationRule).toEqual({
      allow: "/",
      userAgent: [...ALLOWED_AI_SEARCH_CITATION_USER_AGENTS],
    });
    expect(defaultRule).toEqual({
      allow: "/",
      userAgent: "*",
    });
    expect(manifest.sitemap).toBe("https://www.copticcompass.com/sitemap.xml");
  });
});
