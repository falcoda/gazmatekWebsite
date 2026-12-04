/** Types generated for queries found in "src/db/query/auth/markRefreshTokenUsed.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'MarkRefreshTokenUsed' parameters type */
export interface IMarkRefreshTokenUsedParams {
  token: string;
}

/** 'MarkRefreshTokenUsed' return type */
export interface IMarkRefreshTokenUsedResult {
  family_id: string;
  token_id: string;
  user_id: string;
}

/** 'MarkRefreshTokenUsed' query type */
export interface IMarkRefreshTokenUsedQuery {
  params: IMarkRefreshTokenUsedParams;
  result: IMarkRefreshTokenUsedResult;
}

const markRefreshTokenUsedIR: any = {"usedParamSet":{"token":true},"params":[{"name":"token","required":true,"transform":{"type":"scalar"},"locs":[{"a":280,"b":286}]}],"statement":"-- Atomically mark a refresh token as rotated. Only the first caller to present a\n-- still-unused token gets a row back; a later presentation matches no row, which\n-- the service treats as reuse of an already-rotated token.\nUPDATE refresh_tokens\nSET used_at = NOW()\nWHERE token = :token!\nAND used_at IS NULL\nRETURNING token_id, user_id, family_id"};

/**
 * Query generated from SQL:
 * ```
 * -- Atomically mark a refresh token as rotated. Only the first caller to present a
 * -- still-unused token gets a row back; a later presentation matches no row, which
 * -- the service treats as reuse of an already-rotated token.
 * UPDATE refresh_tokens
 * SET used_at = NOW()
 * WHERE token = :token!
 * AND used_at IS NULL
 * RETURNING token_id, user_id, family_id
 * ```
 */
export const markRefreshTokenUsed = new PreparedQuery<IMarkRefreshTokenUsedParams,IMarkRefreshTokenUsedResult>(markRefreshTokenUsedIR);


