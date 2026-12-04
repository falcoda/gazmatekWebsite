import { z } from "zod";

/**
 * POST /auth/register - Register a new user
 * Validates: { email, password }
 */
export const registerBodySchema = z.object({
  email: z
    .string()
    .trim()
    .check(z.email("Invalid email address"))
    .describe("Email address, used as the login identity"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be <= 128 characters")
    .describe(
      "Plaintext password (8–128 chars); hashed server-side with argon2",
    ),
});

/**
 * POST /auth/login - Login with email and password
 * Validates: { email, password }
 */
export const loginBodySchema = z.object({
  email: z
    .string()
    .trim()
    .check(z.email("Invalid email address"))
    .describe("Account email"),
  password: z
    .string()
    .min(1, "Password is required")
    .describe("Account password"),
});

/**
 * POST /auth/forgot-password - Request a password reset link
 * Validates: { email }
 */
export const forgotPasswordBodySchema = z.object({
  email: z
    .string()
    .trim()
    .check(z.email("Invalid email address"))
    .describe(
      "Email to send the reset link to (always 200, no account enumeration)",
    ),
});

/**
 * POST /auth/reset-password - Reset the password with a reset token
 * Validates: { token, newPassword }
 */
export const resetPasswordBodySchema = z.object({
  token: z
    .string()
    .trim()
    .min(1, "Reset token is required")
    .describe("Single-use reset token from the emailed link"),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be <= 128 characters")
    .describe("New plaintext password (8–128 chars)"),
});

/**
 * ── RESPONSE SCHEMAS ────────────────────────────────────────────────────────
 *
 * Single source of truth for auth response contracts (see `schemas/shared.ts`
 * for the `{ message }` responses used by logout / forgot / reset).
 */

/**
 * Internal token pair produced by the service layer. The tokens are set as
 * httpOnly cookies by the controller and never serialized in an HTTP response,
 * so this schema is not an OpenAPI component — it only types the service return.
 */
export const authTokensResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});

/** Authenticated user summary embedded in auth responses. */
const authUserSchema = z.object({
  user_id: z.number().int().describe("Stable numeric identifier of the user"),
  email: z.string().describe("User's email address"),
});

/**
 * Browser auth responses carry only the user — the access + refresh tokens
 * travel in httpOnly cookies (see helpers/authCookies.ts).
 */
export const registerResponseSchema = z.object({ user: authUserSchema });

export const loginResponseSchema = z.object({ user: authUserSchema });

export const meResponseSchema = z.object({ user: authUserSchema });

/**
 * Acknowledgement returned by logout — its own schema (not the generic
 * MessageResponse) so the contract can diverge per endpoint.
 */
export const logoutResponseSchema = z.object({
  message: z.string().describe("Confirmation that the session was cleared"),
});
