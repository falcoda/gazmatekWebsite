# Validation, Contracts And OpenAPI

When to read this: before you add or change a request/response shape, a Zod
schema (`src/schemas/*`), a controller handler signature, an OpenAPI path
declaration (`src/openapi/*`), `src/helpers/validation.ts`, or the generated
`openapi.json`. This is the detail behind Rule 5 in the
[backend map](../../AGENTS.md#rule-5-one-zod-schema-is-the-single-source-of-truth-per-contract).

## Rule 5: One Zod schema is the single source of truth per contract

- define each request/response contract once as a Zod schema in `src/schemas/*`
- derive TS types with `z.infer`, the OpenAPI document with `zod-openapi` (`src/openapi/`), and runtime validation with `validateRequest` — never hand-write a duplicate interface or JSON Schema block
- type handlers with `ValidatedRequest` and wire them with `validated(...)`; do not cast `req` inside controllers

## Validation And Contracts

### Single source of truth (Rule 5)

Every request and response contract is defined **once**, as a Zod schema in
`src/schemas/<resource>.ts` (cross-domain ones live in `src/schemas/shared.ts`).
Everything else is derived from it — never hand-write a TypeScript interface or a
JSON Schema block that duplicates a contract.

```
src/schemas/<resource>.ts        →  the Zod schema (the ONLY definition)
        │
        ├─ z.infer  ─────────────→  src/controllers/<resource>/types.ts  (TS types)
        ├─ src/openapi/* (zod-openapi)  →  openapi.json + Swagger (/docs)
        └─ validateRequest(...)   →  runtime validation, wired at route level
```

Concretely:

- request **and** response shapes are Zod schemas (`createExampleBodySchema`,
  `createExampleResponseSchema`, …) in `src/schemas/*`
- `src/controllers/<resource>/types.ts` only re-exports `z.infer<typeof …>` —
  no hand-written `interface`
- `src/openapi/*` declares the OpenAPI document with `zod-openapi`
  (`createDocument`); the components are the Zod objects themselves, registered by
  name — no hand-written JSON Schema. `z.date()` renders as a `date-time` string
  (Express serialises `Date` to ISO over the wire)
- reserve `src/types/*` for shared cross-domain types that are not request/response contracts

### Document contracts with `.describe()`

Add `.describe("…")` to a Zod field or schema — it flows into the OpenAPI
`description`, so the **same sentence** documents several places at once:

- the **Swagger UI** (`/docs`);
- the generated **frontend types** (`frontend/src/types/api/<resource>.ts`),
  where each `.describe()` becomes a JSDoc comment on that field/type;
- editor hover and autocomplete, on both the backend and the frontend.

```ts
export const authUserSchema = z.object({
  user_id: z.number().int().describe("Stable numeric identifier of the user"),
  email: z.string().describe("User's email address"),
});
```

Rules:

- describe **fields** for per-property JSDoc; describe a **schema**
  (`z.object(...).describe(...)`) for a type-level summary
- describe what the value *is*, not validation mechanics — bounds like
  `min`/`max` stay in the schema and are intentionally dropped from the generated
  types
- it is documentation only: `.describe()` never changes `z.infer` types or
  runtime validation, so it is always safe to add

### Typed handlers

`validateRequest` parses each part and **replaces** `req.body`/`req.query`/`req.params`
with the coerced, defaulted value. Controllers must read that validated input
through `ValidatedRequest<Body, Query, Params>` (from `@src/helpers/validation`)
instead of Express's `Request`, so coerced types (e.g. a `z.coerce.number()`
query param) stay typed without `as unknown as` casts.

Because Express's `RequestHandler` constrains `query`/`params` to `ParsedQs`,
wire each handler through the `validated(...)` adapter in the domain assembler
(`controllers/<resource>/index.ts`). That adapter is the single, intentional
boundary cast — never scatter casts through controllers.

```ts
// schemas/example.ts
export const createExampleBodySchema = z.object({ name: z.string() });

// controllers/example/types.ts
export type CreateExampleBody = z.infer<typeof createExampleBodySchema>;

// controllers/example/exampleCRUD.ts
async add(
  req: ValidatedRequest<CreateExampleBody>,
  res: Response<CreateExampleResponse>,
  next: NextFunction,
) { /* req.body is fully typed, no cast */ }

// controllers/example/index.ts
this.add = validated(exampleCRUD.add.bind(exampleCRUD));

// routes/example.ts
router.post("/", authenticate(pool), validateRequest({ body: createExampleBodySchema }), controller.add);
```

Rules:

- define schemas (request and response) in `src/schemas/*`; never duplicate a contract shape
- derive types in `src/controllers/<resource>/types.ts` with `z.infer`
- declare the OpenAPI document in `src/openapi/*` with `zod-openapi`
- type controller handlers with `ValidatedRequest`, wire them with `validated(...)`
- wire `validateRequest({ body|query|params })` at route level with the same schema
- keep `default`/`min`/`max` bounds in the schema, not re-implemented in the controller

## Swagger

The API documentation is **schema-first**: the OpenAPI 3.1 document is built from
the Zod schemas + typed path declarations in `src/openapi/` with `zod-openapi`
(`createDocument`). The UI is served with `swagger-ui-express` — there is no
`swagger-jsdoc`.

Endpoints:

- `GET /docs` — Swagger UI
- `GET /docs/json` — the OpenAPI JSON

Layout (`src/openapi/`):

- `document.ts` — assembles `createDocument(...)`: info, servers, security
  schemes, and the named components. Each component is registered in Zod's global
  registry by a stable name (`MeResponse`, `RegisterBody`, …) — the **same** Zod
  object the routes validate against, so the spec can never drift from runtime.
- `<resource>.ts` — one file per resource (`auth`, `example`, `organization`,
  `health`) exporting a `ZodOpenApiPathsObject` (per operation: `tags`,
  `requestBody`/`requestParams`, `responses` referencing the Zod schemas,
  `security`). `shared.ts` holds the `jsonBody` / `validationError` / `security`
  helpers.

Rules:

- routes stay thin (auth + `validateRequest` + controller); **never** add
  `@swagger` JSDoc — declare the operation in `src/openapi/<resource>.ts`
- to expose a new contract: add its Zod schema, register it in `document.ts`
  `COMPONENTS`, and reference it from the resource's paths file

### Generated OpenAPI artifact (shared with the frontend)

`npm run generate:openapi` writes the live spec to `backend/openapi.json` via the
exported `buildSwaggerSpec()` (`src/helpers/swagger.ts`) — the same document
served at `/docs/json`, but on disk. The frontend consumes it to generate its
typed contracts (`frontend/src/types/api/`), so a single source of truth flows
end to end: Zod schema → `src/openapi/` (zod-openapi) → `openapi.json` →
frontend types.

Rules:

- the generator (`scripts/generate-openapi.ts`) never touches the database — it
  seeds placeholder `DATABASE_*` vars only to satisfy config's import-time env
  guard, then builds the spec object; the values never reach the spec
- commit `openapi.json` alongside the schema change that produced it, like any
  other generated artifact (cf. Rule 0 for pgtyped)
- regenerate after changing any request/response schema or path declaration; the
  frontend's `npm run generate:api` reruns this script first, then regenerates
  its types
