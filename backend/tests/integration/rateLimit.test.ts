import type { Express } from "express";
import request from "supertest";

/**
 * Loading the whole app (ts-jest compiles its import graph) is setup, not the
 * behaviour under test: on a cold cache or a busy machine it alone can exceed
 * Jest's 5 s test budget, so it gets its own.
 */
const APP_LOAD_TIMEOUT_MS = 30_000;

describe("api rate limiting", () => {
  const originalMaxApi = process.env.RATE_LIMIT_MAX_API;
  let createApp: () => Express;

  beforeAll(async () => {
    jest.resetModules();
    process.env.RATE_LIMIT_MAX_API = "2";
    ({ createApp } = await import("@src/apps/createApp"));
  }, APP_LOAD_TIMEOUT_MS);

  afterAll(() => {
    process.env.RATE_LIMIT_MAX_API = originalMaxApi;
  });

  it("returns 429 after the configured number of requests", async () => {
    const app = createApp();

    await request(app).get("/api/unknown-route").expect(404);
    await request(app).get("/api/unknown-route").expect(404);

    const response = await request(app).get("/api/unknown-route");

    expect(response.status).toBe(429);
    expect(response.body.message).toBe("Too many API requests");
  });

  it("does not apply the global api limiter to health probes", async () => {
    const app = createApp();

    await request(app).get("/api/health/live").expect(200);
    await request(app).get("/api/health/live").expect(200);
    await request(app).get("/api/health/live").expect(200);
  });
});
