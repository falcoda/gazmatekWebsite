# Docker Stack

This folder contains the Docker Compose stack for the project. The API
(`website`, `migrate`) runs an **immutable, non-root image** built from
[`backend/Dockerfile`](../backend/Dockerfile), never the source code mounted
into a stock Node image. For pure local development, prefer `npm run dev:api`
(backend) + `npm run dev` (frontend) and use this stack only for the
database/storage. Conventions: [backend/docs/agents/docker.md](../backend/docs/agents/docker.md).

## Prerequisites

The public services join an **external** Docker network shared with the reverse
proxy and other stacks. Create it once per host before the first `up`:

```bash
docker network create mcn-network   # or your $SHARED_NETWORK name
```

## Gazmatek webshop (Medusa)

On top of the template services, the stack runs the webshop from
[`shop/`](../shop) (Medusa v2, Mollie payments, digital downloads):

| Service        | Role                                                                 |
| -------------- | -------------------------------------------------------------------- |
| `shop`         | Medusa store API + admin dashboard (`/app`), port 9000               |
| `shop-worker`  | subscribers (order emails, download grants), jobs, internal only      |
| `shop-db-init` | one-shot: creates `SHOP_DATABASE` in the shared PostgreSQL if missing |
| `shop-migrate` | one-shot: Medusa migrations and link syncs                           |
| `redis`        | Medusa event bus, workflow engine and locks                          |
| `mailpit`      | dev only: catches every email, UI on http://localhost:8025           |

MinIO holds two shop buckets: `MINIO_SHOP_PUBLIC_BUCKET` (product images,
anonymous read) and `MINIO_SHOP_PRIVATE_BUCKET` (digital files, never public:
buyers get signed URLs valid a few minutes).

### Local

```bash
docker compose build website shop
docker compose up -d
# First time only: demo data + the local admin (development credentials, see shop/README.md)
docker compose run --rm --no-deps shop node node_modules/@medusajs/cli/cli.js exec ./src/scripts/seed.js
docker compose run --rm --no-deps shop node node_modules/@medusajs/cli/cli.js user -e admin@gazmatek.local -p local-dev-admin-password
```

The seed prints the storefront publishable key: put it in
`frontend/.env` (`VITE_MEDUSA_PUBLISHABLE_KEY`). For day-to-day work on the
shop code itself, run only the infrastructure here (`docker compose up -d db
redis minio minio-init mailpit shop-db-init`) and `npm run dev` in `shop/`
(see `shop/.env.example`).

### Production checklist (first deploy)

1. DNS + reverse proxy (`mcn-network`):
   - `gazmatek.com` keeps targeting `websiteGazmatek:4001` (alias kept by the
     new `website` service);
   - `shop-api.gazmatek.com` -> `gazmatek-shop:9000` (store API, admin, Mollie webhook);
   - `shop-media.gazmatek.com` -> `gazmatek-minio:9000` (product images and
     signed download URLs). Forward the `Host` header unchanged: the download
     signatures cover it.
2. `$HOME/PROD-<repo>/docker/.env` from `.env.example`, PRODUCTION CHECKLIST
   applied, plus the shop block: `SHOP_PUBLIC_URL=https://shop-api.gazmatek.com`,
   `SHOP_STORE_CORS=https://gazmatek.com`, `SHOP_ADMIN_CORS` / `SHOP_AUTH_CORS`
   with `https://shop-api.gazmatek.com` (and `https://gazmatek.com` for AUTH),
   `SHOP_S3_PUBLIC_ENDPOINT=https://shop-media.gazmatek.com`,
   `SHOP_MEDIA_URL=https://shop-media.gazmatek.com/<public bucket>`, generated
   `SHOP_JWT_SECRET` / `SHOP_COOKIE_SECRET`, the Mollie key,
   `MOLLIE_RETURN_URL=https://gazmatek.com/{lang}/shop/checkout/return`,
   `MOLLIE_WEBHOOK_URL=https://shop-api.gazmatek.com/hooks/payment/mollie_mollie`,
   the production SMTP (`MAILER_SMTP_*`, `MAILER_FROM`), the crew addresses told of
   every new order (`SHOP_ORDER_NOTIFY_TO`). Also
   `SHOP_PUBLIC_URL` / `SHOP_MEDIA_URL` for the backend CSP (same file).
3. GitHub `production` environment variables (public values, used at build
   time): `SHOP_PUBLIC_URL`, `SHOP_PUBLISHABLE_KEY` (created by the seed).
4. After the first deploy: run the seed once and create the admin user (commands
   above, with `-f docker-compose.yml --env-file .env --env-file .release`),
   with a real email and a strong password: never the local development
   account. Then set `SHOP_PUBLISHABLE_KEY` and redeploy the frontend.

## Start (local)

```bash
cd docker
cp .env.example .env          # set DATABASE_*, JWT_KEY, MINIO_* (all required)
# Bind-mount sources must exist first: Docker would create them owned by root,
# and the container user (uid 1000) could not write its logs on Linux.
mkdir -p ../backend/logs ../frontend/build
docker compose up -d db
docker compose build website  # builds ${APP_NAME}-backend:local from backend/
docker compose run --rm migrate
docker compose up -d website  # also brings up minio + minio-init (dependencies)
```

`.env.example` sets `COMPOSE_FILE` so `docker-compose.dev.yml` is layered on top:
it publishes the ports on `127.0.0.1`, adds the `build:` of the backend image,
and mounts `frontend/build` (run `npm run build` in `frontend/` to serve the
SPA) and `backend/logs`. Rebuild the image after a backend change
(`docker compose build website`); the stack never runs your working tree
directly.

> Seeds are dev-only demo data and are **not** part of the Docker stack.
> They never run on `docker compose up`. To load demo data locally, run
> `npm run db:seed` from `backend/` against your local database.

## Services

| Service      | Description                                                       |
| ------------ | ----------------------------------------------------------------- |
| `db`         | PostgreSQL (`postgres:17.9`), private network only                |
| `migrate`    | One-shot migration job (backend image, `node dist/db/migrate.js`) |
| `minio`      | S3-compatible object storage (pinned release)                     |
| `minio-init` | One-shot job that creates the MinIO buckets                       |
| `website`    | Node.js API (backend image); joined to the shared network for the proxy |

## Backend image

- `image: ${BACKEND_IMAGE:-${APP_NAME}-backend:local}` with `pull_policy: never`:
  the image only exists on the host that built it, never on a registry.
- Runs as `node` (uid 1000) on a read-only root filesystem (`/tmp` is a tmpfs),
  with every capability dropped and `no-new-privileges`. npm is not even in the
  image.
- Working directory `/app`: the frontend build is mounted read-only at
  `/app/build`, and `/app/logs` (`LOG_PATH=logs`) is the only writable mount.

## Production (CI/CD)

The deploy workflow (`.github/workflows/deploiement-runner.yml`) runs on the
self-hosted runner of the production host. Host layout:

```text
$HOME/PROD-<repo>/
  docker/   docker-compose.yml (shipped by each deploy), .env (secrets, yours),
            data/ (postgres, minio), .release (the running image)
  build/    frontend build (deploy-frontend), mounted read-only
  logs/     backend logs, owned by uid 1000
```

1. `build-backend` builds `<repo>-backend:<commit-sha>` on the host (nothing is
   pushed anywhere).
2. `deploy-backend` copies `docker-compose.yml`, gives `logs/` to uid 1000,
   starts `db` / `minio` / `minio-init`, runs `migrate` with the new image
   (the previous release keeps serving), recreates `website`, and smoke-tests
   it (container `healthy`, expected image, `GET /api/health/ready` 200).
3. On success, `docker/.release` becomes `BACKEND_IMAGE=<repo>-backend:<sha>`
   and older images are pruned (the previous one is kept). On failure, or when
   the run is cancelled (by hand or by its timeout), the previous image is
   restarted with its compose file. Only `website` is rolled back: `db`,
   `minio` and `minio-init` keep running as the new compose file started them.
   Migrations are never reverted: keep them backward compatible (expand, then
   contract).
4. `deploy-frontend` publishes `build/` in place: the hashed assets first, the
   HTML documents last (atomic renames), then deletes the files that belong
   neither to this build nor to the previous one. The previous build's chunks
   stay, so a tab opened before the deploy still lazy-loads its routes
   (`.frontend-files` lists the running build). A failed smoke test (`GET /`)
   or a cancelled run restores the previous build.

Before the first deploy, create `docker/.env` from `.env.example` and apply its
**PRODUCTION CHECKLIST**: the deploy refuses a `.env` whose `NODE_ENV` is not
`production`, that sets `COMPOSE_FILE` or `COOKIE_SECURE=false`, or that keeps
the development database or MinIO password.

Operating the stack by hand on the host : always pass the release file, or
compose looks for `${APP_NAME}-backend:local`, which does not exist there:

```bash
cd "$HOME/PROD-<repo>/docker"
docker compose --env-file .env --env-file .release ps
docker compose --env-file .env --env-file .release logs -f website
docker compose --env-file .env --env-file .release up -d --no-deps website
# Roll back by hand: point .release at a kept tag (docker image ls <repo>-backend),
# so the next deploy also treats it as the running release.
echo 'BACKEND_IMAGE=<repo>-backend:<sha>' > .release
docker compose --env-file .env --env-file .release up -d --no-deps website
```

### Migrating a host from the former bind-mount layout

Before this image, the deploy copied `dist/` + `node_modules/` into
`$HOME/PROD-<repo>/` and ran them in a stock `node:22-alpine` container. The
first deploy with the image reuses `docker/.env`, `docker/data/`, `build/` and
`logs/`, and fixes the ownership of `logs/`. Before pushing it:

- make `docker/.env` pass the production check (see the PRODUCTION CHECKLIST
  of `.env.example`): a `.env` copied from the former example keeps
  `COMPOSE_FILE` and `NODE_ENV=development`, and the deploy stops before
  touching the host. `NODE_ENV=production` turns on Secure cookies, so the site
  must be served over HTTPS;
- copy `docker/docker-compose.yml` aside (`docker-compose.bind-mount.yml`): the
  first deploy has no previous image to roll back to, and the old release files
  are still in place for a manual return with that compose file.

The `db` service is recreated once (its healthcheck changed): expect a few
seconds of database errors while the old `website` is still serving. Afterwards,
once the new release is healthy:

```bash
cd "$HOME/PROD-<repo>" || exit 1
# Old release files, now unused (keep docker/, build/, logs/). List them first:
find . -mindepth 1 -maxdepth 1 ! -name docker ! -name build ! -name logs
find . -mindepth 1 -maxdepth 1 ! -name docker ! -name build ! -name logs -exec rm -rf {} +
rm -rf "$HOME/PROD-<repo>.previous"            # backup dir of the old rollback logic
rm -rf "/tmp/shared/PROD-<repo>"               # old build hand-off directory (now $HOME/PROD-<repo>.staging)
# docker/ copies the old deploy shipped and the new one no longer updates:
rm -f docker/docker-compose.dev.yml docker/.env.example docker/README.md docker/START-DB.md
```

Check that `docker/.env` keeps `LOG_PATH=logs` (relative: the app writes
`/app/logs`).

## Object storage (MinIO)

The stack ships a [MinIO](https://min.io) server and the app uses the `s3`
storage driver by default : `website` sets `STORAGE_DRIVER=s3` and **depends on**
`minio-init` completing, so MinIO is a **mandatory** part of this stack (not
opt-in). The app reaches it on the project-scoped alias
`http://${APP_NAME}-minio:9000` over the shared network.

- `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` are **required** (the compose file
  fails fast if unset) and double as the app's S3 credentials. Generate strong,
  per-environment values : MinIO is reachable by every co-tenant on the shared
  network, so weak/known credentials expose all objects.
- `MINIO_BUCKET` (auxiliary) and `MINIO_APP_BUCKET` (the app bucket) are also
  required; `minio-init` creates both.
- MinIO data persists under `docker/data/minio`.
- Host ports for the API/console are published only by `docker-compose.dev.yml`
  (bound to `127.0.0.1`); the base stack exposes no MinIO host port.

If a project does not need object storage, remove the `minio`/`minio-init`
services and the `website` S3 environment block, and set `FEATURE_STORAGE=false`.
The local storage driver needs a writable volume mounted at
`/app/${STORAGE_LOCAL_ROOT}`: the container's root filesystem is read-only.

## Notes

- All services are configured through `docker/.env`. Copy `.env.example` to
  `.env` and adjust the values before starting the stack.
- `SHARED_NETWORK` (default `covaltech-network`) names the external network; it
  must exist beforehand (see Prerequisites).
- The PostgreSQL data volume persists under `docker/data/postgres`.
- Container names are prefixed with `ENVIRONMENT` and `APP_NAME`
  (`${ENVIRONMENT}-${APP_NAME}-<service>`), so they vary between `dev`,
  `staging`, and `prod`.
- Container memory/PID caps default to `MEM_LIMIT=2g` (website/minio) /
  `DB_MEM_LIMIT=4g` (postgres) / `PIDS_LIMIT=512`. They are safety caps, not
  reservations : only a runaway container hits them; tune in `.env` per VPS.
