# Docker

When to read this: before you add or change a service, container name, log or
healthcheck setting, network or host port in `docker/docker-compose.yml`,
change `backend/Dockerfile` / `backend/.dockerignore` or the deploy jobs of
`.github/workflows/deploiement-runner.yml`, or touch the `ENVIRONMENT` /
`NODE_ENV` / `APP_NAME` naming variables.

## Docker

The Docker stack is described in `docker/docker-compose.yml` at repo root.

Typical commands from `docker/` (locally, `docker/.env` layers
`docker-compose.dev.yml` through `COMPOSE_FILE`):

```bash
docker compose up -d db
docker compose build website      # dev only: builds ${APP_NAME}-backend:local
docker compose run --rm migrate
docker compose up -d website
```

The Compose project name is set automatically from `APP_NAME` via the top-level `name:` field in `docker-compose.yml` — see [Multi-Project On The Same Host](#multi-project-on-the-same-host).

Seeds load dev-only demo data — run them deliberately with `npm run db:seed` from `backend/` (the stack has no seed service), never as part of a production deploy.

Important services:

- `db`: PostgreSQL with health check
- `migrate`: one-shot migration job
- `minio` / `minio-init`: S3-compatible storage and its one-shot bucket provisioning
- `website`: HTTP application

### Naming variables

- `ENVIRONMENT` defines the deployment prefix such as `dev`, `staging`, `prod`
- `NODE_ENV` defines the Node.js runtime mode such as `development`, `production`, `test`
- both must be set and they are not interchangeable
- the Compose project name is derived from `APP_NAME` via the top-level `name:` field in `docker-compose.yml`, see [Multi-Project On The Same Host](#multi-project-on-the-same-host).

Container naming convention:

- `website`: `${ENVIRONMENT}-${APP_NAME}`
- `migrate`: `${ENVIRONMENT}-${APP_NAME}-migrate`
- `db`: `${ENVIRONMENT}-${APP_NAME}-db`
- `minio`: `${ENVIRONMENT}-${APP_NAME}-minio`
- `minio-init`: `${ENVIRONMENT}-${APP_NAME}-minio-init`

Rule: every new container added to `docker/docker-compose.yml` MUST set a `container_name` that includes both `ENVIRONMENT` and `APP_NAME` as a prefix, using the strict-required syntax so Compose fails fast when either variable is missing:

```yaml
container_name: ${ENVIRONMENT:?ENVIRONMENT is required in .env}-${APP_NAME:?APP_NAME is required in .env}-<service-suffix>
```

- `<service-suffix>` is a short identifier describing the service role (`minio`, `minio-init`, `redis`, …)
- never omit either variable, never use a hardcoded prefix, never rely on Compose's default `<project>_<service>` naming for new services — these collide when several stacks run on the same host
- the same pattern applies to the existing `website`, `migrate`, `db`, `minio`, and `minio-init` services and must not be loosened

### Logging And Health Checks

Two reusable YAML anchors are defined at the top of `docker/docker-compose.yml` and MUST be used instead of copy-pasting their bodies:

- `&default-logging` — capped `json-file` log rotation (`max-size: 10m`, `max-file: 3`). Apply `logging: *default-logging` to **every** service so no container can fill the host disk.
- `&app-healthcheck` — liveness probe for the Node backend. It calls `/api/health/live` through the runtime's own `node` binary and global `fetch` (the `node:22-alpine` image has no `curl`/`wget`), and falls back to the default `PORT` (`4001`). Apply `healthcheck: *app-healthcheck` to any long-running service that boots the API.

The file also defines `&backend-common` (backend image, `pull_policy: never`,
`init`, env for the Node services), `&backend-db-env` (its database
`environment` block), `&hardening` (`no-new-privileges`, `cap_drop: ALL`,
`read_only` root filesystem, `/tmp` tmpfs) and `&default-resources`
(`mem_limit` / `pids_limit`, tunable via `MEM_LIMIT` / `PIDS_LIMIT`);
`website` and `migrate` merge all three. `<<` merges one level deep: a service
that declares its own `environment` replaces the common one, so it must merge
`<<: *backend-db-env` into it (as `website` does), or it loses `DATABASE_HOST`.

Rules:

- the backend (`website`) and any future API-serving service MUST declare both `logging: *default-logging` and `healthcheck: *app-healthcheck` — a service without a healthcheck cannot gate `depends_on: { condition: service_healthy }` and cannot be auto-restarted when wedged
- probe liveness (`/api/health/live`), never readiness (`/api/health/ready`), in the container healthcheck — a readiness probe would flap the container unhealthy whenever a downstream dependency blips
- infrastructure services keep their image-specific probe (`pg_isready` for `db`, `/minio/health/live` for `minio`) but still take `logging: *default-logging`
- when a new service needs a different log budget, override only the `options` locally; do not fork the driver choice

### Backend Image

The API never runs from mounted source code: `website` and `migrate` run an
immutable, non-root image built from `backend/Dockerfile` (security audit
CICD-008).

- **Build.** Multi-stage, context `backend/` (the
  `src/covaltech-tsnode-backend` submodule must be checked out): `npm ci`,
  `npm run build` (SQL runtime assets included), `npm prune --omit=dev`. The
  runtime stage holds only `package.json`, the production `node_modules` and
  `dist/`, owned by root and read-only for the process. npm, npx, yarn and
  corepack are removed from it; `CMD ["node", "dist/index.js"]`.
- **Base image.** Both stages use `node:22-alpine` pinned by digest; bump both
  `FROM` lines together (Dependabot's `docker` ecosystem on `/backend` does).
  Find the current digest with `docker buildx imagetools inspect node:22-alpine`.
- **User and filesystem.** `USER node` (uid 1000). Compose adds
  `read_only: true` with a `/tmp` tmpfs, `cap_drop: ALL`, `no-new-privileges` and `init`.
  The working directory is `/app`: the app serves `/app/build` and writes only
  `/app/logs` (`LOG_PATH=logs`; keep it relative). The local storage driver
  (`STORAGE_LOCAL_ROOT`) cannot write on the read-only filesystem: the stack
  uses S3 (MinIO); a project that switches to local storage mounts a writable
  volume at its root.
- **Build context.** `backend/.dockerignore` is an allowlist (`*`, then the
  manifests, `tsconfig.json` + `tsconfig.build.json`, the build script and
  `src/`), and always excludes
  `**/.env*`, `**/.git` and `**/node_modules`.
- **Image reference.** `image: ${BACKEND_IMAGE:-${APP_NAME}-backend:local}` with
  `pull_policy: never`: the image exists only on the host that built it, and a
  registry fallback would run a same-named public image with the app secrets.
  Locally, `docker-compose.dev.yml` adds `build: ../backend`, so
  `docker compose build website` (or the first `up`) builds `:local`.
- **Mounts.** Production layout `$HOME/PROD-<repo>/{docker,build,logs}`:
  `../build:/app/build:ro` (the frontend, deployed separately) and
  `../logs:/app/logs` (the only writable mount, owned by uid 1000). The dev
  override remaps them to `../frontend/build` and `../backend/logs`. Never
  mount `..` (the repository or the deploy root) into a backend service.
- **Deploy.** `build-backend` runs `docker build` on the self-hosted runner (the
  deploy host), tag `<repo>-backend:<commit-sha>`, nothing pushed to a
  registry. `deploy-backend` copies `docker/docker-compose.yml` to the host,
  chowns `logs/` to uid 1000 with a one-shot root container of the new image
  (only `CHOWN`/`FOWNER`, no network: no sudo, no 777), starts `db` / `minio` /
  `minio-init`, migrates with the new image while the previous release keeps
  serving, recreates `website`, then requires `healthy` + the expected image +
  `GET /api/health/ready` 200. Only then is `docker/.release`
  (`BACKEND_IMAGE=<repo>-backend:<sha>`) rewritten. On failure the previous
  image restarts with the compose file it ran with; images other than the
  running and the previous one are pruned after a success.
- **Operators** reuse the release file:
  `docker compose --env-file .env --env-file .release <command>` (without it, compose would look for
  `${APP_NAME}-backend:local`, which does not exist on the host, and refuse).

`backend/tests/unit/structure/dockerCompose.test.ts` enforces the image
reference, `pull_policy`, the hardening keys, the mount rules, the digest-pinned
`FROM` lines, the non-root final stage without a package manager in
`CMD`/`ENTRYPOINT`, and the `.dockerignore` exclusions.

### Multi-Project On The Same Host

This template is reused across several projects. When two stacks run on the same host, they must live in distinct Compose project namespaces, otherwise they collide on the project-private `internal` network (`<project>_internal`) and on Compose-prefixed resources. The shared `covaltech-network` (name configurable with `SHARED_NETWORK`) is external on purpose: it must exist before `docker compose up` (`docker network create <name>`), and only services exposed to the outside join it, under a unique `${APP_NAME}-<service>` alias.

The project name is set declaratively at the top of `docker/docker-compose.yml`:

```yaml
name: ${APP_NAME:?APP_NAME is required in .env}
```

Rules:

- never remove the top-level `name:` field — without it, Compose falls back to the parent directory name (`docker`), and every clone of the template collides
- never duplicate the project name into a separate `COMPOSE_PROJECT_NAME` env var — `APP_NAME` is the single source of truth
- container names are already disambiguated via `${ENVIRONMENT}-${APP_NAME}` and need no further change
- backend images are per project too: `<repo>-backend:<sha>` from the deploy (the repository name is unique on the host, like `$HOME/PROD-<repo>`), `${APP_NAME}-backend:local` locally; the prune step only touches its own `<repo>-backend` images
- when exposing ports on the host (MinIO console, DB, etc.), make them configurable through env vars so two stacks can pick different host ports
