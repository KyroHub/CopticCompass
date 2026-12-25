import { Fragment } from "react";

import { splitDualScriptText } from "@/lib/dualScriptText";

type PublicationDualScriptTextProps = {
  text: string;
};

/**
 * Shapes inline Coptic runs in Antinoou (`font-coptic`) while preserving
 * Manrope (`font-sans`) for surrounding Latin prose and titles.
 */
export function PublicationDualScriptText({
  text,
}: PublicationDualScriptTextProps) {
  const segments = splitDualScriptText(text);
  if (segments.length <= 1 && !segments[0]?.isCoptic) {
    return text;
  }

  return segments.map((segment, index) =>
    segment.isCoptic ? (
      <span key={`coptic-${index}`} className="font-coptic text-[1.08em]">
        {segment.text}
      </span>
    ) : (
      <Fragment key={`latin-${index}`}>{segment.text}</Fragment>
    ),
  );
}
