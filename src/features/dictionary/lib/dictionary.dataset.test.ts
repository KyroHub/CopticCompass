import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  DICTIONARY_DIALECT_CODES,
  DICTIONARY_SENSE_CODES,
} from "@/features/dictionary/config";
import {
  formatDictionaryValidationIssues,
  validateDictionaryEntries,
} from "@/features/dictionary/lib/dictionaryValidation";
import { getGenderedHeadingParts } from "@/features/dictionary/lib/entryDisplay";
import { getEntryNounGender } from "@/features/dictionary/lib/entryGrammar";
import type { DialectForms, LexicalEntry } from "@/features/dictionary/types";

const dictionaryPayload: unknown = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), "public/data/dictionary.json"),
    "utf8",
  ),
);
const dictionary = dictionaryPayload as LexicalEntry[];

function hasTopLevelComma(value: string) {
  let depth = 0;

  for (const ch of value) {
    if (ch === "(" || ch === "[") {
      depth += 1;
    } else if ((ch === ")" || ch === "]") && depth > 0) {
      depth -= 1;
    } else if (ch === "," && depth === 0) {
      return true;
    }
  }

  return false;
}

function hasHeadwordOrAbsoluteStructuralNotation(value: string) {
  return (
    /[,→]/u.test(value) ||
    /\(([ⲡⲧ](?:\s*,\s*[ⲡⲧ])*)\)(?=\s|$|→|=|,)/u.test(value) ||
    /(^|\s)\(ⲛ\)(?=\s|$|→|=|,)/u.test(value)
  );
}

function collectConstructParticiples(forms: DialectForms | undefined) {
  return [
    ...(forms?.participles ?? []),
    ...(forms?.variants?.constructParticiples ?? []),
  ];
}

function hasPlusInLexicalForms(value: unknown): boolean {
  if (typeof value === "string") {
    return value.includes("+");
  }
  if (Array.isArray(value)) {
    return value.some(hasPlusInLexicalForms);
  }
  if (value && typeof value === "object") {
    return Object.values(value).some(hasPlusInLexicalForms);
  }
  return false;
}

const copticChar = "[\\u03e2-\\u03ef\\u2c80-\\u2cff]";
const dialectSigla = "(?:Fb|Sl|Sa|Sf|AS|FS|[ABFLOMS])+";
const crossReferenceMeaningPatterns = [
  /\bCAUS\s+(?:of|van)\??/iu,
  new RegExp(
    `\\b(?:mostly|always|almost always|often|meestal|altijd|bijna altijd|vaak|rare except.*?|zeldzaam behalve.*?)\\s*=\\s*${dialectSigla}\\s+${copticChar}`,
    "iu",
  ),
  new RegExp(
    `\\b(?:only with|alleen met).*?${copticChar}\\s+${dialectSigla}\\s*=\\s*${copticChar}`,
    "iu",
  ),
  /\((?:same|hetzelfde)\?\)|\bv\.\s|\bopp(?:\b|\s+to\b)/iu,
  new RegExp(`\\b(?:cf|zie)\\s+${copticChar}`, "iu"),
] as const;
const grammarShorthandMeaningPatterns = [
  /\b(?:with|without|before|followed by|precedes|preceding|as|in|met|zonder|v[oó]?[oó]r|gevolgd door|gaat vooraf aan|als)\b.*\b(?:PRON|NOM|NEG|PFX|SFX|SBJ|OBJ|VBAL)\b/iu,
  /\b(?:prefix|particle|voorvoegsel|deeltje)\s+NEG\b/iu,
  /^(?:as (?:N|ADJ|ADV)|als (?:N|ADJ|ADV|bijwoord))(?:\b|\s|,)/u,
  /^(?:after (?:N|ADJ)|before N|vóór N|voor N|na (?:N|ADJ))(?:\b|\s|\()/iu,
  /^&\s*(?:STA|TR|INTR|REFL|ADV|N|ADJ)\b|^(?:with vbs|met werkwoorden)\b/iu,
] as const;
const governedVerbShorthandPattern =
  /(?:^|\b)c\s+(?:ACC|double\s+ACC|dubbele\s+ACC|dat(?:ive)?|[\u03e2-\u03ef\u2c80-\u2cff]+[=-]?)|\b(?:with|met)\s+(?:dat(?:ive|ief)?|[\u03e2-\u03ef\u2c80-\u2cff]+[=-]?)|\(\+\s*(?:dat(?:ive)?|[\u03e2-\u03ef\u2c80-\u2cff]+[=-]?)\)/iu;
const inlineDialectSigla = "(?:Fb|Sl|Sa|Sf|[ABFLOMS])+";
const inlineDialectQualifierPatterns = [
  new RegExp(
    `(?:^|\\s|\\()(?:mostly|rarely|oftenest|meestal|zelden|vaak)\\s+${inlineDialectSigla}(?:\\b|\\))`,
    "u",
  ),
  new RegExp(
    `\\(${inlineDialectSigla}\\s+(?:once|één keer|een keer|eenmaal)\\)|(?:^|\\s)${inlineDialectSigla}\\s*\\((?:once|rare|rarely|zeldzaam|ooit)\\)`,
    "u",
  ),
  new RegExp(
    `\\((?:not|niet)\\s+${inlineDialectSigla}\\)|(?:^|\\s)${inlineDialectSigla}\\s+(?:not\\s+biblical|niet\\s+bijbel)`,
    "u",
  ),
] as const;
const dialectCodesByLength = [...DICTIONARY_DIALECT_CODES].sort(
  (left, right) => right.length - left.length,
);
const grammarLabelSet = new Set<string>(DICTIONARY_SENSE_CODES);

function isDialectSourceLabel(value: string) {
  if (!value || grammarLabelSet.has(value)) {
    return false;
  }
  let index = 0;
  while (index < value.length) {
    const code = dialectCodesByLength.find((c) => value.startsWith(c, index));
    if (!code) {
      return false;
    }
    index += code.length;
  }
  return index > 0;
}

function collectMeaningTexts(entry: LexicalEntry) {
  return [
    ...entry.senses.flatMap((s) => [
      ...(s.meanings?.en ?? []),
      ...(s.meanings?.nl ?? []),
    ]),
    ...(entry.dialectMeanings ?? []).flatMap((m) => [
      ...(m.meanings?.en ?? []),
      ...(m.meanings?.nl ?? []),
    ]),
    ...(entry.genderedMeanings ?? []).flatMap((m) => [
      ...Object.values(m.meanings?.en ?? {}),
      ...Object.values(m.meanings?.nl ?? {}),
    ]),
  ];
}

function collectSenseProseTexts(entry: LexicalEntry) {
  return entry.senses.flatMap((s) => [
    ...(s.meanings?.en ?? []),
    ...(s.meanings?.nl ?? []),
    ...(s.notes?.en ?? []),
    ...(s.notes?.nl ?? []),
  ]);
}

function collectNoteTexts(entry: LexicalEntry) {
  return [
    ...entry.senses.flatMap((s) => [
      ...(s.notes?.en ?? []),
      ...(s.notes?.nl ?? []),
    ]),
    ...(entry.dialectMeanings ?? []).flatMap((m) => [
      ...(m.notes?.en ?? []),
      ...(m.notes?.nl ?? []),
    ]),
  ];
}

describe("dictionary dataset guardrails", () => {
  it("matches the dictionary schema", () => {
    const result = validateDictionaryEntries(dictionaryPayload);

    expect(formatDictionaryValidationIssues(result.issues, 200)).toEqual([]);
  });

  it("keeps entry IDs contiguous and aligned with array order", () => {
    expect(dictionary.map((entry) => entry.id)).toEqual(
      dictionary.map((_, index) => index + 1),
    );
  });

  it("keeps primary spellings free of variant lists and state metadata", () => {
    const noisyFields: Array<{ field: string; id: number; value: string }> = [];
    const primaryFields = [
      "absolute",
      "nominal",
      "pronominal",
      "stative",
    ] as const;

    for (const entry of dictionary) {
      if (
        hasTopLevelComma(entry.headword) ||
        hasHeadwordOrAbsoluteStructuralNotation(entry.headword)
      ) {
        noisyFields.push({
          field: "headword",
          id: entry.id,
          value: entry.headword,
        });
      }

      for (const [dialect, forms] of Object.entries(entry.dialects)) {
        for (const field of primaryFields) {
          const value = forms[field] ?? "";
          if (
            hasTopLevelComma(value) ||
            (field === "absolute" &&
              hasHeadwordOrAbsoluteStructuralNotation(value))
          ) {
            noisyFields.push({
              field: `${dialect}.${field}`,
              id: entry.id,
              value,
            });
          }
        }
        for (const value of forms.variants?.absolute ?? []) {
          if (hasHeadwordOrAbsoluteStructuralNotation(value)) {
            noisyFields.push({
              field: `${dialect}.variants.absolute`,
              id: entry.id,
              value,
            });
          }
        }
      }
    }

    expect(noisyFields).toEqual([]);
  });

  it("stores construct participles as tilde-marked forms outside nominal state", () => {
    const issues: Array<{ dialect: string; id: number; reason: string }> = [];

    for (const entry of dictionary) {
      for (const [dialect, forms] of Object.entries(entry.dialects)) {
        if (/^PC\b/u.test(forms.nominal ?? "")) {
          issues.push({ dialect, id: entry.id, reason: "nominal PC prefix" });
        }
        if ((forms.participles?.length ?? 0) > 1) {
          issues.push({ dialect, id: entry.id, reason: "multiple primary PC" });
        }
        for (const form of collectConstructParticiples(forms)) {
          if (!form.endsWith("~") || /\s/.test(form)) {
            issues.push({ dialect, id: entry.id, reason: `invalid: ${form}` });
          }
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it("uses dagger rather than plus for stative markers in lexical forms", () => {
    const plusIds = dictionary
      .filter((entry) =>
        hasPlusInLexicalForms([
          entry.headword,
          entry.dialects,
          entry.inflections,
        ]),
      )
      .map((entry) => entry.id);

    expect(plusIds).toEqual([]);
  });

  it("keeps structured gendered forms displayable as gendered headings", () => {
    const invalidGenderedEntries = dictionary
      .filter(
        (entry) =>
          getEntryNounGender(entry) === "M" &&
          Boolean(entry.inflections?.feminine) &&
          getGenderedHeadingParts(entry).length < 2,
      )
      .map((entry) => entry.id);

    expect(invalidGenderedEntries).toEqual([]);
  });

  it("requires explicit valency on stative, reflexive, impersonal, and governed verb senses", () => {
    const untaggedVerbSenses = dictionary.flatMap((entry) =>
      entry.senses.flatMap((sense, senseIndex) => {
        const { form, pos, prepGovernment, tags, valency, voice } =
          sense.grammar;
        const requiresValency =
          form === "STA" ||
          voice === "REFL" ||
          prepGovernment !== undefined ||
          (tags ?? []).some((tag) => tag.startsWith("IMPERS"));

        return pos === "V" && requiresValency && valency === undefined
          ? [{ id: entry.id, senseIndex }]
          : [];
      }),
    );

    expect(untaggedVerbSenses).toEqual([]);
  });

  it("omits bare uncertainty, grammar, dialect, and ellipsis stubs", () => {
    const noteStubs = dictionary.flatMap((entry) =>
      collectNoteTexts(entry)
        .map((n) => n.trim())
        .filter(
          (n) =>
            /^(?:\?|[mf])$/iu.test(n) ||
            grammarLabelSet.has(n) ||
            isDialectSourceLabel(n),
        )
        .map((note) => ({ id: entry.id, note })),
    );
    const ellipsisMeanings = dictionary.flatMap((entry) =>
      collectMeaningTexts(entry)
        .filter((meaning) => /^\.{2,}$/u.test(meaning.trim()))
        .map((meaning) => ({ id: entry.id, meaning })),
    );

    expect(noteStubs).toEqual([]);
    expect(ellipsisMeanings).toEqual([]);
  });

  it("keeps trailing dialect sigla and inline dialect qualifiers out of prose", () => {
    const trailingDialectMeanings = dictionary.flatMap((entry) =>
      collectMeaningTexts(entry)
        .filter((meaning) => {
          const lastToken = meaning.trim().split(/\s+/).at(-1);
          return Boolean(lastToken && isDialectSourceLabel(lastToken));
        })
        .map((meaning) => ({ id: entry.id, meaning })),
    );
    const inlineDialectProse = dictionary.flatMap((entry) =>
      collectSenseProseTexts(entry)
        .filter((value) =>
          inlineDialectQualifierPatterns.some((pattern) => pattern.test(value)),
        )
        .map((value) => ({ id: entry.id, value })),
    );

    expect(trailingDialectMeanings).toEqual([]);
    expect(inlineDialectProse).toEqual([]);
  });

  it("keeps unstructured cross-reference and grammar shorthand out of sense prose", () => {
    const crossReferenceMeanings = dictionary.flatMap((entry) =>
      collectMeaningTexts(entry)
        .filter((meaning) =>
          crossReferenceMeaningPatterns.some((p) => p.test(meaning)),
        )
        .map((meaning) => ({ id: entry.id, meaning })),
    );
    const grammarShorthandProse = dictionary.flatMap((entry) => [
      ...entry.senses.flatMap((s) =>
        [...(s.meanings?.en ?? []), ...(s.meanings?.nl ?? [])]
          .filter(
            (m) =>
              grammarShorthandMeaningPatterns.some((p) => p.test(m)) ||
              (s.grammar.pos === "V" &&
                Boolean(s.grammar.prepGovernment) &&
                governedVerbShorthandPattern.test(m)),
          )
          .map((value) => ({ id: entry.id, value })),
      ),
      ...collectSenseProseTexts(entry)
        .filter((value) => /^\(?CAUS\)?(?:\s|$)/u.test(value))
        .map((value) => ({ id: entry.id, value })),
    ]);

    expect(crossReferenceMeanings).toEqual([]);
    expect(grammarShorthandProse).toEqual([]);
  });
});
