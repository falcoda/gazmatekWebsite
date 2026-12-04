import "./Shop.scss";

import type { HttpTypes } from "@medusajs/types";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import Container from "@/components/Container/Container";
import ProductCard from "@/components/ProductCard/ProductCard";
import SeoHead from "@/components/SeoHead/SeoHead";
import ShopHeader from "@/components/ShopHeader/ShopHeader";
import Spinner from "@/components/Spinner/Spinner";
import type { AppLanguage } from "@/i18n/config";
import ComingSoon from "@/pages/Shop/ComingSoon/ComingSoon";
import { useCartStore } from "@/stores/CartStore";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import {
  isSoldOut,
  PRODUCT_FIELDS,
  SHOP_ENABLED,
  shopClient,
} from "@/Utils/Services/Shop/shopClient";

type LoadState = "loading" | "ready" | "error";

const Shop = () => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const loadRegion = useCartStore((state) => state.loadRegion);
  const [products, setProducts] = useState<HttpTypes.StoreProduct[]>([]);
  const [state, setState] = useState<LoadState>("loading");

  useEffect(() => {
    if (!SHOP_ENABLED) {
      setState("error");
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const region = await loadRegion();
        const { products: list } = await shopClient.store.product.list({
          region_id: region?.id,
          fields: PRODUCT_FIELDS,
          limit: 100,
        });

        if (!cancelled) {
          // Sold-out products go last; the rest keep the store's order.
          setProducts([
            ...list.filter((product) => !isSoldOut(product)),
            ...list.filter(isSoldOut),
          ]);
          setState("ready");
        }
      } catch (error) {
        loggerService.error(LogTag.API, "Shop: products failed", error);

        if (!cancelled) {
          setState("error");
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [loadRegion]);

  return (
    <Container className="shopPage">
      <SeoHead
        title={t("seo.shopTitle")}
        description={t("seo.shopDescription")}
        language={language}
      />
      <ShopHeader title={t("shop.title")} intro={t("shop.intro")} />

      <section className="shopContent">
        {state === "loading" && <Spinner />}
        {state === "error" && SHOP_ENABLED && (
          <p className="shopMessage">{t("shop.loadError")}</p>
        )}
        {/* Nothing for sale yet, or no shop configured in this build. */}
        {((state === "ready" && products.length === 0) || !SHOP_ENABLED) && (
          <ComingSoon />
        )}
        {state === "ready" && products.length > 0 && (
          <ul className="productGrid">
            {products.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Container>
  );
};

export default Shop;
