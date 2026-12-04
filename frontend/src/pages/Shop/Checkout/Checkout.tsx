import "./Checkout.scss";

import type { HttpTypes } from "@medusajs/types";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { FiEdit2, FiLock } from "react-icons/fi";
import { Link } from "react-router-dom";

import Container from "@/components/Container/Container";
import OrderSummary from "@/components/OrderSummary/OrderSummary";
import SeoHead from "@/components/SeoHead/SeoHead";
import ShopHeader from "@/components/ShopHeader/ShopHeader";
import { PAGES } from "@/config/pages";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";
import { useCartStore } from "@/stores/CartStore";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import {
  formatPrice,
  MOLLIE_PROVIDER_ID,
  shopClient,
  toSummaryLines,
} from "@/Utils/Services/Shop/shopClient";

interface CheckoutForm {
  email: string;
  firstName: string;
  lastName: string;
  address: string;
  postalCode: string;
  city: string;
  countryCode: string;
  phone: string;
}

const DEFAULT_COUNTRY = "be";

const formFromCart = (cart: HttpTypes.StoreCart | null): CheckoutForm => {
  const address = cart?.shipping_address;

  return {
    email: cart?.email ?? "",
    firstName: address?.first_name ?? "",
    lastName: address?.last_name ?? "",
    address: address?.address_1 ?? "",
    postalCode: address?.postal_code ?? "",
    city: address?.city ?? "",
    countryCode: address?.country_code ?? DEFAULT_COUNTRY,
    phone: address?.phone ?? "",
  };
};

const Checkout = () => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const cart = useCartStore((state) => state.cart);
  const region = useCartStore((state) => state.region);
  const loadRegion = useCartStore((state) => state.loadRegion);
  const setCart = useCartStore((state) => state.setCart);

  const [form, setForm] = useState<CheckoutForm>(() => formFromCart(cart));
  const [detailsSaved, setDetailsSaved] = useState(false);
  const [options, setOptions] = useState<HttpTypes.StoreCartShippingOption[]>(
    [],
  );
  const [busy, setBusy] = useState(false);

  const requiresShipping = (cart?.items ?? []).some(
    (item) => item.requires_shipping,
  );
  const selectedOptionId = cart?.shipping_methods?.[0]?.shipping_option_id;

  useEffect(() => {
    void loadRegion();
  }, [loadRegion]);

  // The cart loads after the first render on a direct visit: prefill the
  // form once when it arrives, never overwrite what the buyer typed.
  const prefilled = useRef(Boolean(cart));
  useEffect(() => {
    if (cart && !prefilled.current) {
      prefilled.current = true;
      setForm(formFromCart(cart));
    }
  }, [cart]);

  const countries = useMemo(
    () =>
      [...(region?.countries ?? [])].sort((a, b) =>
        a.iso_2 === DEFAULT_COUNTRY
          ? -1
          : b.iso_2 === DEFAULT_COUNTRY
            ? 1
            : (a.display_name ?? "").localeCompare(b.display_name ?? ""),
      ),
    [region],
  );

  const update =
    (field: keyof CheckoutForm) => (event: { target: { value: string } }) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      setDetailsSaved(false);
    };

  const withBusy = async (action: () => Promise<void>) => {
    setBusy(true);

    try {
      await action();
    } catch (error) {
      loggerService.error(LogTag.API, "Checkout: step failed", error);
      toast.error(t("shop.checkoutError"));
    } finally {
      setBusy(false);
    }
  };

  const saveDetails = (event: FormEvent) => {
    event.preventDefault();

    if (!cart) {
      return;
    }

    const missing =
      !form.email ||
      !form.firstName ||
      !form.lastName ||
      (requiresShipping &&
        (!form.address || !form.postalCode || !form.city || !form.countryCode));

    if (missing) {
      toast.error(t("shop.requiredFields"));
      return;
    }

    void withBusy(async () => {
      const address = {
        first_name: form.firstName,
        last_name: form.lastName,
        address_1: requiresShipping ? form.address : undefined,
        postal_code: requiresShipping ? form.postalCode : undefined,
        city: requiresShipping ? form.city : undefined,
        country_code: requiresShipping ? form.countryCode : undefined,
        phone: form.phone || undefined,
      };
      const { cart: updated } = await shopClient.store.cart.update(cart.id, {
        email: form.email,
        billing_address: address,
        ...(requiresShipping ? { shipping_address: address } : {}),
        metadata: { ...(cart.metadata ?? {}), language },
      });
      setCart(updated);

      if (requiresShipping) {
        const { shipping_options } =
          await shopClient.store.fulfillment.listCartOptions({
            cart_id: updated.id,
          });
        setOptions(shipping_options);
      }

      setDetailsSaved(true);
    });
  };

  const chooseOption = (optionId: string) => {
    if (!cart) {
      return;
    }

    void withBusy(async () => {
      const { cart: updated } = await shopClient.store.cart.addShippingMethod(
        cart.id,
        { option_id: optionId },
      );
      setCart(updated);
    });
  };

  const pay = () => {
    if (!cart) {
      return;
    }

    void withBusy(async () => {
      const { payment_collection } =
        await shopClient.store.payment.initiatePaymentSession(cart, {
          provider_id: MOLLIE_PROVIDER_ID,
          data: { language },
        });
      const session = payment_collection.payment_sessions?.find(
        (candidate) => candidate.provider_id === MOLLIE_PROVIDER_ID,
      );
      const checkoutUrl = session?.data?.checkout_url;

      if (typeof checkoutUrl !== "string" || !checkoutUrl) {
        throw new Error("Mollie returned no checkout URL");
      }

      window.location.assign(checkoutUrl);
    });
  };

  const crumbs = [
    { label: t("shop.cart"), to: PAGES.shopCart },
    { label: t("shop.checkoutTitle") },
  ];

  if (!cart || (cart.items ?? []).length === 0) {
    return (
      <Container className="checkoutPage">
        <ShopHeader
          title={t("shop.checkoutTitle")}
          crumbs={crumbs}
          showCartLink={false}
        />
        <section className="checkoutContent">
          <div className="checkoutEmpty">
            <p>{t("shop.cartEmpty")}</p>
            <Link
              className="primaryCta"
              to={buildLocalizedPath(language, PAGES.shop)}
            >
              {t("shop.browseShop")}
            </Link>
          </div>
        </section>
      </Container>
    );
  }

  const canPay =
    detailsSaved && (!requiresShipping || Boolean(selectedOptionId));
  const lines = toSummaryLines(cart.items);
  const paymentStep = requiresShipping ? 3 : 2;
  const countryName =
    countries.find((country) => country.iso_2 === form.countryCode)
      ?.display_name ?? form.countryCode.toUpperCase();

  return (
    <Container className="checkoutPage">
      <SeoHead
        title={`${t("shop.checkoutTitle")} | Gazmatek Shop`}
        description={t("seo.shopDescription")}
        language={language}
        noindex
      />
      <ShopHeader
        title={t("shop.checkoutTitle")}
        crumbs={crumbs}
        showCartLink={false}
      />

      <section className="checkoutContent">
        <div className="checkoutSteps">
          <section className="checkoutStep">
            <h2>
              <span className="stepNumber">1</span>
              {requiresShipping ? t("shop.deliveryAddress") : t("shop.contact")}
            </h2>

            {detailsSaved ? (
              <div className="stepRecap">
                <address>
                  <span>
                    {form.firstName} {form.lastName}
                  </span>
                  <span>{form.email}</span>
                  {requiresShipping && (
                    <>
                      <span>{form.address}</span>
                      <span>
                        {form.postalCode} {form.city}, {countryName}
                      </span>
                    </>
                  )}
                  {form.phone && <span>{form.phone}</span>}
                </address>
                <button
                  type="button"
                  className="editButton"
                  onClick={() => setDetailsSaved(false)}
                >
                  <FiEdit2 aria-hidden />
                  {t("shop.edit")}
                </button>
              </div>
            ) : (
              <form className="stepForm" onSubmit={saveDetails} noValidate>
                <label className="field wide">
                  <span>{t("shop.email")} *</span>
                  <input
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={update("email")}
                    required
                  />
                </label>
                <label className="field">
                  <span>{t("shop.firstName")} *</span>
                  <input
                    autoComplete="given-name"
                    value={form.firstName}
                    onChange={update("firstName")}
                    required
                  />
                </label>
                <label className="field">
                  <span>{t("shop.lastName")} *</span>
                  <input
                    autoComplete="family-name"
                    value={form.lastName}
                    onChange={update("lastName")}
                    required
                  />
                </label>
                {requiresShipping && (
                  <>
                    <label className="field wide">
                      <span>{t("shop.address")} *</span>
                      <input
                        autoComplete="address-line1"
                        value={form.address}
                        onChange={update("address")}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>{t("shop.postalCode")} *</span>
                      <input
                        autoComplete="postal-code"
                        value={form.postalCode}
                        onChange={update("postalCode")}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>{t("shop.city")} *</span>
                      <input
                        autoComplete="address-level2"
                        value={form.city}
                        onChange={update("city")}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>{t("shop.country")} *</span>
                      <select
                        autoComplete="country"
                        value={form.countryCode}
                        onChange={update("countryCode")}
                      >
                        {countries.map((country) => (
                          <option key={country.iso_2} value={country.iso_2}>
                            {country.display_name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>{t("shop.phone")}</span>
                      <input
                        type="tel"
                        autoComplete="tel"
                        value={form.phone}
                        onChange={update("phone")}
                      />
                    </label>
                  </>
                )}
                <button type="submit" className="stepButton" disabled={busy}>
                  {t("shop.saveDetails")}
                </button>
              </form>
            )}
          </section>

          {requiresShipping && (
            <section className={`checkoutStep ${detailsSaved ? "" : "locked"}`}>
              <h2>
                <span className="stepNumber">2</span>
                {t("shop.deliveryMethod")}
              </h2>
              {detailsSaved &&
                (options.length === 0 ? (
                  <p className="stepMessage">{t("shop.noShippingOptions")}</p>
                ) : (
                  <ul className="shippingOptions">
                    {options.map((option) => (
                      <li key={option.id}>
                        <label
                          className={
                            option.id === selectedOptionId ? "selected" : ""
                          }
                        >
                          <input
                            type="radio"
                            name="shipping"
                            checked={option.id === selectedOptionId}
                            disabled={busy}
                            onChange={() => chooseOption(option.id)}
                          />
                          <span className="optionName">{option.name}</span>
                          <span className="optionPrice">
                            {formatPrice(
                              option.amount ?? 0,
                              cart.currency_code,
                              language,
                            )}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                ))}
            </section>
          )}

          <section className={`checkoutStep ${canPay ? "" : "locked"}`}>
            <h2>
              <span className="stepNumber">{paymentStep}</span>
              {t("shop.payment")}
            </h2>
            <button
              type="button"
              className="payButton"
              disabled={!canPay || busy}
              onClick={pay}
            >
              <FiLock aria-hidden />
              {t("shop.pay")}
            </button>
            <p className="stepMessage">
              {canPay ? t("shop.payInfo") : t("shop.payLocked")}
            </p>
          </section>
        </div>

        <aside className="checkoutSummary">
          <h2>{t("shop.summary")}</h2>
          <OrderSummary
            lines={lines}
            currencyCode={cart.currency_code}
            subtotal={cart.item_total ?? 0}
            shipping={
              requiresShipping && !selectedOptionId
                ? null
                : (cart.shipping_total ?? 0)
            }
            total={cart.total ?? 0}
          />
        </aside>
      </section>
    </Container>
  );
};

export default Checkout;
