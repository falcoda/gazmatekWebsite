import "./OrderTotals.scss";

import { useTranslation } from "react-i18next";

import type { AppLanguage } from "@/i18n/config";
import { formatPrice } from "@/Utils/Services/Shop/shopClient";

interface OrderTotalsProps {
  currencyCode: string;
  subtotal: number;
  /** null while the delivery method is still to be chosen. */
  shipping: number | null;
  total: number;
}

/** Subtotal, shipping and total rows of a cart or an order. */
const OrderTotals = ({
  currencyCode,
  subtotal,
  shipping,
  total,
}: OrderTotalsProps) => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const money = (amount: number) => formatPrice(amount, currencyCode, language);

  return (
    <dl className="orderTotals">
      <div>
        <dt>{t("shop.subtotal")}</dt>
        <dd>{money(subtotal)}</dd>
      </div>
      <div>
        <dt>{t("shop.shipping")}</dt>
        <dd>
          {shipping === null ? t("shop.shippingAtCheckout") : money(shipping)}
        </dd>
      </div>
      <div className="grandTotal">
        <dt>{t("shop.total")}</dt>
        <dd>{money(total)}</dd>
      </div>
    </dl>
  );
};

export default OrderTotals;
