// Side-effect import, never elided by TypeScript: evaluates config (and its
// initSharedLib call) before getLogger() runs, whatever the import order.
import "./config";

import { getLogger } from "@lib/modules/logger";

export const logger = getLogger();
