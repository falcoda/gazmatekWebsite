import path from "node:path";

import { ERROR_MESSAGES } from "@src/helpers/error/constants";
import { ValidationError } from "@src/helpers/error/errors";

/**
 * Rejects relative storage paths that are empty, absolute, or contain a `..`
 * segment — the building blocks of a path-traversal escape. Use it on every
 * driver whose key/path comes (directly or not) from request input.
 */
export function assertSafeRelativePath(relativePath: string): void {
  const segments = relativePath.split(/[/\\]/);

  if (
    !relativePath ||
    path.isAbsolute(relativePath) ||
    segments.includes("..")
  ) {
    throw new ValidationError(ERROR_MESSAGES.INVALID_STORAGE_PATH);
  }
}

/**
 * Resolves `relativePath` under `root` and refuses anything that escapes it
 * (defence in depth for filesystem-backed storage). Returns the confined
 * absolute path; throws {@link ValidationError} otherwise.
 */
export function resolveWithinRoot(root: string, relativePath: string): string {
  assertSafeRelativePath(relativePath);

  const resolved = path.resolve(root, relativePath);

  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new ValidationError(ERROR_MESSAGES.INVALID_STORAGE_PATH);
  }

  return resolved;
}
