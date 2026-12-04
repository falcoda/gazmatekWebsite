import type { Pool, PoolClient, QueryResultRow } from "pg";

/**
 * Executes a callback inside a PostgreSQL transaction.
 * Automatically commits on success and rolls back on error.
 *
 * This is the ONLY sanctioned way to run multi-statement transactions: never
 * issue `BEGIN`/`COMMIT`/`ROLLBACK` by hand in services or controllers (an
 * ESLint rule enforces this outside `src/db/`). pgtyped queries accept the
 * `client` as their second argument, so compose them inside the callback.
 *
 * @example
 * const result = await withTransaction(pool, async (client) => {
 *   const user = await createUser.run({ email, passwordHash }, client);
 *   await createRefreshToken.run({ userId: user[0].user_id, token }, client);
 *   return user[0];
 * });
 */
export async function withTransaction<T>(
  pool: Pool,
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * One column of a {@link bulkInsert}: its name, the Postgres element type used
 * to cast the `UNNEST` array, and the per-row values (every column must provide
 * the same number of values, in matching row order).
 */
export interface BulkInsertColumn {
  /** Column name. A trusted identifier from application code, never user input. */
  column: string;
  /** Postgres element type for the UNNEST cast, e.g. `text`, `int4`, `timestamptz`. */
  type: string;
  /** One value per row, in row order. */
  values: ReadonlyArray<unknown>;
}

// Identifiers and type names below come from application code (never request
// input), but are still validated so a typo can't become an injection.
const IDENT = /^[A-Za-z_]\w*$/;
const assertIdent = (ident: string): string => {
  if (!IDENT.test(ident)) {
    throw new Error(`Unsafe SQL identifier: ${ident}`);
  }
  return ident;
};
// Table/column names are double-quoted (so reserved words work); type names are
// validated but emitted raw, since a cast target like `$1::text[]` is not quoted.
const quoteIdent = (ident: string): string => `"${assertIdent(ident)}"`;

/**
 * Inserts many rows in a single statement using `UNNEST` — the scalable batch
 * pattern: one round-trip, every value bound as a parameter, and immune to the
 * 65535-parameter ceiling of multi-row `VALUES`. Run it inside
 * {@link withTransaction} when the batch is part of a larger atomic unit.
 *
 * Identifiers (`table`, column names, column types) come from application code
 * and are validated + quoted; row values are always bound parameters. For a
 * fully pgtyped-typed alternative, write the `UNNEST` query in
 * `db/query/<entity>/` and call its generated `.run(params, client)`.
 *
 * @example
 * await withTransaction(pool, (client) =>
 *   bulkInsert(
 *     client,
 *     "examples",
 *     [
 *       { column: "name", type: "text", values: names },
 *       { column: "description", type: "text", values: descriptions },
 *     ],
 *     ["example_id"],
 *   ),
 * );
 */
export async function bulkInsert<Row extends QueryResultRow = QueryResultRow>(
  client: PoolClient,
  table: string,
  columns: ReadonlyArray<BulkInsertColumn>,
  returning: ReadonlyArray<string> = [],
): Promise<Row[]> {
  if (columns.length === 0) {
    throw new Error("bulkInsert requires at least one column");
  }

  const rowCount = columns[0].values.length;
  if (columns.some((c) => c.values.length !== rowCount)) {
    throw new Error(
      "bulkInsert requires every column to provide the same number of values",
    );
  }

  if (rowCount === 0) {
    return [];
  }

  const columnList = columns.map((c) => quoteIdent(c.column)).join(", ");
  const unnestArgs = columns
    .map((c, index) => `$${index + 1}::${assertIdent(c.type)}[]`)
    .join(", ");
  const values = columns.map((c) => c.values);
  const returningClause =
    returning.length > 0
      ? ` RETURNING ${returning.map((column) => quoteIdent(column)).join(", ")}`
      : "";

  const text =
    `INSERT INTO ${quoteIdent(table)} (${columnList}) ` +
    `SELECT * FROM UNNEST(${unnestArgs})${returningClause}`;

  const result = await client.query<Row>(text, values);
  return result.rows;
}
