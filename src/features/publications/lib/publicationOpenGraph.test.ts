import { describe, expect, it } from "vitest";

import {
  buildPublicationOpenGraphImageUrl,
  buildPublicationOpenGraphPreview,
} from "./publicationOpenGraph";
import { getPublicationById, publications } from "./publications";

describe("publication Open Graph helpers", () => {
  it("builds a versioned publication-specific Open Graph image URL", () => {
    expect(
      buildPublicationOpenGraphImageUrl(
        "holy-bible-coptic",
        "en",
        "https://example.com",
      ),
    ).toBe(
      "https://example.com/api/og?type=publication&locale=en&id=holy-bible-coptic&v=4",
    );
  });

  it("keeps title, subtitle, and volume distinct across all catalog works", () => {
    for (const publication of publications) {
      const preview = buildPublicationOpenGraphPreview(publication, "en");
      expect(preview.title, publication.id).not.toContain(":");
      if (preview.subtitle) {
        expect(preview.subtitle, publication.id).not.toMatch(
          /\b(?:volume|vol\.|deel)\b/i,
        );
      }
    }

    const bible = getPublicationById("holy-bible-coptic")!;
    const biblePreview = buildPublicationOpenGraphPreview(bible, "en");

    expect(biblePreview.eyebrow).toBe("Publications");
    expect(biblePreview.footerLabel).toBe("Coptic Compass • Publications");
    expect(biblePreview.statusLabel).toBe("Blocked");
    expect(biblePreview.statusTone).toBe("danger");
    expect(biblePreview.languageLabel).toBe("COP · Book · 2026");
    expect(biblePreview.attribution).toBe("Editor · SSACS, Coptic Compass");
    expect(biblePreview.title).toBe("The Holy Bible in Bohairic Coptic");
    expect(biblePreview.subtitle).toBe(
      "Old and New Testaments According to the Canon of the Coptic Orthodox Church",
    );
    expect(biblePreview.volumeLabel).toBeUndefined();

    const grammar = getPublicationById("basisgrammatica-bohairisch-koptisch")!;
    const grammarPreview = buildPublicationOpenGraphPreview(grammar, "nl");

    expect(grammarPreview.title).toBe("Inleiding tot het Bohairisch Koptisch");
    expect(grammarPreview.subtitle).toBe("Basisgrammatica");
    expect(grammarPreview.volumeLabel).toBe("Deel I");
    expect(grammarPreview.languageLabel).toBe("NL · Boek · 2027");

    const cvcc = getPublicationById("complex-verb-constructions-coptic")!;
    const cvccPreview = buildPublicationOpenGraphPreview(cvcc, "en");

    expect(cvccPreview.title).toBe("Complex Verb Constructions in Coptic");
    expect(cvccPreview.subtitle).toBe(
      "Lexical and Morphological Perspectives from Bohairic and Sahidic",
    );
    expect(cvccPreview.title).not.toContain(cvccPreview.subtitle!);
    expect(cvccPreview.statusLabel).toBe("Available now");
    expect(cvccPreview.statusTone).toBe("primary");
    expect(cvccPreview.summary.length).toBeLessThanOrEqual(135);

    const booklet = getPublicationById(
      "coptic-compass-initiative-for-coptic-revival",
    )!;
    const bookletPreview = buildPublicationOpenGraphPreview(booklet, "nl");

    expect(bookletPreview.title).toBe("Coptic Compass");
    expect(bookletPreview.subtitle).toBe("An Initiative for Coptic Revival");
    expect(bookletPreview.statusLabel).toBe("Open access");
    expect(bookletPreview.statusTone).toBe("coptic");

    const worksheet = getPublicationById("bohairic-coptic-alphabet-worksheet")!;
    const worksheetEnPreview = buildPublicationOpenGraphPreview(
      worksheet,
      "en",
    );
    const worksheetNlPreview = buildPublicationOpenGraphPreview(
      worksheet,
      "nl",
    );
    expect(worksheetEnPreview.title).toBe("The Bohairic Coptic Alphabet");
    expect(worksheetEnPreview.subtitle).toBe(
      "Handwriting and Letter-Tracing Worksheet",
    );
    expect(worksheetEnPreview.statusLabel).toBe("Open Access");
    expect(worksheetEnPreview.statusTone).toBe("coptic");
    expect(worksheetEnPreview.languageLabel).toBe(
      "EN · Teaching resource · 2026",
    );
    expect(worksheetNlPreview.languageLabel).toBe("EN · Lesmateriaal · 2026");

    const tales = getPublicationById("tales-and-legends-reader")!;
    const talesPreview = buildPublicationOpenGraphPreview(tales, "en");

    expect(talesPreview.title).toBe("Coptic Tales and Legends");
    expect(talesPreview.subtitle).toBe("A Parallel Bohairic–English Reader");
    expect(talesPreview.volumeLabel).toBe("Vol. I");
    expect(talesPreview.statusLabel).toBe("Forthcoming");
    expect(talesPreview.statusTone).toBe("neutral");
    expect(talesPreview.attribution).toBe(
      "Editor & translator · Kyrillos Wannes",
    );
    expect(talesPreview.languageLabel).toBe("EN · Book · 2027");

    const curriculum = getPublicationById("speak-with-us-coptic-curriculum")!;
    const curriculumPreview = buildPublicationOpenGraphPreview(
      curriculum,
      "en",
    );

    expect(curriculumPreview.title).toBe("Speak with Us");
    expect(curriculumPreview.subtitle).toBe("A Bohairic Coptic Curriculum");
    expect(curriculumPreview.attribution).toBe("Translator · Kyrillos Wannes");
  });
});
