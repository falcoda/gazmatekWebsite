jest.mock("@src/db/query/auth/getUserByApiKey.types", () => {
  // API keys are looked up by SHA-256 hash, never in clear (matches hashToken).
  const { createHash } = require("node:crypto");
  const hash = (value: string): string =>
    createHash("sha256").update(value, "utf8").digest("hex");

  return {
    getUserByApiKey: {
      run: jest.fn().mockImplementation((params: { apiKeyHash: string }) => {
        if (params.apiKeyHash === hash("test-api-key")) {
          return Promise.resolve([{ user_id: 1, email: "test@example.com" }]);
        }
        return Promise.resolve([]);
      }),
    },
  };
});

// requireMembership resolves the caller's role in the org from this query.
jest.mock(
  "@src/db/query/authorization/getOrganizationMembership.types",
  () => ({
    getOrganizationMembership: {
      run: jest.fn().mockResolvedValue([{ role: "owner" }]),
    },
  }),
);

jest.mock("@src/db/query/organization/getOrganizationById.types", () => ({
  getOrganizationById: {
    run: jest.fn().mockResolvedValue([
      {
        organization_id: 1,
        name: "Template Organization",
        created_at: new Date("2024-01-01T00:00:00.000Z"),
      },
    ]),
  },
}));

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createApp } from "@src/apps/createApp";
import request from "supertest";

describe("backend template integration", () => {
  const app = createApp();

  it("returns liveness payload", async () => {
    const response = await request(app).get("/api/health/live");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("alive");
    expect(response.body.service).toBe("backend-template-test");
  });

  it("exposes swagger json", async () => {
    const response = await request(app).get("/docs/json");

    expect(response.status).toBe(200);
    expect(response.body.openapi).toBe("3.1.0");
    expect(response.body.info.title).toBe("Backend Template API");
  });

  it("requires authentication on protected routes", async () => {
    const response = await request(app).get("/api/example");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Unauthorized");
  });

  it("answers an unknown API route with a JSON 404 even when the SPA build exists", async () => {
    const workdir = fs.mkdtempSync(path.join(os.tmpdir(), "spa-build-"));
    fs.mkdirSync(path.join(workdir, "build"));
    fs.writeFileSync(
      path.join(workdir, "build", "index.html"),
      "<html></html>",
    );
    const cwd = jest.spyOn(process, "cwd").mockReturnValue(workdir);

    try {
      const appWithBuild = createApp();

      const apiResponse = await request(appWithBuild).get("/api/unknown-route");
      expect(apiResponse.status).toBe(404);
      expect(apiResponse.body.message).toBe("Route not found");

      const spaResponse = await request(appWithBuild).get("/some/page");
      expect(spaResponse.status).toBe(200);
      expect(spaResponse.text).toContain("<html>");
    } finally {
      cwd.mockRestore();
      fs.rmSync(workdir, { recursive: true, force: true });
    }
  });

  it("returns a request id on not found routes", async () => {
    const response = await request(app).get("/api/unknown-route");

    expect(response.status).toBe(404);
    expect(response.body.message).toBe("Route not found");
    expect(response.body.requestId).toBeDefined();
  });

  it("validates protected route payloads after api-key auth", async () => {
    const response = await request(app)
      .post("/api/example")
      .set("x-api-key", "test-api-key")
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Request validation failed");
    expect(response.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "name",
        }),
      ]),
    );
  });

  it("authorizes an org-scoped route via membership and returns the org", async () => {
    const response = await request(app)
      .get("/api/organizations/1")
      .set("x-api-key", "test-api-key");

    expect(response.status).toBe(200);
    expect(response.body.organization.name).toBe("Template Organization");
    expect(response.body.membership).toEqual({
      organizationId: 1,
      role: "owner",
    });
  });

  it("exposes prometheus metrics at /metrics", async () => {
    const response = await request(app).get("/metrics");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/plain/);
    expect(response.text).toContain("nodejs_version_info");
  });
});
