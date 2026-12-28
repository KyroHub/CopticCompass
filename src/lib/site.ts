import { readProjectJsonFile } from "@/lib/server/projectFiles";

let cachedDictionaryEntryCount: number | null = null;

/**
 * Reads the generated dictionary payload lazily to expose a best-effort entry
 * count for site copy and metadata without parsing `dictionary.json` on routes
 * that only access `siteConfig.liveUrl`, `siteConfig.brandName`, or `getSiteUrl()`.
 */
function getDictionaryEntryCount() {
  if (cachedDictionaryEntryCount !== null) {
    return cachedDictionaryEntryCount;
  }

  try {
    const dictionary = readProjectJsonFile<unknown[]>(
      "public/data/dictionary.json",
    );

    cachedDictionaryEntryCount = Array.isArray(dictionary)
      ? dictionary.length
      : 0;
  } catch {
    cachedDictionaryEntryCount = 0;
  }

  return cachedDictionaryEntryCount;
}

const siteAuthor = {
  name: "Kyrillos Wannes",
  orcid: "0009-0006-1495-2127",
  orcidUrl: "https://orcid.org/0009-0006-1495-2127",
  twitter: "@kyrilloswannes",
  github: "https://github.com/KyroHub",
};

/**
 * Builds the site-level description string and appends the current dictionary
 * entry count when that statistic is available.
 */
function buildSiteDescription(entryCount: number) {
  const searchableEntries = entryCount
    ? ` It currently includes ${entryCount.toLocaleString()} searchable entries.`
    : "";

  return `Coptic Compass is a trusted digital Coptology platform for reading, researching, publishing, and carrying the Coptic language forward.${searchableEntries}`;
}

export const siteConfig = {
  brandName: "Coptic Compass",
  descriptor: "Digital Coptology Platform",
  founderLine: `by ${siteAuthor.name}`,
  founderCreditLine: "Built by Copts for Copts",
  name: "Coptic Compass",
  title: "Coptic Compass | Digital Coptology Platform",
  shortDescription: "A trusted digital Coptology platform.",
  get description() {
    return buildSiteDescription(getDictionaryEntryCount());
  },
  liveUrl: "https://www.copticcompass.com",
  repoUrl: "https://github.com/KyroHub/CopticCompass",
  cloneUrl: "https://github.com/KyroHub/CopticCompass.git",
  author: siteAuthor,
  keywords: [
    "coptic",
    "linguistics",
    "dictionary",
    "digital humanities",
    "nextjs",
    "typescript",
    "tailwindcss",
    "recharts",
  ],
  get dictionaryEntryCount() {
    return getDictionaryEntryCount();
  },
};

/**
 * Formats a page title with the site brand suffix used across metadata and UI
 * headings.
 */
export function buildPageTitle(title: string) {
  return `${title} | ${siteConfig.brandName}`;
}

/**
 * Resolves the first valid absolute site URL from deployment-specific
 * environment variables, falling back to the canonical production URL.
 */
export function getSiteUrl() {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    siteConfig.liveUrl,
  ];

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }

    try {
      return new URL(candidate);
    } catch {
      continue;
    }
  }

  return undefined;
}
