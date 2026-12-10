"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { useLanguage } from "@/components/LanguageProvider";
import { pageShellAccents } from "@/components/PageShell";
import { RouteErrorState } from "@/components/RouteErrorState";
import {
  getLocalizedHomePath,
  getPublicLocaleFromPathname,
} from "@/lib/locale";
import type { Language } from "@/types/i18n";

const ROUTE_ERROR_COPY: Record<
  Language,
  {
    description: string;
    details: string;
    noticeTitle: string;
    primaryLabel: string;
    retryLabel: string;
    title: string;
  }
> = {
  en: {
    description:
      "This page encountered a temporary problem while processing your request.",
    details:
      "Please try the action again. If the service remains unavailable, return to the homepage and retry shortly.",
    noticeTitle: "Something interrupted this page",
    primaryLabel: "Return to homepage",
    retryLabel: "Try again",
    title: "We couldn't complete that request",
  },
  nl: {
    description:
      "Er trad een tijdelijk probleem op tijdens het verwerken van uw verzoek.",
    details:
      "Probeer de actie opnieuw. Blijft de dienst onbereikbaar, keer dan terug naar de startpagina en probeer het straks opnieuw.",
    noticeTitle: "Deze pagina werd onderbroken",
    primaryLabel: "Terug naar startpagina",
    retryLabel: "Opnieuw proberen",
    title: "Uw verzoek kon niet worden voltooid",
  },
};

export function AppRouteErrorBoundary({
  error,
  logContext,
  reset,
}: {
  error: Error & { digest?: string };
  logContext: string;
  reset: () => void;
}) {
  const pathname = usePathname() ?? "";
  const { language } = useLanguage();
  const displayLanguage = getPublicLocaleFromPathname(pathname) ?? language;
  const copy = ROUTE_ERROR_COPY[displayLanguage];

  useEffect(() => {
    console.error(logContext, error);
  }, [error, logContext]);

  return (
    <RouteErrorState
      title={copy.title}
      description={copy.description}
      details={copy.details}
      noticeTitle={copy.noticeTitle}
      retryLabel={copy.retryLabel}
      tone="brand"
      primaryHref={getLocalizedHomePath(displayLanguage)}
      primaryLabel={copy.primaryLabel}
      reset={reset}
      accents={[
        pageShellAccents.topLeftGoldWashInset,
        pageShellAccents.bottomRightCopticWash,
      ]}
    />
  );
}
