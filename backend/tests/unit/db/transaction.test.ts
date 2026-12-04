import { bulkInsert, withTransaction } from "@src/db/transaction";
import type { Pool, PoolClient } from "pg";

const makeClient = () =>
  ({
    query: jest.fn(),
    release: jest.fn(),
  }) as unknown as jest.Mocked<PoolClient>;

const makePool = (client: PoolClient) =>
  ({
    connect: jest.fn().mockResolvedValue(client),
  }) as unknown as Pool;

describe("withTransaction()", () => {
  afterEach(() => jest.clearAllMocks());

  it("commits when the callback resolves", async () => {
    const client = makeClient();
    const pool = makePool(client);

    const result = await withTransaction(pool, async () => "ok");

    expect(client.query).toHaveBeenCalledWith("BEGIN");
    expect(client.query).toHaveBeenCalledWith("COMMIT");
    expect(client.query).not.toHaveBeenCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(result).toBe("ok");
  });

  it("rolls back when the callback throws", async () => {
    const client = makeClient();
    const pool = makePool(client);

    await expect(
      withTransaction(pool, async () => {
        throw new Error("fail");
      }),
    ).rejects.toThrow("fail");

    expect(client.query).toHaveBeenCalledWith("BEGIN");
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.query).not.toHaveBeenCalledWith("COMMIT");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("passes the client to the callback", async () => {
    const client = makeClient();
    const pool = makePool(client);
    const callback = jest.fn().mockResolvedValue("done");

    await withTransaction(pool, callback);

    expect(callback).toHaveBeenCalledWith(client);
  });

  it("releases the client even when COMMIT throws", async () => {
    const client = makeClient();
    (client.query as jest.Mock)
      .mockResolvedValueOnce(undefined) // BEGIN
      .mockRejectedValueOnce(new Error("commit failed")); // COMMIT

    const pool = makePool(client);

    await expect(withTransaction(pool, async () => "ok")).rejects.toThrow(
      "commit failed",
    );

    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("returns the value from the callback", async () => {
    const client = makeClient();
    const pool = makePool(client);

    const result = await withTransaction(pool, async () => ({ id: 42 }));

    expect(result).toEqual({ id: 42 });
  });
});

describe("bulkInsert()", () => {
  afterEach(() => jest.clearAllMocks());

  it("builds an UNNEST insert with quoted identifiers and bound value arrays", async () => {
    const client = makeClient();
    (client.query as jest.Mock).mockResolvedValue({
      rows: [{ example_id: 1 }],
    });

    const rows = await bulkInsert(
      client,
      "examples",
      [
        { column: "name", type: "text", values: ["a", "b"] },
        { column: "description", type: "text", values: [null, "d"] },
      ],
      ["example_id"],
    );

    expect(client.query).toHaveBeenCalledWith(
      'INSERT INTO "examples" ("name", "description") ' +
        'SELECT * FROM UNNEST($1::text[], $2::text[]) RETURNING "example_id"',
      [
        ["a", "b"],
        [null, "d"],
      ],
    );
    expect(rows).toEqual([{ example_id: 1 }]);
  });

  it("omits the RETURNING clause when none is requested", async () => {
    const client = makeClient();
    (client.query as jest.Mock).mockResolvedValue({ rows: [] });

    await bulkInsert(client, "examples", [
      { column: "name", type: "text", values: ["a"] },
    ]);

    expect(client.query).toHaveBeenCalledWith(
      'INSERT INTO "examples" ("name") SELECT * FROM UNNEST($1::text[])',
      [["a"]],
    );
  });

  it("short-circuits to [] without querying when there are no rows", async () => {
    const client = makeClient();

    const rows = await bulkInsert(client, "examples", [
      { column: "name", type: "text", values: [] },
    ]);

    expect(rows).toEqual([]);
    expect(client.query).not.toHaveBeenCalled();
  });

  it("throws when no columns are provided", async () => {
    const client = makeClient();
    await expect(bulkInsert(client, "examples", [])).rejects.toThrow(
      "at least one column",
    );
  });

  it("throws when columns have mismatched value counts", async () => {
    const client = makeClient();
    await expect(
      bulkInsert(client, "examples", [
        { column: "name", type: "text", values: ["a", "b"] },
        { column: "description", type: "text", values: ["only-one"] },
      ]),
    ).rejects.toThrow("same number of values");
  });

  it("rejects an unsafe identifier instead of interpolating it", async () => {
    const client = makeClient();
    await expect(
      bulkInsert(client, "examples", [
        {
          column: "name); DROP TABLE examples; --",
          type: "text",
          values: ["x"],
        },
      ]),
    ).rejects.toThrow("Unsafe SQL identifier");
    expect(client.query).not.toHaveBeenCalled();
  });
});
