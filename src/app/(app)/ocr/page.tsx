import { redirect } from "next/navigation";

import { getShenutePath } from "@/lib/locale";
import { createNoIndexMetadata } from "@/lib/metadata";

import type { Metadata } from "next";

export const metadata: Metadata = createNoIndexMetadata({
  title: "Shenute OCR Redirect",
  description: "Redirects legacy OCR bookmarks to the Shenute AI workspace.",
});

/**
 * Redirects the retired standalone OCR route to Shenute AI, where multimodal
 * manuscript OCR attachments are supported directly in chat.
 */
export default function LegacyOcrRedirectPage() {
  redirect(getShenutePath());
}
