import "./ProductCard.scss";

import type { HttpTypes } from "@medusajs/types";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { buildPagePath } from "@/config/pages";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";
import {
  formatPrice,
  isSoldOut,
  localizedProductText,
  LOW_STOCK,
} from "@/Utils/Services/Shop/shopClient";

interface ProductCardProps {
  product: HttpTypes.StoreProduct;
  /** Heading level of the title: h2 in the shop grid, h3 under a section. */
  headingLevel?: "h2" | "h3";
}

/** Cheapest variant price, shown as "From x" when variant prices differ. */
const priceRange = (product: HttpTypes.StoreProduct) => {
  const amounts = (product.variants ?? [])
    .map((variant) => variant.calculated_price?.calculated_amount)
    .filter((amount): amount is number => typeof amount === "number");

  return {
    lowest: amounts.length > 0 ? Math.min(...amounts) : null,
    varies: new Set(amounts).size > 1,
  };
};

/** Units left across the stock-limited variants, null when none is. */
const stockLeft = (product: HttpTypes.StoreProduct): number | null => {
  const limited = (product.variants ?? []).filter(
    (variant) => variant.manage_inventory && !variant.allow_backorder,
  );

  return limited.length === (product.variants ?? []).length &&
    limited.length > 0
    ? limited.reduce(
        (sum, variant) => sum + Math.max(0, variant.inventory_quantity ?? 0),
        0,
      )
    : null;
};

/** Photo, title and price of a product, linking to its page. */
const ProductCard = ({ product, headingLevel = "h2" }: ProductCardProps) => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const text = localizedProductText(product, language);
  const { lowest, varies } = priceRange(product);
  const stock = stockLeft(product);
  const Heading = headingLevel;

  return (
    <Link
      className="productCard"
      to={buildLocalizedPath(
        language,
        buildPagePath("shopProduct", { handle: product.handle }),
      )}
    >
      <div className="productImage">
        {product.thumbnail ? (
          <img src={product.thumbnail} alt={text.title} loading="lazy" />
        ) : (
          <span className="productPlaceholder" aria-hidden>
            GZK
          </span>
        )}
        {isSoldOut(product) && (
          <span className="productBadge">{t("shop.soldOut")}</span>
        )}
        {stock !== null && stock > 0 && stock <= LOW_STOCK && (
          <span className="productBadge low">{t("shop.lastItems")}</span>
        )}
      </div>
      <Heading className="productTitle">{text.title}</Heading>
      <dl className="productSpecs">
        <div>
          <dt>{t("shop.priceLabel")}</dt>
          <dd className="productPrice">
            {lowest === null
              ? "-"
              : `${varies ? `${t("shop.from")} ` : ""}${formatPrice(lowest, "eur", language)}`}
          </dd>
        </div>
        <div>
          <dt>{t("shop.stockLabel")}</dt>
          <dd>
            {isSoldOut(product)
              ? t("shop.soldOut")
              : stock !== null && stock <= LOW_STOCK
                ? t("shop.lastItems")
                : t("shop.inStock")}
          </dd>
        </div>
      </dl>
    </Link>
  );
};

export default ProductCard;
