import crypto from "node:crypto";

import type {
  AuthTokensResponse,
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
} from "@src/controllers/auth/types";
import { createPasswordResetToken } from "@src/db/query/auth/createPasswordResetToken.types";
import { createUser } from "@src/db/query/auth/createUser.types";
import { getPasswordResetToken } from "@src/db/query/auth/getPasswordResetToken.types";
import { getUserByEmailWithPassword } from "@src/db/query/auth/getUserByEmailWithPassword.types";
import { markPasswordResetTokenUsed } from "@src/db/query/auth/markPasswordResetTokenUsed.types";
import { updateUserPassword } from "@src/db/query/auth/updateUserPassword.types";
import { withTransaction } from "@src/db/transaction";
import { config } from "@src/helpers/config";
import { AUTH_SCOPE } from "@src/helpers/constants";
import { hashToken } from "@src/helpers/crypto";
import { ERROR_MESSAGES } from "@src/helpers/error/constants";
import {
  ConflictError,
  DatabaseError,
  UnauthorizedError,
} from "@src/helpers/error/errors";
import type { TokenService } from "@src/services/auth/tokenService";
import { getMailerService } from "@src/services/mailer";
import argon2 from "argon2";
import type { Pool } from "pg";

const PASSWORD_RESET_EXPIRES_IN_HOURS = 1;

// A valid argon2id hash of a random throwaway value, used only to spend roughly
// the same CPU on the "no such user" login path as on a real verify. Without it,
// a missing account returns in DB-lookup time while an existing one pays the full
// argon2 cost — a timing oracle that lets an attacker enumerate valid emails.
// This is not a credential: nothing knows its plaintext, so it can never match.
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$ZktkrS+JcW8DbW25gpG6HA$zu9AOLzgaB8XqbwtgssFNY0+akstKXgcXJq7VnAmXfk";

export class AuthService {
  constructor(
    private db: Pool,
    private tokenService: TokenService,
  ) {}

  async register(
    body: RegisterBody,
  ): Promise<
    AuthTokensResponse & { user: { user_id: number; email: string } }
  > {
    const existing = await getUserByEmailWithPassword.run(
      { email: body.email },
      this.db,
    );

    if (existing.length > 0) {
      throw new ConflictError(ERROR_MESSAGES.USER_ALREADY_EXISTS);
    }

    const passwordHash = await argon2.hash(body.password);

    return withTransaction(this.db, async (client) => {
      const rows = await createUser.run(
        { email: body.email, passwordHash },
        client,
      );

      if (rows.length === 0) {
        throw new DatabaseError();
      }

      const user = rows[0];
      const userId = Number(user.user_id);

      // Persist the refresh token in the same transaction as the user insert.
      const tokens = await this.tokenService.issueTokenPair(
        userId,
        { subject: user.email, scope: AUTH_SCOPE.USER },
        client,
      );

      return {
        ...tokens,
        user: { user_id: userId, email: user.email },
      };
    });
  }

  async login(
    body: LoginBody,
  ): Promise<
    AuthTokensResponse & { user: { user_id: number; email: string } }
  > {
    const rows = await getUserByEmailWithPassword.run(
      { email: body.email },
      this.db,
    );

    const user = rows.length > 0 ? rows[0] : null;
    // Always run a verify, even when the user (or its password hash) is missing,
    // against a dummy hash — so both branches take comparable time and the
    // response timing cannot be used to tell whether an email is registered.
    const hash = user?.password_hash ?? DUMMY_PASSWORD_HASH;

    const isValid = await argon2.verify(hash, body.password);

    if (!isValid || !user?.password_hash) {
      throw new UnauthorizedError(ERROR_MESSAGES.INVALID_CREDENTIALS);
    }

    const userId = Number(user.user_id);
    const tokens = await this.tokenService.issueTokenPair(userId, {
      subject: user.email,
      scope: AUTH_SCOPE.USER,
    });

    return {
      ...tokens,
      user: { user_id: userId, email: user.email },
    };
  }

  async refresh(token: string): Promise<AuthTokensResponse> {
    return this.tokenService.rotateRefreshToken(token);
  }

  async logout(token: string): Promise<void> {
    await this.tokenService.revokeRefreshToken(token);
  }

  private passwordResetExpiresAt(): Date {
    const date = new Date();
    date.setHours(date.getHours() + PASSWORD_RESET_EXPIRES_IN_HOURS);
    return date;
  }

  private buildPasswordResetLink(token: string): string {
    const baseUrl = config.app.baseUrl.replace(/\/$/, "");

    return `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  }

  /**
   * Issues a single-use password reset token and emails the reset link.
   *
   * Returns silently when no account matches, so the *response* is identical
   * whether or not the email exists (no enumeration via status/body). A residual
   * timing oracle remains (the matched path does token + DB + mail work); it is
   * intentionally bounded by the per-account and per-IP auth rate limiters
   * (see middleware/security/rateLimit) rather than by fully equalising timing,
   * which would require deferring the work off the request and is documented as
   * the chosen posture (AUTH-002).
   */
  async forgotPassword(body: ForgotPasswordBody): Promise<void> {
    const rows = await getUserByEmailWithPassword.run(
      { email: body.email },
      this.db,
    );

    if (rows.length === 0) {
      return;
    }

    const user = rows[0];
    const token = crypto.randomBytes(32).toString("hex");

    await createPasswordResetToken.run(
      {
        userId: user.user_id,
        token: hashToken(token),
        expiresAt: this.passwordResetExpiresAt(),
      },
      this.db,
    );

    const resetLink = this.buildPasswordResetLink(token);

    await getMailerService().send({
      to: user.email,
      subject: "Password reset request",
      text: `A password reset was requested for your account. Use the link below within ${PASSWORD_RESET_EXPIRES_IN_HOURS} hour to choose a new password:\n\n${resetLink}\n\nIf you did not request this, you can safely ignore this email.`,
    });
  }

  /**
   * Consumes a password reset token: updates the password, marks the token
   * used, and revokes every refresh token so other sessions are logged out.
   */
  async resetPassword(body: ResetPasswordBody): Promise<void> {
    const tokenHash = hashToken(body.token);
    const rows = await getPasswordResetToken.run({ token: tokenHash }, this.db);

    if (rows.length === 0) {
      throw new UnauthorizedError(ERROR_MESSAGES.INVALID_RESET_TOKEN);
    }

    const passwordHash = await argon2.hash(body.newPassword);
    const userId = Number(rows[0].user_id);

    await withTransaction(this.db, async (client) => {
      await updateUserPassword.run({ passwordHash, userId }, client);
      await markPasswordResetTokenUsed.run({ token: tokenHash }, client);
      await this.tokenService.revokeAllForSubject(userId, client);
    });
  }
}

export default AuthService;
