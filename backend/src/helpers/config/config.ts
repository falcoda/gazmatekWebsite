import fs from "node:fs";
import path from "node:path";

import type { NodeEnv } from "@lib/const";
import { initSharedLib, loadEnvFile } from "@lib/core";
import {
  COOKIE_SAME_SITE,
  CORS_WILDCARD_ORIGIN,
  DEFAULT_CORS_ORIGIN,
  JWT_KEY_MIN_LENGTH,
  JWT_KEY_PLACEHOLDERS,
  NODE_ENV,
} from "@src/helpers/constants";
import { trimTrailingSlashes } from "@src/helpers/url";
import type { AppFeatureFlags, AuthStrategy } from "@src/types/config";
import {
  AUTH_STRATEGIES,
  AUTH_STRATEGY,
  LOG_LEVELS,
  MAIL_DRIVER,
  MAIL_DRIVERS,
  NOTIFICATION_DRIVER,
  NOTIFICATION_DRIVERS,
  STORAGE_DRIVER,
  STORAGE_DRIVERS,
} from "@src/types/config";
import { z } from "zod";

const toBoolean = (value: unknown, defaultValue: boolean): boolean => {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    return ["1", "true", "yes", "on"].includes(value.toLowerCase());
  }

  return Boolean(value);
};

const toList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }

  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
};

const booleanFromEnv = (defaultValue: boolean) =>
  z.preprocess((value) => toBoolean(value, defaultValue), z.boolean());

// `trust proxy` must never be boolean `true` when the app faces the internet:
// that trusts the entire X-Forwarded-For chain, so a client can spoof req.ip and
// bypass the per-IP rate limiters (incl. the strict auth limiter). Configure the
// exact number of trusted proxy hops instead — e.g. 1 when a single reverse
// proxy (Caddy/nginx) sits in front — or 0 (the default) when the app is exposed
// directly. A CIDR or Express preset (e.g. "loopback") is passed through verbatim.
const trustProxyFromEnv = z.preprocess(
  (value) => {
    if (value === undefined || value === "") {
      return false;
    }

    if (typeof value === "boolean") {
      return value;
    }

    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();

      if (["false", "0", "no", "off"].includes(normalized)) {
        return false;
      }

      if (["true", "yes", "on"].includes(normalized)) {
        return true;
      }

      const hops = Number(normalized);
      if (Number.isSafeInteger(hops) && hops >= 0) {
        return hops;
      }

      return value.trim();
    }

    return value;
  },
  z.union([z.boolean(), z.number().int().nonnegative(), z.string().min(1)]),
);

const integerFromEnv = (defaultValue: number) =>
  z.preprocess((value) => {
    if (value === undefined || value === "") {
      return defaultValue;
    }

    return Number(value);
  }, z.number().int().nonnegative());

const stringListFromEnv = z.preprocess(toList, z.array(z.string()));

const optionalString = z.preprocess((value) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }

  return value;
}, z.string().optional());

const isValidTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/** Adds an issue for each listed field left empty while `condition` holds. */
const requireFields = <Env extends object>(
  env: Env,
  ctx: z.RefinementCtx,
  fields: ReadonlyArray<keyof Env & string>,
  condition: string,
): void => {
  for (const field of fields) {
    const value: unknown = env[field];
    if (!value) {
      ctx.addIssue({
        code: "custom",
        path: [field],
        message: `${field} is required when ${condition}`,
      });
    }
  }
};

const addJwtKeyIssue = (ctx: z.RefinementCtx, message: string): void => {
  ctx.addIssue({ code: "custom", path: ["JWT_KEY"], message });
};

/** JWT_KEY must be set, long enough, and not the public .env.example value. */
const checkJwtKey = (
  rawKey: string | undefined,
  ctx: z.RefinementCtx,
): void => {
  const jwtKey = rawKey?.trim() ?? "";

  if (jwtKey.length === 0) {
    addJwtKeyIssue(
      ctx,
      "JWT_KEY is required when AUTH_STRATEGIES includes jwt",
    );
  } else if (jwtKey.length < JWT_KEY_MIN_LENGTH) {
    addJwtKeyIssue(
      ctx,
      `JWT_KEY must be at least ${JWT_KEY_MIN_LENGTH} characters (256-bit) — generate one with: openssl rand -hex 32`,
    );
  } else if (
    (JWT_KEY_PLACEHOLDERS as readonly string[]).includes(jwtKey.toLowerCase())
  ) {
    // Refuse to boot with a signing key copied verbatim from .env.example:
    // it is publicly known, so anyone could forge valid tokens.
    addJwtKeyIssue(
      ctx,
      "JWT_KEY is the placeholder from .env.example — generate a real secret with: openssl rand -hex 32",
    );
  }
};

const envFilePath = path.resolve(process.cwd(), ".env");

if (process.env.NODE_ENV !== NODE_ENV.TEST && fs.existsSync(envFilePath)) {
  loadEnvFile();
}

// Exported for the structural test that keeps every variable documented
// (tests/unit/structure/envVariables.test.ts); read settings from `config`.
export const envSchema = z
  .object({
    NODE_ENV: z
      .enum([NODE_ENV.DEVELOPMENT, NODE_ENV.PRODUCTION, NODE_ENV.TEST])
      .default(NODE_ENV.DEVELOPMENT),
    APP_NAME: z.string().default("backend-template"),
    APP_VERSION: z.string().default("1.0.0"),
    APP_BASE_URL: optionalString,
    APP_TIMEZONE: z.string().default("UTC").refine(isValidTimeZone, {
      message: "APP_TIMEZONE must be a valid IANA timezone identifier",
    }),
    PORT: integerFromEnv(4001),
    // Comma-separated list of allowed origins. Each one is matched exactly and
    // reflected in Access-Control-Allow-Origin (a raw "a,b" header is invalid).
    CORS_ORIGIN: z.preprocess(
      (value) => {
        const origins = toList(value);
        return origins.length > 0 ? origins : [DEFAULT_CORS_ORIGIN];
      },
      z.array(z.string().min(1)),
    ),
    TRUST_PROXY: trustProxyFromEnv,

    // Auth cookie attributes. COOKIE_SECURE defaults to true in production and
    // false otherwise. Use COOKIE_SAMESITE=none (with COOKIE_SECURE=true) only
    // for a cross-origin frontend — then add CSRF protection on top.
    COOKIE_SECURE: z.preprocess(
      (value) =>
        value === undefined || value === ""
          ? undefined
          : toBoolean(value, false),
      z.boolean().optional(),
    ),
    COOKIE_SAMESITE: z
      .enum([
        COOKIE_SAME_SITE.LAX,
        COOKIE_SAME_SITE.STRICT,
        COOKIE_SAME_SITE.NONE,
      ])
      .default(COOKIE_SAME_SITE.LAX),
    COOKIE_DOMAIN: optionalString,

    DATABASE_HOST: z.string().min(1, "DATABASE_HOST is required"),
    DATABASE: z.string().min(1, "DATABASE is required"),
    DATABASE_USERNAME: z.string().min(1, "DATABASE_USERNAME is required"),
    DATABASE_PASSWORD: z.string().min(1, "DATABASE_PASSWORD is required"),
    DATABASE_PORT: integerFromEnv(5432),
    // Connection pool tuning. Defaults are conservative for a single instance;
    // raise DATABASE_POOL_MAX when running fewer instances against a larger DB.
    DATABASE_POOL_MAX: integerFromEnv(20),
    DATABASE_POOL_IDLE_TIMEOUT_MS: integerFromEnv(30_000),
    DATABASE_POOL_CONNECTION_TIMEOUT_MS: integerFromEnv(10_000),
    DATABASE_STATEMENT_TIMEOUT_MS: integerFromEnv(30_000),

    JWT_KEY: optionalString,
    AUTH_STRATEGIES: z.preprocess(
      toList,
      z.array(z.enum(AUTH_STRATEGIES)).default([AUTH_STRATEGY.JWT]),
    ),
    API_KEY_HEADER: z.string().default("x-api-key"),

    // Optional 32-byte AES-256-GCM key (64 hex chars) for application-level
    // field encryption. Leave unset if you do not use helpers/crypto.ts.
    DATA_ENCRYPTION_KEY: optionalString.refine(
      (value) => value === undefined || /^[0-9a-fA-F]{64}$/.test(value),
      {
        message:
          "DATA_ENCRYPTION_KEY must be a 64-character hexadecimal string (32 bytes)",
      },
    ),

    // Default to "info" so production never ships verbose "debug" logs (which
    // are noisier and likelier to capture sensitive context). Dev .env files set
    // LOG_LEVEL=debug explicitly.
    LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
    LOG_PATH: z.string().default("logs"),

    // Swagger serves the full OpenAPI spec/UI unauthenticated, and /metrics
    // exposes Node process internals + request stats with no auth — default both
    // OFF so production never exposes them unless explicitly enabled. Dev .env
    // files set them to true; in prod, scrape /metrics over an internal network.
    FEATURE_SWAGGER: booleanFromEnv(false),
    FEATURE_METRICS: booleanFromEnv(false),
    FEATURE_NOTIFICATIONS: booleanFromEnv(false),
    FEATURE_STORAGE: booleanFromEnv(true),
    FEATURE_MAILER: booleanFromEnv(false),
    FEATURE_JOBS: booleanFromEnv(false),

    SWAGGER_PATH: z.string().default("/docs"),
    SWAGGER_JSON_PATH: z.string().default("/docs/json"),
    SWAGGER_TITLE: z.string().default("Backend Template API"),
    METRICS_PATH: z.string().default("/metrics"),
    REQUEST_ID_HEADER: z.string().default("x-request-id"),

    RATE_LIMIT_WINDOW_MS: integerFromEnv(60_000),
    RATE_LIMIT_MAX_API: integerFromEnv(300),
    RATE_LIMIT_MAX_AUTH: integerFromEnv(20),
    RATE_LIMIT_MAX_DOCS: integerFromEnv(60),
    RATE_LIMIT_MAX_METRICS: integerFromEnv(60),

    NOTIFICATION_DRIVER: z
      .enum(NOTIFICATION_DRIVERS)
      .default(NOTIFICATION_DRIVER.LOGGER),
    TELEGRAM_BOT_TOKEN: optionalString,
    TELEGRAM_CHAT_ID: optionalString,

    STORAGE_DRIVER: z.enum(STORAGE_DRIVERS).default(STORAGE_DRIVER.LOCAL),
    STORAGE_LOCAL_ROOT: z.string().default("storage"),
    STORAGE_S3_ENDPOINT: optionalString,
    STORAGE_S3_BUCKET: optionalString,
    STORAGE_S3_ACCESS_KEY: optionalString,
    STORAGE_S3_SECRET_KEY: optionalString,
    STORAGE_S3_REGION: z.string().default("us-east-1"),
    STORAGE_S3_FORCE_PATH_STYLE: booleanFromEnv(true),

    MAILER_DRIVER: z.enum(MAIL_DRIVERS).default(MAIL_DRIVER.LOGGER),
    MAILER_FROM: z.string().default("no-reply@example.com"),
    MAILER_DEFAULT_TO: stringListFromEnv,
    MAILER_SMTP_HOST: optionalString,
    MAILER_SMTP_PORT: integerFromEnv(587),
    MAILER_SMTP_SECURE: booleanFromEnv(false),
    MAILER_SMTP_USER: optionalString,
    MAILER_SMTP_PASSWORD: optionalString,

    // robots.txt policy for AI crawlers. Off (default): every crawler may read
    // the public site, so answer engines (ChatGPT, Perplexity, Claude, Google AI)
    // can cite it. On: model-TRAINING crawlers (GPTBot, Google-Extended, CCBot…)
    // are disallowed while AI SEARCH/answer crawlers stay allowed.
    SEO_BLOCK_AI_TRAINING: booleanFromEnv(false),

    // Blog served by the external CovalPress CMS (read-only). Off by default: a
    // project without a blog needs no CovalPress variable. When on, the backend
    // server-renders article URLs and lists posts in sitemap.xml / llms.txt.
    // The public key (`cp_pub_*`) is origin-locked, so APP_BASE_URL must be one
    // of the key's allowed domains.
    FEATURE_BLOG: booleanFromEnv(false),
    COVALPRESS_URL: optionalString.pipe(z.url().optional()),
    COVALPRESS_PUBLIC_KEY: optionalString,

    // Webshop served by the Medusa service (shop/). The backend only needs
    // the public origins the browser talks to, so the CSP allows them.
    SHOP_PUBLIC_URL: optionalString.pipe(z.url().optional()),
    SHOP_MEDIA_URL: optionalString.pipe(z.url().optional()),
  })
  .superRefine((env, ctx) => {
    if (env.FEATURE_BLOG) {
      requireFields(
        env,
        ctx,
        ["COVALPRESS_URL", "COVALPRESS_PUBLIC_KEY"],
        "FEATURE_BLOG is true",
      );
    }

    if (env.AUTH_STRATEGIES.includes(AUTH_STRATEGY.JWT)) {
      checkJwtKey(env.JWT_KEY, ctx);
    }

    if (
      env.NOTIFICATION_DRIVER === NOTIFICATION_DRIVER.TELEGRAM &&
      (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["TELEGRAM_BOT_TOKEN"],
        message:
          "TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are required for telegram notifications",
      });
    }

    // Browsers reject a wildcard origin on credentialed requests, and the auth
    // cookies make every API call credentialed: `*` can never work here.
    if (env.CORS_ORIGIN.includes(CORS_WILDCARD_ORIGIN)) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGIN"],
        message:
          "CORS_ORIGIN cannot be * (auth cookies require credentialed CORS); list the allowed origins explicitly",
      });
    }

    if (
      env.COOKIE_SAMESITE === COOKIE_SAME_SITE.NONE &&
      env.COOKIE_SECURE === false
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["COOKIE_SECURE"],
        message: "COOKIE_SECURE must be true when COOKIE_SAMESITE is none",
      });
    }

    if (env.STORAGE_DRIVER === STORAGE_DRIVER.S3) {
      requireFields(
        env,
        ctx,
        [
          "STORAGE_S3_ENDPOINT",
          "STORAGE_S3_BUCKET",
          "STORAGE_S3_ACCESS_KEY",
          "STORAGE_S3_SECRET_KEY",
        ],
        "STORAGE_DRIVER is s3",
      );
    }

    if (env.FEATURE_MAILER && env.MAILER_DRIVER === MAIL_DRIVER.SMTP) {
      requireFields(
        env,
        ctx,
        ["MAILER_SMTP_HOST", "MAILER_SMTP_USER", "MAILER_SMTP_PASSWORD"],
        "MAILER_DRIVER is smtp",
      );
    }
  });

const parsedEnv = (() => {
  try {
    return envSchema.parse(process.env);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missingVars = error.issues
        .map((issue) => {
          const path = issue.path.join(".");
          return `[${path}] ${issue.message}`;
        })
        .join("\n");

      console.error("❌ ENVIRONMENT CONFIGURATION ERROR");
      console.error("=".repeat(60));
      console.error(
        "Failed to start: invalid or missing environment variables:\n",
      );
      console.error(missingVars);
      console.error("=".repeat(60));
      console.error(
        "\nSee docs/EnvVariables.md for detailed configuration guide.",
      );
      console.error("Copy .env.example to .env and update values.\n");

      process.exit(1);
    }
    throw error;
  }
})();

const featureFlags: AppFeatureFlags = {
  swagger: parsedEnv.FEATURE_SWAGGER,
  metrics: parsedEnv.FEATURE_METRICS,
  notifications: parsedEnv.FEATURE_NOTIFICATIONS,
  storage: parsedEnv.FEATURE_STORAGE,
  mailer: parsedEnv.FEATURE_MAILER,
  jobs: parsedEnv.FEATURE_JOBS,
  blog: parsedEnv.FEATURE_BLOG,
};

const serverPort = parsedEnv.PORT;

export const config = {
  app: {
    name: parsedEnv.APP_NAME,
    version: parsedEnv.APP_VERSION,
    baseUrl: parsedEnv.APP_BASE_URL ?? `http://localhost:${serverPort}`,
    // IANA timezone used to interpret zone-less wall-clock values
    // (see helpers/timezone.ts), never the server's own timezone.
    timezone: parsedEnv.APP_TIMEZONE,
  },
  nodeEnv: parsedEnv.NODE_ENV,
  db: {
    host: parsedEnv.DATABASE_HOST,
    name: parsedEnv.DATABASE,
    username: parsedEnv.DATABASE_USERNAME,
    password: parsedEnv.DATABASE_PASSWORD,
    port: parsedEnv.DATABASE_PORT,
    pool: {
      max: parsedEnv.DATABASE_POOL_MAX,
      idleTimeoutMs: parsedEnv.DATABASE_POOL_IDLE_TIMEOUT_MS,
      connectionTimeoutMs: parsedEnv.DATABASE_POOL_CONNECTION_TIMEOUT_MS,
      statementTimeoutMs: parsedEnv.DATABASE_STATEMENT_TIMEOUT_MS,
    },
  },
  jwt: {
    key: parsedEnv.JWT_KEY ?? "",
  },
  log: {
    level: parsedEnv.LOG_LEVEL,
    path: parsedEnv.LOG_PATH,
  },
  server: {
    port: serverPort,
    corsOrigins: parsedEnv.CORS_ORIGIN,
    trustProxy: parsedEnv.TRUST_PROXY,
  },
  docs: {
    enabled: featureFlags.swagger,
    path: parsedEnv.SWAGGER_PATH,
    jsonPath: parsedEnv.SWAGGER_JSON_PATH,
    title: parsedEnv.SWAGGER_TITLE,
  },
  metrics: {
    enabled: featureFlags.metrics,
    path: parsedEnv.METRICS_PATH,
  },
  observability: {
    requestIdHeader: parsedEnv.REQUEST_ID_HEADER,
  },
  auth: {
    strategies:
      parsedEnv.AUTH_STRATEGIES.length > 0
        ? parsedEnv.AUTH_STRATEGIES
        : ([AUTH_STRATEGY.JWT] as AuthStrategy[]),
    apiKeyHeader: parsedEnv.API_KEY_HEADER,
    cookie: {
      secure:
        parsedEnv.COOKIE_SECURE ?? parsedEnv.NODE_ENV === NODE_ENV.PRODUCTION,
      sameSite: parsedEnv.COOKIE_SAMESITE,
      domain: parsedEnv.COOKIE_DOMAIN,
    },
  },
  security: {
    // Optional 32-byte AES-256-GCM key for application-level field encryption.
    // Null when DATA_ENCRYPTION_KEY is not set (see helpers/crypto.ts).
    dataEncryptionKey: parsedEnv.DATA_ENCRYPTION_KEY
      ? Buffer.from(parsedEnv.DATA_ENCRYPTION_KEY, "hex")
      : null,
  },
  rateLimit: {
    windowMs: parsedEnv.RATE_LIMIT_WINDOW_MS,
    maxApi: parsedEnv.RATE_LIMIT_MAX_API,
    maxAuth: parsedEnv.RATE_LIMIT_MAX_AUTH,
    maxDocs: parsedEnv.RATE_LIMIT_MAX_DOCS,
    maxMetrics: parsedEnv.RATE_LIMIT_MAX_METRICS,
  },
  notifications: {
    enabled: featureFlags.notifications,
    driver: parsedEnv.NOTIFICATION_DRIVER,
    telegramBotToken: parsedEnv.TELEGRAM_BOT_TOKEN ?? "",
    telegramChatId: parsedEnv.TELEGRAM_CHAT_ID ?? "",
  },
  storage: {
    enabled: featureFlags.storage,
    driver: parsedEnv.STORAGE_DRIVER,
    localRoot: parsedEnv.STORAGE_LOCAL_ROOT,
    s3: {
      endpoint: parsedEnv.STORAGE_S3_ENDPOINT ?? "",
      bucket: parsedEnv.STORAGE_S3_BUCKET ?? "",
      accessKey: parsedEnv.STORAGE_S3_ACCESS_KEY ?? "",
      secretKey: parsedEnv.STORAGE_S3_SECRET_KEY ?? "",
      region: parsedEnv.STORAGE_S3_REGION,
      forcePathStyle: parsedEnv.STORAGE_S3_FORCE_PATH_STYLE,
    },
  },
  mailer: {
    enabled: featureFlags.mailer,
    driver: parsedEnv.MAILER_DRIVER,
    from: parsedEnv.MAILER_FROM,
    defaultTo: parsedEnv.MAILER_DEFAULT_TO,
    smtp: {
      host: parsedEnv.MAILER_SMTP_HOST ?? "",
      port: parsedEnv.MAILER_SMTP_PORT,
      secure: parsedEnv.MAILER_SMTP_SECURE,
      user: parsedEnv.MAILER_SMTP_USER ?? "",
      password: parsedEnv.MAILER_SMTP_PASSWORD ?? "",
    },
  },
  seo: {
    blockAiTraining: parsedEnv.SEO_BLOCK_AI_TRAINING,
  },
  blog: {
    enabled: featureFlags.blog,
    covalPress: {
      // Bare CMS origin, trailing slashes trimmed (the `/api` prefix is added by
      // services/blog/covalPressService.ts).
      url: trimTrailingSlashes(parsedEnv.COVALPRESS_URL ?? ""),
      publicKey: parsedEnv.COVALPRESS_PUBLIC_KEY ?? "",
    },
  },
  shop: {
    // Public origin of the Medusa store API (e.g. https://shop-api.gazmatek.com).
    publicUrl: trimTrailingSlashes(parsedEnv.SHOP_PUBLIC_URL ?? ""),
    // Public origin of the product images bucket, when not served by the API.
    mediaUrl: trimTrailingSlashes(parsedEnv.SHOP_MEDIA_URL ?? ""),
  },
  featureFlags,
};

initSharedLib({
  // The shared lib types the same values as its own NodeEnv enum.
  nodeEnv: config.nodeEnv as NodeEnv,
  logger: {
    logLevel: config.log.level,
    logPath: config.log.path,
  },
  database: {
    host: config.db.host,
    port: config.db.port,
    name: config.db.name,
    user: config.db.username,
    password: config.db.password,
  },
  telegram:
    config.notifications.driver === NOTIFICATION_DRIVER.TELEGRAM &&
    config.notifications.telegramBotToken &&
    config.notifications.telegramChatId
      ? {
          botToken: config.notifications.telegramBotToken,
          chatId: config.notifications.telegramChatId,
        }
      : undefined,
});
