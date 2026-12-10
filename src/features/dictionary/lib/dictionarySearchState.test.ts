import { describe, expect, it } from "vitest";

import {
  appendUniqueDictionaryEntries,
  createInitialDictionarySearchFilterState,
  reduceDictionarySearchFilterState,
  serializeDictionaryUrlSearchParams,
  shouldLoadDictionaryProfileDialect,
} from "@/features/dictionary/lib/dictionarySearchState";
import type { DictionaryClientEntry } from "@/features/dictionary/types";

describe("dictionarySearchState", () => {
  it("applies profile dialect preference only while dialectSource is default", () => {
    let state = createInitialDictionarySearchFilterState();
    state = reduceDictionarySearchFilterState(state, {
      search: "",
      type: "URL_HYDRATED",
    });
    expect(state.dialectSource).toBe("default");
    expect(state.selectedDialect).toBe("B");

    state = reduceDictionarySearchFilterState(state, {
      preferredDialect: "S",
      type: "PROFILE_DIALECT_LOADED",
    });
    expect(state.dialectSource).toBe("profile");
    expect(state.selectedDialect).toBe("S");
  });

  it("prevents late profile preference responses from overwriting URL deep links or active user searches", () => {
    let urlState = createInitialDictionarySearchFilterState();
    urlState = reduceDictionarySearchFilterState(urlState, {
      search: "?q=%E2%B3%B3%E2%B2%89%E2%B2%9B&dialect=S",
      type: "URL_HYDRATED",
    });
    expect(urlState.dialectSource).toBe("url");
    expect(urlState.selectedDialect).toBe("S");
    expect(urlState.query).toBe("ⳳⲉⲛ");

    urlState = reduceDictionarySearchFilterState(urlState, {
      preferredDialect: "B",
      type: "PROFILE_DIALECT_LOADED",
    });
    expect(urlState.selectedDialect).toBe("S");
    expect(urlState.profileDialect).toBe("B");

    // Deep-linked query without explicit dialect defaults to ALL across dialects
    const queryOnlyUrlState = reduceDictionarySearchFilterState(
      createInitialDictionarySearchFilterState(),
      {
        search: "?q=logos",
        type: "URL_HYDRATED",
      },
    );
    expect(queryOnlyUrlState.selectedDialect).toBe("ALL");
    expect(queryOnlyUrlState.dialectSource).toBe("url");

    // User begins typing before profile response arrives on a bare URL
    let typedState = createInitialDictionarySearchFilterState();
    typedState = reduceDictionarySearchFilterState(typedState, {
      search: "",
      type: "URL_HYDRATED",
    });
    typedState = reduceDictionarySearchFilterState(typedState, {
      query: "ⲟⲩⲱⲓⲛⲓ",
      type: "QUERY_CHANGED",
    });
    typedState = reduceDictionarySearchFilterState(typedState, {
      preferredDialect: "S",
      type: "PROFILE_DIALECT_LOADED",
    });
    expect(typedState.dialectSource).toBe("user");
    expect(typedState.selectedDialect).toBe("B");
  });

  it("clears transient filters without losing the stored profileDialect and re-hydrates cleanly on popstate", () => {
    let state = createInitialDictionarySearchFilterState();
    state = reduceDictionarySearchFilterState(state, {
      search: "",
      type: "URL_HYDRATED",
    });
    state = reduceDictionarySearchFilterState(state, {
      preferredDialect: "B",
      type: "PROFILE_DIALECT_LOADED",
    });
    state = reduceDictionarySearchFilterState(state, {
      hasGreek: true,
      type: "HAS_GREEK_CHANGED",
    });

    const cleared = reduceDictionarySearchFilterState(state, {
      type: "FILTERS_CLEARED",
    });
    expect(cleared.selectedDialect).toBe("ALL");
    expect(cleared.hasGreek).toBe(false);
    expect(cleared.dialectSource).toBe("user");
    expect(cleared.profileDialect).toBe("B");

    // Browser Back/Forward popstate to a deep-linked history entry and then back to bare URL
    const backToDeepLink = reduceDictionarySearchFilterState(cleared, {
      search: "?q=logos&hasGreek=true&dialect=S",
      type: "URL_HYDRATED",
    });
    expect(backToDeepLink.query).toBe("logos");
    expect(backToDeepLink.selectedDialect).toBe("S");
    expect(backToDeepLink.hasGreek).toBe(true);

    const backToRoot = reduceDictionarySearchFilterState(backToDeepLink, {
      search: "",
      type: "URL_HYDRATED",
    });
    expect(backToRoot.query).toBe("");
    expect(backToRoot.selectedDialect).toBe("B");
    expect(backToRoot.dialectSource).toBe("profile");

    expect(
      serializeDictionaryUrlSearchParams("?utm=1", {
        ...backToDeepLink,
        query: backToDeepLink.query,
      }),
    ).toBe("utm=1&q=logos&dialect=S&hasGreek=true");
  });

  it("skips duplicate profile dialect loads on same-user token refresh and deduplicates paginated entries", () => {
    expect(shouldLoadDictionaryProfileDialect(null, "user-1")).toBe(true);
    expect(shouldLoadDictionaryProfileDialect("user-1", "user-1")).toBe(false);
    expect(shouldLoadDictionaryProfileDialect("user-1", "user-2")).toBe(true);
    expect(shouldLoadDictionaryProfileDialect("user-1", null)).toBe(false);

    const page1 = [{ id: 1 }, { id: 2 }] as DictionaryClientEntry[];
    const duplicateAndNext = [{ id: 2 }, { id: 3 }] as DictionaryClientEntry[];
    expect(
      appendUniqueDictionaryEntries(page1, duplicateAndNext).map((e) => e.id),
    ).toEqual([1, 2, 3]);
  });
});
