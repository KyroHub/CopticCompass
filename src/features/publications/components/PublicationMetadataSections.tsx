import { ArrowUpRight, ChevronDown } from "lucide-react";
import Link from "next/link";

import { SurfacePanel } from "@/components/SurfacePanel";
import {
  formatPublicationDate,
  formatPublicationDimensions,
  getLocalizedPublicationText,
  getPublicationBindingLabel,
  getPublicationBindings,
  getPublicationDoiUrl,
  getPublicationPrimaryContributor,
  type Publication,
  type PublicationContributorRole,
} from "@/features/publications/lib/publications";
import type { TranslationKey } from "@/lib/i18n";
import { getLocalizedPath } from "@/lib/locale";
import type { Language } from "@/types/i18n";

import type { ReactNode } from "react";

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
  roleLabel: string;
};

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
  const primaryRole = getPublicationPrimaryContributor(publication)?.role;
  const secondaryContributors = (publication.contributors ?? []).filter(
    (contributor) => contributor.role !== primaryRole,
  );
  const grouped = new Map<
    string,
    {
      description: string;
      name: string;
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
    } else {
      grouped.set(contributor.name, {
        description,
        name: contributor.name,
        roles: [contributor.role],
      });
    }
  }

  return Array.from(grouped.values()).map((entry) => ({
    description: entry.description,
    key: `${entry.name}-${entry.roles.join("-")}`,
    name: entry.name,
    roleLabel: joinRoleLabels(
      entry.roles.map((role, index) => {
        const label = t(CONTRIBUTOR_ROLE_KEYS[role]);
        return index === 0 ? label : label.toLocaleLowerCase(language);
      }),
    ),
  }));
}

export function PublicationSpecificationsPanel({
  language,
  publication,
  t,
}: PublicationMetadataProps) {
  const firstEdition = publication.editions?.[0];
  const formatsWithSpecs = (publication.editions ?? []).flatMap((edition) =>
    edition.formats.filter((format) =>
      Boolean(format.isbn13 || format.dimensions),
    ),
  );
  const supportingCredits = buildSupportingCredits(publication, language, t);
  const fields: Array<{ key: string; label: string; value: ReactNode }> = [];

  let editionSummary = "";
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
  }

  const bindingDigest = getPublicationBindings(publication)
    .map((binding) => getPublicationBindingLabel(binding, language))
    .join(", ");
  const summaryDigest = [editionSummary, bindingDigest]
    .filter(Boolean)
    .join(" · ");

  if (publication.publisher) {
    fields.push({
      key: "publisher",
      label: t("publications.publisher"),
      value: publication.publisher.url ? (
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

  if (editionSummary) {
    fields.push({
      key: "edition",
      label: t("publications.edition"),
      value: editionSummary,
    });
  }

  if (publication.doi) {
    const doiUrl = getPublicationDoiUrl(publication.doi);
    fields.push({
      key: "doi",
      label: t("publications.doi"),
      value: (
        <a
          href={doiUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 break-all font-mono text-sm text-accent-strong hover:underline dark:text-accent"
        >
          {publication.doi}
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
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
          {credit.name}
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
  const contact = rights?.permissionsContact;
  const rawContactUrl = contact?.url;
  const isInternalContactUrl = Boolean(rawContactUrl?.startsWith("/"));
  let contactHref: string | null = null;
  if (rawContactUrl) {
    contactHref = isInternalContactUrl
      ? getLocalizedPath(language, rawContactUrl)
      : rawContactUrl;
  }

  if (formatsWithSpecs.length === 0 && fields.length === 0 && !rights) {
    return null;
  }

  return (
    <SurfacePanel
      as="details"
      rounded="lg"
      shadow="soft"
      variant="elevated"
      className="group overflow-hidden"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-6 py-4 transition-colors hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30 [&::-webkit-details-marker]:hidden md:px-8 md:py-5">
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
                      <dd className="mt-1 font-mono text-sm font-semibold text-ink">
                        {format.isbn13}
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
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line bg-surface/50 px-6 py-3.5 text-xs text-muted md:px-8">
          <span>
            © {rights.copyrightYear} {rights.holder} ·{" "}
            {t("publications.allRightsReserved")}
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
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-accent-strong hover:underline dark:text-accent"
            >
              {t("publications.contactPublisher")}
            </a>
          ) : null}
        </div>
      ) : null}
    </SurfacePanel>
  );
}
