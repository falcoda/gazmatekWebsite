# No `# syntax=` directive: the builder's built-in Dockerfile frontend is
# used, so a build never pulls an unpinned docker/dockerfile image.
#
# Immutable, non-root production image of the backend API (security audit
# CICD-008). Build context: backend/ (the git submodule
# src/covaltech-tsnode-backend must be checked out):
#
#   docker build --file backend/Dockerfile --tag <app>-backend:<tag> backend
#
# The deploy (.github/workflows/deploiement-runner.yml) builds it on the host,
# tagged with the commit SHA; docker/docker-compose.yml runs it for `website`
# and `migrate`. See backend/docs/agents/docker.md > Backend Image.
#
# Both stages use the same node:22-alpine, pinned by digest so a rebuild can
# never pick up a different base unreviewed. Bump the digest (Dependabot's
# `docker` ecosystem on /backend does) in both FROM lines together.

# ---------------------------------------------------------------------------
# Build: install every dependency, compile, then drop the devDependencies.
# ---------------------------------------------------------------------------
FROM node:22-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402 AS build

WORKDIR /build

# Manifests first, so the dependency layer stays cached until they change.
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

# `npm run build` = clean dist, tsc, tsc-alias, copy the runtime SQL assets.
COPY tsconfig.json tsconfig.build.json ./
COPY scripts/build-runtime-assets.js ./scripts/
COPY src ./src
# Seeds are dev-only demo data (a known admin password among them): they never
# ship in the production image.
RUN npm run build \
  && rm -rf dist/db/seeds dist/db/seed.js dist/db/seed.js.map \
  && npm prune --omit=dev --no-audit --no-fund \
  && find node_modules -mindepth 1 -maxdepth 1 -type d -empty -delete

# ---------------------------------------------------------------------------
# Runtime: compiled code + production node_modules, owned by root and
# read-only for the `node` user (uid 1000) the process runs as.
# ---------------------------------------------------------------------------
FROM node:22-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402 AS runtime

ENV NODE_ENV=production

# The app resolves `build/` (frontend, bind-mounted read-only by compose) and
# `logs/` (LOG_PATH=logs, the only path it writes) from its working directory.
WORKDIR /app

# The runtime never installs anything: remove the package managers (and their
# bundled dependencies) from the final image, shrinking what an attacker could
# use and what a scanner reports.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
  && mkdir -p /app/build /app/logs \
  && chown node:node /app/logs

COPY --from=build /build/package.json ./package.json
COPY --from=build /build/node_modules ./node_modules
COPY --from=build /build/dist ./dist

# Numeric uid:gid of the image's `node` user, so a runtime that cannot resolve
# names (Kubernetes runAsNonRoot) still sees a non-root user (hadolint DL3066).
USER 1000:1000

EXPOSE 4001

# Same liveness probe as the `&app-healthcheck` anchor in
# docker/docker-compose.yml (which takes precedence under compose), so a plain
# `docker run` reports health too. Liveness only, never readiness.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4001)+'/api/health/live').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["node", "dist/index.js"]
