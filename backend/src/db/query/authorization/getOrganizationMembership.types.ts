/** Types generated for queries found in "src/db/query/authorization/getOrganizationMembership.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type NumberOrString = number | string;

/** 'GetOrganizationMembership' parameters type */
export interface IGetOrganizationMembershipParams {
  organizationId: NumberOrString;
  userId: NumberOrString;
}

/** 'GetOrganizationMembership' return type */
export interface IGetOrganizationMembershipResult {
  role: string;
}

/** 'GetOrganizationMembership' query type */
export interface IGetOrganizationMembershipQuery {
  params: IGetOrganizationMembershipParams;
  result: IGetOrganizationMembershipResult;
}

const getOrganizationMembershipIR: any = {"usedParamSet":{"organizationId":true,"userId":true},"params":[{"name":"organizationId","required":true,"transform":{"type":"scalar"},"locs":[{"a":202,"b":217}]},{"name":"userId","required":true,"transform":{"type":"scalar"},"locs":[{"a":235,"b":242}]}],"statement":"-- A user's role within an organization, used by requireMembership().\n-- Returns no row when the user is not a member of that organization.\nSELECT role\nFROM organization_members\nWHERE organization_id = :organizationId!\n  AND user_id = :userId!"};

/**
 * Query generated from SQL:
 * ```
 * -- A user's role within an organization, used by requireMembership().
 * -- Returns no row when the user is not a member of that organization.
 * SELECT role
 * FROM organization_members
 * WHERE organization_id = :organizationId!
 *   AND user_id = :userId!
 * ```
 */
export const getOrganizationMembership = new PreparedQuery<IGetOrganizationMembershipParams,IGetOrganizationMembershipResult>(getOrganizationMembershipIR);


