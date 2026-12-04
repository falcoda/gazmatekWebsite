import { defineConfig, loadEnv } from "@medusajs/framework/utils";

loadEnv(process.env.NODE_ENV || "development", process.cwd());

/** Reads a required variable, failing at startup with an explicit message. */
const required = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required (see shop/.env.example)`);
  }
  return value;
};

const optional = (name: string): string | undefined =>
  process.env[name] || undefined;

const isProduction = process.env.NODE_ENV === "production";

const MIN_SECRET_LENGTH = 32;

// Production refuses the development fallbacks and weak values for the auth
// secrets: a placeholder copied from .env.example must not reach production.
const secret = (name: string): string => {
  if (!isProduction) {
    return optional(name) ?? "local-dev-secret";
  }
  const value = required(name);
  if (value.length < MIN_SECRET_LENGTH || /change-me|local-dev/i.test(value)) {
    throw new Error(
      `${name} must be a generated secret of at least ${MIN_SECRET_LENGTH} characters in production (openssl rand -hex 32)`,
    );
  }
  return value;
};

const workerMode = (optional("MEDUSA_WORKER_MODE") ?? "shared") as
  | "shared"
  | "worker"
  | "server";

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: required("DATABASE_URL"),
    redisUrl: required("REDIS_URL"),
    workerMode,
    http: {
      storeCors: required("STORE_CORS"),
      adminCors: required("ADMIN_CORS"),
      authCors: required("AUTH_CORS"),
      jwtSecret: secret("JWT_SECRET"),
      cookieSecret: secret("COOKIE_SECRET"),
    },
  },
  admin: {
    // Only the server instance serves the dashboard (/app).
    disable: optional("DISABLE_MEDUSA_ADMIN") === "true",
    backendUrl: optional("MEDUSA_BACKEND_URL"),
  },
  modules: [
    {
      resolve: "@medusajs/medusa/event-bus-redis",
      options: { redisUrl: required("REDIS_URL") },
    },
    {
      resolve: "@medusajs/medusa/workflow-engine-redis",
      options: { redis: { redisUrl: required("REDIS_URL") } },
    },
    {
      resolve: "@medusajs/medusa/locking",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/locking-redis",
            id: "locking-redis",
            is_default: true,
            options: { redisUrl: required("REDIS_URL") },
          },
        ],
      },
    },
    {
      // Product images: public bucket, served at SHOP_MEDIA_URL.
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/file-s3",
            id: "s3",
            options: {
              file_url: required("SHOP_MEDIA_URL"),
              access_key_id: required("S3_ACCESS_KEY"),
              secret_access_key: required("S3_SECRET_KEY"),
              region: required("S3_REGION"),
              bucket: required("S3_PUBLIC_BUCKET"),
              endpoint: required("S3_ENDPOINT"),
              additional_client_config: { forcePathStyle: true },
            },
          },
        ],
      },
    },
    {
      resolve: "@medusajs/medusa/notification",
      options: {
        providers: [
          {
            resolve: "./src/modules/smtp-notification",
            id: "smtp",
            options: {
              channels: ["email"],
              host: required("MAILER_SMTP_HOST"),
              port: Number(optional("MAILER_SMTP_PORT") ?? 587),
              secure: optional("MAILER_SMTP_SECURE") === "true",
              user: optional("MAILER_SMTP_USER"),
              password: optional("MAILER_SMTP_PASSWORD"),
              from: required("MAILER_FROM"),
            },
          },
        ],
      },
    },
    {
      resolve: "@medusajs/medusa/payment",
      options: {
        providers: [
          {
            resolve: "./src/modules/mollie",
            id: "mollie",
            options: {
              apiKey: required("MOLLIE_API_KEY"),
              returnUrl: required("MOLLIE_RETURN_URL"),
              // Without the webhook, a buyer who pays then closes the tab
              // never gets an order: mandatory in production.
              webhookUrl: isProduction
                ? required("MOLLIE_WEBHOOK_URL")
                : optional("MOLLIE_WEBHOOK_URL"),
              description: optional("MOLLIE_DESCRIPTION") ?? "Gazmatek",
            },
          },
        ],
      },
    },
    {
      // Downloadable files: private bucket, short-lived signed URLs only.
      resolve: "./src/modules/digital-product",
      options: {
        downloadBaseUrl: required("MEDUSA_BACKEND_URL"),
        endpoint: required("S3_ENDPOINT"),
        publicEndpoint: required("S3_PUBLIC_ENDPOINT"),
        region: required("S3_REGION"),
        bucket: required("S3_PRIVATE_BUCKET"),
        accessKeyId: required("S3_ACCESS_KEY"),
        secretAccessKey: required("S3_SECRET_KEY"),
        linkTtlDays: Number(optional("DIGITAL_LINK_TTL_DAYS") ?? 30),
        maxDownloads: Number(optional("DIGITAL_MAX_DOWNLOADS") ?? 5),
        signedUrlTtlSeconds: Number(
          optional("DIGITAL_SIGNED_URL_TTL_SECONDS") ?? 300,
        ),
      },
    },
  ],
});

