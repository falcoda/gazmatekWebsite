import AuthController from "@src/controllers/auth";
import pool from "@src/db/dbConnect";
import { validateRequest } from "@src/helpers/validation";
import { authenticate } from "@src/middleware/auth/authenticate";
import {
  authRateLimiter,
  loginRateLimiter,
} from "@src/middleware/security/rateLimit";
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
} from "@src/schemas/auth";
import { Router } from "express";

const authRouter = Router();
const authController = new AuthController(pool);

/**
 * OpenAPI for the auth routes is declared schema-first in `src/openapi/auth.ts`
 * (derived from the same Zod schemas the routes validate against), so the docs
 * can never drift from the runtime contract — there is no `@swagger` JSDoc to
 * maintain here.
 */
authRouter.post(
  "/register",
  authRateLimiter,
  validateRequest({ body: registerBodySchema }),
  authController.register,
);

authRouter.post(
  "/login",
  authRateLimiter,
  loginRateLimiter,
  validateRequest({ body: loginBodySchema }),
  authController.login,
);

authRouter.post("/refresh", authRateLimiter, authController.refresh);

authRouter.post("/logout", authRateLimiter, authController.logout);

authRouter.get("/me", authenticate(pool), authController.me);

authRouter.post(
  "/forgot-password",
  authRateLimiter,
  validateRequest({ body: forgotPasswordBodySchema }),
  authController.forgotPassword,
);

authRouter.post(
  "/reset-password",
  authRateLimiter,
  validateRequest({ body: resetPasswordBodySchema }),
  authController.resetPassword,
);

export default authRouter;
