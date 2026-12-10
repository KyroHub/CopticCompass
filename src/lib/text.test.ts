import { describe, expect, it } from "vitest";

import {
  normalizeWhitespace,
  splitIntoSemanticSegments,
  stripHtml,
  stripHtmlTags,
  stripScriptAndStyleBlocks,
  toStringArray,
} from "./text";

describe("text helpers", () => {
  it("decodes basic HTML entities in a single pass without double-unescaping", () => {
    expect(
      stripHtml("Alpha&nbsp;&amp;lt;tag&amp;gt; &amp;amp; &lt;b&gt;"),
    ).toBe("Alpha &lt;tag&gt; &amp; <b>");
  });

  it("converts line-break tags to newlines and strips nested tags iteratively", () => {
    expect(stripHtml("<p>First<br />Second</p><scr<script>ipt>Third")).toBe(
      "First\nSecond\n Third",
    );
  });

  it("strips nested angle-bracket fragments until fixpoint", () => {
    expect(stripHtmlTags("<i<b>>gloss</i</b>>")).toBe("gloss");
    expect(stripHtmlTags("a < b")).toBe("a < b");
  });

  it("removes script and style blocks including malformed closing tags and truncated blocks", () => {
    expect(
      normalizeWhitespace(
        stripHtmlTags(
          stripScriptAndStyleBlocks(
            '<style>body{color:red}</style ><script>alert(1)</script foo="bar"><p>Gateway timeout</p><script>window.__DATA={',
          ),
          " ",
        ),
      ),
    ).toBe("Gateway timeout");
  });

  it("normalizes string arrays and semantic segments", () => {
    expect(toStringArray(["  alpha  ", "alpha", "", 42, "beta"])).toEqual([
      "alpha",
      "beta",
    ]);
    expect(
      splitIntoSemanticSegments("First sentence.  Second sentence!\n\nThird"),
    ).toEqual(["First sentence.", "Second sentence!", "Third"]);
  });
});
