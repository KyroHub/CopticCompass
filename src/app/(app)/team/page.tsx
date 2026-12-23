import { getTeamPath } from "@/lib/locale";
import { createNoIndexMetadata } from "@/lib/metadata";
import { redirectToPreferredLocale } from "@/lib/publicLocaleRedirects";

import type { Metadata } from "next";

export const metadata: Metadata = createNoIndexMetadata({
  title: "Team Redirect",
  description: "Redirects visitors to the primary localized team route.",
});

/**
 * Redirects the locale-agnostic team route to the preferred localized destination.
 */
export default async function LegacyTeamRedirectPage() {
  return redirectToPreferredLocale(getTeamPath);
}
