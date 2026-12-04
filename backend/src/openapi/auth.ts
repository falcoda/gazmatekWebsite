import {
  forgotPasswordBodySchema,
  loginBodySchema,
  loginResponseSchema,
  logoutResponseSchema,
  meResponseSchema,
  registerBodySchema,
  registerResponseSchema,
  resetPasswordBodySchema,
} from "@src/schemas/auth";
import { messageResponseSchema } from "@src/schemas/shared";
import type {
  ZodOpenApiPathsObject,
  ZodOpenApiResponseObject,
} from "zod-openapi";

import { jsonBody, security, validationError } from "./shared";

const TAGS = ["Auth"];

const validation400: ZodOpenApiResponseObject =
  validationError("Validation error");

/** Schema-first OpenAPI paths for the auth domain (replaces the @swagger JSDoc). */
export const authPaths: ZodOpenApiPathsObject = {
  "/api/auth/register": {
    post: {
      tags: TAGS,
      summary: "Register a new user",
      requestBody: jsonBody(registerBodySchema),
      responses: {
        "201": {
          description:
            "User created — sets httpOnly token + refresh_token cookies and returns the user",
          content: { "application/json": { schema: registerResponseSchema } },
        },
        "400": validation400,
        "409": validationError("Email already in use"),
      },
    },
  },
  "/api/auth/login": {
    post: {
      tags: TAGS,
      summary: "Login with email and password",
      requestBody: jsonBody(loginBodySchema),
      responses: {
        "200": {
          description:
            "Login successful — sets httpOnly cookies and returns the user",
          content: { "application/json": { schema: loginResponseSchema } },
        },
        "400": validation400,
        "401": validationError("Invalid credentials"),
      },
    },
  },
  "/api/auth/refresh": {
    post: {
      tags: TAGS,
      summary: "Rotate the token pair from the refresh cookie",
      responses: {
        "200": {
          description: "Tokens rotated — cookies re-set",
          content: { "application/json": { schema: messageResponseSchema } },
        },
        "401": validationError("Missing or invalid refresh token"),
      },
    },
  },
  "/api/auth/logout": {
    post: {
      tags: TAGS,
      summary: "Logout — revoke the refresh token and clear the auth cookies",
      responses: {
        "200": {
          description: "Logout successful — cookies cleared",
          content: { "application/json": { schema: logoutResponseSchema } },
        },
      },
    },
  },
  "/api/auth/me": {
    get: {
      tags: TAGS,
      summary: "Return the currently authenticated user",
      security: security("cookieAuth", "bearerAuth", "apiKeyAuth"),
      responses: {
        "200": {
          description: "The authenticated user",
          content: { "application/json": { schema: meResponseSchema } },
        },
        "401": validationError("Missing or invalid access token"),
      },
    },
  },
  "/api/auth/forgot-password": {
    post: {
      tags: TAGS,
      summary: "Request a password reset link",
      requestBody: jsonBody(forgotPasswordBodySchema),
      responses: {
        "200": {
          description:
            "Always 200 — a reset link is sent only if the account exists (no account enumeration)",
        },
        "400": validation400,
      },
    },
  },
  "/api/auth/reset-password": {
    post: {
      tags: TAGS,
      summary: "Reset the password using a reset token",
      requestBody: jsonBody(resetPasswordBodySchema),
      responses: {
        "200": { description: "Password reset successfully" },
        "400": validation400,
        "401": { description: "Invalid or expired reset token" },
      },
    },
  },
};
