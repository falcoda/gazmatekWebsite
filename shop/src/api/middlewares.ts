import { defineMiddlewares } from "@medusajs/framework/http";
import multer from "multer";

/** Largest downloadable file accepted by the admin upload (in bytes). */
const MAX_DIGITAL_FILE_BYTES = 300 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DIGITAL_FILE_BYTES, files: 1 },
});

export default defineMiddlewares({
  routes: [
    {
      matcher: "/admin/digital-assets",
      method: ["POST"],
      bodyParser: false,
      middlewares: [upload.single("file")],
    },
  ],
});
