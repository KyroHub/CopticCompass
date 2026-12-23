# Coptic Compass Dictionary — Provenance, License & Attribution

This document defines the lexicographical provenance, usage rights, and
attribution terms for the **Coptic Compass Dictionary** dataset
([`public/data/dictionary.json`](../public/data/dictionary.json)) and the public
dictionary API endpoints (`/api/v1/dictionary/search` and
`/api/v1/dictionary/search-index`).

## Scope

Coptic Compass separates licensing across three distinct layers of the platform:

- **Application source code:** Licensed under the [MIT License](../LICENSE).
- **Coptic Compass Dictionary dataset:** Free to use with attribution under the
  terms set out in this document.
- **Grammar lessons & publications:** Original pedagogical and editorial works by
  Kyrillos Wannes are `all-rights-reserved` unless explicitly stated otherwise in
  their respective rights metadata.

## Provenance & Editorial Lineage

The **Coptic Compass Dictionary** is built on a multi-layered scholarly and
digital lexicographical lineage:

1. **Upstream Composite Baseline — [ⲣⲉⲙⲛ̀Ⲭⲏⲙⲓ](https://remnqymi.com) (March 2026):**
   The foundational lexical data derives from **[`ⲣⲉⲙⲛ̀Ⲭⲏⲙⲓ`](https://remnqymi.com)**
   ([remnqymi.com](https://remnqymi.com), March 2026 release), a composite
   Coptic dictionary database that brings together three established digital
   Coptic lexical corpora:
   - **Kellia** (_KELLIA_ / Comprehensive Coptic Lexicon collaborative)
   - **St. Macarius**
   - **Marcion**
2. **Parsing, Curation & Expansion — Kyrillos Wannes (2026–present):**
   Building on the March 2026 [`ⲣⲉⲙⲛ̀Ⲭⲏⲙⲓ`](https://remnqymi.com) baseline, the
   dataset has been systematically parsed, restructured, refined, corrected, and
   expanded by **Kyrillos Wannes** for **Coptic Compass**, including:
   - decomposition of raw prose glosses into a normalized, typed relational
     schema (`dialects`, `variants`, `inflections`, `senses`, `genderedMeanings`,
     `dialectMeanings`, `relations`, `greekContext`, and `etym`)
   - philological corrections, duplicate reconciliation, and ongoing lexical
     additions
   - Bohairic orthographic and _jinkim_ vocalization refinements alongside
     multi-dialect state inventories
   - full bilingual **English** and **Dutch** sense and note localization

For technical schema conventions and field-level editing rules, see the
[Dictionary JSON Guide](./dictionary-json.md).

## License & Terms of Use

Copyright © 2026 Kyrillos Wannes / Coptic Compass (compilation, normalized
schema, editorial corrections, expansions, and Dutch–English localization),
incorporating upstream lexical material from [`ⲣⲉⲙⲛ̀Ⲭⲏⲙⲓ`](https://remnqymi.com)
(March 2026: Kellia, St. Macarius, and Marcion).

The **Coptic Compass Dictionary** dataset is **free to use, copy, query, adapt,
and redistribute** for scholarly research, language education, church and
liturgical study, and software or API integrations, subject to the following
conditions:

1. **Attribution to Coptic Compass:** Any application, website, dataset,
   publication, or derivative resource that uses or redistributes data from the
   Coptic Compass Dictionary must provide clear, visible attribution to
   **Coptic Compass** (`https://www.copticcompass.com`) and credit editorial
   curation to **Kyrillos Wannes**.
2. **Preservation of Upstream Lineage:** Redistributed copies or substantial
   extracts of the dataset must retain acknowledgement of the upstream
   **[`ⲣⲉⲙⲛ̀Ⲭⲏⲙⲓ`](https://remnqymi.com) (March 2026)** baseline
   (`https://remnqymi.com`) and its constituent databases (**Kellia**,
   **St. Macarius**, and **Marcion**), as well as any more specific upstream
   scholarly licenses where applicable.
3. **Indication of Modifications & Non-Endorsement:** If you alter, subset, or
   extend the dataset in a redistributed derivative, indicate that changes were
   made and do not imply official endorsement by Coptic Compass or the upstream
   database authors.

## Recommended Attribution Formats

### Web, Mobile, or Software Integrations

> Dictionary data from the **Coptic Compass Dictionary** (ed. Kyrillos Wannes,
> [copticcompass.com](https://www.copticcompass.com)), based on
> [_ⲣⲉⲙⲛ̀Ⲭⲏⲙⲓ_](https://remnqymi.com) (March 2026; combining the Kellia,
> St. Macarius, and Marcion databases).

### Dataset Redistribution / README Notice

```text
This project incorporates lexical data from the Coptic Compass Dictionary
(https://www.copticcompass.com), parsed, refined, corrected, and expanded by
Kyrillos Wannes from the ⲣⲉⲙⲛ̀Ⲭⲏⲙⲓ database (https://remnqymi.com, March 2026),
which combines the Kellia, St. Macarius, and Marcion Coptic dictionary databases.
```

### Academic & Bibliographic Citation

> Wannes, Kyrillos (ed.). _Coptic Compass Dictionary_. Antwerp: Coptic Compass,
> 2026–. Based on _ⲣⲉⲙⲛ̀Ⲭⲏⲙⲓ_ (https://remnqymi.com, March 2026; integrating the
> Kellia, St. Macarius, and Marcion dictionary databases), parsed, refined,
> corrected, and expanded. Available at
> https://www.copticcompass.com/en/dictionary.

## Disclaimer & Corrections

The Coptic Compass Dictionary is provided **"as is"**, without warranty of any
kind, express or implied. Lexicographical corrections, dialect attestations, and
gloss refinements are welcome via pull request or through the reporting tools on
[copticcompass.com](https://www.copticcompass.com).
