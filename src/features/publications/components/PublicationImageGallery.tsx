"use client";

import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

import { Badge } from "@/components/Badge";
import { iconButtonClassName } from "@/components/Button";
import {
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/Dialog";
import { SurfacePanel } from "@/components/SurfacePanel";
import { PublicationDualScriptText } from "@/features/publications/components/PublicationDualScriptText";
import {
  getLocalizedPublicationText,
  getPublicationImage,
  getPublicationImageRoleLabel,
  getPublicationImages,
  type Publication,
  type PublicationImage,
} from "@/features/publications/lib/publications";
import { cx } from "@/lib/classes";
import type { TranslationKey } from "@/lib/i18n";
import type { Language } from "@/types/i18n";

type PublicationImageGalleryProps = {
  language: Language;
  placeholderLabel: string;
  publication: Publication;
  t: (key: TranslationKey) => string;
};

const MOCKUP_ASSET_CACHE_VERSION = "v=3";

function getImageLabel(
  image: PublicationImage,
  publication: Publication,
  language: Language,
) {
  if (image.label) {
    const customLabel = getLocalizedPublicationText(
      image.label,
      language,
      publication.lang,
    );
    if (customLabel) {
      return customLabel;
    }
  }
  return getPublicationImageRoleLabel(image.role, language);
}

function getRenderableImageSrc(image: PublicationImage) {
  if (image.role === "mockup-3d") {
    return `${image.src}?${MOCKUP_ASSET_CACHE_VERSION}`;
  }

  return image.src;
}

function getStageSurfaceClassName(image: PublicationImage | null) {
  if (!image) {
    return "border-line/80 bg-elevated";
  }

  if (image.role === "mockup-3d") {
    return "border-line/80 bg-paper dark:bg-[radial-gradient(circle_at_42%_40%,#35302C_0%,#221F1D_64%,rgb(var(--paper))_100%)]";
  }

  return "border-line/80 bg-paper";
}

function getStageImagePaddingClassName(image: PublicationImage) {
  if (image.role === "interior") {
    return "p-1.5";
  }

  if (image.role === "mockup-3d") {
    return "p-2";
  }

  return "p-3.5";
}

export function PublicationImageGallery({
  language,
  placeholderLabel,
  publication,
  t,
}: PublicationImageGalleryProps) {
  const images = getPublicationImages(publication);
  const primaryImage =
    getPublicationImage(publication, "front-cover") ?? images[0] ?? null;
  const [selectedImageId, setSelectedImageId] = useState(
    primaryImage?.id ?? "",
  );
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);

  const selectedIndex = Math.max(
    0,
    images.findIndex((image) => image.id === selectedImageId),
  );
  const selectedImage = images[selectedIndex] ?? primaryImage;
  const galleryLabel = t("publications.galleryLabel");
  const selectViewLabel = t("publications.gallerySelectView");
  const usesCompactControls = images.length >= 3;

  function stepSelectedImage(offset: 1 | -1) {
    const galleryImages = getPublicationImages(publication);
    if (galleryImages.length <= 1) {
      return;
    }
    setSelectedImageId((currentId) => {
      const currentIdx = Math.max(
        0,
        galleryImages.findIndex((image) => image.id === currentId),
      );
      const nextIdx =
        (currentIdx + offset + galleryImages.length) % galleryImages.length;
      return galleryImages[nextIdx]?.id ?? currentId;
    });
    setIsZoomed(false);
  }

  useEffect(() => {
    const galleryImages = getPublicationImages(publication);
    if (!isLightboxOpen || galleryImages.length <= 1) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
        return;
      }
      event.preventDefault();
      const offset = event.key === "ArrowLeft" ? -1 : 1;
      setSelectedImageId((currentId) => {
        const currentIdx = Math.max(
          0,
          galleryImages.findIndex((image) => image.id === currentId),
        );
        const nextIdx =
          (currentIdx + offset + galleryImages.length) % galleryImages.length;
        return galleryImages[nextIdx]?.id ?? currentId;
      });
      setIsZoomed(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isLightboxOpen, publication]);

  const openLightbox = () => {
    if (!selectedImage) {
      return;
    }
    setIsZoomed(false);
    setIsLightboxOpen(true);
  };

  const selectedAlt = selectedImage
    ? getLocalizedPublicationText(selectedImage.alt, language, publication.lang)
    : "";

  return (
    <>
      <SurfacePanel
        as="section"
        aria-label={galleryLabel}
        backdropBlur={false}
        rounded="lg"
        shadow="soft"
        variant="elevated"
        className="relative self-start overflow-hidden p-4 lg:sticky lg:top-[var(--app-rail-sticky-offset)]"
      >
        <div
          onClick={selectedImage ? openLightbox : undefined}
          className={cx(
            "group/stage relative aspect-[4/4.6] overflow-hidden rounded-lg border",
            getStageSurfaceClassName(selectedImage),
            selectedImage && "cursor-zoom-in",
          )}
        >
          {selectedImage ? (
            <>
              <Image
                key={selectedImage.id}
                src={getRenderableImageSrc(selectedImage)}
                alt={selectedAlt}
                fill
                sizes="(min-width: 1024px) 336px, calc(100vw - 6rem)"
                className={cx(
                  "object-contain object-center transition-transform duration-300 group-hover/stage:scale-[1.015]",
                  getStageImagePaddingClassName(selectedImage),
                )}
                priority
              />

              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  openLightbox();
                }}
                aria-label={t("publications.galleryInspect")}
                title={t("publications.galleryInspect")}
                className="absolute bottom-2.5 right-2.5 z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-line bg-surface/90 text-muted shadow-xs backdrop-blur-sm transition-all hover:border-accent/40 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-elevated p-6">
              <div className="max-w-[14rem] text-center">
                <Badge tone="surface" size="sm" className="mb-4">
                  {placeholderLabel}
                </Badge>
                <p className="text-sm font-semibold leading-7 text-muted">
                  {publication.title}
                </p>
              </div>
            </div>
          )}
        </div>

        {images.length > 1 ? (
          <div
            className={cx(
              "mt-3 grid gap-2",
              usesCompactControls ? "grid-cols-3" : "grid-cols-2",
            )}
            role="group"
            aria-label={selectViewLabel}
          >
            {images.map((image) => {
              const label = getImageLabel(image, publication, language);
              const isSelected = image.id === selectedImage?.id;

              return (
                <button
                  key={image.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedImageId(image.id)}
                  className={cx(
                    "flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
                    isSelected
                      ? "border-accent/55 bg-accent-soft/65 text-ink"
                      : "border-line bg-surface text-muted hover:border-accent/35 hover:text-ink",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      "relative hidden h-6 w-5 shrink-0 overflow-hidden rounded-[3px] border border-line/75 bg-paper sm:inline-block",
                      image.role === "mockup-3d" && "dark:bg-elevated/80",
                    )}
                  >
                    <Image
                      src={getRenderableImageSrc(image)}
                      alt=""
                      fill
                      sizes="24px"
                      className="object-contain object-center p-0.5"
                    />
                  </span>
                  <span className="truncate leading-4">
                    <PublicationDualScriptText text={label} />
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </SurfacePanel>

      {selectedImage ? (
        <Dialog
          open={isLightboxOpen}
          onOpenChange={(open) => {
            setIsLightboxOpen(open);
            if (!open) {
              setIsZoomed(false);
            }
          }}
        >
          <DialogContent className="flex max-h-[calc(100dvh-1rem)] flex-col sm:max-w-5xl">
            <DialogHeader className="flex-row items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <DialogTitle className="truncate text-xs">
                  <PublicationDualScriptText
                    text={getImageLabel(selectedImage, publication, language)}
                  />{" "}
                  · <PublicationDualScriptText text={publication.title} />
                </DialogTitle>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsZoomed((current) => !current)}
                  aria-pressed={isZoomed}
                  aria-label={
                    isZoomed
                      ? t("publications.galleryZoomReset")
                      : t("publications.galleryZoomIn")
                  }
                  title={
                    isZoomed
                      ? t("publications.galleryZoomReset")
                      : t("publications.galleryZoomIn")
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 text-xs font-semibold text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                >
                  {isZoomed ? (
                    <>
                      <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {t("publications.galleryZoomReset")}
                      </span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {t("publications.galleryZoomIn")}
                      </span>
                    </>
                  )}
                </button>
                <DialogCloseButton
                  aria-label={t("publications.galleryClose")}
                />
              </div>
            </DialogHeader>

            <div
              className={cx(
                "relative flex-1 overflow-auto bg-paper",
                selectedImage.role === "mockup-3d" &&
                  "dark:bg-[radial-gradient(circle_at_42%_40%,#35302C_0%,#221F1D_64%,rgb(var(--paper))_100%)]",
                isZoomed
                  ? "p-3 sm:p-4"
                  : "flex items-center justify-center p-4 sm:p-6",
              )}
            >
              <Image
                key={`${selectedImage.id}-${isZoomed ? "zoom" : "fit"}`}
                src={getRenderableImageSrc(selectedImage)}
                alt={selectedAlt}
                width={selectedImage.width}
                height={selectedImage.height}
                sizes="95vw"
                onClick={() => setIsZoomed((current) => !current)}
                className={cx(
                  "transition-transform",
                  isZoomed
                    ? "mx-auto h-auto w-[min(100rem,200%)] max-w-none cursor-zoom-out"
                    : "max-h-[65dvh] w-auto max-w-full cursor-zoom-in object-contain",
                )}
              />
            </div>

            <div className="flex flex-col gap-3 border-t border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <DialogDescription className="min-w-0 flex-1 text-xs leading-5 text-muted">
                {selectedAlt}
              </DialogDescription>

              {images.length > 1 ? (
                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {images.map((image) => {
                      const isCurrent = image.id === selectedImage.id;
                      return (
                        <button
                          key={image.id}
                          type="button"
                          aria-pressed={isCurrent}
                          onClick={() => {
                            setSelectedImageId(image.id);
                            setIsZoomed(false);
                          }}
                          className={cx(
                            "rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35",
                            isCurrent
                              ? "border-accent/55 bg-accent-soft/75 text-ink"
                              : "border-line bg-elevated text-muted hover:text-ink",
                          )}
                        >
                          <PublicationDualScriptText
                            text={getImageLabel(image, publication, language)}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stepSelectedImage(-1)}
                      aria-label={t("publications.galleryPrev")}
                      className={iconButtonClassName({
                        className: "h-8 w-8",
                      })}
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSelectedImage(1)}
                      aria-label={t("publications.galleryNext")}
                      className={iconButtonClassName({
                        className: "h-8 w-8",
                      })}
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
