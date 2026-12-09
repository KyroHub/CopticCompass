import { describe, expect, it } from "vitest";

import {
  createInitialCopticInputCompositionState,
  createVirtualKeyCompositionEvent,
  reduceCopticInputComposition,
} from "./copticInputComposition";

describe("copticInputComposition reducer", () => {
  it("hydrates cursor at initialQuery.length so deep-linked virtual keys append at the end", () => {
    const hydrated = reduceCopticInputComposition(
      createInitialCopticInputCompositionState(),
      { type: "HYDRATED", text: "ⲡⲛⲟⲩ" },
    );

    expect(hydrated).toEqual({
      text: "ⲡⲛⲟⲩ",
      selection: { start: 4, end: 4 },
    });

    const afterLetter = reduceCopticInputComposition(
      hydrated,
      createVirtualKeyCompositionEvent("ϯ"),
    );

    expect(afterLetter).toEqual({
      text: "ⲡⲛⲟⲩϯ",
      selection: { start: 5, end: 5 },
    });

    const afterBackspace = reduceCopticInputComposition(hydrated, {
      type: "VIRTUAL_BACKSPACE",
    });

    expect(afterBackspace).toEqual({
      text: "ⲡⲛⲟ",
      selection: { start: 3, end: 3 },
    });
  });

  it("prevents orphaned combining diacritics at index 0, after whitespace, and duplicate stacking", () => {
    const empty = createInitialCopticInputCompositionState();
    expect(
      reduceCopticInputComposition(
        empty,
        createVirtualKeyCompositionEvent("\u0300"),
      ),
    ).toEqual(empty);

    const withLetter = reduceCopticInputComposition(
      empty,
      createVirtualKeyCompositionEvent("ⲙ"),
    );
    const withJinkim = reduceCopticInputComposition(
      withLetter,
      createVirtualKeyCompositionEvent("\u0300"),
    );

    expect(withJinkim.text).toBe("ⲙ\u0300");

    const duplicateJinkim = reduceCopticInputComposition(
      withJinkim,
      createVirtualKeyCompositionEvent("\u0300"),
    );
    expect(duplicateJinkim.text).toBe("ⲙ\u0300");

    const afterSpace = reduceCopticInputComposition(
      withJinkim,
      createVirtualKeyCompositionEvent(" "),
    );
    const diacriticAfterSpace = reduceCopticInputComposition(
      afterSpace,
      createVirtualKeyCompositionEvent("\u0304"),
    );
    expect(diacriticAfterSpace.text).toBe("ⲙ\u0300 ");
  });

  it("deletes full Unicode code points on Backspace without splitting UTF-16 surrogate pairs", () => {
    const astralText = "ⲁ𐍈ⲃ";
    const midAstral = {
      text: astralText,
      selection: { start: 3, end: 3 },
    };

    const deleted = reduceCopticInputComposition(midAstral, {
      type: "VIRTUAL_BACKSPACE",
    });

    expect(deleted).toEqual({
      text: "ⲁⲃ",
      selection: { start: 1, end: 1 },
    });
  });

  it("resets cursor selection to 0 on CLEARED", () => {
    const populated = createInitialCopticInputCompositionState("ⲡⲛⲟⲩϯ");
    const cleared = reduceCopticInputComposition(populated, {
      type: "CLEARED",
    });

    expect(cleared).toEqual({
      text: "",
      selection: { start: 0, end: 0 },
    });
  });
});
