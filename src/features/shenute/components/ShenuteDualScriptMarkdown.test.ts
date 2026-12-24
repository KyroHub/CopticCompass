import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { splitDualScriptText } from "@/lib/dualScriptText";

import { ShenuteDualScriptMarkdown } from "./ShenuteDualScriptMarkdown";

describe("ShenuteDualScriptMarkdown", () => {
  it("keeps pure English and Dutch prose un-wrapped so Manrope leads", () => {
    expect(
      splitDualScriptText(
        "Explain how the Bohairic definite article works in clauses.",
      ),
    ).toEqual([
      {
        isCoptic: false,
        text: "Explain how the Bohairic definite article works in clauses.",
      },
    ]);
  });

  it("keeps combining jinkims, overbars, and morpheme markers inside one Coptic run", () => {
    expect(
      splitDualScriptText(
        "Reply “Ϩ̀ⲗⲓ ⲡⲉ” when someone says Ϩⲁⲛϣⲉⲡϩ̀ⲙⲟⲧ (cf. Ⲧⲉⲛ•ϭⲓⲥⲓ and ϣⲉⲡ-/ϣⲟⲡ= ϣⲏⲡ†).",
      ),
    ).toEqual([
      { isCoptic: false, text: "Reply “" },
      { isCoptic: true, text: "Ϩ̀ⲗⲓ ⲡⲉ" },
      { isCoptic: false, text: "” when someone says " },
      { isCoptic: true, text: "Ϩⲁⲛϣⲉⲡϩ̀ⲙⲟⲧ" },
      { isCoptic: false, text: " (cf. " },
      { isCoptic: true, text: "Ⲧⲉⲛ•ϭⲓⲥⲓ" },
      { isCoptic: false, text: " and " },
      { isCoptic: true, text: "ϣⲉⲡ-/ϣⲟⲡ= ϣⲏⲡ†" },
      { isCoptic: false, text: ")." },
    ]);
  });

  it("renders Markdown prose in font-sans while routing Coptic runs to font-coptic without double-wrapping", () => {
    const html = renderToStaticMarkup(
      React.createElement(ShenuteDualScriptMarkdown, {
        role: "assistant",
        text: "In Bohairic, **Ϩⲁⲛϣⲉⲡϩ̀ⲙⲟⲧ** means *thank you*, and `Ⲁⲡⲁ Ϣⲉⲛⲟⲩⲧⲉ` wrote classical Sahidic.",
        variant: "workspace",
      }),
    );

    expect(html).toContain("font-sans");
    expect(html).toContain(
      '<strong><span class="font-coptic text-[1.08em]">Ϩⲁⲛϣⲉⲡϩ̀ⲙⲟⲧ</span></strong>',
    );
    expect(html).toContain("<em>thank you</em>");
    expect(html).toContain(
      '<span class="font-coptic text-[1.08em]">Ⲁⲡⲁ Ϣⲉⲛⲟⲩⲧⲉ</span>',
    );
    expect(html).not.toContain(
      '<span class="font-coptic text-[1.08em]"><span class="font-coptic',
    );
  });
});
