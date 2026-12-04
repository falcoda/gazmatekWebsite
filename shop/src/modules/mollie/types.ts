export type MollieOptions = {
  /** Mollie API key: `test_…` in development, `live_…` in production. */
  apiKey: string;
  /**
   * Storefront page Mollie sends the customer back to. `{lang}` is replaced
   * by the shop language, e.g. https://gazmatek.com/{lang}/shop/checkout/return
   */
  returnUrl: string;
  /**
   * Public URL of Medusa's webhook route for this provider:
   * https://shop-api.gazmatek.com/hooks/payment/mollie_mollie
   * Leave it unset locally: Mollie rejects webhook URLs it cannot reach.
   */
  webhookUrl?: string;
  /** Text shown on the Mollie checkout and the bank statement. */
  description?: string;
};

export const SHOP_LANGUAGES = ["fr", "en"] as const;
export type ShopLanguage = (typeof SHOP_LANGUAGES)[number];

export const MOLLIE_LOCALE: Record<ShopLanguage, "fr_BE" | "en_US"> = {
  fr: "fr_BE",
  en: "en_US",
};

export const MOLLIE_STATUS = {
  OPEN: "open",
  PENDING: "pending",
  AUTHORIZED: "authorized",
  PAID: "paid",
  CANCELED: "canceled",
  EXPIRED: "expired",
  FAILED: "failed",
} as const;

/** What the payment session stores (and the storefront reads). */
export type MolliePaymentData = {
  id: string;
  status: string;
  /** Hosted checkout the storefront redirects the customer to. */
  checkout_url: string | null;
  amount: { currency: string; value: string };
};
