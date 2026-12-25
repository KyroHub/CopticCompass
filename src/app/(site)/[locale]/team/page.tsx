import StructuredData from "@/components/StructuredData";
import { createBreadcrumbStructuredData } from "@/features/seo/lib/structuredData";
import { TeamPageClient } from "@/features/team/components/TeamPageClient";
import { getTranslation } from "@/lib/i18n";
import { getLocalizedHomePath, getTeamPath } from "@/lib/locale";
import { createLocalizedPageMetadata } from "@/lib/metadata";
import { resolvePublicLocale } from "@/lib/publicLocaleRouting";

import type { Metadata } from "next";

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const resolvedLocale = resolvePublicLocale(locale);

  return createLocalizedPageMetadata({
    title: getTranslation(resolvedLocale, "team.seoTitle"),
    description: getTranslation(resolvedLocale, "team.description"),
    path: "/team",
    locale: resolvedLocale,
  });
}

export default async function TeamPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const resolvedLocale = resolvePublicLocale(locale);

  return (
    <>
      <StructuredData
        data={createBreadcrumbStructuredData([
          {
            name: getTranslation(resolvedLocale, "nav.home"),
            path: getLocalizedHomePath(resolvedLocale),
          },
          {
            name: getTranslation(resolvedLocale, "team.breadcrumbLabel"),
            path: getTeamPath(resolvedLocale),
          },
        ])}
      />
      <TeamPageClient />
    </>
  );
}
