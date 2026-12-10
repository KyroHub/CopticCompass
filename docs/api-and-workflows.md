# API, AI, and Data Workflows

This document outlines the technical details for Coptic Compass's AI capabilities, OCR ingestion, RAG, grammar data workflows, and the public API.

## Contents

- [AI, OCR, and RAG](#ai-ocr-and-rag)
- [Data Workflows](#data-workflows)
- [Public APIs](#public-apis)
- [Communications and Public Docs](#communications-and-public-docs)
- [Troubleshooting](#troubleshooting)

## AI, OCR, and RAG

The repository includes a production-integrated AI workflow called Shenute AI, plus a server-side OCR proxy and admin-facing RAG ingestion tools.

Implementation placement follows the architecture guide:

- app route files under `src/app/api` stay thin and delegate to feature or
  shared server helpers
- Shenute chat, retrieval, feedback, and history implementations live under
  `src/features/shenute/lib/server`
- admin RAG route implementations live under `src/features/admin/lib/server`
- OCR proxy infrastructure shared by the API route, server action, and RAG
  ingestion lives in `src/lib/server/ocrService.ts`

### Shenute API (`/api/shenute`)

- Endpoint: `POST /api/shenute`
- Default provider: `thoth`
- Supported providers: `thoth`, `openrouter`, `gemini`, `gemini_nmt`, `hf`
- Payload style: AI SDK UI messages
- Runtime behavior:
  - provider selection from request body (`inferenceProvider`)
  - retry/fallback for transient failures
  - `gemini_nmt` is accepted as a request provider and maps to Gemini for RAG
    execution
  - fallback path when Hugging Face is rate-limited
- Public failures use the shared error payload shape
  `{ success: false, code, error, requestId? }`. Provider exceptions, token
  names, stack traces, and raw upstream messages stay in server logs.

### Public Error Responses

AI and OCR-facing public routes should map failures through `src/lib/errors.ts`:

- `toPublicError` maps known app error codes and unknown thrown errors to
  localized public copy.
- `jsonErrorResponse` returns the stable JSON error shape with
  `Cache-Control: no-store` and a generated request id for server-side
  failures.
- Raw `error.message`, environment variable names, provider debug text, and
  database details should not be returned to public clients.

Read-only dataset and analytics routes that use `publicApiJsonResponse` may
return a simpler `{ error: string }` shape today. Keep those messages stable,
non-sensitive, and client-safe unless the route is migrated to the shared error
helper.

Guardrail tests in `src/app/errorHandling.guardrails.test.ts` catch common
regressions such as `alert(`, raw `error.message` rendering, direct
`payload.error` rendering, and environment variable names in non-technical UI
copy.

### THOTH AI Credits

THOTH AI is credited to Dr. So Miyagawa (Associate Professor of Linguistics and Egyptology, University of Tsukuba). His research integrates computational linguistic methods with traditional philological approaches.

- Public profile: https://github.com/somiyagawa

The integration uses THOTH's Dify-compatible API through `THOTH_BASE_URL` and
`THOTH_API_KEY`. The provider's active model and knowledge-base composition are
managed externally and may change independently of this repository, so do not
hard-code those provider-internal details into app behavior or documentation.
The Coptic Compass runtime dictionary remains the normalized JSON dataset
described below.

### OCR Proxy (`/api/ocr`)

- Endpoint: `POST /api/ocr`
- Expected input: `multipart/form-data`
- Proxy flow:
  - client uploads file to `/api/ocr`
  - app forwards to `OCR_SERVICE_URL`
  - upstream body and content-type are returned to client
- Public OCR failures return `{ success: false, code, error, requestId? }`
  with friendly copy only. Upstream statuses, field-candidate retries, and
  environment details stay in server logs.
- Optional controls:
  - query `?lang=<code>` (for example `cop`)
  - `OCR_UPLOAD_FIELD` to match upstream form-field conventions

### Admin RAG Ingestion (`/api/admin/rag/*`)

- Ingestion endpoint: `POST /api/admin/rag/ingest`
- Status endpoint: `GET /api/admin/rag/status`
- Logs endpoint: `GET /api/admin/rag/logs`
- JSON source ingestion: `POST /api/admin/rag/ingest-json-sources`
- Supported file types: DOCX, image (OCR), and text-like formats up to 15 MB (PDF ingestion is disabled)
- Processing pipeline:
  - validate upload size and supported source type before touching the database
  - extract text (local DOCX/text reader or OCR for images when enabled)
  - chunk with overlap
  - generate embeddings via selected provider
  - normalize embedding dimensions for DB compatibility
  - stage replacement batches in `public.coptic_documents` tagged by `metadata.ingestionId` and sweep superseded source chunks only after all batches succeed
- Admin-facing operational failures should show calm summary copy first and put
  raw provider/database details behind the shared admin technical-details
  disclosure. Do not render raw operational error strings directly as the main
  notice.

Implementation is split by pipeline responsibility:

| Concern                             | Module                                             |
| ----------------------------------- | -------------------------------------------------- |
| Public ingestion orchestration      | `src/features/admin/lib/ragIngestion.ts`           |
| Request and upload validation       | `src/features/admin/lib/ragRequestPayload.ts`      |
| Source file classification          | `src/features/admin/lib/sourceFiles.ts`            |
| Source file reading                 | `src/features/admin/lib/ragSourceReaders.ts`       |
| Chunking                            | `src/features/admin/lib/ragChunking.ts`            |
| Embeddings and vector normalization | `src/features/admin/lib/ragEmbeddings.ts`          |
| Staged persistence and rollback     | `src/features/admin/lib/ragPersistence.ts`         |
| Logging and notices                 | `src/features/admin/lib/ragIngestionLogging.ts`    |
| JSON source ingestion               | `src/features/admin/lib/ragJsonSourceIngestion.ts` |

Keep new provider, source, or persistence behavior in the narrow pipeline module
that owns it. The public admin routes and response/log shapes should stay
compatible when internals are refactored.

### Embedding Dimensions

There are two separate dimension concepts:

- Source embedding dimension: what the provider/model returns.
- Storage vector dimension: what `public.coptic_documents.embedding` expects.

Current model defaults in this project:
| Provider | Model | Source Dimension |
| ------------ | ------------------------------------------- | ---------------------------------- |
| Gemini | `gemini-embedding-2-preview` | `3072` (configured output default) |
| Hugging Face | `sentence-transformers/all-mpnet-base-v2` | `768` |
| OpenRouter | `nvidia/llama-nemotron-embed-vl-1b-v2:free` | `2048` |

Current DB target:

- `RAG_VECTOR_DIMENSIONS=768`

Implementation notes:

- Ingestion reconciles source dimensions to `RAG_VECTOR_DIMENSIONS` before DB insert.
- If the DB reports a different expected `vector(N)` size, ingestion can auto-adapt and retry.

## Data Workflows

### Grammar

Grammar lesson source files live under `src/content/grammar`. They are exported into public JSON files used by the site and API.

```bash
npm run data:grammar:export
```

The export writes to `public/data/grammar/v1` and also runs automatically before production builds.

### Dictionary

The public dictionary currently ships from the normalized checked-in dataset at `public/data/dictionary.json`.

Runtime dictionary data should stay structured and app-facing: dialect forms,
localized senses, gendered meanings, dialect-restricted meanings, Greek context,
hierarchical inflections, entry relations, etymology, part of speech, and
gender. Raw/source-only text fields, attestations, source dumps, and one-off
migration artifacts are intentionally not part of the runtime payload.

For field-level dictionary editing rules, use the [Dictionary JSON Guide](./dictionary-json.md).

Primary app surfaces:

- `/en/dictionary` and `/nl/dictionary` for localized search and browsing.
- `/en/entry/<id>` and `/nl/entry/<id>` for canonical localized entry pages.

Dictionary API surfaces:

- `/api/v1/dictionary/search?q=<query>` for paginated search.
- `/api/v1/dictionary/search-index` for the reduced client/search index.

## Public APIs

The repository exposes read-only public grammar and dictionary datasets, plus
app-supporting JSON helpers used by the current UI.

Grammar entry points:

- `/api/v1/grammar`
- `/api/v1/grammar/manifest`
- `/api/v1/grammar/lessons`
- `/api/v1/grammar/lessons/<slug>`
- `/api/v1/grammar/concepts`
- `/api/v1/grammar/concepts/<id>`
- `/api/v1/grammar/examples`
- `/api/v1/grammar/exercises`
- `/api/v1/grammar/footnotes`
- `/api/v1/grammar/sources`
- `/api/v1/grammar/sources/<id>`

Dictionary entry points:

- `/api/v1/dictionary/search`
- `/api/v1/dictionary/search-index`

Analytics helper:

- `/api/v1/analytics/drilldown` for paginated dictionary analytics drilldowns.
  It is an app-supporting public JSON route and is not currently included in
  the combined OpenAPI document.

Docs and developer pages:

- `/api-docs`
- `/api/openapi.json` for the combined public OpenAPI document covering grammar, dictionary, Shenute AI, and OCR
- `/en/developers`
- `/nl/developers`

OpenAPI assembly lives in `src/features/api-docs/lib`. Keep
`publicOpenApiComponents.ts` and `publicOpenApi.ts` as stable entry points, but
place grouped schemas, parameters, paths, and responses in the adjacent
`publicOpenApi*` modules. Split by public contract group rather than by file
length.

## Communications and Public Docs

Communications surfaces share the same public product framing as the website:
`Coptic Compass` as the brand name, `Digital Coptology Platform` as the concise
descriptor, and a calm scholarly voice for release, notification, and contact
copy.

Implementation references:

- `src/lib/communications/mailBrand.ts` centralizes the communication brand
  name, descriptor, public URL, and email color tokens.
- `src/features/communications/lib/server` owns audience sync, double opt-in
  requests, and Resend contact synchronization.
- `src/features/communications/components/AudienceOptInConfirmationEmail.tsx`
  renders the audience opt-in confirmation email.
- `src/features/contact/components/ContactEmailTemplate.tsx` renders owner
  contact-message notifications.
- `src/features/communications/lib/releases.ts` builds content release email
  text and HTML.
- `src/lib/notifications/events.ts` wraps generic notification text in the
  same branded email shell when no richer React or HTML template is supplied.

Public documentation and repository presentation live in:

- `README.md`
- `docs/coptic-compass-brand-guide.md`
- `docs/architecture.md`
- `docs/environment-setup.md`
- `docs/dutch-localization-style-guide.md`
- `public/readme/*` for README screenshots and social preview images.

When public screenshots are updated, keep README image paths in sync and remove
references to deleted files. When communication copy changes, update both the
runtime templates and any public setup notes that mention the affected sender,
segment, or worker behavior.

Additional app API surfaces:

- `/api/shenute`
- `/api/shenute/history`
- `/api/shenute/feedback`
- `/api/ocr`
- `/api/admin/rag/status`
- `/api/admin/rag/logs`
- `/api/admin/rag/ingest`
- `/api/admin/rag/ingest-json-sources`

## Troubleshooting

### Admin dashboard shows submission/database errors

Symptoms: pending submissions count falls back to `0`, submissions section shows setup/database warning.
Checks:

- apply latest Supabase migrations (`npm run db:push`)
- verify `submissions` schema is up to date (including soft-delete support)
- verify admin account/role and session are valid
- open the technical-details disclosure for the raw Supabase/provider message;
  keep the primary notice user-readable

### RAG insert fails with vector dimension mismatch

Example: `Failed to insert document chunks: expected 768 dimensions, not 2048`
Checks:

- confirm `RAG_VECTOR_DIMENSIONS` matches your DB column (`vector(768)` by default)
- confirm source model dimension for your selected provider
- keep one vector table per target dimension in production if you want strict no-reprojection indexing

### OCR errors or empty extraction

Checks:

- verify `OCR_SERVICE_URL`
- set `OCR_UPLOAD_FIELD` if upstream expects non-default form field names
- test OCR endpoint directly: `POST /api/ocr?lang=cop` with a sample image/PDF
- confirm the user-facing response uses a stable `code`; check server logs for
  upstream status or upload-field diagnostics

### Local dev server repeatedly exits

Checks:

- ensure Node version matches `.nvmrc`, `.node-version`, and `package.json` engines (`22.13.x`)
- remove stale lock file (`.next/dev/lock`) and restart
- run focused lint/type checks for touched files when dev-server output is noisy
