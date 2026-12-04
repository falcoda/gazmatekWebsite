import type { TFunction } from "i18next";

/**
 * An array of the translation files (`returnObjects`) as a typed list, empty
 * when the key is missing or is not an array.
 */
export const translateList = <T>(
  t: TFunction,
  key: string,
  options: Record<string, unknown> = {},
): T[] => {
  const value: unknown = t(key, { ...options, returnObjects: true });
  return Array.isArray(value) ? (value as T[]) : [];
};
