import type {
  authTokensResponseSchema,
  forgotPasswordBodySchema,
  loginBodySchema,
  loginResponseSchema,
  meResponseSchema,
  registerBodySchema,
  registerResponseSchema,
  resetPasswordBodySchema,
} from "@src/schemas/auth";
import type { messageResponseSchema } from "@src/schemas/shared";
import type { z } from "zod";

/**
 * Request and response contracts for the auth domain, inferred from the Zod
 * schemas in `schemas/auth.ts` and `schemas/shared.ts`. Never hand-write these
 * shapes — the schema is the single source of truth.
 */

// ── Request contracts ───────────────────────────────────────────────────────
export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;

// ── Response contracts ──────────────────────────────────────────────────────
// Internal service return (tokens set as httpOnly cookies, never serialized).
export type AuthTokensResponse = z.infer<typeof authTokensResponseSchema>;
export type RegisterResponse = z.infer<typeof registerResponseSchema>;
export type LoginResponse = z.infer<typeof loginResponseSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
// refresh / logout return a plain { message }; tokens travel in cookies.
export type RefreshResponse = z.infer<typeof messageResponseSchema>;
export type LogoutResponse = z.infer<typeof messageResponseSchema>;
export type ForgotPasswordResponse = z.infer<typeof messageResponseSchema>;
export type ResetPasswordResponse = z.infer<typeof messageResponseSchema>;
