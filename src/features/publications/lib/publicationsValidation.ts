import { getPublicationImage, type Publication } from "./publications";

function isValidPublicUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function isValidInternalOrPublicUrl(value: string) {
  if (value.startsWith("/") && !value.startsWith("//")) {
    return !value.includes("..") && !value.includes("\\");
  }

  return isValidPublicUrl(value);
}

function isValidPublicationDate(value: string) {
  const match =
    /^(\d{4})(?:-(0[1-9]|1[0-2]))?(?:-(0[1-9]|[12]\d|3[01]))?$/.exec(value);
  if (!match) {
    return false;
  }

  const [, yearText, monthText, dayText] = match;
  if (!monthText || !dayText) {
    return true;
  }

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isValidIsbn13(value: string) {
  if (!/^\d{13}$/.test(value)) {
    return false;
  }

  const digits = Array.from(value, Number);
  const checksum = digits
    .slice(0, 12)
    .reduce((total, digit, index) => total + digit * (index % 2 ? 3 : 1), 0);
  return (10 - (checksum % 10)) % 10 === digits[12];
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidDoi(value: string) {
  return /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i.test(value);
}

function isValidOrcid(value: string) {
  if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(value)) {
    return false;
  }

  const compact = value.replaceAll("-", "");
  let total = 0;
  for (const digitChar of compact.slice(0, 15)) {
    total = (total + Number(digitChar)) * 2;
  }
  const remainder = total % 11;
  const result = (12 - remainder) % 11;
  const expectedCheckDigit = result === 10 ? "X" : String(result);
  return compact[15] === expectedCheckDigit;
}

/**
 * Validates identifiers, edition structure, dimensions, dates, and public URLs
 * for the complete in-repo catalog without inflating the client bundle.
 */
export function validatePublications(catalog: readonly Publication[]) {
  const errors: string[] = [];
  const publicationIds = new Set<string>();
  const popularityRanks = new Map<number, string>();
  const imageOwners = new Map<string, string>();
  const isbnOwners = new Map<string, string>();
  const doiOwners = new Map<string, string>();

  for (const publication of catalog) {
    if (publicationIds.has(publication.id)) {
      errors.push(`Duplicate publication id: ${publication.id}`);
    }
    publicationIds.add(publication.id);

    if (
      !Number.isInteger(publication.popularityRank) ||
      publication.popularityRank <= 0
    ) {
      errors.push(
        `${publication.id}: popularityRank must be a positive integer`,
      );
    } else {
      const existingRankOwner = popularityRanks.get(publication.popularityRank);
      if (existingRankOwner) {
        errors.push(
          `Duplicate popularityRank ${publication.popularityRank}: ${existingRankOwner} and ${publication.id}`,
        );
      } else {
        popularityRanks.set(publication.popularityRank, publication.id);
      }
    }

    if (
      !publication.description.en.trim() ||
      !publication.description.nl.trim()
    ) {
      errors.push(
        `${publication.id}: English and Dutch descriptions are required`,
      );
    }

    if (
      publication.availabilityNotice &&
      (!publication.availabilityNotice.note.en.trim() ||
        !publication.availabilityNotice.note.nl.trim())
    ) {
      errors.push(
        `${publication.id}: availabilityNotice requires English and Dutch notes`,
      );
    }

    if (publication.doi !== undefined) {
      if (!isValidDoi(publication.doi)) {
        errors.push(`${publication.id}: invalid DOI ${publication.doi}`);
      } else {
        const normalizedDoi = publication.doi.toLowerCase();
        const existingDoiOwner = doiOwners.get(normalizedDoi);
        if (existingDoiOwner) {
          errors.push(
            `Duplicate DOI ${publication.doi}: ${existingDoiOwner} and ${publication.id}`,
          );
        } else {
          doiOwners.set(normalizedDoi, publication.id);
        }
      }
    }

    if (
      publication.publisher?.url &&
      !isValidPublicUrl(publication.publisher.url)
    ) {
      errors.push(
        `${publication.id}: invalid publisher URL ${publication.publisher.url}`,
      );
    }

    for (const contributor of publication.contributors ?? []) {
      if (contributor.orcid !== undefined && !isValidOrcid(contributor.orcid)) {
        errors.push(
          `${publication.id}/${contributor.name}: invalid ORCID ${contributor.orcid}`,
        );
      }
    }

    const permissionsContact = publication.rights?.permissionsContact;
    if (
      permissionsContact?.url &&
      !isValidInternalOrPublicUrl(permissionsContact.url)
    ) {
      errors.push(
        `${publication.id}: invalid permissions URL ${permissionsContact.url}`,
      );
    }
    if (permissionsContact?.email && !isValidEmail(permissionsContact.email)) {
      errors.push(
        `${publication.id}: invalid permissions email ${permissionsContact.email}`,
      );
    }

    const editionIds = new Set<string>();
    const publicationFormatIds = new Set<string>();
    for (const edition of publication.editions ?? []) {
      if (editionIds.has(edition.id)) {
        errors.push(`${publication.id}: duplicate edition id ${edition.id}`);
      }
      editionIds.add(edition.id);

      if (
        edition.publicationDate &&
        !isValidPublicationDate(edition.publicationDate)
      ) {
        errors.push(
          `${publication.id}/${edition.id}: invalid publication date ${edition.publicationDate}`,
        );
      }

      const formatIds = new Set<string>();
      for (const format of edition.formats) {
        if (formatIds.has(format.id)) {
          errors.push(
            `${publication.id}/${edition.id}: duplicate format id ${format.id}`,
          );
        }
        formatIds.add(format.id);
        publicationFormatIds.add(format.id);

        if (format.isbn13 && !isValidIsbn13(format.isbn13)) {
          errors.push(
            `${publication.id}/${edition.id}/${format.id}: invalid ISBN-13 ${format.isbn13}`,
          );
        }

        if (format.isbn13) {
          const existingOwner = isbnOwners.get(format.isbn13);
          if (existingOwner) {
            errors.push(
              `Duplicate ISBN-13 ${format.isbn13}: ${existingOwner} and ${publication.id}/${edition.id}/${format.id}`,
            );
          } else {
            isbnOwners.set(
              format.isbn13,
              `${publication.id}/${edition.id}/${format.id}`,
            );
          }
        }

        if (
          format.pageCount !== undefined &&
          (!Number.isInteger(format.pageCount) || format.pageCount <= 0)
        ) {
          errors.push(
            `${publication.id}/${edition.id}/${format.id}: pageCount must be a positive integer`,
          );
        }

        if (
          format.dimensions &&
          (format.dimensions.width <= 0 ||
            format.dimensions.height <= 0 ||
            (format.dimensions.thickness !== undefined &&
              format.dimensions.thickness <= 0))
        ) {
          errors.push(
            `${publication.id}/${edition.id}/${format.id}: dimensions must be positive`,
          );
        }

        for (const link of format.links ?? []) {
          if (!isValidPublicUrl(link.url)) {
            errors.push(
              `${publication.id}/${edition.id}/${format.id}: invalid URL ${link.url}`,
            );
          }
        }
      }
    }

    const imageIds = new Set<string>();
    for (const image of publication.images ?? []) {
      if (imageIds.has(image.id)) {
        errors.push(`${publication.id}: duplicate image id ${image.id}`);
      }
      imageIds.add(image.id);

      const existingOwner = imageOwners.get(image.src);
      if (existingOwner) {
        errors.push(
          `Duplicate publication image ${image.src}: ${existingOwner} and ${publication.id}/${image.id}`,
        );
      } else {
        imageOwners.set(image.src, `${publication.id}/${image.id}`);
      }

      if (
        !image.src.startsWith(`/publications/${publication.id}/`) ||
        image.src.includes("..") ||
        image.src.includes("\\")
      ) {
        errors.push(
          `${publication.id}/${image.id}: image must be stored under /publications/${publication.id}/`,
        );
      }

      if (image.width <= 0 || image.height <= 0) {
        errors.push(
          `${publication.id}/${image.id}: image dimensions must be positive`,
        );
      }

      if (!image.alt.en || !image.alt.nl) {
        errors.push(
          `${publication.id}/${image.id}: English and Dutch alt text are required`,
        );
      }

      if (image.label && (!image.label.en?.trim() || !image.label.nl?.trim())) {
        errors.push(
          `${publication.id}/${image.id}: English and Dutch image labels are required`,
        );
      }

      if (image.editionId && !editionIds.has(image.editionId)) {
        errors.push(
          `${publication.id}/${image.id}: unknown edition id ${image.editionId}`,
        );
      }

      if (image.formatId && !publicationFormatIds.has(image.formatId)) {
        errors.push(
          `${publication.id}/${image.id}: unknown format id ${image.formatId}`,
        );
      }
    }

    if (
      publication.status === "published" &&
      !getPublicationImage(publication, "front-cover")
    ) {
      errors.push(`${publication.id}: published works require a front cover`);
    }

    for (const link of publication.links ?? []) {
      if (!isValidPublicUrl(link.url)) {
        errors.push(`${publication.id}: invalid URL ${link.url}`);
      }
    }

    const repositoryPlatforms = new Set<string>();
    for (const repository of publication.repositories ?? []) {
      if (repositoryPlatforms.has(repository.platform)) {
        errors.push(
          `${publication.id}: duplicate repository platform ${repository.platform}`,
        );
      }
      repositoryPlatforms.add(repository.platform);

      if (!isValidPublicUrl(repository.url)) {
        errors.push(
          `${publication.id}/${repository.platform}: invalid repository URL ${repository.url}`,
        );
      }
    }

    for (const record of publication.catalogRecords ?? []) {
      if (!isValidPublicUrl(record.url)) {
        errors.push(`${publication.id}: invalid catalog URL ${record.url}`);
      }
    }

    const reviewIds = new Set<string>();
    for (const review of publication.reviews ?? []) {
      if (reviewIds.has(review.id)) {
        errors.push(`${publication.id}: duplicate review id ${review.id}`);
      }
      reviewIds.add(review.id);

      if (!review.author.trim()) {
        errors.push(
          `${publication.id}/${review.id}: review author is required`,
        );
      }

      if (!/^[A-Z]{2}$/.test(review.countryCode)) {
        errors.push(
          `${publication.id}/${review.id}: invalid review country code ${review.countryCode}`,
        );
      }

      if (!review.title.trim()) {
        errors.push(`${publication.id}/${review.id}: review title is required`);
      }

      if (
        !Number.isInteger(review.rating) ||
        review.rating < 1 ||
        review.rating > 5
      ) {
        errors.push(
          `${publication.id}/${review.id}: review rating must be an integer between 1 and 5`,
        );
      }

      if (!isValidPublicationDate(review.date)) {
        errors.push(
          `${publication.id}/${review.id}: invalid review date ${review.date}`,
        );
      }

      if (review.blocks.length === 0) {
        errors.push(
          `${publication.id}/${review.id}: review must contain at least one content block`,
        );
      }

      for (const block of review.blocks) {
        if (block.type === "paragraph" && !block.text.trim()) {
          errors.push(
            `${publication.id}/${review.id}: review paragraph cannot be empty`,
          );
        }
        if (
          block.type === "list" &&
          (block.items.length === 0 || block.items.some((item) => !item.trim()))
        ) {
          errors.push(
            `${publication.id}/${review.id}: review list must contain non-empty items`,
          );
        }
      }
    }
  }

  for (const publication of catalog) {
    const seenRelated = new Set<string>();
    for (const relatedId of publication.relatedIds ?? []) {
      if (relatedId === publication.id) {
        errors.push(`${publication.id}: relatedIds cannot reference itself`);
      } else if (seenRelated.has(relatedId)) {
        errors.push(
          `${publication.id}: duplicate related publication id ${relatedId}`,
        );
      } else if (!publicationIds.has(relatedId)) {
        errors.push(
          `${publication.id}: unknown related publication id ${relatedId}`,
        );
      }
      seenRelated.add(relatedId);
    }
  }

  return errors;
}
