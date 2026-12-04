import "./OrderConfirmation.scss";

import type { HttpTypes } from "@medusajs/types";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiDownload } from "react-icons/fi";
import { Link, useParams } from "react-router-dom";

import Container from "@/components/Container/Container";
import OrderSummary from "@/components/OrderSummary/OrderSummary";
import SeoHead from "@/components/SeoHead/SeoHead";
import ShopHeader from "@/components/ShopHeader/ShopHeader";
import Spinner from "@/components/Spinner/Spinner";
import { PAGES } from "@/config/pages";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import { shopClient, toSummaryLines } from "@/Utils/Services/Shop/shopClient";

interface DigitalDownload {
  id: string;
  title: string;
  file_name: string;
  url: string;
  remaining: number;
}

type LoadState = "loading" | "ready" | "notFound";

const OrderConfirmation = () => {
  const { id = "" } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const [order, setOrder] = useState<HttpTypes.StoreOrder | null>(null);
  const [downloads, setDownloads] = useState<DigitalDownload[]>([]);
  const [state, setState] = useState<LoadState>("loading");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [{ order: found }, files] = await Promise.all([
          shopClient.store.order.retrieve(id, {
            fields: "*items,*shipping_methods,+email,+display_id",
          }),
          shopClient.client.fetch<{ digital_downloads: DigitalDownload[] }>(
            `/store/orders/${encodeURIComponent(id)}/digital-downloads`,
          ),
        ]);

        if (!cancelled) {
          setOrder(found);
          setDownloads(files.digital_downloads);
          setState("ready");
        }
      } catch (error) {
        loggerService.error(
          LogTag.API,
          "OrderConfirmation: load failed",
          error,
        );

        if (!cancelled) {
          setState("notFound");
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <Container className="orderConfirmationPage">
      <SeoHead
        title={`${t("shop.orderTitle")} | Gazmatek Shop`}
        description={t("seo.shopDescription")}
        language={language}
        noindex
      />
      <ShopHeader
        title={
          state === "notFound" ? t("shop.orderNotFound") : t("shop.orderTitle")
        }
        intro={
          order
            ? t("shop.orderIntro", {
                id: order.display_id,
                email: order.email ?? "",
              })
            : undefined
        }
      />

      <section className="orderConfirmationContent">
        {state === "loading" && <Spinner />}

        {state === "ready" && order && (
          <>
            {downloads.length > 0 && (
              <div className="downloads">
                <h2>{t("shop.downloads")}</h2>
                <ul>
                  {downloads.map((file) => (
                    <li key={file.id}>
                      <span>{file.title}</span>
                      {file.remaining === 0 ? (
                        <span className="downloadLink disabled">
                          <FiDownload aria-hidden /> {t("shop.download")}
                        </span>
                      ) : (
                        <a href={file.url} className="downloadLink">
                          <FiDownload aria-hidden /> {t("shop.download")}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="hint">
                  {t("shop.downloadsInfo", {
                    count: Math.min(...downloads.map((file) => file.remaining)),
                  })}
                </p>
              </div>
            )}

            <h2>{t("shop.orderItems")}</h2>
            <OrderSummary
              lines={toSummaryLines(order.items)}
              currencyCode={order.currency_code}
              subtotal={order.item_total ?? 0}
              shipping={order.shipping_total ?? 0}
              total={order.total ?? 0}
            />
          </>
        )}

        <Link
          className="backLink"
          to={buildLocalizedPath(language, PAGES.shop)}
        >
          {t("shop.back")}
        </Link>
      </section>
    </Container>
  );
};

export default OrderConfirmation;
