import type { ExecArgs } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils";
import {
  createApiKeysWorkflow,
  createInventoryLevelsWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  createTaxRegionsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows";

/**
 * Initial shop setup, run once on an empty database (`npm run seed`):
 * EUR region with Mollie, flat-rate shipping per zone (Belgium, EU, rest of
 * the world), a publishable key for the storefront
 * and two demo products (a t-shirt with sizes and a digital download).
 *
 * Every amount is a placeholder: adjust prices, zones and products in the
 * admin (/app), which is the source of truth once the shop is live.
 */

const BELGIUM = ["be"];
const EUROPEAN_UNION = [
  "at",
  "bg",
  "hr",
  "cy",
  "cz",
  "dk",
  "ee",
  "fi",
  "fr",
  "de",
  "gr",
  "hu",
  "ie",
  "it",
  "lv",
  "lt",
  "lu",
  "mt",
  "nl",
  "pl",
  "pt",
  "ro",
  "sk",
  "si",
  "es",
  "se",
];
const REST_OF_WORLD = ["gb", "ch", "no", "is", "us", "ca", "au", "nz", "jp"];
const ALL_COUNTRIES = [...BELGIUM, ...EUROPEAN_UNION, ...REST_OF_WORLD];

const SHIPPING_RATES: { zone: string; countries: string[]; amount: number }[] =
  [
    { zone: "Belgium", countries: BELGIUM, amount: 5 },
    { zone: "European Union", countries: EUROPEAN_UNION, amount: 12 },
    { zone: "Rest of the world", countries: REST_OF_WORLD, amount: 20 },
  ];

const STORE_RULES = [
  { attribute: "enabled_in_store", value: "true", operator: "eq" as const },
  { attribute: "is_return", value: "false", operator: "eq" as const },
];

export default async function seedShop({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const link = container.resolve(ContainerRegistrationKeys.LINK);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const fulfillment = container.resolve(Modules.FULFILLMENT);
  const salesChannels = container.resolve(Modules.SALES_CHANNEL);
  const stores = container.resolve(Modules.STORE);
  const regions = container.resolve(Modules.REGION);

  if ((await regions.listRegions({}, { take: 1 })).length > 0) {
    logger.info("Seed: a region already exists, nothing to do.");
    return;
  }

  logger.info("Seed: store, sales channel and currency...");
  const [store] = await stores.listStores();
  let [channel] = await salesChannels.listSalesChannels({
    name: "Default Sales Channel",
  });
  if (!channel) {
    const { result } = await createSalesChannelsWorkflow(container).run({
      input: { salesChannelsData: [{ name: "Default Sales Channel" }] },
    });
    channel = result[0];
  }

  await updateStoresWorkflow(container).run({
    input: {
      selector: { id: store.id },
      update: {
        name: "Gazmatek",
        supported_currencies: [{ currency_code: "eur", is_default: true }],
        default_sales_channel_id: channel.id,
      },
    },
  });

  logger.info("Seed: region and taxes...");
  const {
    result: [region],
  } = await createRegionsWorkflow(container).run({
    input: {
      regions: [
        {
          name: "Gazmatek",
          currency_code: "eur",
          countries: ALL_COUNTRIES,
          payment_providers: ["pp_mollie_mollie"],
          automatic_taxes: true,
        },
      ],
    },
  });

  // No default rate: prices are shown and charged as entered. Add the VAT
  // rates in the admin if the organisation charges VAT.
  await createTaxRegionsWorkflow(container).run({
    input: ALL_COUNTRIES.map((country_code) => ({
      country_code,
      provider_id: "tp_system",
    })),
  });

  logger.info("Seed: stock location and fulfillment...");
  const {
    result: [location],
  } = await createStockLocationsWorkflow(container).run({
    input: {
      locations: [
        {
          name: "Gazmatek",
          address: { city: "Brussels", country_code: "BE", address_1: "" },
        },
      ],
    },
  });

  await updateStoresWorkflow(container).run({
    input: {
      selector: { id: store.id },
      update: { default_location_id: location.id },
    },
  });

  await link.create({
    [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
    [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" },
  });

  let [profile] = await fulfillment.listShippingProfiles({ type: "default" });
  if (!profile) {
    const { result } = await createShippingProfilesWorkflow(container).run({
      input: { data: [{ name: "Merch", type: "default" }] },
    });
    profile = result[0];
  }

  const delivery = await fulfillment.createFulfillmentSets({
    name: "Gazmatek delivery",
    type: "shipping",
    service_zones: SHIPPING_RATES.map(({ zone, countries }) => ({
      name: zone,
      geo_zones: countries.map((country_code) => ({
        country_code,
        type: "country" as const,
      })),
    })),
  });

  await link.create({
    [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
    [Modules.FULFILLMENT]: { fulfillment_set_id: delivery.id },
  });

  const zoneId = (name: string): string => {
    const zone = delivery.service_zones.find((z) => z.name === name);
    if (!zone) throw new Error(`Seed: missing service zone ${name}`);
    return zone.id;
  };

  await createShippingOptionsWorkflow(container).run({
    input: SHIPPING_RATES.map(({ zone, amount }) => ({
      name: `Delivery: ${zone}`,
      price_type: "flat" as const,
      provider_id: "manual_manual",
      service_zone_id: zoneId(zone),
      shipping_profile_id: profile.id,
      type: {
        label: "Delivery",
        description: `Flat-rate delivery (${zone})`,
        code: "delivery",
      },
      prices: [
        { currency_code: "eur", amount },
        { region_id: region.id, amount },
      ],
      rules: STORE_RULES,
    })),
  });

  await linkSalesChannelsToStockLocationWorkflow(container).run({
    input: { id: location.id, add: [channel.id] },
  });

  logger.info("Seed: publishable API key...");
  const { data: keys } = await query.graph({
    entity: "api_key",
    fields: ["id", "token"],
    filters: { type: "publishable" },
  });
  let publishableKey = keys[0] as { id: string; token: string } | undefined;
  if (!publishableKey) {
    const { result } = await createApiKeysWorkflow(container).run({
      input: {
        api_keys: [{ title: "Webshop", type: "publishable", created_by: "" }],
      },
    });
    publishableKey = result[0];
  }
  await linkSalesChannelsToApiKeyWorkflow(container).run({
    input: { id: publishableKey.id, add: [channel.id] },
  });

  logger.info("Seed: demo products...");
  const sizes = ["S", "M", "L", "XL"];
  const { result: products } = await createProductsWorkflow(container).run({
    input: {
      products: [
        {
          title: "Gazmatek T-shirt",
          handle: "gazmatek-t-shirt",
          description: "Demo product: replace it in the admin.",
          status: ProductStatus.DRAFT,
          weight: 200,
          shipping_profile_id: profile.id,
          options: [{ title: "Size", values: sizes }],
          variants: sizes.map((size) => ({
            title: size,
            sku: `GZK-TEE-${size}`,
            options: { Size: size },
            manage_inventory: true,
            prices: [{ amount: 25, currency_code: "eur" }],
          })),
          sales_channels: [{ id: channel.id }],
        },
        {
          // No shipping profile and no inventory: a digital product never
          // asks for a shipping method at checkout.
          title: "Gazmatek digital release",
          handle: "gazmatek-digital-release",
          description:
            "Demo digital product: attach its file in the product page of the admin.",
          status: ProductStatus.DRAFT,
          // Read by the storefront to say the file comes by email.
          metadata: { digital: true },
          options: [{ title: "Format", values: ["Digital"] }],
          variants: [
            {
              title: "Digital",
              sku: "GZK-DIGITAL-001",
              options: { Format: "Digital" },
              manage_inventory: false,
              prices: [{ amount: 8, currency_code: "eur" }],
            },
          ],
          sales_channels: [{ id: channel.id }],
        },
      ],
    },
  });

  const { data: inventoryItems } = await query.graph({
    entity: "inventory_item",
    fields: ["id"],
  });
  await createInventoryLevelsWorkflow(container).run({
    input: {
      inventory_levels: inventoryItems.map((item) => ({
        location_id: location.id,
        inventory_item_id: item.id,
        stocked_quantity: 0,
      })),
    },
  });

  logger.info(
    `Seed done: ${products.length} draft demo products. Storefront publishable key: ${publishableKey.token}`,
  );
}
