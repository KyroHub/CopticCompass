"use client";

import { Check, Copy, Link2, Quote, Share2 } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { FaFacebookF, FaLinkedinIn, FaXTwitter } from "react-icons/fa6";

import { buttonClassName } from "@/components/Button";
import { SegmentedControl } from "@/components/SegmentedControl";
import { StatusNotice } from "@/components/StatusNotice";
import { SurfacePanel } from "@/components/SurfacePanel";
import {
  buildPublicationCitation,
  buildPublicationShareLinks,
  buildPublicationSharePayload,
  type PublicationCitationFormat,
} from "@/features/publications/lib/publicationCitation";
import type { Publication } from "@/features/publications/lib/publications";
import { cx } from "@/lib/classes";
import type { TranslationKey } from "@/lib/i18n";
import type { Language } from "@/types/i18n";

type PublicationCiteShareBarProps = {
  language: Language;
  publication: Publication;
  t: (key: TranslationKey) => string;
};

type ActivePanel = "cite" | "share" | null;

const CITATION_FORMAT_OPTIONS: Array<{
  label: string;
  value: PublicationCitationFormat;
}> = [
  { label: "APA", value: "apa" },
  { label: "Chicago", value: "chicago" },
  { label: "BibTeX", value: "bibtex" },
];

const subscribeNoop = () => () => {};
const getClientCanShare = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";
const getServerCanShare = () => false;

export function PublicationCiteShareBar({
  language,
  publication,
  t,
}: PublicationCiteShareBarProps) {
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [citationFormat, setCitationFormat] =
    useState<PublicationCitationFormat>("apa");
  const [copiedTarget, setCopiedTarget] = useState<"citation" | "link" | null>(
    null,
  );
  const [copyError, setCopyError] = useState<string | null>(null);
  const canUseNativeShare = useSyncExternalStore(
    subscribeNoop,
    getClientCanShare,
    getServerCanShare,
  );

  useEffect(() => {
    if (!copiedTarget) {
      return;
    }
    const timer = window.setTimeout(() => {
      setCopiedTarget(null);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [copiedTarget]);

  const citationText = useMemo(
    () => buildPublicationCitation(publication, citationFormat, language),
    [citationFormat, language, publication],
  );
  const sharePayload = useMemo(
    () => buildPublicationSharePayload(publication, language),
    [language, publication],
  );
  const shareLinks = useMemo(
    () => buildPublicationShareLinks(sharePayload),
    [sharePayload],
  );

  async function copyToClipboard(text: string, target: "citation" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      setCopyError(null);
      setCopiedTarget(target);
    } catch {
      setCopyError(t("publications.copyFailed"));
    }
  }

  async function handleNativeShare() {
    if (!canUseNativeShare) {
      return;
    }
    try {
      await navigator.share({
        text: sharePayload.text,
        title: sharePayload.title,
        url: sharePayload.url,
      });
    } catch {
      // User dismissed share sheet
    }
  }

  return (
    <div className="space-y-3 pt-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={activePanel === "cite"}
          onClick={() => {
            setCopyError(null);
            setActivePanel((current) => (current === "cite" ? null : "cite"));
          }}
          className={buttonClassName({
            className: cx(
              "h-9 px-3 text-xs",
              activePanel === "cite" &&
                "border-accent/45 bg-accent-soft/80 text-accent-strong dark:text-accent",
            ),
            size: "sm",
            variant: "secondary",
          })}
        >
          <Quote className="h-3.5 w-3.5" aria-hidden="true" />
          {t("publications.cite")}
        </button>

        <button
          type="button"
          aria-expanded={activePanel === "share"}
          onClick={() => {
            setCopyError(null);
            setActivePanel((current) => (current === "share" ? null : "share"));
          }}
          className={buttonClassName({
            className: cx(
              "h-9 px-3 text-xs",
              activePanel === "share" &&
                "border-accent/45 bg-accent-soft/80 text-accent-strong dark:text-accent",
            ),
            size: "sm",
            variant: "secondary",
          })}
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t("publications.share")}
        </button>

        <button
          type="button"
          onClick={() => copyToClipboard(sharePayload.url, "link")}
          className={buttonClassName({
            className: "h-9 px-3 text-xs",
            size: "sm",
            variant: "ghost",
          })}
        >
          {copiedTarget === "link" ? (
            <>
              <Check className="h-3.5 w-3.5 text-coptic" aria-hidden="true" />
              <span className="text-coptic">{t("publications.copied")}</span>
            </>
          ) : (
            <>
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("publications.copyLink")}</span>
            </>
          )}
        </button>
      </div>

      {activePanel === "cite" ? (
        <SurfacePanel
          rounded="lg"
          shadow="soft"
          variant="elevated"
          className="space-y-3.5 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted">
              <Quote
                className="h-3.5 w-3.5 text-accent-strong dark:text-accent"
                aria-hidden="true"
              />
              {t("publications.citeTitle")}
            </h3>

            <SegmentedControl
              className="w-full sm:w-auto sm:min-w-[15rem]"
              controlClassName="mt-0 h-9"
              label={t("publications.citeTitle")}
              labelClassName="sr-only"
              layout="wrap"
              onChange={(value) =>
                setCitationFormat(value as PublicationCitationFormat)
              }
              options={CITATION_FORMAT_OPTIONS}
              tone="brand"
              value={citationFormat}
              variant="flush"
            />
          </div>

          <pre
            className={cx(
              "overflow-x-auto rounded-md border border-line bg-surface p-3.5 text-ink",
              citationFormat === "bibtex"
                ? "font-mono text-xs leading-6"
                : "whitespace-pre-wrap font-sans text-sm leading-6",
            )}
          >
            {citationText}
          </pre>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => copyToClipboard(citationText, "citation")}
              className={buttonClassName({
                className: "w-full sm:w-auto",
                size: "sm",
                variant: "primary",
              })}
            >
              {copiedTarget === "citation" ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {t("publications.copied")}
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  {t("publications.citeCopy")}
                </>
              )}
            </button>
          </div>
        </SurfacePanel>
      ) : null}

      {activePanel === "share" ? (
        <SurfacePanel
          rounded="lg"
          shadow="soft"
          variant="elevated"
          className="space-y-3.5 p-4 sm:p-5"
        >
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted">
            <Share2
              className="h-3.5 w-3.5 text-accent-strong dark:text-accent"
              aria-hidden="true"
            />
            {t("publications.shareTitle")}
          </h3>

          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
            {canUseNativeShare ? (
              <button
                type="button"
                onClick={handleNativeShare}
                className={buttonClassName({
                  className: "justify-center px-3.5",
                  size: "sm",
                  variant: "secondary",
                })}
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                {t("publications.shareNative")}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => copyToClipboard(sharePayload.url, "link")}
              className={buttonClassName({
                className: "justify-center px-3.5",
                size: "sm",
                variant: "secondary",
              })}
            >
              {copiedTarget === "link" ? (
                <>
                  <Check className="h-4 w-4 text-coptic" aria-hidden="true" />
                  <span>{t("publications.copied")}</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t("publications.copyLink")}</span>
                </>
              )}
            </button>

            <a
              href={shareLinks.x}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName({
                className: "justify-center px-3.5",
                size: "sm",
                variant: "secondary",
              })}
            >
              <FaXTwitter className="h-4 w-4" aria-hidden="true" />
              <span>X</span>
            </a>

            <a
              href={shareLinks.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName({
                className: "justify-center px-3.5",
                size: "sm",
                variant: "secondary",
              })}
            >
              <FaFacebookF className="h-4 w-4" aria-hidden="true" />
              <span>Facebook</span>
            </a>

            <a
              href={shareLinks.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName({
                className: "justify-center px-3.5",
                size: "sm",
                variant: "secondary",
              })}
            >
              <FaLinkedinIn className="h-4 w-4" aria-hidden="true" />
              <span>LinkedIn</span>
            </a>
          </div>
        </SurfacePanel>
      ) : null}

      {copyError ? (
        <StatusNotice tone="error" align="left">
          {copyError}
        </StatusNotice>
      ) : null}
    </div>
  );
}
