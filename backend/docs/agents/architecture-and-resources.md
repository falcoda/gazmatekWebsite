# Architecture And Resources

When to read this: before adding a route, controller, service or a whole new
resource/domain, or when you need to know where a file lives (`src/apps/`,
`src/routes/`, `src/controllers/`, `src/services/`, `src/types/`) and which
import alias to use. The strict rules are in the [backend map](../../AGENTS.md).

## Structure

### Entry points

- `src/index.ts`: main entry point
- `src/apps/api.ts`: HTTP boot and shutdown registration
- `src/apps/createApp.ts`: Express composition, routes, Swagger, metrics, error handling
- `src/apps/blogSeo.ts`: server-rendered blog articles for crawlers (read from CovalPress, see [blog-covalpress.md](blog-covalpress.md))
- `src/apps/siteSeo.ts` + `src/apps/seoManifest.ts`: pre-rendered pages, `robots.txt`, `sitemap.xml`, `llms.txt` (see [seo-and-geo.md](seo-and-geo.md))

### Config and shared helpers

- `src/helpers/config/config.ts`: source of truth for runtime config and env validation
- `src/helpers/constants.ts`: centralized `as const` constants (roles, auth scopes, SEO, reserved email domains, …)
- `src/helpers/logger.ts`: application logger
- `src/helpers/error/errors.ts`: application error hierarchy
- `src/helpers/error/constants.ts`: `HTTP_STATUS` and error constants
- `src/helpers/messages.ts`: centralized success messages
- `src/helpers/validation.ts`: centralized Zod request validation
- `src/helpers/metrics.ts`: Prometheus metrics
- `src/helpers/swagger.ts`: Swagger UI and JSON setup
- `src/helpers/lifecycle.ts`: lifecycle and graceful shutdown handling
- `src/helpers/crypto.ts`: token hashing and AES-256-GCM field encryption
- `src/helpers/timezone.ts`: timezone-aware wall-clock conversions
- `src/helpers/authCookies.ts`: auth cookie set/clear/read (see [auth.md](auth.md))
- `src/helpers/url.ts`: URL string helpers (`trimTrailingSlashes`, linear, no backtracking regex)
- `src/helpers/authorization.ts`: service-layer policy helpers (see [authorization.md](authorization.md))
- `src/helpers/email.ts`: recipient partitioning for the mailer (see [platform-services.md](platform-services.md))
- `src/helpers/seo.ts` / `src/helpers/html.ts`: crawler-route helpers and blog HTML sanitizing (see [seo-and-geo.md](seo-and-geo.md))

### Database

- `src/db/dbConnect.ts`: PostgreSQL pool
- `src/db/migrate.ts`: migrations runner
- `src/db/seed.ts`: seed runner
- `src/db/runSqlFiles.ts`: shared SQL file runner
- `src/db/transaction.ts`: `withTransaction` / `bulkInsert`
- `src/db/generatePgTypedConfig.ts`: `pgtyped.json` generator
- `src/db/migrations/*.sql`, `src/db/seeds/*.sql`, `src/db/query/<entity>/`

See [database.md](database.md).

### Background jobs

- `src/jobs/scheduler.ts`: node-cron scheduler, gated by `FEATURE_JOBS`
- `src/jobs/jobConstants.ts`: centralized job names and cron expressions
- `src/jobs/example/exampleJob.ts`: example job to copy when adding real ones

### Middleware

- `src/middleware/observability/requestContext.ts`
- `src/middleware/observability/requestLogger.ts`
- `src/middleware/auth/authenticate.ts`
- `src/middleware/auth/authorize.ts`
- `src/middleware/auth/authUserCache.ts`
- `src/middleware/auth/strategies/jwt.ts`
- `src/middleware/auth/strategies/apiKey.ts`
- `src/middleware/security/rateLimit.ts`

### Routes, schemas and controllers

- `src/routes/index.ts`
- `src/routes/health.ts`
- `src/routes/auth.ts`
- `src/routes/example.ts`
- `src/routes/organization.ts`
- `src/schemas/*.ts` and `src/openapi/*.ts` (see [validation-and-contracts.md](validation-and-contracts.md))
- `src/controllers/health/healthController.ts`
- `src/controllers/auth/index.ts`, `src/controllers/auth/authCRUD.ts`
- `src/controllers/example/index.ts`
- `src/controllers/example/exampleCRUD.ts`
- `src/controllers/organization/index.ts`, `src/controllers/organization/organizationCRUD.ts`

### Services

- `src/services/example/exampleService.ts`
- `src/services/auth/*` (`authService.ts`, `tokenService.ts`, `userRefreshTokenStore.ts`)
- `src/services/organization/organizationService.ts`
- `src/services/notifications/index.ts`
- `src/services/mailer/index.ts`
- `src/services/storage/*`
- `src/services/blog/covalPressService.ts`

### Types

- `src/types/requestTypes.ts`
- `src/controllers/auth/types.ts`
- `src/controllers/example/types.ts`
- `src/controllers/organization/types.ts`
- `src/types/config.ts`

### Docker

The repository Docker stack is centralized in `docker/docker-compose.yml` at repo root. See [docker.md](docker.md).

## Imports

Use:

- `@src/*` for application code
- `@lib/*` for the shared embedded library (`src/covaltech-tsnode-backend/`)

Avoid deep relative imports.

## API

The API is assembled in `src/apps/createApp.ts` and started from `src/apps/api.ts`.

Exposed endpoints include:

- `/api/example` (`GET` list, `POST`, `PUT`, `DELETE`) and `/api/example/:id` (`GET`)
- `/api/organizations/:orgId`
- `/api/auth/*` (`register`, `login`, `refresh`, `logout`, `me`, `forgot-password`, `reset-password`)
- `/api/health/live`
- `/api/health/ready`
- `/api/health/details`
- `/metrics` when enabled
- `/docs` and `/docs/json` when Swagger is enabled

An unknown `/api/*` route always answers a JSON `404 Route not found`; only
non-API paths fall through to the SPA shell.

`CORS_ORIGIN` is a comma-separated list of exact origins (credentialed CORS);
`*` is rejected at startup.

## Service Layer

Rules:

- keep routers thin
- keep controllers HTTP-focused
- move reusable business logic into `services/`

Example service layer file:

- `src/services/example/exampleService.ts`

## Convention For Adding A Resource

Creation pattern:

1. `src/routes/<resource>.ts`: HTTP routes, validation, auth, no business logic
2. `src/schemas/<resource>.ts`: Zod schemas per operation
3. `src/controllers/<resource>/types.ts`: request and response contracts
4. `src/controllers/<resource>/index.ts`: domain assembler, instantiates service and injects it into CRUD handlers
5. `src/controllers/<resource>/<resource>CRUD.ts`: HTTP handlers, service injected through constructor, never instantiate the service inside the handler file
6. `src/services/<resource>/<resource>Service.ts`: business logic, one method per operation, no union returns such as `T | T[]`
7. `src/db/query/<resource>/`: pgtyped queries only

Then declare the operations in `src/openapi/<resource>.ts` (see
[validation-and-contracts.md](validation-and-contracts.md)), guard org-scoped
routes as in [authorization.md](authorization.md), and ship the tests described
in [testing.md](testing.md).

### Controller structure rules

- `index.ts` is the assembler of the domain
- it creates the service and injects it into CRUD classes
- CRUD classes receive the service in their constructor
- separate files by responsibility when needed, then aggregate from `index.ts`

Example pattern:

```ts
const service = new MyService(db);
const crud = new MyCRUD(service);
this.getById = crud.getById.bind(crud);
```

Constructor injection pattern:

```ts
constructor(private myService: MyService) {}
```

### Service structure rules

- one method per operation such as `getById(id)` and `list()`
- strictly typed returns
- no direct SQL outside `src/db/query/<resource>/`

### Route structure rules

- one route definition and one validation schema per HTTP operation
- `GET /<resource>` for list
- `GET /<resource>/:id` for get-by-id
- `POST`, `PUT`, `DELETE` with dedicated body schemas

### Full example structure

```text
src/
  routes/product.ts
  schemas/product.ts
  openapi/product.ts
  controllers/product/
    types.ts
    index.ts
    productCRUD.ts
  services/product/
    productService.ts
  db/query/product/
    getProductById.sql
    listProducts.sql
```

## Example Module

The `example` module demonstrates:

- the `route -> controller -> service` pattern
- `authenticate(pool)` usage
- API types centralized in `src/controllers/example/types.ts` (derived with `z.infer`)
- typed JSON responses
