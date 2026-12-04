import fs from "node:fs";
import path from "node:path";

/** Absolute path of the backend package (tests/unit/structure -> backend). */
export const BACKEND_ROOT = path.resolve(__dirname, "..", "..", "..");

/** Absolute path of the repository root (docker/, frontend/, …). */
export const REPO_ROOT = path.resolve(BACKEND_ROOT, "..");

/** Backend-relative POSIX path, stable across platforms in failure messages. */
export const toBackendPath = (absolutePath: string): string =>
  path.relative(BACKEND_ROOT, absolutePath).split(path.sep).join("/");

/** Every file under `directory` (recursive) whose name passes `accept`. */
export const listFiles = (
  directory: string,
  accept: (fileName: string) => boolean,
): string[] =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return listFiles(entryPath, accept);
    }
    return accept(entry.name) ? [entryPath] : [];
  });

/**
 * Fails with one remediation line per problem. Structural tests guard
 * conventions an agent can break without noticing, so each message says what
 * is wrong AND how to fix it, instead of a bare array diff.
 */
export const expectNoProblems = (title: string, problems: string[]): void => {
  if (problems.length === 0) {
    return;
  }

  const list = problems.map((problem) => `- ${problem}`).join("\n");
  throw new Error(`${title}\n\n${list}`);
};
