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

/**
 * Validates identifiers, edition structure, dimensions, dates, and public URLs
 * for the complete in-repo catalog without inflating the client bundle.
 */
export function validatePublications(catalog: readonly Publication[]) {
  const errors: string[] = [];
  const publicationIds = new Set<string>();
  const imageOwners = new Map<string, string>();
  const isbnOwners = new Map<string, string>();

  for (const publication of catalog) {
    if (publicationIds.has(publication.id)) {
      errors.push(`Duplicate publication id: ${publication.id}`);
    }
    publicationIds.add(publication.id);

    if (
      publication.publisher?.url &&
      !isValidPublicUrl(publication.publisher.url)
    ) {
      errors.push(
        `${publication.id}: invalid publisher URL ${publication.publisher.url}`,
      );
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
          format.dimensions &&
          [
            format.dimensions.width,
            format.dimensions.thickness,
            format.dimensions.height,
          ].some((dimension) => dimension <= 0)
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

    for (const record of publication.catalogRecords ?? []) {
      if (!isValidPublicUrl(record.url)) {
        errors.push(`${publication.id}: invalid catalog URL ${record.url}`);
      }
    }
  }

  return errors;
}
