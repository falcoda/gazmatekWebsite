import { createRefreshToken } from "@src/db/query/auth/createRefreshToken.types";
import { deleteRefreshToken } from "@src/db/query/auth/deleteRefreshToken.types";
import { deleteRefreshTokenFamily } from "@src/db/query/auth/deleteRefreshTokenFamily.types";
import { deleteRefreshTokensByUser } from "@src/db/query/auth/deleteRefreshTokensByUser.types";
import { getRefreshToken } from "@src/db/query/auth/getRefreshToken.types";
import { markRefreshTokenUsed } from "@src/db/query/auth/markRefreshTokenUsed.types";
import { AUTH_SCOPE } from "@src/helpers/constants";
import type {
  Queryable,
  RefreshTokenStore,
  StoredRefreshToken,
} from "@src/services/auth/tokenService";
import type { Pool } from "pg";

/**
 * {@link RefreshTokenStore} backed by the template's `refresh_tokens` table —
 * the `user` actor. To add another actor (volunteer, admin, …), copy this file,
 * point it at that actor's table and queries, and stamp its own scope; then
 * construct a `TokenService` with it. The TokenService itself never changes.
 */
export class UserRefreshTokenStore implements RefreshTokenStore {
  constructor(private db: Pool) {}

  async persist(
    input: {
      subjectId: number | string;
      tokenHash: string;
      expiresAt: Date;
      familyId?: string;
    },
    executor: Queryable = this.db,
  ): Promise<void> {
    await createRefreshToken.run(
      {
        userId: input.subjectId,
        token: input.tokenHash,
        expiresAt: input.expiresAt,
        // NULL starts a fresh family; a provided id continues a rotation chain.
        familyId: input.familyId ?? null,
      },
      executor,
    );
  }

  async find(
    tokenHash: string,
    executor: Queryable = this.db,
  ): Promise<StoredRefreshToken | null> {
    const rows = await getRefreshToken.run({ token: tokenHash }, executor);

    if (rows.length === 0) {
      return null;
    }

    return {
      subjectId: rows[0].user_id,
      claims: { subject: rows[0].email, scope: AUTH_SCOPE.USER },
      familyId: rows[0].family_id,
      usedAt: rows[0].used_at,
    };
  }

  async markUsed(
    tokenHash: string,
    executor: Queryable = this.db,
  ): Promise<{ familyId: string } | null> {
    const rows = await markRefreshTokenUsed.run({ token: tokenHash }, executor);
    return rows.length > 0 ? { familyId: rows[0].family_id } : null;
  }

  async revokeFamily(
    familyId: string,
    executor: Queryable = this.db,
  ): Promise<void> {
    await deleteRefreshTokenFamily.run({ familyId }, executor);
  }

  async delete(
    tokenHash: string,
    executor: Queryable = this.db,
  ): Promise<boolean> {
    const rows = await deleteRefreshToken.run({ token: tokenHash }, executor);
    return rows.length > 0;
  }

  async deleteAllForSubject(
    subjectId: number | string,
    executor: Queryable = this.db,
  ): Promise<void> {
    await deleteRefreshTokensByUser.run({ userId: subjectId }, executor);
  }
}

export default UserRefreshTokenStore;
