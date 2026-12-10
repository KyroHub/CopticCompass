import ShenutePageClient from "@/features/shenute/components/ShenutePageClient";
import { createNoIndexMetadata } from "@/lib/metadata";

import type { Metadata } from "next";

export const metadata: Metadata = createNoIndexMetadata({
  title: "Shenute AI",
  description:
    "Interactive Bohairic and Sahidic Coptic study assistant powered by Shenute AI.",
});

/**
 * Keeps the Shenute route entry point thin while the chat workspace lives in
 * the Shenute feature.
 */
export default function ShenutePage() {
  return <ShenutePageClient />;
}
