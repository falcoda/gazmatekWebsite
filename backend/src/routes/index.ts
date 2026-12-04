import { apiRateLimiter } from "@src/middleware/security/rateLimit";
import authRouter from "@src/routes/auth";
import contactRouter from "@src/routes/contact";
import exampleRouter from "@src/routes/example";
import healthRouter from "@src/routes/health";
import organizationRouter from "@src/routes/organization";
import { Router } from "express";

const router = Router();

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/contact", contactRouter);
router.use(apiRateLimiter);
router.use("/example", exampleRouter);
router.use("/organizations", organizationRouter);

export default router;
