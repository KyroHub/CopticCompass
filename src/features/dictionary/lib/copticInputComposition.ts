type TextSelectionRange = {
  end: number;
  start: number;
};

type CopticInputCompositionState = {
  selection: TextSelectionRange;
  text: string;
};

export type CopticInputCompositionEvent =
  | { type: "CLEARED" }
  | {
      selectionEnd?: number | null;
      selectionStart?: number | null;
      text: string;
      type: "DOM_INPUT_CHANGED";
    }
  | {
      selectionEnd: number | null;
      selectionStart: number | null;
      type: "DOM_SELECTION_CHANGED";
    }
  | { text: string; type: "HYDRATED" }
  | { type: "VIRTUAL_BACKSPACE" }
  | { mark: string; type: "VIRTUAL_DIACRITIC_APPLIED" }
  | { letter: string; type: "VIRTUAL_LETTER_INSERTED" };

const COMBINING_MARK_RE = /^\p{M}+$/u;
const SINGLE_COMBINING_MARK_RE = /^\p{M}$/u;
const LETTER_CODE_POINT_RE = /^\p{L}$/u;

function clampIndex(index: number, maxLength: number): number {
  if (!Number.isFinite(index)) {
    return maxLength;
  }

  return Math.min(maxLength, Math.max(0, Math.trunc(index)));
}

function clampTextSelection(
  text: string,
  selectionStart?: number | null,
  selectionEnd?: number | null,
): TextSelectionRange {
  const fallback = selectionEnd ?? selectionStart ?? text.length;
  const clampedA = clampIndex(selectionStart ?? fallback, text.length);
  const clampedB = clampIndex(selectionEnd ?? fallback, text.length);

  return {
    start: Math.min(clampedA, clampedB),
    end: Math.max(clampedA, clampedB),
  };
}

function getPreviousCodePointIndex(text: string, index: number): number {
  const boundedIndex = clampIndex(index, text.length);
  if (boundedIndex === 0) {
    return 0;
  }

  if (boundedIndex >= 2) {
    const trailing = text.charCodeAt(boundedIndex - 1);
    const leading = text.charCodeAt(boundedIndex - 2);
    if (
      trailing >= 0xdc00 &&
      trailing <= 0xdfff &&
      leading >= 0xd800 &&
      leading <= 0xdbff
    ) {
      return boundedIndex - 2;
    }
  }

  return boundedIndex - 1;
}

function isCombiningCopticDiacritic(value: string): boolean {
  return Boolean(value) && COMBINING_MARK_RE.test(value);
}

export function createInitialCopticInputCompositionState(
  initialText = "",
): CopticInputCompositionState {
  return {
    text: initialText,
    selection: {
      start: initialText.length,
      end: initialText.length,
    },
  };
}

export function createVirtualKeyCompositionEvent(
  key: string,
): CopticInputCompositionEvent {
  if (isCombiningCopticDiacritic(key)) {
    return {
      type: "VIRTUAL_DIACRITIC_APPLIED",
      mark: key,
    };
  }

  return {
    type: "VIRTUAL_LETTER_INSERTED",
    letter: key,
  };
}

function applyVirtualDiacritic(
  state: CopticInputCompositionState,
  mark: string,
): CopticInputCompositionState {
  const { end } = clampTextSelection(
    state.text,
    state.selection.start,
    state.selection.end,
  );
  const targetIndex = end;

  if (!mark || targetIndex === 0) {
    return {
      text: state.text,
      selection: { start: targetIndex, end: targetIndex },
    };
  }

  let markRunStart = targetIndex;
  while (markRunStart > 0) {
    const prevIndex = getPreviousCodePointIndex(state.text, markRunStart);
    const prevCodePoint = state.text.slice(prevIndex, markRunStart);
    if (!SINGLE_COMBINING_MARK_RE.test(prevCodePoint)) {
      break;
    }
    markRunStart = prevIndex;
  }

  if (markRunStart === 0) {
    return {
      text: state.text,
      selection: { start: targetIndex, end: targetIndex },
    };
  }

  const baseStart = getPreviousCodePointIndex(state.text, markRunStart);
  const baseCodePoint = state.text.slice(baseStart, markRunStart);
  const existingMarks = state.text.slice(markRunStart, targetIndex);

  if (
    !LETTER_CODE_POINT_RE.test(baseCodePoint) ||
    existingMarks.includes(mark)
  ) {
    return {
      text: state.text,
      selection: { start: targetIndex, end: targetIndex },
    };
  }

  const nextText =
    state.text.slice(0, targetIndex) + mark + state.text.slice(targetIndex);
  const nextCursor = targetIndex + mark.length;

  return {
    text: nextText,
    selection: { start: nextCursor, end: nextCursor },
  };
}

export function reduceCopticInputComposition(
  state: CopticInputCompositionState,
  event: CopticInputCompositionEvent,
): CopticInputCompositionState {
  switch (event.type) {
    case "HYDRATED":
      return createInitialCopticInputCompositionState(event.text);

    case "CLEARED":
      return {
        text: "",
        selection: { start: 0, end: 0 },
      };

    case "DOM_INPUT_CHANGED":
      return {
        text: event.text,
        selection: clampTextSelection(
          event.text,
          event.selectionStart,
          event.selectionEnd,
        ),
      };

    case "DOM_SELECTION_CHANGED":
      return {
        text: state.text,
        selection: clampTextSelection(
          state.text,
          event.selectionStart,
          event.selectionEnd,
        ),
      };

    case "VIRTUAL_LETTER_INSERTED": {
      const { start, end } = clampTextSelection(
        state.text,
        state.selection.start,
        state.selection.end,
      );
      const nextText =
        state.text.slice(0, start) + event.letter + state.text.slice(end);
      const nextCursor = start + event.letter.length;

      return {
        text: nextText,
        selection: { start: nextCursor, end: nextCursor },
      };
    }

    case "VIRTUAL_DIACRITIC_APPLIED":
      return applyVirtualDiacritic(state, event.mark);

    case "VIRTUAL_BACKSPACE": {
      const { start, end } = clampTextSelection(
        state.text,
        state.selection.start,
        state.selection.end,
      );

      if (start !== end) {
        return {
          text: state.text.slice(0, start) + state.text.slice(end),
          selection: { start, end: start },
        };
      }

      if (start === 0) {
        return {
          text: state.text,
          selection: { start: 0, end: 0 },
        };
      }

      const deleteStart = getPreviousCodePointIndex(state.text, start);

      return {
        text: state.text.slice(0, deleteStart) + state.text.slice(end),
        selection: { start: deleteStart, end: deleteStart },
      };
    }
  }
}
