/** Types generated for queries found in "src/db/query/authorization/getUserGlobalRole.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type NumberOrString = number | string;

/** 'GetUserGlobalRole' parameters type */
export interface IGetUserGlobalRoleParams {
  userId: NumberOrString;
}

/** 'GetUserGlobalRole' return type */
export interface IGetUserGlobalRoleResult {
  role: string;
}

/** 'GetUserGlobalRole' query type */
export interface IGetUserGlobalRoleQuery {
  params: IGetUserGlobalRoleParams;
  result: IGetUserGlobalRoleResult;
}

const getUserGlobalRoleIR: any = {"usedParamSet":{"userId":true},"params":[{"name":"userId","required":true,"transform":{"type":"scalar"},"locs":[{"a":97,"b":104}]}],"statement":"-- Global platform role of a user, used by requireRole().\nSELECT role\nFROM users\nWHERE user_id = :userId!"};

/**
 * Query generated from SQL:
 * ```
 * -- Global platform role of a user, used by requireRole().
 * SELECT role
 * FROM users
 * WHERE user_id = :userId!
 * ```
 */
export const getUserGlobalRole = new PreparedQuery<IGetUserGlobalRoleParams,IGetUserGlobalRoleResult>(getUserGlobalRoleIR);


