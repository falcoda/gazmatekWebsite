import "./OrderSummary.scss";

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import OrderTotals from "@/components/OrderTotals/OrderTotals";
import type { AppLanguage } from "@/i18n/config";
import {
  formatPrice,
  type SummaryLine,
} from "@/Utils/Services/Shop/shopClient";

interface OrderSummaryProps {
  lines: SummaryLine[];
  currencyCode: string;
  subtotal?: number;
  shipping?: number | null;
  total?: number;
  /** Totals rows under the items; the cart page renders them in its aside. */
  showTotals?: boolean;
  /** Per-line controls (quantity, remove) rendered by the cart page. */
  renderLineActions?: (line: SummaryLine) => ReactNode;
}

/** Items (and totals) block shared by the cart, checkout and order pages. */
const OrderSummary = ({
  lines,
  currencyCode,
  subtotal = 0,
  shipping = null,
  total = 0,
  showTotals = true,
  renderLineActions,
}: OrderSummaryProps) => {
  const { i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const money = (amount: number) => formatPrice(amount, currencyCode, language);

  return (
    <div className="orderSummary">
      <ul className="summaryLines">
        {lines.map((line) => (
          <li key={line.id} className="summaryLine">
            <div className="lineThumb">
              {line.thumbnail ? (
                <img src={line.thumbnail} alt="" loading="lazy" />
              ) : (
                <span>GZK</span>
              )}
            </div>
            <div className="lineText">
              <p className="lineTitle">{line.title}</p>
              {line.subtitle && line.subtitle !== line.title && (
                <p className="lineSubtitle">{line.subtitle}</p>
              )}
              {renderLineActions ? (
                renderLineActions(line)
              ) : (
                <p className="lineSubtitle">× {line.quantity}</p>
              )}
            </div>
            <div className="linePrice">
              <p className="lineTotal">{money(line.total)}</p>
              {line.quantity > 1 && (
                <p className="lineUnit">
                  {line.quantity} × {money(line.unitPrice)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>

      {showTotals && (
        <OrderTotals
          currencyCode={currencyCode}
          subtotal={subtotal}
          shipping={shipping}
          total={total}
        />
      )}
    </div>
  );
};

export default OrderSummary;
