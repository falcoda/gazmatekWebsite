import { logger } from "@src/helpers/logger";

import { closeDB, connectDB, pool } from "./dbConnect";
import { runSqlFiles } from "./runSqlFiles";

const SEED_ADVISORY_LOCK_KEY = 4_247_002;

const run = async () => {
  await connectDB();
  const applied = await runSqlFiles(pool, {
    directoryName: "seeds",
    historyTable: "schema_seeds",
    advisoryLockKey: SEED_ADVISORY_LOCK_KEY,
    lockTimeoutMs: 5000,
  });

  logger.info(
    applied.length > 0
      ? `Applied seeds: ${applied.join(", ")}`
      : "No pending seeds",
  );
};

void run()
  .catch((error: unknown) => {
    logger.error("Seed failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  })
  .finally(() => closeDB());
