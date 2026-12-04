import "./CheckoutReturn.scss";

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

import Container from "@/components/Container/Container";
import SeoHead from "@/components/SeoHead/SeoHead";
import ShopHeader from "@/components/ShopHeader/ShopHeader";
import Spinner from "@/components/Spinner/Spinner";
import { buildPagePath, PAGES } from "@/config/pages";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";
import { useCartStore } from "@/stores/CartStore";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import { shopClient } from "@/Utils/Services/Shop/shopClient";

/**
 * Mollie can send the buyer back a moment before it settles the payment, and
 * the webhook may complete the order in parallel: retry a few times before
 * calling it a failure.
 */
const ATTEMPTS = 4;
const RETRY_DELAY_MS = 2500;

const wait = (ms: number) =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

type ReturnState = "processing" | "failed";

/** Page Mollie redirects to: turns the paid cart into an order. */
const CheckoutReturn = () => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const navigate = useNavigate();
  const cartId = useCartStore((state) => state.cartId);
  const clear = useCartStore((state) => state.clear);
  const [state, setState] = useState<ReturnState>("processing");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;

    if (!cartId) {
      navigate(buildLocalizedPath(language, PAGES.shop), { replace: true });
      return;
    }

    const complete = async () => {
      for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
        try {
          const result = await shopClient.store.cart.complete(cartId);

          if (result.type === "order") {
            clear();
            navigate(
              buildLocalizedPath(
                language,
                buildPagePath("shopOrder", { id: result.order.id }),
              ),
              { replace: true },
            );
            return;
          }
        } catch (error) {
          loggerService.warn(
            LogTag.API,
            `CheckoutReturn: attempt ${attempt} failed`,
            error,
          );
        }

        if (attempt < ATTEMPTS) {
          await wait(RETRY_DELAY_MS);
        }
      }

      setState("failed");
    };

    void complete();
  }, [cartId, clear, language, navigate]);

  return (
    <Container className="checkoutReturnPage">
      <SeoHead
        title={`${t("shop.checkoutTitle")} | Gazmatek Shop`}
        description={t("seo.shopDescription")}
        language={language}
        noindex
      />
      <ShopHeader
        title={
          state === "processing"
            ? t("shop.returnProcessing")
            : t("shop.paymentFailed")
        }
        showCartLink={false}
      />
      <section className="checkoutReturnContent">
        {state === "processing" ? (
          <Spinner />
        ) : (
          <>
            <p>{t("shop.paymentFailedInfo")}</p>
            <p>{t("shop.paymentPendingInfo")}</p>
            <Link
              className="primaryLink"
              to={buildLocalizedPath(language, PAGES.shopCart)}
            >
              {t("shop.backToCart")}
            </Link>
          </>
        )}
      </section>
    </Container>
  );
};

export default CheckoutReturn;
