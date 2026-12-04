import path from "node:path";

import { registerBlogSeo } from "@src/apps/blogSeo";
import { registerSiteSeo } from "@src/apps/siteSeo";
import { config } from "@src/helpers/config";
import { API_PREFIX, NODE_ENV } from "@src/helpers/constants";
import { ERROR_MESSAGES } from "@src/helpers/error/constants";
import { ErrorHandler } from "@src/helpers/error/errorHandler";
import { NotFoundError } from "@src/helpers/error/errors";
import { metricsHandler, requestMetricsMiddleware } from "@src/helpers/metrics";
import { setupSwagger } from "@src/helpers/swagger";
import { requestContextMiddleware } from "@src/middleware/observability/requestContext";
import { requestLoggerMiddleware } from "@src/middleware/observability/requestLogger";
import { metricsRateLimiter } from "@src/middleware/security/rateLimit";
import { createBotMiddleware } from "@src/middleware/site/botMiddleware";
import { redirectMiddleware } from "@src/middleware/site/redirectMiddleware";
import routes from "@src/routes";
import { getCovalPressService } from "@src/services/blog/covalPressService";
import cookieParser from "cookie-parser";
import cors from "cors";
import type { Express, NextFunction, Request, Response } from "express";
import express from "express";
import helmet from "helmet";

// Third-party origins the gazmatek frontend relies on (Google Analytics,
// Google Fonts, SoundCloud embeds, Mollie hosted checkout).
const ANALYTICS_SCRIPT_ORIGINS = [
  "https://www.googletagmanager.com",
  "https://*.google-analytics.com",
];
const ANALYTICS_CONNECT_ORIGINS = [
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  "https://www.googletagmanager.com",
];
const FONT_STYLE_ORIGINS = ["https://fonts.googleapis.com"];
const FONT_FILE_ORIGINS = ["https://fonts.gstatic.com"];
const EMBED_FRAME_ORIGINS = ["https://w.soundcloud.com"];
const PAYMENT_FORM_ORIGINS = ["https://www.mollie.com"];

export const createApp = (): Express => {
  const app: Express = express();
  // The SPA reads the blog straight from CovalPress (API calls + cover images),
  // so the CMS origin joins the CSP only when the blog is enabled.
  const cmsOrigins = config.blog.enabled ? [config.blog.covalPress.url] : [];
  // The shop pages call the Medusa store API and load its product images.
  const shopOrigins = [config.shop.publicUrl, config.shop.mediaUrl].filter(
    (origin): origin is string => Boolean(origin),
  );

  app.use(requestContextMiddleware);
  app.use(requestLoggerMiddleware);

  if (config.metrics.enabled) {
    app.use(requestMetricsMiddleware);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // 'unsafe-inline' for scripts: frontend/index.html bootstraps the
          // Google consent mode, GTM and gtag with inline snippets. Move them
          // to an external file (or hash them) to drop it. styleSrc keeps
          // 'unsafe-inline' because the SPA/UI library emits inline styles.
          scriptSrc: ["'self'", "'unsafe-inline'", ...ANALYTICS_SCRIPT_ORIGINS],
          styleSrc: ["'self'", "'unsafe-inline'", ...FONT_STYLE_ORIGINS],
          fontSrc: ["'self'", "data:", ...FONT_FILE_ORIGINS],
          imgSrc: [
            "'self'",
            "data:",
            "blob:",
            ...cmsOrigins,
            ...shopOrigins,
            ...ANALYTICS_CONNECT_ORIGINS,
          ],
          connectSrc: [
            "'self'",
            ...cmsOrigins,
            ...shopOrigins,
            ...ANALYTICS_CONNECT_ORIGINS,
          ],
          objectSrc: ["'none'"],
          // Embedded SoundCloud players on the artist pages.
          frameSrc: ["'self'", ...EMBED_FRAME_ORIGINS],
          // Mollie hosted checkout: the shop redirects the browser there.
          formAction: ["'self'", ...PAYMENT_FORM_ORIGINS],
        },
      },
    }),
  );

  app.use(cors({ origin: config.server.corsOrigins, credentials: true }));
  app.use(cookieParser());
  app.use(express.urlencoded({ extended: true }));

  app.use(express.json());

  // Trust exactly the configured number of proxy hops (or a CIDR/preset), never
  // boolean `true` — see TRUST_PROXY in helpers/config. Skipped under tests so
  // req.ip resolves to the loopback socket address.
  if (config.nodeEnv !== NODE_ENV.TEST) {
    app.set("trust proxy", config.server.trustProxy);
  }

  if (config.metrics.enabled) {
    app.get(config.metrics.path, metricsRateLimiter, metricsHandler);
  }

  app.use(API_PREFIX, routes);

  // An unknown API route is a JSON 404, never the SPA shell: without this the
  // catch-all below would answer `/api/typo` with index.html and a 200.
  app.use(API_PREFIX, (req: Request, _res: Response, next: NextFunction) => {
    next(
      new NotFoundError(ERROR_MESSAGES.ROUTE_NOT_FOUND, {
        requestId: req.requestId,
      }),
    );
  });

  setupSwagger(app);

  const frontendBuildPath = path.join(process.cwd(), "build");

  // Server-side SEO/GEO, served BEFORE the SPA shell so crawlers never get the
  // bare index.html: blog articles rendered per request (FEATURE_BLOG, read from
  // CovalPress), the build-time pre-rendered public pages, and robots.txt /
  // sitemap.xml / llms.txt. Must come before express.static / the catch-all.
  const covalPress = getCovalPressService();
  if (covalPress) {
    registerBlogSeo(app, covalPress, frontendBuildPath);
  }
  registerSiteSeo(app, frontendBuildPath, covalPress);

  // Gazmatek canonical redirects (legacy aliases, missing language prefix,
  // trailing slashes, www host), then Open Graph documents for social media
  // crawlers. After the pre-rendered pages (absent in gazmatek's build, so
  // they fall through) and before the static files and the SPA shell.
  app.use(redirectMiddleware);
  app.use(createBotMiddleware(frontendBuildPath));

  app.use(express.static(frontendBuildPath));
  app.get(/.*/, (_req: Request, res: Response, next: NextFunction) => {
    // Express types the callback error as always set; it is undefined on success.
    res.sendFile(path.join(frontendBuildPath, "index.html"), (err?: Error) => {
      if (err) next();
    });
  });

  app.use((req: Request, _res: Response, next: NextFunction): void => {
    next(
      new NotFoundError(ERROR_MESSAGES.ROUTE_NOT_FOUND, {
        requestId: req.requestId,
      }),
    );
  });

  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    ErrorHandler.handle(err, req, res);
  });

  return app;
};
