import type { RequestHandler } from "express";
import {
  collectDefaultMetrics,
  Counter,
  Histogram,
  Registry,
} from "prom-client";

const registry = new Registry();

collectDefaultMetrics({
  prefix: "backend_",
  register: registry,
});

const httpRequestCounter = new Counter({
  name: "backend_http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "route", "status_code"] as const,
  registers: [registry],
});

const httpRequestDuration = new Histogram({
  name: "backend_http_request_duration_ms",
  help: "HTTP request duration in milliseconds",
  labelNames: ["method", "route", "status_code"] as const,
  buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2000, 5000],
  registers: [registry],
});

// Requests matching no route share one label: raw paths would let any client
// create unbounded label series (memory exhaustion).
export const UNMATCHED_ROUTE_LABEL = "unmatched";

const isRoutePattern = (value: unknown): value is string | RegExp =>
  typeof value === "string" || value instanceof RegExp;

export const getRouteLabel = (req: Parameters<RequestHandler>[0]): string => {
  // Express types the matched route as `any`; it is unset when none matched.
  const route: unknown = req.route;
  if (typeof route !== "object" || route === null || !("path" in route)) {
    return UNMATCHED_ROUTE_LABEL;
  }
  const { path } = route;
  if (isRoutePattern(path)) {
    return `${req.baseUrl}${String(path)}`;
  }
  // Express 5 keeps a route declared with several paths (`app.get([...])`) as
  // an array: label it by all its patterns, still bounded by the route table.
  if (Array.isArray(path) && path.length > 0 && path.every(isRoutePattern)) {
    return path.map((pattern) => `${req.baseUrl}${String(pattern)}`).join(",");
  }
  return UNMATCHED_ROUTE_LABEL;
};

export const requestMetricsMiddleware: RequestHandler = (req, res, next) => {
  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const labels = {
      method: req.method,
      route: getRouteLabel(req),
      status_code: String(res.statusCode),
    };

    httpRequestCounter.inc(labels);
    httpRequestDuration.observe(labels, durationMs);
  });

  next();
};

export const metricsHandler: RequestHandler = async (_req, res) => {
  res.setHeader("Content-Type", registry.contentType);
  res.end(await registry.metrics());
};
