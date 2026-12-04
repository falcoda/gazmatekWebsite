jest.mock("@src/helpers/logger", () => ({
  logger: { info: jest.fn() },
}));

import { AuthCRUD } from "@src/controllers/auth/authCRUD";
import { ConflictError, UnauthorizedError } from "@src/helpers/error/errors";
import type AuthService from "@src/services/auth/authService";
import type { NextFunction, Response } from "express";

const makeRes = () => {
  const res: Partial<Response> = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.cookie = jest.fn().mockReturnValue(res);
  res.clearCookie = jest.fn().mockReturnValue(res);
  return res as Response;
};

const makeMockService = (): jest.Mocked<AuthService> =>
  ({
    register: jest.fn(),
    login: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn(),
    forgotPassword: jest.fn(),
    resetPassword: jest.fn(),
  }) as unknown as jest.Mocked<AuthService>;

describe("AuthCRUD", () => {
  let mockService: jest.Mocked<AuthService>;
  let crud: AuthCRUD;
  const next = jest.fn() as NextFunction;

  const tokens = {
    accessToken: "access-token",
    refreshToken: "refresh-token",
    user: { user_id: 1, email: "user@example.com" },
  };

  beforeEach(() => {
    mockService = makeMockService();
    crud = new AuthCRUD(mockService);
  });

  afterEach(() => jest.clearAllMocks());

  // ── register ──────────────────────────────────────────────────────────────

  describe("register()", () => {
    it("returns 201 with the user and sets the auth cookies on success", async () => {
      mockService.register.mockResolvedValue(tokens);

      const req = {
        body: { email: "user@example.com", password: "password123" },
      } as unknown as Parameters<typeof crud.register>[0];
      const res = makeRes();

      await crud.register(req, res, next);

      expect(res.cookie).toHaveBeenCalledWith(
        "token",
        "access-token",
        expect.objectContaining({ httpOnly: true }),
      );
      expect(res.cookie).toHaveBeenCalledWith(
        "refresh_token",
        "refresh-token",
        expect.objectContaining({ httpOnly: true }),
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({ user: tokens.user });
      expect(next).not.toHaveBeenCalled();
    });

    it("calls next(ConflictError) when email is taken", async () => {
      mockService.register.mockRejectedValue(new ConflictError("Email taken"));

      const req = {
        body: { email: "taken@example.com", password: "password123" },
      } as unknown as Parameters<typeof crud.register>[0];

      await crud.register(req, makeRes(), next);

      expect(next).toHaveBeenCalledWith(expect.any(ConflictError));
    });

    it("calls next(error) on unexpected error", async () => {
      mockService.register.mockRejectedValue(new Error("unexpected"));
      const req = {
        body: { email: "x@x.com", password: "pass" },
      } as unknown as Parameters<typeof crud.register>[0];

      await crud.register(req, makeRes(), next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  // ── login ─────────────────────────────────────────────────────────────────

  describe("login()", () => {
    it("returns 200 with the user and sets the auth cookies on valid credentials", async () => {
      mockService.login.mockResolvedValue(tokens);

      const req = {
        body: { email: "user@example.com", password: "correct" },
      } as unknown as Parameters<typeof crud.login>[0];
      const res = makeRes();

      await crud.login(req, res, next);

      expect(res.cookie).toHaveBeenCalledWith(
        "token",
        "access-token",
        expect.objectContaining({ httpOnly: true }),
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ user: tokens.user });
      expect(next).not.toHaveBeenCalled();
    });

    it("calls next(UnauthorizedError) on invalid credentials", async () => {
      mockService.login.mockRejectedValue(
        new UnauthorizedError("Invalid credentials"),
      );

      const req = {
        body: { email: "user@example.com", password: "wrong" },
      } as unknown as Parameters<typeof crud.login>[0];

      await crud.login(req, makeRes(), next);

      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });
  });

  // ── refresh ───────────────────────────────────────────────────────────────

  describe("refresh()", () => {
    it("rotates the cookie refresh token, re-sets cookies, returns a message", async () => {
      const newTokens = {
        accessToken: "new-access",
        refreshToken: "new-refresh",
      };
      mockService.refresh.mockResolvedValue(newTokens);

      const req = {
        cookies: { refresh_token: "old-refresh-token" },
      } as unknown as Parameters<typeof crud.refresh>[0];
      const res = makeRes();

      await crud.refresh(req, res, next);

      expect(mockService.refresh).toHaveBeenCalledWith("old-refresh-token");
      expect(res.cookie).toHaveBeenCalledWith(
        "token",
        "new-access",
        expect.objectContaining({ httpOnly: true }),
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.any(String) }),
      );
      expect(next).not.toHaveBeenCalled();
    });

    it("calls next(UnauthorizedError) when no refresh cookie is present", async () => {
      const req = {
        cookies: {},
      } as unknown as Parameters<typeof crud.refresh>[0];

      await crud.refresh(req, makeRes(), next);

      expect(mockService.refresh).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });

    it("calls next(UnauthorizedError) on an invalid refresh token", async () => {
      mockService.refresh.mockRejectedValue(
        new UnauthorizedError("Invalid token"),
      );

      const req = {
        cookies: { refresh_token: "bad-token" },
      } as unknown as Parameters<typeof crud.refresh>[0];

      await crud.refresh(req, makeRes(), next);

      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });
  });

  // ── logout ────────────────────────────────────────────────────────────────

  describe("logout()", () => {
    it("revokes the cookie refresh token, clears cookies, returns a message", async () => {
      mockService.logout.mockResolvedValue(undefined);

      const req = {
        cookies: { refresh_token: "some-refresh-token" },
      } as unknown as Parameters<typeof crud.logout>[0];
      const res = makeRes();

      await crud.logout(req, res, next);

      expect(mockService.logout).toHaveBeenCalledWith("some-refresh-token");
      expect(res.clearCookie).toHaveBeenCalledWith("token", expect.any(Object));
      expect(res.clearCookie).toHaveBeenCalledWith(
        "refresh_token",
        expect.any(Object),
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.any(String) }),
      );
      expect(next).not.toHaveBeenCalled();
    });

    it("clears cookies and returns 200 even without a refresh cookie", async () => {
      const req = {
        cookies: {},
      } as unknown as Parameters<typeof crud.logout>[0];
      const res = makeRes();

      await crud.logout(req, res, next);

      expect(mockService.logout).not.toHaveBeenCalled();
      expect(res.clearCookie).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });

    it("calls next(error) on unexpected error", async () => {
      mockService.logout.mockRejectedValue(new Error("db error"));
      const req = {
        cookies: { refresh_token: "token" },
      } as unknown as Parameters<typeof crud.logout>[0];

      await crud.logout(req, makeRes(), next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  // ── me ────────────────────────────────────────────────────────────────────

  describe("me()", () => {
    it("returns the authenticated user from the request", async () => {
      const req = {
        user: { id: 1, email: "user@example.com", authType: "jwt" },
      } as unknown as Parameters<typeof crud.me>[0];
      const res = makeRes();

      await crud.me(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        user: { user_id: 1, email: "user@example.com" },
      });
      expect(next).not.toHaveBeenCalled();
    });

    it("calls next(UnauthorizedError) when no user is on the request", async () => {
      const req = {} as unknown as Parameters<typeof crud.me>[0];

      await crud.me(req, makeRes(), next);

      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });
  });

  // ── forgotPassword ────────────────────────────────────────────────────────

  describe("forgotPassword()", () => {
    it("returns 200 with a message and calls the service", async () => {
      mockService.forgotPassword.mockResolvedValue(undefined);

      const req = {
        body: { email: "user@example.com" },
      } as unknown as Parameters<typeof crud.forgotPassword>[0];
      const res = makeRes();

      await crud.forgotPassword(req, res, next);

      expect(mockService.forgotPassword).toHaveBeenCalledWith({
        email: "user@example.com",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.any(String) }),
      );
      expect(next).not.toHaveBeenCalled();
    });

    it("calls next(error) on unexpected error", async () => {
      mockService.forgotPassword.mockRejectedValue(new Error("mailer down"));

      const req = {
        body: { email: "user@example.com" },
      } as unknown as Parameters<typeof crud.forgotPassword>[0];

      await crud.forgotPassword(req, makeRes(), next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  // ── resetPassword ─────────────────────────────────────────────────────────

  describe("resetPassword()", () => {
    it("returns 200 with a message and calls the service", async () => {
      mockService.resetPassword.mockResolvedValue(undefined);

      const req = {
        body: { token: "valid-token", newPassword: "new-password" },
      } as unknown as Parameters<typeof crud.resetPassword>[0];
      const res = makeRes();

      await crud.resetPassword(req, res, next);

      expect(mockService.resetPassword).toHaveBeenCalledWith({
        token: "valid-token",
        newPassword: "new-password",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.any(String) }),
      );
      expect(next).not.toHaveBeenCalled();
    });

    it("calls next(UnauthorizedError) on an invalid reset token", async () => {
      mockService.resetPassword.mockRejectedValue(
        new UnauthorizedError("Invalid or expired reset token"),
      );

      const req = {
        body: { token: "bad-token", newPassword: "new-password" },
      } as unknown as Parameters<typeof crud.resetPassword>[0];

      await crud.resetPassword(req, makeRes(), next);

      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });
  });
});
