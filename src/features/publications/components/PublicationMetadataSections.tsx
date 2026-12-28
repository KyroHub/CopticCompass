"use client";

import { ArrowUpRight, Check, ChevronDown, Copy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { SurfacePanel } from "@/components/SurfacePanel";
import {
  formatPublicationDate,
  formatPublicationDimensions,
  getLocalizedPublicationText,
  getOrcidUrl,
  getPublicationBindingLabel,
  getPublicationBindings,
  getPublicationDoiUrl,
  getPublicationKind,
  getPublicationKindLabel,
  getPublicationLanguageLabel,
  getPublicationPlaceLabel,
  getPublicationPrimaryAttribution,
  getPublicationVolumeLabel,
  type Publication,
  type PublicationContributorRole,
} from "@/features/publications/lib/publications";
import { cx } from "@/lib/classes";
import type { TranslationKey } from "@/lib/i18n";
import { getLocalizedPath } from "@/lib/locale";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { Language } from "@/types/i18n";

type Translate = (key: TranslationKey) => string;

type PublicationMetadataProps = {
  language: Language;
  publication: Publication;
  t: Translate;
};

const CONTRIBUTOR_ROLE_KEYS: Record<
  PublicationContributorRole,
  TranslationKey
> = {
  author: "publications.role.author",
  editor: "publications.role.editor",
  compiler: "publications.role.compiler",
  illustrator: "publications.role.illustrator",
  foreword: "publications.role.foreword",
  "cover-design": "publications.role.coverDesign",
  typesetting: "publications.role.typesetting",
  translator: "publications.role.translator",
};

type GroupedContributorCredit = {
  description: string;
  key: string;
  name: string;
  orcid?: string;
  roleLabel: string;
};

export function OrcidBadgeLink({
  name,
  orcid,
}: {
  name: string;
  orcid: string;
}) {
  return (
    <a
      href={getOrcidUrl(orcid)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${name} — ORCID ${orcid}`}
      title={`ORCID ${orcid}`}
      className="ml-1.5 inline-flex h-4 w-4 shrink-0 translate-y-[-0.5px] items-center justify-center rounded-full align-middle transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
    >
      <svg viewBox="0 0 256 256" className="h-4 w-4" aria-hidden="true">
        <circle cx="128" cy="128" r="128" fill="#A6CE39" />
        <path
          fill="#FFFFFF"
          d="M86.3 186.2H70.9V79.1h15.4v107.1zM108.9 79.1h41.6c39.6 0 57 28.3 57 53.6 0 27.5-21.5 53.6-56.8 53.6h-41.8V79.1zm15.4 93.3h24.5c34.9 0 42.9-26.5 42.9-39.7C191.7 111.2 178 93 148 93h-23.7v79.4zM88.7 56.8c0 5.5-4.5 10.1-10.1 10.1s-10.1-4.6-10.1-10.1c0-5.6 4.5-10.1 10.1-10.1s10.1 4.6 10.1 10.1z"
        />
      </svg>
    </a>
  );
}

function CopyValueButton({
  copiedLabel,
  label,
  value,
}: {
  copiedLabel: string;
  label: string;
  value: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      aria-label={copied ? copiedLabel : label}
      title={copied ? copiedLabel : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
        } catch {
          // Clipboard permission unavailable
        }
      }}
      className={cx(
        "inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35",
        copied
          ? "border-coptic/35 bg-coptic-soft text-coptic"
          : "border-line bg-surface text-muted hover:border-accent/40 hover:text-ink",
      )}
    >
      {copied ? (
        <Check className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Copy className="h-3 w-3" aria-hidden="true" />
      )}
    </button>
  );
}

function MetadataItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-widest text-muted">
        {label}
      </dt>
      <dd className="mt-1.5 text-sm font-semibold leading-6 text-ink sm:text-base">
        {value}
      </dd>
    </div>
  );
}

function joinRoleLabels(labels: readonly string[]) {
  if (labels.length <= 1) {
    return labels[0] ?? "";
  }

  return `${labels.slice(0, -1).join(", ")} & ${labels[labels.length - 1]}`;
}

function buildSupportingCredits(
  publication: Publication,
  language: Language,
  t: Translate,
): GroupedContributorCredit[] {
  const primaryAttribution = getPublicationPrimaryAttribution(
    publication,
    language,
  );
  const primaryNames = new Set(
    primaryAttribution
      ? primaryAttribution.contributors.map((contributor) => contributor.name)
      : [],
  );
  const primaryRoles = new Set(primaryAttribution?.roles ?? []);

  const secondaryContributors = (publication.contributors ?? []).filter(
    (contributor) =>
      !(
        primaryNames.has(contributor.name) && primaryRoles.has(contributor.role)
      ),
  );
  const grouped = new Map<
    string,
    {
      description: string;
      name: string;
      orcid?: string;
      roles: PublicationContributorRole[];
    }
  >();

  for (const contributor of secondaryContributors) {
    const description = getLocalizedPublicationText(
      contributor.description,
      language,
      publication.lang,
    );
    const existing = grouped.get(contributor.name);

    if (existing) {
      if (!existing.roles.includes(contributor.role)) {
        existing.roles.push(contributor.role);
      }
      if (!existing.description && description) {
        existing.description = description;
      }
      if (!existing.orcid && contributor.orcid) {
        existing.orcid = contributor.orcid;
      }
    } else {
      grouped.set(contributor.name, {
        description,
        name: contributor.name,
        ...(contributor.orcid ? { orcid: contributor.orcid } : {}),
        roles: [contributor.role],
      });
    }
  }

  return Array.from(grouped.values()).map((entry) => ({
    description: entry.description,
    key: `${entry.name}-${entry.roles.join("-")}`,
    name: entry.name,
    ...(entry.orcid ? { orcid: entry.orcid } : {}),
    roleLabel: joinRoleLabels(
      entry.roles.map((role, index) => {
        const label = t(CONTRIBUTOR_ROLE_KEYS[role]);
        return index === 0 ? label : label.toLocaleLowerCase(language);
      }),
    ),
  }));
}

function isExternalThirdPartyPublisherUrl(url: string | undefined) {
  if (!url) {
    return false;
  }

  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return (
      hostname !== "copticcompass.com" &&
      !hostname.endsWith(".copticcompass.com")
    );
  } catch {
    return false;
  }
}

export function PublicationSpecificationsPanel({
  language,
  publication,
  t,
}: PublicationMetadataProps) {
  const isDesktopViewport = useMediaQuery("(min-width: 1024px)");
  const [userOpenOverride, setUserOpenOverride] = useState<boolean | null>(
    null,
  );
  const isOpen = userOpenOverride ?? isDesktopViewport;

  const firstEdition = publication.editions?.[0];
  const formatsWithSpecs = (publication.editions ?? []).flatMap((edition) =>
    edition.formats.filter((format) =>
      Boolean(format.isbn13 || format.pageCount || format.dimensions),
    ),
  );
  const supportingCredits = buildSupportingCredits(publication, language, t);
  const fields: Array<{ key: string; label: string; value: ReactNode }> = [];

  let editionSummary = "";
  let placeLabel = "";
  if (firstEdition) {
    const statement = getLocalizedPublicationText(
      firstEdition.statement,
      language,
      publication.lang,
    );
    const formattedDate = firstEdition.publicationDate
      ? formatPublicationDate(firstEdition.publicationDate, language)
      : "";
    editionSummary = [statement, formattedDate].filter(Boolean).join(" · ");
    if (firstEdition.publicationPlace) {
      placeLabel = getPublicationPlaceLabel(
        firstEdition.publicationPlace,
        language,
        publication.lang,
      );
    }
  }

  const bindingDigest = getPublicationBindings(publication)
    .map((binding) => getPublicationBindingLabel(binding, language))
    .join(", ");
  const summaryDigest = [editionSummary, bindingDigest]
    .filter(Boolean)
    .join(" · ");

  if (publication.publisher) {
    const showExternalPublisherLink = isExternalThirdPartyPublisherUrl(
      publication.publisher.url,
    );
    fields.push({
      key: "publisher",
      label: t("publications.publisher"),
      value:
        showExternalPublisherLink && publication.publisher.url ? (
          <a
            href={publication.publisher.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-accent-strong hover:underline dark:text-accent"
          >
            {publication.publisher.name}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        ) : (
          publication.publisher.name
        ),
    });
  }

  if (placeLabel) {
    fields.push({
      key: "publication-place",
      label: t("publications.publicationPlace"),
      value: placeLabel,
    });
  }

  if (editionSummary) {
    fields.push({
      key: "edition",
      label: t("publications.edition"),
      value: editionSummary,
    });
  }

  const kind = getPublicationKind(publication);
  if (kind !== "book") {
    fields.push({
      key: "kind",
      label: t("publications.type"),
      value: getPublicationKindLabel(kind, language),
    });
  }

  const volumeLabel = getPublicationVolumeLabel(publication, language);
  if (volumeLabel) {
    fields.push({
      key: "volume",
      label: t("publications.volume"),
      value: volumeLabel,
    });
  }

  fields.push({
    key: "language",
    label: t("publications.language"),
    value: getPublicationLanguageLabel(publication.lang, language),
  });

  if (publication.doi) {
    const doiUrl = getPublicationDoiUrl(publication.doi);
    fields.push({
      key: "doi",
      label: t("publications.doi"),
      value: (
        <span className="inline-flex flex-wrap items-center gap-2">
          <a
            href={doiUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 break-all font-mono text-sm text-accent-strong hover:underline dark:text-accent"
          >
            <span>{publication.doi}</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
          <CopyValueButton
            copiedLabel={t("publications.copied")}
            label={t("publications.copyDoi")}
            value={publication.doi}
          />
        </span>
      ),
    });
  }

  for (const record of publication.catalogRecords ?? []) {
    const recordNote = getLocalizedPublicationText(
      record.label,
      language,
      publication.lang,
    );
    fields.push({
      key: `catalog-${record.url}`,
      label: t("publications.catalogRecords"),
      value: (
        <span>
          <a
            href={record.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-accent-strong hover:underline dark:text-accent"
          >
            {record.authority}
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
          {record.identifier || recordNote ? (
            <span className="mt-0.5 block break-all text-xs font-normal text-muted">
              {[record.identifier, recordNote].filter(Boolean).join(" · ")}
            </span>
          ) : null}
        </span>
      ),
    });
  }

  for (const credit of supportingCredits) {
    fields.push({
      key: credit.key,
      label: credit.roleLabel,
      value: (
        <span>
          <span className="inline-flex items-center">
            {credit.name}
            {credit.orcid ? (
              <OrcidBadgeLink name={credit.name} orcid={credit.orcid} />
            ) : null}
          </span>
          {credit.description ? (
            <span className="mt-0.5 block text-xs font-normal text-muted">
              {credit.description}
            </span>
          ) : null}
        </span>
      ),
    });
  }

  const rights = publication.rights;
  const rightsUsageLabel = rights?.usageStatement
    ? getLocalizedPublicationText(
        rights.usageStatement,
        language,
        publication.lang,
      )
    : t("publications.allRightsReserved");
  const officialRightsNotice = rights?.notice
    ? getLocalizedPublicationText(rights.notice, language, publication.lang)
    : "";
  const contact = rights?.permissionsContact;
  const rawContactUrl = contact?.url;
  const isInternalContactUrl = Boolean(rawContactUrl?.startsWith("/"));
  let contactHref: string | null = null;
  if (rawContactUrl) {
    contactHref = isInternalContactUrl
      ? getLocalizedPath(language, rawContactUrl)
      : rawContactUrl;
  } else if (contact?.email) {
    contactHref = `mailto:${contact.email}`;
  }

  if (formatsWithSpecs.length === 0 && fields.length === 0 && !rights) {
    return null;
  }

  return (
    <SurfacePanel
      as="details"
      {...({ open: isOpen } as Record<string, unknown>)}
      rounded="lg"
      shadow="soft"
      variant="elevated"
      className="group overflow-hidden"
    >
      <summary
        onClick={(event) => {
          event.preventDefault();
          setUserOpenOverride(!isOpen);
        }}
        className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-6 py-4 transition-colors hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30 [&::-webkit-details-marker]:hidden md:px-8 md:py-5"
      >
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted transition-colors group-hover:text-ink">
          {t("publications.detailsHeading")}
        </h2>

        <span className="flex items-center gap-3 text-xs font-medium text-muted">
          {summaryDigest ? <span>{summaryDigest}</span> : null}
          <ChevronDown
            className="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180"
            aria-hidden="true"
          />
        </span>
      </summary>

      <div className="space-y-6 border-t border-line p-6 md:p-8">
        {formatsWithSpecs.length > 0 ? (
          <div
            className={
              formatsWithSpecs.length > 1
                ? "grid gap-4 md:grid-cols-2"
                : "grid gap-4"
            }
          >
            {formatsWithSpecs.map((format) => (
              <div
                key={format.id}
                className="rounded-lg border border-line bg-elevated/60 p-4 sm:p-5"
              >
                <p className="text-sm font-bold text-ink">
                  {getPublicationBindingLabel(format.binding, language)}
                </p>
                <dl className="mt-3 grid gap-4 sm:grid-cols-2">
                  {format.isbn13 ? (
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                        {t("publications.isbn")}
                      </dt>
                      <dd className="mt-1 flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                          {format.isbn13}
                        </span>
                        <CopyValueButton
                          copiedLabel={t("publications.copied")}
                          label={t("publications.copyIsbn")}
                          value={format.isbn13}
                        />
                      </dd>
                    </div>
                  ) : null}
                  {format.pageCount ? (
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                        {t("publications.pages")}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                        {format.pageCount}
                      </dd>
                    </div>
                  ) : null}
                  {format.dimensions ? (
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                        {t("publications.dimensions")}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-ink">
                        {formatPublicationDimensions(
                          format.dimensions,
                          language,
                        )}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            ))}
          </div>
        ) : null}

        {fields.length > 0 ? (
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((field) => (
              <MetadataItem
                key={field.key}
                label={field.label}
                value={field.value}
              />
            ))}
          </dl>
        ) : null}
      </div>

      {rights ? (
        <div className="space-y-1.5 border-t border-line bg-surface/50 px-6 py-3.5 text-xs text-muted md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span>
              © {rights.copyrightYear} {rights.holder} · {rightsUsageLabel}
            </span>{" "}
            {contactHref && isInternalContactUrl ? (
              <Link
                href={contactHref}
                prefetch={false}
                className="font-medium text-accent-strong hover:underline dark:text-accent"
              >
                {t("publications.contactPublisher")}
              </Link>
            ) : null}
            {contactHref && !isInternalContactUrl ? (
              <a
                href={contactHref}
                target={
                  contactHref.startsWith("mailto:") ? undefined : "_blank"
                }
                rel={
                  contactHref.startsWith("mailto:")
                    ? undefined
                    : "noopener noreferrer"
                }
                className="font-medium text-accent-strong hover:underline dark:text-accent"
              >
                {t("publications.contactPublisher")}
              </a>
            ) : null}
          </div>
          {officialRightsNotice ? (
            <p className="leading-5 text-muted/90">{officialRightsNotice}</p>
          ) : null}
        </div>
      ) : null}
    </SurfacePanel>
  );
}
