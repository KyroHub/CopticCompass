import { expect, test } from "@playwright/test";

test("publication catalog defaults to Most Popular order, renders ceremonial placeholders, and syncs URL search state", async ({
  page,
}) => {
  await page.goto("/nl/publications");

  await expect(
    page.getByRole("heading", { level: 1, name: "Publicaties" }),
  ).toBeVisible();

  const orderedHeadings = await page.locator("main h2").allTextContents();
  expect(orderedHeadings.slice(0, 6)).toEqual([
    "Parallel Paradigms of Bohairic and Sahidic Coptic",
    "Complex Verb Constructions in Coptic",
    "Coptic Compass",
    "The Bohairic Coptic Alphabet",
    "The Holy Bible in Bohairic Coptic",
    "Coptic Tales and Legends",
  ]);

  const firstRowTitles = [
    "Parallel Paradigms of Bohairic and Sahidic Coptic",
    "Complex Verb Constructions in Coptic",
    "Coptic Compass",
  ];
  const titleTopPositions = await Promise.all(
    firstRowTitles.map((title) =>
      page
        .getByRole("heading", { level: 2, name: title })
        .evaluate((element) => Math.round(element.getBoundingClientRect().top)),
    ),
  );
  expect(new Set(titleTopPositions).size).toBe(1);

  const grammarTile = page.getByRole("link", {
    name: /Inleiding tot het Bohairisch Koptisch/,
  });
  await expect(grammarTile).toContainText("Basisgrammatica");
  await expect(grammarTile).toContainText("Te verschijnen");
  await expect(grammarTile).toContainText("Deel I · 2027");
  await expect(grammarTile.getByText("Boek", { exact: true })).toHaveCount(0);

  const lexiconTile = page.getByRole("link", {
    name: /Bohairisch–Nederlands Woordenboek/,
  });
  await expect(lexiconTile).toContainText(
    "Een Beknopt Lexicon van het Koptisch",
  );
  await expect(
    lexiconTile.getByRole("img", {
      name: /Voorlopig voorplat van Bohairisch–Nederlands Woordenboek/,
    }),
  ).toBeVisible();

  const ppTile = page.getByRole("link", {
    name: /Parallel Paradigms of Bohairic and Sahidic Coptic/,
  });
  await expect(ppTile.getByText("Gepubliceerd", { exact: true })).toHaveCount(
    0,
  );

  const bibleTile = page.getByRole("link", {
    name: /The Holy Bible in Bohairic Coptic/,
  });
  await expect(bibleTile).toContainText("Geblokkeerd");
  await expect(bibleTile).toContainText("Redacteur · SSACS, Coptic Compass");
  await expect(bibleTile).toContainText("2026 · Paperback");

  const monographTile = page.getByRole("link", {
    name: /An Initiative for Coptic Revival/,
  });
  await expect(monographTile).toContainText("Open access");
  await expect(monographTile).toContainText("2026 · Paperback · E-book");

  const worksheetTile = page.getByRole("link", {
    name: /The Bohairic Coptic Alphabet/,
  });
  await expect(worksheetTile).toContainText("Open access");
  await expect(worksheetTile).toContainText("Lesmateriaal · 2026 · PDF (A4)");

  const search = page.getByRole("searchbox", {
    name: "Titel, auteur, ISBN, DOI",
  });
  await search.fill("9798397143721");
  await expect(page).toHaveURL(/q=9798397143721/);
  await expect(
    page.getByRole("link", {
      name: /Inleiding tot het Bohairisch Koptisch/,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Parallel Paradigms/ }),
  ).toHaveCount(0);

  await search.fill("10.5281/zenodo.25167682");
  await expect(
    page.getByRole("link", {
      name: /An Initiative for Coptic Revival/,
    }),
  ).toBeVisible();

  await search.fill("0009-0006-1495-2127");
  await expect(
    page.getByRole("link", {
      name: /The Bohairic Coptic Alphabet/,
    }),
  ).toBeVisible();

  await search.fill("Jacques van der Vliet");
  await expect(
    page.getByRole("link", {
      name: /Inleiding tot het Bohairisch Koptisch/,
    }),
  ).toBeVisible();

  await search.fill("");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("radio", { name: /Lesmateriaal/ }).click();
  await expect(page).toHaveURL(/type=teaching-resource/);
  await expect(
    page.getByRole("link", { name: /The Bohairic Coptic Alphabet/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Parallel Paradigms/ }),
  ).toHaveCount(0);
});

test("grammar publication exposes lightbox gallery, unified colophon specifications, credits, catalog data, and rights", async ({
  page,
}) => {
  await page.goto("/nl/publications/basisgrammatica-bohairisch-koptisch");

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Inleiding tot het Bohairisch Koptisch",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Basisgrammatica", { exact: true }),
  ).toBeVisible();
  const gallery = page.getByRole("region", {
    name: "Publicatieafbeeldingen",
  });
  await expect(
    gallery.getByRole("img", {
      name: /Voorkant van Inleiding tot het Bohairisch Koptisch/,
    }),
  ).toBeVisible();
  await gallery
    .getByRole("button", { name: "Achterkant", exact: true })
    .click();
  await expect(
    gallery.getByRole("img", {
      name: /Achterkant van Inleiding tot het Bohairisch Koptisch/,
    }),
  ).toBeVisible();
  await gallery.getByRole("button", { name: "3D", exact: true }).click();
  await expect(
    gallery.getByRole("img", {
      name: /Driedimensionale paperbackmock-up/,
    }),
  ).toBeVisible();

  await gallery.getByRole("button", { name: "Afbeelding vergroten" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Weergave sluiten" }).click();
  await expect(dialog).toHaveCount(0);

  await expect(
    page.getByText("Te verschijnen", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Paperback — Amazon.nl" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Ontvang boekupdates" }),
  ).toHaveAttribute("href", "/nl/communications/preferences");

  const detailsDisclosure = page
    .locator("details")
    .filter({ hasText: "Publicatiegegevens" });
  await expect(detailsDisclosure).toHaveAttribute("open", "");
  await expect(detailsDisclosure.locator("summary")).toContainText(
    "Eerste editie · 2027 · Paperback, Hardcover",
  );
  await expect(page.getByText("9798397143721", { exact: true })).toBeVisible();
  await expect(page.getByText("9798863142357", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Antwerpen, België", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Koninklijke Bibliotheek van België/ }),
  ).toHaveAttribute(
    "href",
    "https://opac.kbr.be/LIBRARY/doc/SYRACUSE/22087911",
  );
  await expect(page.getByText("Jacques van der Vliet").first()).toBeVisible();
  await expect(page.getByText("Mina Anton").first()).toBeVisible();
  await expect(
    page.getByText("© 2026 Kyrillos Wannes · Alle rechten voorbehouden"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Neem contact op met de uitgever" }),
  ).toHaveAttribute("href", "/nl/contact");
});

test("Parallel Paradigms, Complex Verb Constructions, and Initiative booklet frame print vs preview vs open-access links and citations", async ({
  page,
}) => {
  await page.goto("/en/publications/parallel-paradigms-coptic");

  await expect(page.getByText("Print editions", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Excerpts & repository previews", { exact: true }),
  ).toBeVisible();

  const ppDetails = page
    .locator("details")
    .filter({ hasText: "Publication details" });
  await expect(ppDetails).toHaveAttribute("open", "");
  await expect(ppDetails.locator("summary")).toContainText(
    "First edition · 2026 · Paperback, Hardcover",
  );
  await expect(page.getByText("9798184913094", { exact: true })).toBeVisible();
  await expect(page.getByText("9798194045839", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Paperback — Amazon.com" }),
  ).toHaveAttribute("href", "https://www.amazon.com/dp/B0H882L1T2");
  await expect(
    page.getByRole("link", { name: "Hardcover — Amazon.com" }),
  ).toHaveAttribute("href", "https://www.amazon.com/dp/B0HGBSNDPS");
  await expect(
    page.getByRole("link", { name: "Academia.edu", exact: true }),
  ).toHaveAttribute("href", "https://www.academia.edu/172769265");
  await expect(
    page.getByRole("link", { name: "Zenodo", exact: true }),
  ).toHaveAttribute("href", "https://doi.org/10.5281/zenodo.24220084");
  await expect(
    page.getByRole("link", { name: "ResearchGate", exact: true }),
  ).toHaveAttribute(
    "href",
    "https://www.researchgate.net/publication/418991228",
  );

  await page.getByRole("button", { name: "Cite", exact: true }).click();
  await expect(
    page.getByText(/Wannes, K\. \(2026\)\. Parallel Paradigms/),
  ).toBeVisible();

  await page.goto("/en/publications/complex-verb-constructions-coptic");

  await expect(page.getByText("Published", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Book", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Research Article", { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText("9798857492116", { exact: true })).toBeVisible();
  await expect(page.getByText("9798162327233", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Paperback — Amazon.com" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Hardcover — Amazon.com" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Academia.edu", exact: true }),
  ).toHaveAttribute("href", "https://www.academia.edu/183148762");
  await expect(
    page.getByRole("link", { name: "Zenodo", exact: true }),
  ).toHaveAttribute("href", "https://doi.org/10.5281/zenodo.24942013");
  await expect(
    page.getByRole("link", { name: "ResearchGate", exact: true }),
  ).toHaveAttribute(
    "href",
    "https://www.researchgate.net/publication/418990391",
  );

  await page.goto(
    "/en/publications/coptic-compass-initiative-for-coptic-revival",
  );
  await expect(
    page.getByText("Full open-access digital edition", { exact: true }),
  ).toBeVisible();
  const monographGallery = page.getByRole("region", {
    name: "Publication images",
  });
  await monographGallery
    .getByRole("button", { name: "3D", exact: true })
    .click();
  await expect(
    monographGallery.getByRole("img", {
      name: "Three-dimensional paperback mockup of Coptic Compass: An Initiative for Coptic Revival",
    }),
  ).toBeVisible();

  await page.goto("/en/publications/bohairic-coptic-alphabet-worksheet");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "The Bohairic Coptic Alphabet",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Open Access", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText("Teaching resource", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", {
      name: "Kyrillos Wannes — ORCID 0009-0006-1495-2127",
    }),
  ).toHaveAttribute("href", "https://orcid.org/0009-0006-1495-2127");
  await expect(
    page.getByRole("link", { name: "Academia.edu", exact: true }),
  ).toHaveAttribute("href", "https://www.academia.edu/185042051");

  const worksheetGallery = page.getByRole("region", {
    name: "Publication images",
  });
  await worksheetGallery.getByRole("button", { name: /Page 2/ }).click();
  await expect(
    worksheetGallery.getByRole("img", {
      name: /Page 2 of The Bohairic Coptic Alphabet/,
    }),
  ).toBeVisible();

  await expect(page.getByText("210 × 297 mm", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      "© 2026 Kyrillos Wannes · Open access — free for personal and classroom study",
    ),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Lesson 01/ })).toHaveAttribute(
    "href",
    "/en/grammar/lesson-1",
  );
});

test("rich publication details stay collapsed by default on mobile and do not introduce horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nl/publications/basisgrammatica-bohairisch-koptisch");

  const detailsDisclosure = page
    .locator("details")
    .filter({ hasText: "Publicatiegegevens" });
  const detailsSummary = detailsDisclosure.locator("summary");
  await expect(detailsSummary).toBeVisible();
  await expect(detailsDisclosure).not.toHaveAttribute("open", "");
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await detailsSummary.click();
  await expect(detailsDisclosure).toHaveAttribute("open", "");
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});
