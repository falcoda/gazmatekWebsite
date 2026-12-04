import "./Recommendations.scss";

import type { HttpTypes } from "@medusajs/types";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import ProductCard from "@/components/ProductCard/ProductCard";
import { useCartStore } from "@/stores/CartStore";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import {
  isSoldOut,
  PRODUCT_FIELDS,
  shopClient,
} from "@/Utils/Services/Shop/shopClient";

const COUNT = 4;

/** Stable pseudo-random rank, so each product page shows its own picks. */
const rank = (seed: string, id: string): number => {
  let hash = 0;
  for (const char of seed + id) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return hash;
};

interface RecommendationsProps {
  /** The product on display, left out of the picks. */
  productId: string;
}

/** "We also recommend": a few other products under a product page. */
const Recommendations = ({ productId }: RecommendationsProps) => {
  const { t } = useTranslation();
  const loadRegion = useCartStore((state) => state.loadRegion);
  const [picks, setPicks] = useState<HttpTypes.StoreProduct[]>([]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const region = await loadRegion();
        const { products } = await shopClient.store.product.list({
          region_id: region?.id,
          fields: PRODUCT_FIELDS,
          limit: 50,
        });

        if (!cancelled) {
          setPicks(
            products
              .filter(
                (product) => product.id !== productId && !isSoldOut(product),
              )
              .sort((a, b) => rank(productId, a.id) - rank(productId, b.id))
              .slice(0, COUNT),
          );
        }
      } catch (error) {
        // Recommendations are a bonus: the product page stays usable.
        loggerService.error(LogTag.API, "Recommendations: load failed", error);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [productId, loadRegion]);

  if (picks.length === 0) {
    return null;
  }

  return (
    <section className="recommendations" aria-labelledby="recommendations">
      <h2 id="recommendations">{t("shop.recommendations")}</h2>
      <ul className="productGrid">
        {picks.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} headingLevel="h3" />
          </li>
        ))}
      </ul>
    </section>
  );
};

export default Recommendations;
