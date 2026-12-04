import "./ShopHeader.scss";

import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { FiChevronRight, FiShoppingBag } from "react-icons/fi";
import { Link } from "react-router-dom";

import { PAGES } from "@/config/pages";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";
import { selectCartCount, useCartStore } from "@/stores/CartStore";

export interface ShopCrumb {
  label: string;
  /** App page path (from PAGES); the last crumb is the current page. */
  to?: string;
}

interface ShopHeaderProps {
  title?: string;
  intro?: string;
  /** Trail after "Shop"; omitted on the shop index itself. */
  crumbs?: ShopCrumb[];
  showCartLink?: boolean;
}

/** Top of every shop page: breadcrumb, cart shortcut, then the page title. */
const ShopHeader = ({
  title,
  intro,
  crumbs,
  showCartLink = true,
}: ShopHeaderProps) => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const count = useCartStore(selectCartCount);
  const refresh = useCartStore((state) => state.refresh);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <header className="shopHeader">
      <div className="shopBar">
        {crumbs && crumbs.length > 0 && (
          <nav className="shopCrumbs" aria-label={t("shop.breadcrumb")}>
            <ol>
              <li>
                <Link to={buildLocalizedPath(language, PAGES.shop)}>
                  {t("shop.eyebrow")}
                </Link>
              </li>
              {crumbs.map((crumb, index) => {
                const isCurrent = index === crumbs.length - 1;

                return (
                  <li key={crumb.label}>
                    <FiChevronRight aria-hidden />
                    {crumb.to && !isCurrent ? (
                      <Link to={buildLocalizedPath(language, crumb.to)}>
                        {crumb.label}
                      </Link>
                    ) : (
                      <span aria-current={isCurrent ? "page" : undefined}>
                        {crumb.label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}
        {showCartLink && (
          <Link
            className="cartLink"
            to={buildLocalizedPath(language, PAGES.shopCart)}
            aria-label={
              count > 0 ? t("shop.cartWithCount", { count }) : t("shop.cart")
            }
          >
            <FiShoppingBag aria-hidden />
            <span>{t("shop.cart")}</span>
            {count > 0 && (
              <span className="cartCount" aria-hidden>
                {count}
              </span>
            )}
          </Link>
        )}
      </div>
      {title && (
        <div className="shopHeading">
          <h1>{title}</h1>
          {intro && <p className="intro">{intro}</p>}
        </div>
      )}
    </header>
  );
};

export default ShopHeader;
