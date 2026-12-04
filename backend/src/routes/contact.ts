import { ContactController } from "@src/controllers/contact/contactController";
import { validateRequest } from "@src/helpers/validation";
import { contactRateLimiter } from "@src/middleware/security/rateLimit";
import { contactBodySchema } from "@src/schemas/contact";
import { Router } from "express";

const contactRouter = Router();
const contactController = new ContactController();

/** Public website contact form. OpenAPI: `src/openapi/contact.ts`. */
contactRouter.post(
  "/",
  contactRateLimiter,
  validateRequest({ body: contactBodySchema }),
  contactController.submit,
);

export default contactRouter;
