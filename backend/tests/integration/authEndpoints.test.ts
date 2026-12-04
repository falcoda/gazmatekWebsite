// Mock functions must be defined before jest.mock (they are captured by closure)
const mockRegister = jest.fn();
const mockLogin = jest.fn();
const mockRefresh = jest.fn();
const mockLogout = jest.fn();

// Factory mock: AuthService constructor returns an object with our mock fns
jest.mock("@src/services/auth/authService", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    register: mockRegister,
    login: mockLogin,
    refresh: mockRefresh,
    logout: mockLogout,
  })),
}));

import { createApp } from "@src/apps/createApp";
import { ConflictError, UnauthorizedError } from "@src/helpers/error/errors";
import request from "supertest";

const app = createApp();

const tokens = {
  accessToken: "access-token",
  refreshToken: "refresh-token",
  user: { user_id: 1, email: "user@example.com" },
};

/** Reads the Set-Cookie header as an array of raw cookie strings. */
const setCookies = (res: request.Response): string[] =>
  (res.headers["set-cookie"] as unknown as string[]) ?? [];

const hasCookie = (res: request.Response, name: string): boolean =>
  setCookies(res).some((cookie) => cookie.startsWith(`${name}=`));

describe("Auth endpoints integration", () => {
  afterEach(() => jest.clearAllMocks());

  // ── POST /api/auth/register ────────────────────────────────────────────────

  describe("POST /api/auth/register", () => {
    it("returns 201 with the user and sets auth cookies on valid body", async () => {
      mockRegister.mockResolvedValue(tokens);

      const res = await request(app)
        .post("/api/auth/register")
        .send({ email: "user@example.com", password: "password123" });

      expect(res.status).toBe(201);
      expect(res.body).not.toHaveProperty("accessToken");
      expect(res.body).not.toHaveProperty("refreshToken");
      expect(res.body.user).toMatchObject({ email: "user@example.com" });
      expect(hasCookie(res, "token")).toBe(true);
      expect(hasCookie(res, "refresh_token")).toBe(true);
    });

    it("returns 400 when email is missing", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ password: "password123" });

      expect(res.status).toBe(400);
    });

    it("returns 400 when password is too short", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ email: "user@example.com", password: "short" });

      expect(res.status).toBe(400);
    });

    it("returns 400 when email is invalid", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ email: "not-an-email", password: "password123" });

      expect(res.status).toBe(400);
    });

    it("returns 409 when email is already taken", async () => {
      mockRegister.mockRejectedValue(new ConflictError("Email taken"));

      const res = await request(app)
        .post("/api/auth/register")
        .send({ email: "taken@example.com", password: "password123" });

      expect(res.status).toBe(409);
    });
  });

  // ── POST /api/auth/login ───────────────────────────────────────────────────

  describe("POST /api/auth/login", () => {
    it("returns 200 with the user and sets auth cookies on valid credentials", async () => {
      mockLogin.mockResolvedValue(tokens);

      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: "user@example.com", password: "correct" });

      expect(res.status).toBe(200);
      expect(res.body).not.toHaveProperty("accessToken");
      expect(res.body.user).toMatchObject({ email: "user@example.com" });
      expect(hasCookie(res, "token")).toBe(true);
      expect(hasCookie(res, "refresh_token")).toBe(true);
    });

    it("returns 400 when email is missing", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ password: "password" });

      expect(res.status).toBe(400);
    });

    it("returns 401 on invalid credentials", async () => {
      mockLogin.mockRejectedValue(new UnauthorizedError("Invalid credentials"));

      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: "user@example.com", password: "wrong" });

      expect(res.status).toBe(401);
    });
  });

  // ── POST /api/auth/refresh ─────────────────────────────────────────────────

  describe("POST /api/auth/refresh", () => {
    it("rotates tokens from the cookie and re-sets the auth cookies", async () => {
      mockRefresh.mockResolvedValue({
        accessToken: "new-access",
        refreshToken: "new-refresh",
      });

      const res = await request(app)
        .post("/api/auth/refresh")
        .set("Cookie", "refresh_token=valid-refresh-token");

      expect(res.status).toBe(200);
      expect(mockRefresh).toHaveBeenCalledWith("valid-refresh-token");
      expect(res.body).toHaveProperty("message");
      expect(hasCookie(res, "token")).toBe(true);
      expect(hasCookie(res, "refresh_token")).toBe(true);
    });

    it("returns 401 when the refresh cookie is missing", async () => {
      const res = await request(app).post("/api/auth/refresh");

      expect(res.status).toBe(401);
      expect(mockRefresh).not.toHaveBeenCalled();
    });

    it("returns 401 on invalid or expired refresh token", async () => {
      mockRefresh.mockRejectedValue(new UnauthorizedError("Invalid token"));

      const res = await request(app)
        .post("/api/auth/refresh")
        .set("Cookie", "refresh_token=bad-token");

      expect(res.status).toBe(401);
    });
  });

  // ── POST /api/auth/logout ──────────────────────────────────────────────────

  describe("POST /api/auth/logout", () => {
    it("revokes the cookie token, clears cookies, returns 200", async () => {
      mockLogout.mockResolvedValue(undefined);

      const res = await request(app)
        .post("/api/auth/logout")
        .set("Cookie", "refresh_token=some-token");

      expect(res.status).toBe(200);
      expect(mockLogout).toHaveBeenCalledWith("some-token");
      expect(res.body).toHaveProperty("message");
      // clearCookie emits Set-Cookie entries with an expiry in the past.
      expect(hasCookie(res, "token")).toBe(true);
      expect(hasCookie(res, "refresh_token")).toBe(true);
    });

    it("returns 200 even without a refresh cookie (no-op revoke)", async () => {
      const res = await request(app).post("/api/auth/logout");

      expect(res.status).toBe(200);
      expect(mockLogout).not.toHaveBeenCalled();
    });
  });
});
