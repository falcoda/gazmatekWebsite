import { startApi } from "@src/apps/api";
import { config } from "@src/helpers/config";
import { NODE_ENV } from "@src/helpers/constants";
import { logger } from "@src/helpers/logger";

if (config.nodeEnv !== NODE_ENV.TEST) {
  void startApi().catch((error: unknown) => {
    logger.error("Failed to start API", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exit(1);
  });
}

export { createApp } from "@src/apps/createApp";
