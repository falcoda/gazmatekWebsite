import "./ProductDetail.scss";

import type { HttpTypes } from "@medusajs/types";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { FiArrowRight, FiCheck } from "react-icons/fi";
import { Link, useParams } from "react-router-dom";

import Container from "@/components/Container/Container";
import QuantityStepper from "@/components/QuantityStepper/QuantityStepper";
import SeoHead from "@/components/SeoHead/SeoHead";
import ShopHeader from "@/components/ShopHeader/ShopHeader";
import Spinner from "@/components/Spinner/Spinner";
import { PAGES } from "@/config/pages";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";
import Recommendations from "@/pages/Shop/ProductDetail/Recommendations/Recommendations";
import { useCartStore } from "@/stores/CartStore";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import {
  formatPrice,
  isStockError,
  localizedProductText,
  LOW_STOCK,
  PRODUCT_FIELDS,
  SHOP_ENABLED,
  shopClient,
} from "@/Utils/Services/Shop/shopClient";

type LoadState = "loading" | "ready" | "notFound";

/** Clothing sizes in wearing order; other option values keep their order. */
const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];

const sizeRank = (value: string): number => {
  const rank = SIZE_ORDER.indexOf(value.trim().toUpperCase());
  return rank === -1 ? SIZE_ORDER.length : rank;
};

const sortOptionValues = <T extends { value: string }>(values: T[]): T[] =>
  [...values].sort((a, b) => sizeRank(a.value) - sizeRank(b.value));

/** Variant matching every selected option value. */
const findVariant = (
  product: HttpTypes.StoreProduct,
  selection: Record<string, string>,
): HttpTypes.StoreProductVariant | undefined =>
  (product.variants ?? []).find((variant) =>
    (variant.options ?? []).every(
      (option) =>
        !option.option_id || selection[option.option_id] === option.value,
    ),
  );

const isInStock = (variant: HttpTypes.StoreProductVariant): boolean =>
  !variant.manage_inventory ||
  Boolean(variant.allow_backorder) ||
  (variant.inventory_quantity ?? 0) > 0;

const MAX_PER_ORDER = 10;

/** The size option is named in the admin's language: show ours instead. */
const SIZE_OPTION = /^(taille|size)$/i;

/** Units left for sale, or null when the variant is not stock-limited. */
const stockOf = (variant: HttpTypes.StoreProductVariant): number | null =>
  variant.manage_inventory && !variant.allow_backorder
    ? Math.max(0, variant.inventory_quantity ?? 0)
    : null;

const ProductDetail = () => {
  const { handle = "" } = useParams<{ handle: string }>();
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const loadRegion = useCartStore((state) => state.loadRegion);
  const addItem = useCartStore((state) => state.addItem);
  const isAdding = useCartStore((state) => state.isLoading);
  const cart = useCartStore((state) => state.cart);

  const [product, setProduct] = useState<HttpTypes.StoreProduct | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [selection, setSelection] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [imageIndex, setImageIndex] = useState(0);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    // Another product (e.g. a recommendation was clicked): start clean.
    setState("loading");
    setImageIndex(0);
    setQuantity(1);
    setJustAdded(false);

    if (!SHOP_ENABLED) {
      setState("notFound");
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const region = await loadRegion();
        const { products } = await shopClient.store.product.list({
          handle,
          region_id: region?.id,
          fields: PRODUCT_FIELDS,
          limit: 1,
        });
        const found = products[0];

        if (cancelled) {
          return;
        }

        if (!found) {
          setState("notFound");
          return;
        }

        // Preselect the first in-stock variant so the price shows at once.
        const first =
          (found.variants ?? []).find(isInStock) ?? found.variants?.[0];
        const initial: Record<string, string> = {};
        (first?.options ?? []).forEach((option) => {
          if (option.option_id && option.value) {
            initial[option.option_id] = option.value;
          }
        });

        setProduct(found);
        setSelection(initial);
        setState("ready");
      } catch (error) {
        loggerService.error(LogTag.API, "ProductDetail: load failed", error);

        if (!cancelled) {
          setState("notFound");
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [handle, loadRegion]);

  const variant = useMemo(
    () => (product ? findVariant(product, selection) : undefined),
    [product, selection],
  );

  if (state !== "ready" || !product) {
    return (
      <Container className="productDetailPage">
        <ShopHeader />
        <section className="productDetailContent">
          {state === "loading" ? (
            <Spinner />
          ) : (
            <p className="shopMessage">
              {t("shop.notFound")}{" "}
              <Link to={buildLocalizedPath(language, PAGES.shop)}>
                {t("shop.back")}
              </Link>
            </p>
          )}
        </section>
      </Container>
    );
  }

  const text = localizedProductText(product, language);
  const images = product.images?.length
    ? product.images.map((image) => image.url)
    : product.thumbnail
      ? [product.thumbnail]
      : [];
  const price = variant?.calculated_price?.calculated_amount;
  const inStock = variant ? isInStock(variant) : false;
  const isDigital = Boolean(product.metadata?.digital);
  const hasOptions = (product.variants ?? []).length > 1;

  // What is already in the cart counts against the stock left.
  const stock = variant ? stockOf(variant) : null;
  const inCart = (cart?.items ?? [])
    .filter((item) => variant && item.variant_id === variant.id)
    .reduce((sum, item) => sum + item.quantity, 0);
  const maxQuantity =
    stock === null
      ? MAX_PER_ORDER
      : Math.min(MAX_PER_ORDER, Math.max(0, stock - inCart));
  const allInCart = inStock && maxQuantity === 0;
  const orderQuantity = Math.min(quantity, Math.max(1, maxQuantity));
  const lowStock = stock !== null && stock > 0 && stock <= LOW_STOCK;

  const handleAdd = async () => {
    if (!variant) {
      toast.error(t("shop.chooseOption"));
      return;
    }

    setJustAdded(false);

    try {
      await addItem(variant.id, orderQuantity, language);
      setJustAdded(true);
      setQuantity(1);
    } catch (error) {
      loggerService.error(LogTag.API, "ProductDetail: add failed", error);
      toast.error(
        isStockError(error) ? t("shop.notEnoughStock") : t("shop.addError"),
      );
    }
  };

  const select = (optionId: string, value: string) => {
    setSelection((current) => ({ ...current, [optionId]: value }));
    setJustAdded(false);
  };

  return (
    <Container className="productDetailPage">
      <SeoHead
        title={`${text.title} | Gazmatek Shop`}
        description={text.description.slice(0, 160) || t("seo.shopDescription")}
        language={language}
        image={product.thumbnail ?? undefined}
      />
      <ShopHeader crumbs={[{ label: text.title }]} />

      <section className="productDetailContent">
        <div className="productGallery">
          <div className="productMainImage">
            {images[imageIndex] ? (
              <img src={images[imageIndex]} alt={text.title} />
            ) : (
              <span className="productPlaceholder" aria-hidden>
                GZK
              </span>
            )}
          </div>
          {images.length > 1 && (
            <div className="productThumbs">
              {images.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  className={index === imageIndex ? "active" : ""}
                  aria-pressed={index === imageIndex}
                  onClick={() => setImageIndex(index)}
                  aria-label={`${text.title} ${index + 1}`}
                >
                  <img src={url} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="productBuy">
          <div className="productHeading">
            <h1>{text.title}</h1>
            {price !== undefined && price !== null && (
              <p className="productPrice">
                {formatPrice(price, "eur", language)}
              </p>
            )}
          </div>

          {hasOptions &&
            (product.options ?? []).map((option) => (
              <fieldset key={option.id} className="productOption">
                <legend>
                  {SIZE_OPTION.test(option.title)
                    ? t("shop.size")
                    : option.title}
                </legend>
                <div className="optionValues">
                  {sortOptionValues(option.values ?? []).map((value) => {
                    const candidate = findVariant(product, {
                      ...selection,
                      [option.id]: value.value,
                    });
                    const available = candidate ? isInStock(candidate) : false;
                    const selected = selection[option.id] === value.value;

                    return (
                      <button
                        key={value.id}
                        type="button"
                        className={`optionValue ${selected ? "selected" : ""}`}
                        aria-pressed={selected}
                        disabled={!available}
                        onClick={() => select(option.id, value.value)}
                      >
                        {value.value}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}

          <div className="productActions">
            {!isDigital && (
              <QuantityStepper
                value={orderQuantity}
                max={Math.max(1, maxQuantity)}
                disabled={!inStock || allInCart}
                onChange={(value) => {
                  setQuantity(value);
                  setJustAdded(false);
                }}
              />
            )}
            <button
              type="button"
              className="addToCart"
              disabled={!inStock || allInCart || isAdding}
              onClick={() => void handleAdd()}
            >
              {!inStock
                ? t("shop.soldOut")
                : allInCart
                  ? t("shop.allInCart")
                  : t("shop.addToCart")}
            </button>
          </div>

          {lowStock && !allInCart && (
            <p className="stockNotice" role="status">
              <span className="stockDot" aria-hidden />
              {t("shop.lowStock", { count: stock })}
            </p>
          )}

          {justAdded && (
            <p className="addedNotice" role="status">
              <FiCheck aria-hidden />
              <span>{t("shop.added")}</span>
              <Link to={buildLocalizedPath(language, PAGES.shopCart)}>
                {t("shop.viewCart")}
                <FiArrowRight aria-hidden />
              </Link>
            </p>
          )}

          {isDigital && <p className="productNote">{t("shop.digitalInfo")}</p>}

          {text.description && (
            <p className="productDescription">{text.description}</p>
          )}
        </div>
      </section>

      <Recommendations productId={product.id} />
    </Container>
  );
};

export default ProductDetail;
