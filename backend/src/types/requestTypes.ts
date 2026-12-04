import type { AuthStrategy } from "@src/types/config";
import type { JwtPayload } from "jsonwebtoken";

export interface AuthenticatedUser {
  id: number | string;
  email?: string;
  authType: AuthStrategy;
}

export interface AuthTokenPayload extends JwtPayload {
  /** Stable subject identity (e.g. the user's email). */
  data: string;
  /** Actor type the token belongs to (see AUTH_SCOPE). Optional for legacy tokens. */
  scope?: string;
}

/** Active tenant context, set by `requireMembership` after a successful check. */
export interface MembershipContext {
  organizationId: number;
  role: string;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthenticatedUser;
    user_id?: number;
    email?: string;
    requestId?: string;
    membership?: MembershipContext;
  }
}
