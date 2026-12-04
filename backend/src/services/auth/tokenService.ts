import crypto from "node:crypto";

import { config } from "@src/helpers/config";
import {
  DEFAULT_AUTH_SCOPE,
  JWT_ALGORITHM,
  JWT_ALGORITHMS,
  JWT_EXPIRES,
} from "@src/helpers/constants";
import { hashToken } from "@src/helpers/crypto";
import { ERROR_MESSAGES } from "@src/helpers/error/constants";
import { UnauthorizedError } from "@src/helpers/error/errors";
import { logger } from "@src/helpers/logger";
import type { AuthTokenPayload } from "@src/types/requestTypes";
import jwt from "jsonwebtoken";
import type { Pool, PoolClient } from "pg";

/** Anything pgtyped's `.run()` accepts: the pool, or a client inside a transaction. */
export type Queryable = Pool | PoolClient;

/** Claims carried by an access token, independent of any specific actor. */
export interface AccessTokenClaims {
  /** Stable identity placed in the token's `data` field (e.g. a user's email). */
  subject: string;
  /** Actor type the token belongs to (e.g. "user"); used to dispatch auth. */
  scope: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** A persisted refresh token resolved back to what is needed to re-mint a pair. */
export interface StoredRefreshToken {
  /** Database id of the actor that owns the token. */
  subjectId: number | string;
  /** Claims to sign into the next access token. */
  claims: AccessTokenClaims;
  /** Family the token belongs to; every rotation from one login shares it. */
  familyId: string;
  /** When the token was rotated, or null while it is still the active token. */
  usedAt: Date | null;
}

/**
 * Persistence boundary for refresh tokens. Provide one implementation per actor
 * type (see `userRefreshTokenStore.ts`); the {@link TokenService} stays
 * actor-agnostic. Each method accepts an optional executor so the operation can
 * run inside a `withTransaction` callback.
 */
export interface RefreshTokenStore {
  persist(
    input: {
      subjectId: number | string;
      tokenHash: string;
      expiresAt: Date;
      /** Continue an existing family (rotation); omit to start a new one. */
      familyId?: string;
    },
    executor?: Queryable,
  ): Promise<void>;
  find(
    tokenHash: string,
    executor?: Queryable,
  ): Promise<StoredRefreshToken | null>;
  /**
   * Atomically mark a token as rotated. Returns its family on success, or null
   * when the token was already used (reuse) or no longer exists — letting the
   * caller distinguish a legitimate rotation from a replay.
   */
  markUsed(
    tokenHash: string,
    executor?: Queryable,
  ): Promise<{ familyId: string } | null>;
  /** Revoke every token in a family (used on reuse detection). */
  revokeFamily(familyId: string, executor?: Queryable): Promise<void>;
  /** Deletes the token, returning whether a row was actually removed. */
  delete(tokenHash: string, executor?: Queryable): Promise<boolean>;
  deleteAllForSubject(
    subjectId: number | string,
    executor?: Queryable,
  ): Promise<void>;
}

/** Signs a short-lived access token from generic claims. */
export function signAccessToken(claims: AccessTokenClaims): string {
  return jwt.sign(
    { data: claims.subject, scope: claims.scope },
    config.jwt.key,
    { algorithm: JWT_ALGORITHM, expiresIn: JWT_EXPIRES.ACCESS_MINUTES * 60 },
  );
}

/**
 * Verifies an access token and returns its claims. Stateless — it needs no
 * store, so auth middleware can call it directly. Tokens issued before scopes
 * existed (no `scope` claim) default to the user scope.
 */
export function verifyAccessToken(token: string): AccessTokenClaims {
  const payload = jwt.verify(token, config.jwt.key, {
    algorithms: [...JWT_ALGORITHMS],
  });

  if (typeof payload === "string" || !("data" in payload)) {
    throw new UnauthorizedError(ERROR_MESSAGES.UNAUTHORIZED);
  }

  const { data, scope } = payload as AuthTokenPayload;

  return {
    subject: data,
    scope: typeof scope === "string" ? scope : DEFAULT_AUTH_SCOPE,
  };
}

/**
 * Actor-agnostic refresh-token lifecycle: issue, rotate and revoke pairs on top
 * of an injected {@link RefreshTokenStore}. To support a new actor (volunteer,
 * admin, …), implement a store for its table and construct a TokenService with
 * it — no copy of this logic is needed.
 */
export class TokenService {
  constructor(private store: RefreshTokenStore) {}

  private generateRefreshToken(): string {
    return crypto.randomBytes(48).toString("hex");
  }

  private refreshTokenExpiresAt(): Date {
    const date = new Date();
    date.setDate(date.getDate() + JWT_EXPIRES.REFRESH_DAYS);
    return date;
  }

  /**
   * Signs an access token and persists a fresh (hashed) refresh token. Pass
   * `familyId` to continue an existing family (rotation); omit it to start a new
   * family (login / register).
   */
  async issueTokenPair(
    subjectId: number | string,
    claims: AccessTokenClaims,
    executor?: Queryable,
    familyId?: string,
  ): Promise<TokenPair> {
    const accessToken = signAccessToken(claims);
    const refreshToken = this.generateRefreshToken();

    await this.store.persist(
      {
        subjectId,
        tokenHash: hashToken(refreshToken),
        expiresAt: this.refreshTokenExpiresAt(),
        familyId,
      },
      executor,
    );

    return { accessToken, refreshToken };
  }

  /**
   * Rotates a refresh token with reuse detection (RTR). A valid, unused token is
   * marked rotated and a fresh pair is issued in the same family. Replaying an
   * already-rotated token — or losing the atomic race for it — is treated as
   * theft: the entire family is revoked so attacker and victim must re-login.
   */
  async rotateRefreshToken(token: string): Promise<TokenPair> {
    const tokenHash = hashToken(token);
    const stored = await this.store.find(tokenHash);

    if (!stored) {
      throw new UnauthorizedError(ERROR_MESSAGES.INVALID_REFRESH_TOKEN);
    }

    // Already rotated → this is a replay of a consumed token. Burn the family.
    if (stored.usedAt) {
      await this.revokeFamilyOnReuse(stored.familyId, stored.subjectId);
      throw new UnauthorizedError(ERROR_MESSAGES.INVALID_REFRESH_TOKEN);
    }

    // Atomic point of authority: only the first caller to mark this still-unused
    // token wins. A loser (concurrent replay) gets null and is treated as reuse,
    // preventing refresh-token double-spend without a transaction.
    const marked = await this.store.markUsed(tokenHash);

    if (!marked) {
      await this.revokeFamilyOnReuse(stored.familyId, stored.subjectId);
      throw new UnauthorizedError(ERROR_MESSAGES.INVALID_REFRESH_TOKEN);
    }

    // The replacement token continues the same family.
    return this.issueTokenPair(
      stored.subjectId,
      stored.claims,
      undefined,
      stored.familyId,
    );
  }

  /** Revoke a token family and emit a security event on suspected theft. */
  private async revokeFamilyOnReuse(
    familyId: string,
    subjectId: number | string,
  ): Promise<void> {
    await this.store.revokeFamily(familyId);
    logger.warn("Refresh-token reuse detected; revoked the token family", {
      event: "refresh_token_reuse",
      familyId,
      subjectId,
    });
  }

  /** Revokes a single refresh token (logout). */
  async revokeRefreshToken(token: string): Promise<void> {
    await this.store.delete(hashToken(token));
  }

  /** Revokes every refresh token for a subject (e.g. after a password reset). */
  async revokeAllForSubject(
    subjectId: number | string,
    executor?: Queryable,
  ): Promise<void> {
    await this.store.deleteAllForSubject(subjectId, executor);
  }
}

export default TokenService;
