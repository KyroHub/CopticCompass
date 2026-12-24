import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { getPartOfSpeechLabel } from "@/features/dictionary/config";
import { getDictionaryEntryById } from "@/features/dictionary/lib/dictionary";
import { getPrimaryEntryPartOfSpeech } from "@/features/dictionary/lib/entryGrammar";
import { buildEntryOpenGraphPreview } from "@/features/dictionary/lib/entryOpenGraph";
import {
  getPublishedGrammarLessonBundleBySlug,
  listPublishedGrammarLessons,
} from "@/features/grammar/lib/grammarDataset";
import { buildLessonOpenGraphPreview } from "@/features/grammar/lib/lessonOpenGraph";
import { buildPublicationOpenGraphPreview } from "@/features/publications/lib/publicationOpenGraph";
import {
  getPublicationById,
  publications,
} from "@/features/publications/lib/publications";
import {
  getOpenGraphBrandLabel,
  getOpenGraphSectionFooter,
  normalizeOpenGraphCardType,
} from "@/features/seo/lib/openGraph";
import {
  renderEntryOpenGraphCard,
  renderLessonOpenGraphCard,
  renderPublicationOpenGraphCard,
  renderSiteOpenGraphCard,
} from "@/features/seo/lib/openGraphCards";
import { getTranslation } from "@/lib/i18n";
import { isPublicLocale } from "@/lib/locale";
import { siteConfig } from "@/lib/site";

const antinoouFontPromise = readFile(
  join(process.cwd(), "src/fonts/AntinoouFont-1.0.6/antinoou-webfont.woff"),
);

/**
 * Renders the generic site card used for the homepage and for unresolved Open
 * Graph resources.
 */
function renderGenericCard(locale: string) {
  const language = isPublicLocale(locale) ? locale : "en";

  return renderSiteOpenGraphCard({
    descriptor:
      language === "nl" ? "Digitaal Koptologieplatform" : siteConfig.descriptor,
    eyebrow:
      language === "nl"
        ? "Gebouwd door Kopten voor Kopten"
        : "Built by Copts for Copts",
    footerLabel: getOpenGraphSectionFooter("site", language),
    stats: [
      {
        label: language === "nl" ? "Woordenboek" : "Dictionary",
        value:
          language === "nl"
            ? `${siteConfig.dictionaryEntryCount.toLocaleString("nl-BE")} lemma's`
            : `${siteConfig.dictionaryEntryCount.toLocaleString("en-US")} entries`,
      },
      {
        label: language === "nl" ? "Grammatica" : "Grammar",
        value:
          language === "nl"
            ? `${listPublishedGrammarLessons().length.toLocaleString("nl-BE")} gepubliceerde lessen`
            : `${listPublishedGrammarLessons().length.toLocaleString("en-US")} published lessons`,
      },
      {
        label: language === "nl" ? "Publicaties" : "Publications",
        value:
          language === "nl"
            ? `${publications.length.toLocaleString("nl-BE")} titels`
            : `${publications.length.toLocaleString("en-US")} titles`,
      },
    ],
    summary:
      language === "nl"
        ? "Een betrouwbaar digitaal Koptologieplatform voor lezen, onderzoek en Koptisch taalwerk."
        : "A trusted digital Coptology platform for reading, research, and Coptic language work.",
    title: getOpenGraphBrandLabel(language),
  });
}

/**
 * Renders a dictionary-entry card and falls back to the generic site card when
 * the requested entry id cannot be resolved.
 */
function renderEntryCard(id: string, locale: string) {
  const language = isPublicLocale(locale) ? locale : "en";
  const entry = getDictionaryEntryById(id);

  if (!entry) {
    return renderGenericCard(locale);
  }

  const preview = buildEntryOpenGraphPreview({
    entry,
    language,
  });
  const footerLabel = getOpenGraphSectionFooter("dictionary", language);
  const partOfSpeechLabel = language === "nl" ? "Woordsoort" : "Part of speech";
  const partOfSpeech = getPartOfSpeechLabel(
    getPrimaryEntryPartOfSpeech(entry),
    (key) => getTranslation(language, key),
  );

  return renderEntryOpenGraphCard({
    footerLabel,
    genderedGlossRows: preview.genderedGlossRows,
    gloss: preview.gloss,
    heading: preview.heading,
    headingParts: preview.headingParts,
    partOfSpeech,
    partOfSpeechLabel,
    strapline: preview.strapline,
  });
}

/**
 * Renders a grammar-lesson card and falls back to the generic site card when
 * the lesson slug is unknown.
 */
function renderLessonCard(slug: string, locale: string) {
  const language = isPublicLocale(locale) ? locale : "en";
  const lessonBundle = getPublishedGrammarLessonBundleBySlug(slug);

  if (!lessonBundle) {
    return renderGenericCard(locale);
  }

  const preview = buildLessonOpenGraphPreview(lessonBundle, language);

  return renderLessonOpenGraphCard(preview);
}

/**
 * Renders a publication card and falls back to the generic site card when the
 * publication id is unknown.
 */
function renderPublicationCard(id: string, locale: string) {
  const language = isPublicLocale(locale) ? locale : "en";
  const publication = getPublicationById(id);

  if (!publication) {
    return renderGenericCard(locale);
  }

  const preview = buildPublicationOpenGraphPreview(publication, language);
  return renderPublicationOpenGraphCard(preview);
}

/**
 * Generates the Open Graph image response for site, dictionary, grammar, and
 * publication previews based on the request query parameters.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = normalizeOpenGraphCardType(searchParams.get("type"));
  const id = searchParams.get("id");
  const slug = searchParams.get("slug");
  const locale = searchParams.get("locale") ?? "en";
  const antinoouFont = await antinoouFontPromise;
  let imageContent = renderGenericCard(locale);

  if (type === "entry" && id) {
    imageContent = renderEntryCard(id, locale);
  } else if (type === "lesson" && slug) {
    imageContent = renderLessonCard(slug, locale);
  } else if (type === "publication" && id) {
    imageContent = renderPublicationCard(id, locale);
  }

  return new ImageResponse(imageContent, {
    fonts: [
      {
        name: "Antinoou",
        data: antinoouFont,
        style: "normal",
        weight: 400,
      },
    ],
    headers: {
      "Cache-Control":
        "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400",
    },
    width: 1200,
    height: 630,
  });
}
