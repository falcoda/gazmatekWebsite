import Medusa from "@medusajs/js-sdk";
import type { HttpTypes } from "@medusajs/types";

import type { AppLanguage } from "@/i18n/config";

const backendUrl = import.meta.env.VITE_MEDUSA_BACKEND_URL ?? "";
const publishableKey = import.meta.env.VITE_MEDUSA_PUBLISHABLE_KEY ?? "";

/** The shop pages render only when the build knows where Medusa is. */
export const SHOP_ENABLED = Boolean(backendUrl && publishableKey);

/** Medusa store API client (shop/), shared by the cart store and the pages. */
export const shopClient = new Medusa({
  baseUrl: backendUrl,
  publishableKey,
  debug: import.meta.env.DEV,
});

/** Mollie payment provider id, as registered in shop/medusa-config.ts. */
export const MOLLIE_PROVIDER_ID = "pp_mollie_mollie";

/** Price fields the product pages need (region price + stock). */
export const PRODUCT_FIELDS =
  "*variants.calculated_price,+variants.inventory_quantity,+metadata";

interface ShopLineItem {
  id: string;
  title: string;
  product_title?: string | null;
  variant_title?: string | null;
  thumbnail?: string | null;
  total?: number | null;
  unit_price?: number | null;
  quantity: number;
}

/** One item row of the cart, checkout and order summaries. */
export interface SummaryLine {
  id: string;
  title: string;
  subtitle?: string | null;
  thumbnail?: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
}

/**
 * Cart or order items as summary rows. The store API leaves the line `total`
 * out of the default cart fields, so it falls back on unit price x quantity.
 */
export const toSummaryLines = (items: ShopLineItem[] | null | undefined) =>
  (items ?? []).map(
    (item): SummaryLine => ({
      id: item.id,
      title: item.product_title ?? item.title,
      subtitle: item.variant_title,
      thumbnail: item.thumbnail,
      quantity: item.quantity,
      unitPrice: item.unit_price ?? 0,
      total: item.total ?? (item.unit_price ?? 0) * item.quantity,
    }),
  );

/** At or below this many units left, the shop says the stock runs low. */
export const LOW_STOCK = 5;

/** No variant can be bought any more: every one is out of stock. */
export const isSoldOut = (product: HttpTypes.StoreProduct): boolean => {
  const variants = product.variants ?? [];

  return (
    variants.length > 0 &&
    variants.every(
      (variant) =>
        variant.manage_inventory &&
        !variant.allow_backorder &&
        (variant.inventory_quantity ?? 0) <= 0,
    )
  );
};

/** Medusa refused an item because the stock left is too low. */
export const isStockError = (error: unknown): boolean =>
  error instanceof Error && /inventory/i.test(error.message);

export function formatPrice(
  amount: number | null | undefined,
  currencyCode: string,
  language: AppLanguage,
): string {
  if (amount === null || amount === undefined) {
    return "";
  }

  return new Intl.NumberFormat(language === "en" ? "en-IE" : "fr-BE", {
    style: "currency",
    currency: currencyCode.toUpperCase(),
  }).format(amount);
}

interface LocalizedProductText {
  title: string;
  description: string;
}

/**
 * Products are written in French in the admin. English copy is optional and
 * lives in the product metadata (`title_en`, `description_en`).
 */
export function localizedProductText(
  product: {
    title: string;
    description?: string | null;
    metadata?: Record<string, unknown> | null;
  },
  language: AppLanguage,
): LocalizedProductText {
  const metadata = product.metadata ?? {};
  const pick = (key: string, fallback: string): string => {
    const value = metadata[key];

    return language === "en" && typeof value === "string" && value
      ? value
      : fallback;
  };

  return {
    title: pick("title_en", product.title),
    description: pick("description_en", product.description ?? ""),
  };
}
