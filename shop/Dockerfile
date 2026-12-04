# Immutable, non-root production image of the Medusa webshop (server, worker
# and migrations run the same image, see docker/docker-compose.yml). Build
# context: shop/
#
#   docker build --build-arg MEDUSA_BACKEND_URL=https://shop-api.gazmatek.com \
#     --tag <app>-shop:<tag> shop
#
# MEDUSA_BACKEND_URL is baked into the admin dashboard bundle at build time.
# Same node:22-alpine base as backend/Dockerfile, pinned by digest: bump both
# together.

# ---------------------------------------------------------------------------
# Build: install, compile the server and the admin, then install the runtime
# dependencies of the compiled output only.
# ---------------------------------------------------------------------------
FROM node:22-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402 AS build

WORKDIR /build

COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json medusa-config.ts instrumentation.ts ./
COPY src ./src

ARG MEDUSA_BACKEND_URL=http://localhost:9000

# `medusa build` loads medusa-config.ts, which validates its environment: the
# placeholders below only exist for this RUN (never in the image) and no
# service is contacted while building.
RUN MEDUSA_BACKEND_URL="${MEDUSA_BACKEND_URL}" \
    DATABASE_URL=postgres://build:build@localhost:5432/build \
    REDIS_URL=redis://localhost:6379 \
    STORE_CORS=http://localhost ADMIN_CORS=http://localhost AUTH_CORS=http://localhost \
    SHOP_MEDIA_URL=http://localhost S3_ENDPOINT=http://localhost \
    S3_PUBLIC_ENDPOINT=http://localhost S3_REGION=us-east-1 \
    S3_ACCESS_KEY=build S3_SECRET_KEY=build \
    S3_PUBLIC_BUCKET=build S3_PRIVATE_BUCKET=build \
    MAILER_SMTP_HOST=localhost MAILER_FROM=build@localhost \
    MOLLIE_API_KEY=test_build MOLLIE_RETURN_URL=http://localhost \
    npx medusa build \
  && cp .npmrc .medusa/server/ \
  && cd .medusa/server \
  && npm ci --omit=dev --no-audit --no-fund \
  && rm .npmrc

# ---------------------------------------------------------------------------
# Runtime: compiled server + admin + production node_modules, owned by root
# and read-only for the `node` user (uid 1000) the process runs as.
# ---------------------------------------------------------------------------
FROM node:22-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402 AS runtime

ENV NODE_ENV=production

WORKDIR /app

# The runtime never installs anything: remove the package managers.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg

COPY --from=build /build/.medusa/server ./

USER 1000:1000

EXPOSE 9000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:9000/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["node", "node_modules/@medusajs/cli/cli.js", "start"]
