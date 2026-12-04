import HealthController from "@src/controllers/health/healthController";
import pool from "@src/db/dbConnect";
import { authenticate } from "@src/middleware/auth/authenticate";
import { Router } from "express";

const healthRouter = Router();
const healthController = new HealthController(pool);

// OpenAPI for these routes is declared schema-first in `src/openapi/health.ts`.
// `live`/`ready` stay public for orchestrator probes; `details` discloses
// enabled features/strategies, so it is restricted to authenticated operators.
healthRouter.get("/live", healthController.live.bind(healthController));
healthRouter.get("/ready", healthController.ready.bind(healthController));
healthRouter.get(
  "/details",
  authenticate(pool),
  healthController.details.bind(healthController),
);

export default healthRouter;
