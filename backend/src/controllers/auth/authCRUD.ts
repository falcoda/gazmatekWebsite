import type {
  ForgotPasswordBody,
  ForgotPasswordResponse,
  LoginBody,
  LoginResponse,
  LogoutResponse,
  MeResponse,
  RefreshResponse,
  RegisterBody,
  RegisterResponse,
  ResetPasswordBody,
  ResetPasswordResponse,
} from "@src/controllers/auth/types";
import {
  clearAuthCookies,
  readCookie,
  setAuthCookies,
} from "@src/helpers/authCookies";
import { AUTH_COOKIES } from "@src/helpers/constants";
import { ERROR_MESSAGES, HTTP_STATUS } from "@src/helpers/error/constants";
import { UnauthorizedError } from "@src/helpers/error/errors";
import { logger } from "@src/helpers/logger";
import { AUTH_SUCCESS_MESSAGES } from "@src/helpers/messages";
import type AuthService from "@src/services/auth/authService";
import type { NextFunction, Request, Response } from "express";

export class AuthCRUD {
  constructor(private authService: AuthService) {}

  async register(
    req: Request<Record<string, never>, unknown, RegisterBody>,
    res: Response<RegisterResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { accessToken, refreshToken, user } =
        await this.authService.register(req.body);

      setAuthCookies(res, { accessToken, refreshToken });

      logger.info("User registered", { email: req.body.email });
      res.status(HTTP_STATUS.CREATED).json({ user });
    } catch (error) {
      next(error);
    }
  }

  async login(
    req: Request<Record<string, never>, unknown, LoginBody>,
    res: Response<LoginResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { accessToken, refreshToken, user } = await this.authService.login(
        req.body,
      );

      setAuthCookies(res, { accessToken, refreshToken });

      logger.info("User logged in", { email: req.body.email });
      res.status(HTTP_STATUS.OK).json({ user });
    } catch (error) {
      next(error);
    }
  }

  /** Rotates the refresh token (read from its httpOnly cookie) and re-sets both cookies. */
  async refresh(
    req: Request,
    res: Response<RefreshResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const refreshToken = readCookie(req, AUTH_COOKIES.REFRESH);

      if (!refreshToken) {
        throw new UnauthorizedError(ERROR_MESSAGES.INVALID_REFRESH_TOKEN);
      }

      const tokens = await this.authService.refresh(refreshToken);

      setAuthCookies(res, tokens);
      res
        .status(HTTP_STATUS.OK)
        .json({ message: AUTH_SUCCESS_MESSAGES.REFRESHED });
    } catch (error) {
      next(error);
    }
  }

  /** Revokes the refresh token (from its cookie) and clears both auth cookies. */
  async logout(
    req: Request,
    res: Response<LogoutResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const refreshToken = readCookie(req, AUTH_COOKIES.REFRESH);

      if (refreshToken) {
        await this.authService.logout(refreshToken);
      }

      clearAuthCookies(res);

      logger.info("User logged out");
      res
        .status(HTTP_STATUS.OK)
        .json({ message: AUTH_SUCCESS_MESSAGES.LOGGED_OUT });
    } catch (error) {
      next(error);
    }
  }

  /** Returns the current user resolved from the access-token cookie (auth required). */
  async me(
    req: Request,
    res: Response<MeResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      // authenticate() guarantees req.user with an email; fail loud rather than
      // emit a half-resolved user if that invariant is ever broken.
      if (!req.user?.email) {
        throw new UnauthorizedError(ERROR_MESSAGES.UNAUTHORIZED);
      }

      res.status(HTTP_STATUS.OK).json({
        user: { user_id: Number(req.user.id), email: req.user.email },
      });
    } catch (error) {
      next(error);
    }
  }

  async forgotPassword(
    req: Request<Record<string, never>, unknown, ForgotPasswordBody>,
    res: Response<ForgotPasswordResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      await this.authService.forgotPassword(req.body);

      res
        .status(HTTP_STATUS.OK)
        .json({ message: AUTH_SUCCESS_MESSAGES.PASSWORD_RESET_REQUESTED });
    } catch (error) {
      next(error);
    }
  }

  async resetPassword(
    req: Request<Record<string, never>, unknown, ResetPasswordBody>,
    res: Response<ResetPasswordResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      await this.authService.resetPassword(req.body);

      logger.info("User password reset");
      res
        .status(HTTP_STATUS.OK)
        .json({ message: AUTH_SUCCESS_MESSAGES.PASSWORD_RESET });
    } catch (error) {
      next(error);
    }
  }
}

export default AuthCRUD;
