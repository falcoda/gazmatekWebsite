import { closeDB, connectDB, pool } from "@src/db/dbConnect";
import { getUserByEmail } from "@src/db/query/auth/getUserByEmail.types";
import { getOrganizationMembership } from "@src/db/query/authorization/getOrganizationMembership.types";
import { runSqlFiles } from "@src/db/runSqlFiles";
import { bulkInsert, withTransaction } from "@src/db/transaction";
import { AuthService } from "@src/services/auth/authService";
import { TokenService } from "@src/services/auth/tokenService";
import { UserRefreshTokenStore } from "@src/services/auth/userRefreshTokenStore";
import ExampleService from "@src/services/example/exampleService";
import { OrganizationService } from "@src/services/organization/organizationService";

const MIGRATIONS = {
  directoryName: "migrations",
  historyTable: "schema_migrations",
  advisoryLockKey: 4_247_001,
  lockTimeoutMs: 5000,
} as const;

const SEEDS = {
  directoryName: "seeds",
  historyTable: "schema_seeds",
  advisoryLockKey: 4_247_002,
  lockTimeoutMs: 5000,
} as const;

/**
 * Opt-in integration suite exercising REAL SQL against a live Postgres
 * (`npm run test:db`). It is the only place where pgtyped queries, the schema,
 * the migrations and the advisory-locked runner are validated at runtime.
 */
describe("DB integration (real SQL)", () => {
  beforeAll(async () => {
    await connectDB();
    await runSqlFiles(pool, { ...MIGRATIONS });
    await runSqlFiles(pool, { ...SEEDS });
  }, 30_000);

  afterAll(async () => {
    await closeDB();
  });

  it("applies migrations idempotently (a second run is a no-op)", async () => {
    const applied = await runSqlFiles(pool, { ...MIGRATIONS });
    expect(applied).toEqual([]);
  });

  it("runs the full auth flow against real tables", async () => {
    const auth = new AuthService(
      pool,
      new TokenService(new UserRefreshTokenStore(pool)),
    );
    const email = `it-${Date.now()}@example.com`;

    const registered = await auth.register({ email, password: "password123" });
    expect(registered.user.email).toBe(email);
    expect(registered.accessToken).toBeTruthy();

    const loggedIn = await auth.login({ email, password: "password123" });
    expect(loggedIn.accessToken).toBeTruthy();

    const refreshed = await auth.refresh(loggedIn.refreshToken);
    expect(refreshed.refreshToken).not.toBe(loggedIn.refreshToken);

    // Rotation: the consumed refresh token is no longer valid.
    await expect(auth.refresh(loggedIn.refreshToken)).rejects.toThrow();

    await auth.logout(refreshed.refreshToken);
    await expect(auth.refresh(refreshed.refreshToken)).rejects.toThrow();
  });

  it("revokes the whole token family when a rotated refresh token is replayed", async () => {
    const auth = new AuthService(
      pool,
      new TokenService(new UserRefreshTokenStore(pool)),
    );
    const email = `reuse-${Date.now()}@example.com`;

    const { refreshToken: t1 } = await auth.register({
      email,
      password: "password123",
    });

    // Rotate once: t1 is consumed, t2 becomes the active token of the family.
    const { refreshToken: t2 } = await auth.refresh(t1);
    expect(t2).not.toBe(t1);

    // Replaying the already-rotated t1 is detected as reuse → the family is
    // revoked, so even the legitimate current token t2 is invalidated.
    await expect(auth.refresh(t1)).rejects.toThrow();
    await expect(auth.refresh(t2)).rejects.toThrow();
  });

  it("runs example CRUD against the real examples table", async () => {
    const examples = new ExampleService(pool);

    const created = await examples.createExample({
      name: "IT example",
      description: "x",
    });
    expect(created.example_id).toBeGreaterThan(0);

    const fetched = await examples.getById(created.example_id);
    expect(fetched.name).toBe("IT example");

    const updated = await examples.updateExample({
      example_id: created.example_id,
      name: "IT example v2",
    });
    expect(updated.name).toBe("IT example v2");
    // An omitted description keeps its value…
    expect(updated.description).toBe("x");

    // …an omitted name keeps its value, and an explicit null clears.
    const cleared = await examples.updateExample({
      example_id: created.example_id,
      description: null,
    });
    expect(cleared).toEqual({
      example_id: created.example_id,
      name: "IT example v2",
      description: null,
    });

    const list = await examples.list(1, 20);
    expect(list.data.some((e) => e.example_id === created.example_id)).toBe(
      true,
    );

    const deleted = await examples.deleteExample({
      example_id: created.example_id,
    });
    expect(deleted.example_id).toBe(created.example_id);

    // A soft-deleted example can no longer be updated.
    await expect(
      examples.updateExample({ example_id: created.example_id, name: "ghost" }),
    ).rejects.toThrow("Example not found");
  });

  it("inserts an org + membership via bulkInsert and reads them back", async () => {
    const [user] = await getUserByEmail.run(
      { email: "template@example.com" },
      pool,
    );
    const userId = user.user_id;

    const [org] = await withTransaction(pool, (client) =>
      bulkInsert<{ organization_id: string }>(
        client,
        "organizations",
        [{ column: "name", type: "text", values: [`IT Org ${Date.now()}`] }],
        ["organization_id"],
      ),
    );
    const organizationId = org.organization_id;

    await withTransaction(pool, (client) =>
      bulkInsert(client, "organization_members", [
        { column: "organization_id", type: "int8", values: [organizationId] },
        { column: "user_id", type: "int8", values: [userId] },
        { column: "role", type: "text", values: ["admin"] },
      ]),
    );

    const fetched = await new OrganizationService(pool).getById(organizationId);
    expect(fetched.organization_id).toBe(Number(organizationId));

    const [membership] = await getOrganizationMembership.run(
      { organizationId, userId },
      pool,
    );
    expect(membership.role).toBe("admin");
  });
});
