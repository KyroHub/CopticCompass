import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import CopticText from "./CopticText";
import { TooltipProvider } from "./Tooltip";

vi.mock("next/font/local", () => ({
  default: () => ({
    className: "font-coptic",
    variable: "--font-coptic",
  }),
}));

vi.mock("next/font/google", () => ({
  Manrope: () => ({
    className: "font-sans",
    variable: "--font-ui",
  }),
}));

describe("CopticText", () => {
  it("renders Coptic form symbols with the Coptic font", () => {
    const markup = renderToStaticMarkup(
      React.createElement(
        TooltipProvider,
        null,
        React.createElement(CopticText, {
          text: "ϭⲓ-/ϭⲓⲧ= ϭⲏⲟⲩ† ϭⲁⲓ~",
          query: "",
          symbolTooltips: {
            "-": "Nominal state",
            "=": "Pronominal state",
            "†": "Stative form",
            "~": "Construct participle",
          },
        }),
      ),
    );

    expect(markup).toContain('<span class="font-coptic">-</span>');
    expect(markup).toContain('<span class="font-coptic">=</span>');
    expect(markup).toContain(
      '<sup class="align-super text-[0.65em] leading-none text-current font-coptic">†</sup>',
    );
    expect(markup).toContain(">~<");
    expect(markup).not.toContain('<span class="font-coptic">~</span>');
  });

  it("renders dictionary grammar abbreviations in lesson abbreviation style", () => {
    const markup = renderToStaticMarkup(
      React.createElement(
        TooltipProvider,
        null,
        React.createElement(CopticText, {
          text: "pc, ABFLOS, carrier with sta: state",
          query: "",
          emphasizeLeadingLabel: true,
          grammarAbbreviationTooltips: {
            pc: "Construct participle",
            sta: "Stative",
          },
        }),
      ),
    );

    expect(markup).toContain('class="inline-flex cursor-help');
    expect(markup).toContain(
      '<span class="sr-only">Construct participle</span>',
    );
    expect(markup).toContain('<span class="sr-only">Stative</span>');
    expect(markup).toContain(">pc<");
    expect(markup).toContain(">sta<");

    expect(markup).toContain("ABFLOS carrier");
    expect(markup).not.toContain("font-bold");
    expect(markup).not.toContain("sta:");
    expect(markup).not.toContain("ABFLOS,");
  });

  it("highlights precomposed NFC Greek text for unaccented queries while rendering NFC glyphs", () => {
    const html = renderToStaticMarkup(
      React.createElement(CopticText, {
        query: "λογος",
        text: "λόγος",
      }),
    );

    expect(html).toContain("<mark");
    expect(html).toContain("λόγος");
  });

  it("keeps Coptic-block combining marks U+2CEF..U+2CF1 inside Coptic font runs and highlights", () => {
    const html = renderToStaticMarkup(
      React.createElement(CopticText, {
        query: "ⳳⲉⲛ",
        text: "ⳳ\u2cefⲉⲛ",
      }),
    );

    expect(html).toContain("<mark");
    expect(html).toContain("font-coptic");
    expect(html).toContain("ⳳ\u2cefⲉⲛ");
  });

  it("strips nested angle-bracket markup fragments completely before rendering", () => {
    const html = renderToStaticMarkup(
      React.createElement(CopticText, {
        query: "",
        text: "<scr<script>ipt>ⲡⲉ</scr</script>ipt>",
      }),
    );

    expect(html).not.toContain("script");
    expect(html).toContain("ⲡⲉ");
  });
});
