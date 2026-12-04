import fs from "node:fs";

import { logger } from "@src/helpers/logger";
import type { z } from "zod";

/**
 * Returns a loader for a JSON file validated by `schema`. It re-reads the file
 * only when its mtime changes, so a frontend-only deploy (which rewrites
 * build/ in place) is picked up without restarting the API. Resolves to `null`
 * when the file is absent (local dev, where Vite serves the SPA) or invalid:
 * callers then degrade gracefully instead of failing the request.
 */
export const createJsonFileLoader = <T>(
  filePath: string,
  schema: z.ZodType<T>,
): (() => T | null) => {
  let cached: { mtimeMs: number; value: T | null } | null = null;

  return (): T | null => {
    let mtimeMs: number;
    try {
      mtimeMs = fs.statSync(filePath).mtimeMs;
    } catch {
      return null;
    }

    if (cached?.mtimeMs === mtimeMs) {
      return cached.value;
    }

    let value: T | null = null;
    try {
      const raw: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
      value = schema.parse(raw);
    } catch (error) {
      logger.warn("Ignoring invalid JSON file", { filePath, error });
    }
    cached = { mtimeMs, value };
    return value;
  };
};
