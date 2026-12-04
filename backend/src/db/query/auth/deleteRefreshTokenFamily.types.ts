/** Types generated for queries found in "src/db/query/auth/deleteRefreshTokenFamily.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'DeleteRefreshTokenFamily' parameters type */
export interface IDeleteRefreshTokenFamilyParams {
  familyId: string;
}

/** 'DeleteRefreshTokenFamily' return type */
export interface IDeleteRefreshTokenFamilyResult {
  token_id: string;
}

/** 'DeleteRefreshTokenFamily' query type */
export interface IDeleteRefreshTokenFamilyQuery {
  params: IDeleteRefreshTokenFamilyParams;
  result: IDeleteRefreshTokenFamilyResult;
}

const deleteRefreshTokenFamilyIR: any = {"usedParamSet":{"familyId":true},"params":[{"name":"familyId","required":true,"transform":{"type":"scalar"},"locs":[{"a":203,"b":212}]}],"statement":"-- Revoke an entire refresh-token family (every rotation descended from one\n-- login). Used on reuse detection to force re-authentication of the whole chain.\nDELETE FROM refresh_tokens\nWHERE family_id = :familyId!\nRETURNING token_id"};

/**
 * Query generated from SQL:
 * ```
 * -- Revoke an entire refresh-token family (every rotation descended from one
 * -- login). Used on reuse detection to force re-authentication of the whole chain.
 * DELETE FROM refresh_tokens
 * WHERE family_id = :familyId!
 * RETURNING token_id
 * ```
 */
export const deleteRefreshTokenFamily = new PreparedQuery<IDeleteRefreshTokenFamilyParams,IDeleteRefreshTokenFamilyResult>(deleteRefreshTokenFamilyIR);


