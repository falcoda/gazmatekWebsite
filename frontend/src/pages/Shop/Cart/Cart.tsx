import "./Cart.scss";

import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { FiArrowRight, FiX } from "react-icons/fi";
import { Link } from "react-router-dom";

import Container from "@/components/Container/Container";
import OrderSummary from "@/components/OrderSummary/OrderSummary";
import OrderTotals from "@/components/OrderTotals/OrderTotals";
import QuantityStepper from "@/components/QuantityStepper/QuantityStepper";
import SeoHead from "@/components/SeoHead/SeoHead";
import ShopHeader from "@/components/ShopHeader/ShopHeader";
import { PAGES } from "@/config/pages";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";
import { useCartStore } from "@/stores/CartStore";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import { isStockError, toSummaryLines } from "@/Utils/Services/Shop/shopClient";

const Cart = () => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const cart = useCartStore((state) => state.cart);
  const isLoading = useCartStore((state) => state.isLoading);
  const updateItem = useCartStore((state) => state.updateItem);
  const removeItem = useCartStore((state) => state.removeItem);

  const lines = toSummaryLines(cart?.items);
  const shopPath = buildLocalizedPath(language, PAGES.shop);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (error) {
      loggerService.error(LogTag.API, "Cart: update failed", error);
      toast.error(
        isStockError(error)
          ? t("shop.notEnoughStock")
          : t("shop.checkoutError"),
      );
    }
  };

  return (
    <Container className="cartPage">
      <SeoHead
        title={`${t("shop.cartTitle")} | Gazmatek Shop`}
        description={t("seo.shopDescription")}
        language={language}
        noindex
      />
      <ShopHeader
        title={t("shop.cartTitle")}
        crumbs={[{ label: t("shop.cart") }]}
        showCartLink={false}
      />

      <section className="cartContent">
        {lines.length === 0 || !cart ? (
          <div className="cartEmpty">
            <p>{t("shop.cartEmpty")}</p>
            <Link className="primaryCta" to={shopPath}>
              {t("shop.browseShop")}
            </Link>
          </div>
        ) : (
          <>
            <OrderSummary
              lines={lines}
              currencyCode={cart.currency_code}
              showTotals={false}
              renderLineActions={(line) => (
                <div className="lineActions">
                  <QuantityStepper
                    value={line.quantity}
                    disabled={isLoading}
                    onChange={(quantity) =>
                      void run(() => updateItem(line.id, quantity))
                    }
                  />
                  <button
                    type="button"
                    className="removeButton"
                    disabled={isLoading}
                    onClick={() => void run(() => removeItem(line.id))}
                  >
                    <FiX aria-hidden />
                    {t("shop.remove")}
                  </button>
                </div>
              )}
            />

            <aside className="cartAside">
              <OrderTotals
                currencyCode={cart.currency_code}
                subtotal={cart.item_total ?? 0}
                shipping={null}
                total={cart.item_total ?? 0}
              />
              <Link
                className="primaryCta"
                to={buildLocalizedPath(language, PAGES.shopCheckout)}
              >
                {t("shop.checkout")}
                <FiArrowRight aria-hidden />
              </Link>
              <Link className="textLink" to={shopPath}>
                {t("shop.continueShopping")}
              </Link>
            </aside>
          </>
        )}
      </section>
    </Container>
  );
};

export default Cart;
