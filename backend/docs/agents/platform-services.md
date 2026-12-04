# Platform Services

When to read this: before you touch the optional services (notifications,
mailer, storage), background jobs (`src/jobs/*`), observability (request ID,
HTTP logging, Prometheus metrics), rate limiting, health checks, or the
lifecycle / graceful-shutdown wiring (`src/helpers/lifecycle.ts`). Each service
is gated by a `FEATURE_*` flag; see [EnvVariables.md](../EnvVariables.md).

## Notifications

Entry point:

- `src/services/notifications/index.ts`

Drivers:

- `logger`
- `telegram`

## Mailer

Entry point:

- `src/services/mailer/index.ts`

Drivers:

- `logger`
- `smtp`
- `disabled`

Example:

```ts
import { getMailerService } from "@src/services/mailer";

await getMailerService().send({
  to: "user@my-company.com",
  subject: "Subject",
  text: "Message",
});

// Omit `to` to send to MAILER_DEFAULT_TO (internal team notifications). A mail
// with neither is skipped with a warning.
await getMailerService().send({ subject: "New contact", text: "…" });
```

### Reserved-domain guard

The `smtp` driver never delivers to RFC 2606 / RFC 6761 reserved addresses
(`example.com`, `example.net`, `example.org` and their subdomains, plus the
`.test`, `.example`, `.invalid`, `.localhost` TLDs). Those domains always
bounce — they exist only for documentation/testing — and repeated bounces get
the sending domain blocklisted. `partitionDeliverableRecipients`
(`src/helpers/email.ts`) splits the recipient list; reserved recipients are
logged at `warn` and dropped, and the send is skipped entirely if nothing
deliverable remains. The reserved domains/TLDs are centralised in
`RESERVED_EMAIL_DOMAINS` / `RESERVED_EMAIL_TLDS` (`src/helpers/constants.ts`) —
extend those, never scatter the literals. The `logger` driver is unaffected (it
only logs, so it cannot bounce).

## Storage

Entry point:

- `src/services/storage/index.ts`

Drivers:

- `local`: file-system storage (default)
- `s3`: S3-compatible storage (AWS S3 or MinIO), selected with `STORAGE_DRIVER=s3`

When `FEATURE_STORAGE` is off, a disabled no-op driver is used.

## Background Jobs

Optional cron-based jobs, gated by `FEATURE_JOBS`.

Entry point:

- `src/jobs/scheduler.ts`

Rules:

- centralize job names and cron expressions in `src/jobs/jobConstants.ts`
- one job per folder under `src/jobs/<job>/`, following `src/jobs/example/`
- a job is an async function returning a summary object; the scheduler logs it
- register new jobs in `startScheduler()`; the scheduler is wired into the lifecycle and stopped on shutdown
- never throw to the scheduler — `runJob` already isolates and logs failures

## Metrics And Observability

### Request ID

Middleware:

- `src/middleware/observability/requestContext.ts`

It injects a request ID into `req.requestId` and the response header.

### HTTP logging

Middleware:

- `src/middleware/observability/requestLogger.ts`

It logs method, path, status code, duration, and request ID.

### Prometheus metrics

Helper:

- `src/helpers/metrics.ts`

It exposes default Node.js metrics, an HTTP counter, and an HTTP histogram.

Endpoint:

- `GET /metrics`

### Rate limiting

Middleware:

- `src/middleware/security/rateLimit.ts`

Provide separate limits for:

- API
- auth
- Swagger docs
- metrics

Keep auth limits stricter than general API limits, and keep `health/live` and `health/ready` outside the global rate limit.

## Health Checks

Routes:

- `GET /api/health/live`
- `GET /api/health/ready`
- `GET /api/health/details`

Health checks cover:

- basic service liveness
- database readiness
- active feature flags and strategies in details
- mailer state through `mailer_enabled` in details

Rules:

- `live` must stay simple and stable
- `ready` should return `503` when a critical dependency is unavailable

The container healthcheck probes `live`, never `ready` (see [docker.md](docker.md)).

## Lifecycle And Shutdown

Lifecycle is centralized in `src/helpers/lifecycle.ts`.

The API boot registers shutdown handlers for:

- HTTP server
- job scheduler
- PostgreSQL pool
- storage
- notifications
- mailer

Goals:

- clean shutdown on `SIGINT` and `SIGTERM`
- release open connections and resources

For tests or multiple boots in the same process, use `resetLifecycleState()`.
