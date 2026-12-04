/** Types generated for queries found in "src/db/query/auth/createRefreshToken.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type DateOrString = Date | string;

export type NumberOrString = number | string;

/** 'CreateRefreshToken' parameters type */
export interface ICreateRefreshTokenParams {
  expiresAt: DateOrString;
  familyId?: string | null | void;
  token: string;
  userId: NumberOrString;
}

/** 'CreateRefreshToken' return type */
export interface ICreateRefreshTokenResult {
  expires_at: Date;
  family_id: string;
  token: string;
  token_id: string;
}

/** 'CreateRefreshToken' query type */
export interface ICreateRefreshTokenQuery {
  params: ICreateRefreshTokenParams;
  result: ICreateRefreshTokenResult;
}

const createRefreshTokenIR: any = {"usedParamSet":{"userId":true,"token":true,"expiresAt":true,"familyId":true},"params":[{"name":"userId","required":true,"transform":{"type":"scalar"},"locs":[{"a":287,"b":294}]},{"name":"token","required":true,"transform":{"type":"scalar"},"locs":[{"a":297,"b":303}]},{"name":"expiresAt","required":true,"transform":{"type":"scalar"},"locs":[{"a":306,"b":316}]},{"name":"familyId","required":false,"transform":{"type":"scalar"},"locs":[{"a":328,"b":336}]}],"statement":"-- Store a new refresh token for a user. A NULL :familyId starts a fresh family\n-- (login / register); rotation passes the rotated token's family so the whole\n-- chain can be revoked together on reuse detection.\nINSERT INTO refresh_tokens (user_id, token, expires_at, family_id)\nVALUES (:userId!, :token!, :expiresAt!, COALESCE(:familyId, gen_random_uuid()))\nRETURNING token_id, token, expires_at, family_id"};

/**
 * Query generated from SQL:
 * ```
 * -- Store a new refresh token for a user. A NULL :familyId starts a fresh family
 * -- (login / register); rotation passes the rotated token's family so the whole
 * -- chain can be revoked together on reuse detection.
 * INSERT INTO refresh_tokens (user_id, token, expires_at, family_id)
 * VALUES (:userId!, :token!, :expiresAt!, COALESCE(:familyId, gen_random_uuid()))
 * RETURNING token_id, token, expires_at, family_id
 * ```
 */
export const createRefreshToken = new PreparedQuery<ICreateRefreshTokenParams,ICreateRefreshTokenResult>(createRefreshTokenIR);


