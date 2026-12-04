/**
 * Removes every trailing `/` (`https://site.test//` -> `https://site.test`).
 * A loop instead of `/\/+$/`: that regex backtracks quadratically on a long
 * run of slashes followed by another character.
 */
export const trimTrailingSlashes = (value: string): string => {
  let end = value.length;
  while (end > 0 && value.endsWith("/", end)) {
    end -= 1;
  }
  return value.slice(0, end);
};
