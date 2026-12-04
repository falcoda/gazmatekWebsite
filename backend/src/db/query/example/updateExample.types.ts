/** Types generated for queries found in "src/db/query/example/updateExample.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type NumberOrString = number | string;

/** 'UpdateExample' parameters type */
export interface IUpdateExampleParams {
  description?: string | null | void;
  descriptionProvided: boolean;
  exampleId: NumberOrString;
  name?: string | null | void;
}

/** 'UpdateExample' return type */
export interface IUpdateExampleResult {
  created_at: Date;
  description: string | null;
  example_id: string;
  name: string;
}

/** 'UpdateExample' query type */
export interface IUpdateExampleQuery {
  params: IUpdateExampleParams;
  result: IUpdateExampleResult;
}

const updateExampleIR: any = {"usedParamSet":{"name":true,"descriptionProvided":true,"description":true,"exampleId":true},"params":[{"name":"name","required":false,"transform":{"type":"scalar"},"locs":[{"a":256,"b":260}]},{"name":"descriptionProvided","required":true,"transform":{"type":"scalar"},"locs":[{"a":298,"b":318}]},{"name":"description","required":false,"transform":{"type":"scalar"},"locs":[{"a":325,"b":336}]},{"name":"exampleId","required":true,"transform":{"type":"scalar"},"locs":[{"a":402,"b":412}]}],"statement":"-- Partially update a non-deleted example. An omitted field keeps its current\n-- value: `name` is replaced only when provided, and `description` only when\n-- :descriptionProvided is true (so an explicit null clears it).\nUPDATE examples\nSET name = COALESCE(:name, name),\n    description = CASE WHEN :descriptionProvided! THEN :description ELSE description END,\n    updated_at = NOW()\nWHERE example_id = :exampleId!\nAND deleted_at IS NULL\nRETURNING example_id, name, description, created_at"};

/**
 * Query generated from SQL:
 * ```
 * -- Partially update a non-deleted example. An omitted field keeps its current
 * -- value: `name` is replaced only when provided, and `description` only when
 * -- :descriptionProvided is true (so an explicit null clears it).
 * UPDATE examples
 * SET name = COALESCE(:name, name),
 *     description = CASE WHEN :descriptionProvided! THEN :description ELSE description END,
 *     updated_at = NOW()
 * WHERE example_id = :exampleId!
 * AND deleted_at IS NULL
 * RETURNING example_id, name, description, created_at
 * ```
 */
export const updateExample = new PreparedQuery<IUpdateExampleParams,IUpdateExampleResult>(updateExampleIR);


