/** Types generated for queries found in "src/db/query/organization/getOrganizationById.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type NumberOrString = number | string;

/** 'GetOrganizationById' parameters type */
export interface IGetOrganizationByIdParams {
  organizationId: NumberOrString;
}

/** 'GetOrganizationById' return type */
export interface IGetOrganizationByIdResult {
  created_at: Date;
  name: string;
  organization_id: string;
}

/** 'GetOrganizationById' query type */
export interface IGetOrganizationByIdQuery {
  params: IGetOrganizationByIdParams;
  result: IGetOrganizationByIdResult;
}

const getOrganizationByIdIR: any = {"usedParamSet":{"organizationId":true},"params":[{"name":"organizationId","required":true,"transform":{"type":"scalar"},"locs":[{"a":233,"b":248}]}],"statement":"-- Fetch an organization by id. Callers reach this only after requireMembership\n-- has verified the authenticated user belongs to that organization.\nSELECT organization_id, name, created_at\nFROM organizations\nWHERE organization_id = :organizationId!"};

/**
 * Query generated from SQL:
 * ```
 * -- Fetch an organization by id. Callers reach this only after requireMembership
 * -- has verified the authenticated user belongs to that organization.
 * SELECT organization_id, name, created_at
 * FROM organizations
 * WHERE organization_id = :organizationId!
 * ```
 */
export const getOrganizationById = new PreparedQuery<IGetOrganizationByIdParams,IGetOrganizationByIdResult>(getOrganizationByIdIR);


