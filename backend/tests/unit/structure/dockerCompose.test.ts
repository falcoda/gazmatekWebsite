/**
 * Docker conventions (backend/docs/agents/docker.md): every container is named
 * `${ENVIRONMENT}-${APP_NAME}-…` with the strict-required syntax, every
 * service rotates its logs through the shared anchor, every long-running
 * service that boots the API declares the shared liveness probe, and the API
 * services run the immutable, non-root, read-only backend image (CICD-008)
 * built by backend/Dockerfile.
 */
import fs from "node:fs";
import path from "node:path";

import type { Node as YamlNode, YAMLMap } from "yaml";
import { isAlias, isMap, isScalar, isSeq, parseDocument, visit } from "yaml";

import {
  BACKEND_ROOT,
  expectNoProblems,
  REPO_ROOT,
} from "./structureTestUtils";

const COMPOSE_FILE = path.join(REPO_ROOT, "docker", "docker-compose.yml");
const DOCKERFILE = path.join(BACKEND_ROOT, "Dockerfile");
const DOCKERIGNORE = path.join(BACKEND_ROOT, ".dockerignore");

const ANCHOR = {
  LOGGING: "default-logging",
  HEALTHCHECK: "app-healthcheck",
  BACKEND: "backend-common",
} as const;

const BACKEND_IMAGE_RULE = {
  /** The image reference comes from the deploy (docker/.release). */
  IMAGE_PREFIX: "${BACKEND_IMAGE",
  PULL_POLICY: "never",
  NO_NEW_PRIVILEGES: "no-new-privileges:true",
  CAP_DROP_ALL: "ALL",
  /** The only path the API writes to (LOG_PATH=logs, working dir /app). */
  WRITABLE_TARGET: "/app/logs",
  READ_ONLY_MODE: "ro",
} as const;

/** Mount sources that would expose the repository (or the deploy root). */
const REPOSITORY_SOURCES = new Set([".", "./", "..", "../"]);
const ROOT_USERS = new Set(["0", "root"]);
const DIGEST_PINNED_IMAGE = /@sha256:[0-9a-f]{64}(\s|$)/;
const PACKAGE_MANAGER = /\b(npm|npx|yarn|pnpm)\b/;
const DOCKERIGNORE_REQUIRED = ["**/.env*", "**/.git", "**/node_modules"];
// `source:target[:mode]` (compose short syntax); the target is absolute.
const SHORT_VOLUME = /^(.*?):(\/[^:]*)(?::([a-z,]+))?$/;

const KEY = {
  SERVICES: "services",
  CONTAINER_NAME: "container_name",
  LOGGING: "logging",
  HEALTHCHECK: "healthcheck",
  RESTART: "restart",
  MERGE: "<<",
} as const;

const RESTART_NEVER = "no";

// `${ENVIRONMENT:?…}-${APP_NAME:?…}` at the start of the name: Compose fails
// fast when either variable is missing, and two stacks never collide.
const CONTAINER_NAME_PREFIX =
  /^\$\{ENVIRONMENT:\?[^}]+\}-\$\{APP_NAME:\?[^}]+\}/;
const REQUIRED_PREFIX_EXAMPLE =
  "${ENVIRONMENT:?ENVIRONMENT is required in .env}-${APP_NAME:?APP_NAME is required in .env}-<service-suffix>";

const document = parseDocument(fs.readFileSync(COMPOSE_FILE, "utf8"));

const definedAnchors = new Set<string>();
visit(document, {
  Node: (_key, node) => {
    if (node.anchor) {
      definedAnchors.add(node.anchor);
    }
  },
});

const servicesNode = document.get(KEY.SERVICES, true);
const services: Array<{ name: string; node: YAMLMap }> = isMap(servicesNode)
  ? servicesNode.items.flatMap((pair) =>
      isScalar(pair.key) && isMap(pair.value)
        ? [{ name: String(pair.key.value), node: pair.value }]
        : [],
    )
  : [];

const isAliasOf = (node: unknown, anchor: string): boolean =>
  isAlias(node) && node.source === anchor;

/** Anchors merged into a service through `<<: *a` or `<<: [*a, *b]`. */
const mergedAnchors = (service: YAMLMap): string[] => {
  const mergePair = service.items.find(
    (pair) => isScalar(pair.key) && String(pair.key.value) === KEY.MERGE,
  );
  const value = mergePair?.value as YamlNode | null | undefined;
  const nodes = isSeq(value) ? value.items : [value];
  return nodes.flatMap((node) => (isAlias(node) ? [node.source] : []));
};

/** Services with their `<<` merge keys applied, as Compose sees them. */
const resolvedServices = (
  parseDocument(fs.readFileSync(COMPOSE_FILE, "utf8"), { merge: true }).toJS({
    maxAliasCount: -1,
  }) as { services?: Record<string, Record<string, unknown>> }
).services;

/** Every service that boots the backend (merges `*backend-common`). */
const backendServices = services
  .filter(({ node }) => mergedAnchors(node).includes(ANCHOR.BACKEND))
  .map(({ name }) => ({ name, config: resolvedServices?.[name] ?? {} }));

const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : [];

interface Mount {
  source: string;
  target: string;
  readOnly: boolean;
}

/** A Compose volume entry, short (`src:target:ro`) or long syntax. */
const toMount = (volume: unknown): Mount | null => {
  if (typeof volume === "string") {
    const match = SHORT_VOLUME.exec(volume);
    if (!match) {
      return null;
    }
    const [, source, target, mode = ""] = match;
    return {
      source,
      target,
      readOnly: mode.split(",").includes(BACKEND_IMAGE_RULE.READ_ONLY_MODE),
    };
  }
  if (typeof volume === "object" && volume !== null) {
    const {
      source,
      target,
      read_only: readOnly,
    } = volume as Record<string, unknown>;
    return {
      source: String(source ?? ""),
      target: String(target ?? ""),
      readOnly: readOnly === true,
    };
  }
  return null;
};

describe("docker/docker-compose.yml conventions", () => {
  it("parses the compose file and finds its services", () => {
    expect(document.errors).toEqual([]);
    expect(services.length).toBeGreaterThan(0);
  });

  it("still defines the shared anchors", () => {
    const problems = Object.values(ANCHOR)
      .filter((anchor) => !definedAnchors.has(anchor))
      .map(
        (anchor) =>
          `Anchor &${anchor} is missing from docker/docker-compose.yml. Restore it (or, if it was renamed on purpose, update ANCHOR in this test and backend/docs/agents/docker.md > Logging And Health Checks).`,
      );

    expectNoProblems("Shared Compose anchors:", problems);
  });

  it("prefixes every container_name with ENVIRONMENT and APP_NAME", () => {
    const problems = services.flatMap(({ name, node }) => {
      const containerName = node.get(KEY.CONTAINER_NAME);
      return typeof containerName === "string" &&
        CONTAINER_NAME_PREFIX.test(containerName)
        ? []
        : [
            `Service "${name}" must set \`container_name: ${REQUIRED_PREFIX_EXAMPLE}\` (found: ${String(containerName)}). Never omit either variable or rely on Compose's default naming: stacks sharing a host would collide.`,
          ];
    });

    expectNoProblems(
      "Container names (backend/docs/agents/docker.md, container naming rule):",
      problems,
    );
  });

  it("rotates the logs of every service through the shared anchor", () => {
    const problems = services
      .filter(
        ({ node }) => !isAliasOf(node.get(KEY.LOGGING, true), ANCHOR.LOGGING),
      )
      .map(
        ({ name }) =>
          `Service "${name}" must declare \`logging: *${ANCHOR.LOGGING}\` so it cannot fill the host disk. Use the anchor, never a copy of its body; override only \`options\` if a different budget is needed.`,
      );

    expectNoProblems(
      "Log rotation (backend/docs/agents/docker.md > Logging And Health Checks):",
      problems,
    );
  });

  it("probes liveness on every long-running service that boots the API", () => {
    const apiServices = services.filter(
      ({ node }) =>
        mergedAnchors(node).includes(ANCHOR.BACKEND) &&
        node.get(KEY.RESTART) !== RESTART_NEVER,
    );
    expect(apiServices.length).toBeGreaterThan(0);

    const problems = apiServices
      .filter(
        ({ node }) =>
          !isAliasOf(node.get(KEY.HEALTHCHECK, true), ANCHOR.HEALTHCHECK),
      )
      .map(
        ({ name }) =>
          `Service "${name}" boots the API and keeps running, so it must declare \`healthcheck: *${ANCHOR.HEALTHCHECK}\` (liveness on /api/health/live, never readiness). Without it, depends_on cannot wait for it and a wedged container is never restarted.`,
      );

    expectNoProblems(
      "API health checks (backend/docs/agents/docker.md > Logging And Health Checks):",
      problems,
    );
  });

  it("runs every backend service from the immutable, non-root, read-only image", () => {
    expect(backendServices.length).toBeGreaterThan(0);

    const problems = backendServices.flatMap(({ name, config }) => {
      const found: string[] = [];
      const image = config.image;
      if (
        typeof image !== "string" ||
        !image.startsWith(BACKEND_IMAGE_RULE.IMAGE_PREFIX)
      ) {
        found.push(
          `Service "${name}" must run the backend image (\`image: ${BACKEND_IMAGE_RULE.IMAGE_PREFIX}:-…}\`, built from backend/Dockerfile), never a stock image over mounted code (found: ${String(image)}).`,
        );
      }
      if (config.pull_policy !== BACKEND_IMAGE_RULE.PULL_POLICY) {
        found.push(
          `Service "${name}" must set \`pull_policy: ${BACKEND_IMAGE_RULE.PULL_POLICY}\`: the image only exists on the host, and a registry fallback would run a same-named public image.`,
        );
      }
      if (config.read_only !== true) {
        found.push(
          `Service "${name}" must keep \`read_only: true\` (from *hardening): writes go to the logs/ mount and the /tmp tmpfs only.`,
        );
      }
      if (
        !asStrings(config.cap_drop).includes(BACKEND_IMAGE_RULE.CAP_DROP_ALL) ||
        !asStrings(config.security_opt).includes(
          BACKEND_IMAGE_RULE.NO_NEW_PRIVILEGES,
        )
      ) {
        found.push(
          `Service "${name}" must keep \`cap_drop: [ALL]\` and \`security_opt: [${BACKEND_IMAGE_RULE.NO_NEW_PRIVILEGES}]\` (merge *hardening).`,
        );
      }
      const user = config.user;
      if (
        user !== undefined &&
        ROOT_USERS.has(String(user).split(":", 1)[0] ?? "")
      ) {
        found.push(
          `Service "${name}" must not run as root (found \`user: ${String(user)}\`): the image runs as \`node\` (uid 1000).`,
        );
      }
      return found;
    });

    expectNoProblems(
      "Backend image (backend/docs/agents/docker.md > Backend Image):",
      problems,
    );
  });

  it("never mounts the repository into a backend service; only logs/ is writable", () => {
    const problems = backendServices.flatMap(({ name, config }) =>
      (Array.isArray(config.volumes) ? config.volumes : []).flatMap(
        (volume: unknown) => {
          const mount = toMount(volume);
          if (!mount) {
            return [
              `Service "${name}" has a volume this test cannot read: ${JSON.stringify(volume)}. Use \`source:/absolute/target[:ro]\`.`,
            ];
          }
          if (REPOSITORY_SOURCES.has(mount.source)) {
            return [
              `Service "${name}" mounts "${mount.source}" (the repository or the deploy root): the code ships in the image, mount only build/ (read-only) and logs/.`,
            ];
          }
          if (
            !mount.readOnly &&
            mount.target !== BACKEND_IMAGE_RULE.WRITABLE_TARGET
          ) {
            return [
              `Service "${name}" mounts ${mount.target} read-write: only ${BACKEND_IMAGE_RULE.WRITABLE_TARGET} may be writable, add \`:${BACKEND_IMAGE_RULE.READ_ONLY_MODE}\`.`,
            ];
          }
          return [];
        },
      ),
    );

    expectNoProblems(
      "Backend mounts (backend/docs/agents/docker.md > Backend Image):",
      problems,
    );
  });
});

describe("backend/Dockerfile conventions", () => {
  const instructions = fs
    .readFileSync(DOCKERFILE, "utf8")
    .replaceAll(/\\\r?\n/g, " ")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const [keyword = "", ...rest] = line.split(/\s+/);
      return { keyword: keyword.toUpperCase(), args: rest.join(" ") };
    });

  const fromInstructions = instructions.filter(
    ({ keyword }) => keyword === "FROM",
  );
  const finalStage = instructions.slice(
    instructions.map(({ keyword }) => keyword).lastIndexOf("FROM"),
  );

  it("pins every base image by digest", () => {
    expect(fromInstructions.length).toBeGreaterThan(0);

    const stageNames = new Set<string>();
    const problems = fromInstructions.flatMap(({ args }) => {
      const [image = "", , stageName] = args
        .split(/\s+/)
        .filter((token) => !token.startsWith("--"));
      const isPreviousStage = stageNames.has(image);
      if (stageName) {
        stageNames.add(stageName);
      }
      return isPreviousStage || DIGEST_PINNED_IMAGE.test(`${image} `)
        ? []
        : [
            `\`FROM ${args}\` must pin its image by digest (\`image:tag@sha256:…\`, \`docker buildx imagetools inspect <image>\`), so a rebuild never picks up an unreviewed base.`,
          ];
    });

    expectNoProblems("Dockerfile base images:", problems);
  });

  it("runs the final stage as a non-root user, without a package manager", () => {
    const users = finalStage.filter(({ keyword }) => keyword === "USER");
    const lastUser = users.at(-1)?.args.split(":", 1)[0] ?? "";
    const commands = finalStage.filter(({ keyword }) =>
      ["CMD", "ENTRYPOINT"].includes(keyword),
    );

    const problems = [
      ...(lastUser === "" || ROOT_USERS.has(lastUser)
        ? [
            `The final stage must switch to a non-root user (\`USER 1000:1000\`, the image's \`node\` user), found: "${lastUser}".`,
          ]
        : []),
      ...commands
        .filter(({ args }) => PACKAGE_MANAGER.test(args))
        .map(
          ({ keyword, args }) =>
            `\`${keyword} ${args}\` must start node directly: a package manager is not shipped in the runtime image and would only add a process between the signals and the app.`,
        ),
    ];

    expectNoProblems(
      "Dockerfile runtime (backend/docs/agents/docker.md > Backend Image):",
      problems,
    );
  });

  it("keeps secrets, git data and local installs out of the build context", () => {
    const entries = new Set(
      fs
        .readFileSync(DOCKERIGNORE, "utf8")
        .split(/\r?\n/)
        .map((line) => line.trim()),
    );
    const problems = DOCKERIGNORE_REQUIRED.filter(
      (entry) => !entries.has(entry),
    ).map(
      (entry) =>
        `backend/.dockerignore must exclude \`${entry}\`, so it never reaches the image or the build cache.`,
    );

    expectNoProblems("Docker build context:", problems);
  });
});
