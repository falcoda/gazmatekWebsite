import type {
  SubscriberArgs,
  SubscriberConfig,
} from "@medusajs/framework";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";

import { renderOrderPlaced, toEmailLanguage } from "../lib/emails";
import { DIGITAL_PRODUCT_MODULE } from "../modules/digital-product";
import type DigitalProductModuleService from "../modules/digital-product/service";

type OrderItem = {
  id: string;
  title: string;
  subtitle: string | null;
  quantity: number;
  total: number;
  variant: { digital_asset: { id: string; title: string } | null } | null;
};

const DOWNLOAD_DAYS_ENV = "DIGITAL_LINK_TTL_DAYS";
const DEFAULT_DOWNLOAD_DAYS = 30;

/**
 * On every new order: grant the downloads of its digital items (once, even if
 * the event is delivered twice) and email the confirmation, download links
 * included, in the language the customer shopped in.
 */
export default async function orderPlacedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const notifications = container.resolve(Modules.NOTIFICATION);
  const digital = container.resolve<DigitalProductModuleService>(
    DIGITAL_PRODUCT_MODULE,
  );

  const {
    data: [order],
  } = await query.graph({
    entity: "order",
    fields: [
      "id",
      "display_id",
      "email",
      "currency_code",
      "total",
      "metadata",
      "items.id",
      "items.title",
      "items.subtitle",
      "items.quantity",
      "items.total",
      "items.variant.digital_asset.id",
      "items.variant.digital_asset.title",
      "shipping_methods.name",
    ],
    filters: { id: data.id },
  });

  if (!order) {
    logger.warn(`order.placed: order ${data.id} not found`);
    return;
  }

  const items = (order.items ?? []) as unknown as OrderItem[];
  const digitalItems = items.filter((item) => item.variant?.digital_asset);

  const existing = await digital.listDigitalDownloads({ order_id: order.id });
  const granted = new Set(existing.map((d) => d.line_item_id));
  const created = await digital.createDigitalDownloads(
    digitalItems
      .filter((item) => !granted.has(item.id))
      .map((item) => ({
        ...digital.newGrant(),
        order_id: order.id,
        line_item_id: item.id,
        asset_id: item.variant!.digital_asset!.id,
      })),
  );

  const titleByItem = new Map(
    digitalItems.map((item) => [item.id, item.variant!.digital_asset!.title]),
  );
  const downloads = [...existing, ...created].map((d) => ({
    title: titleByItem.get(d.line_item_id) ?? "Download",
    url: digital.downloadUrl(d.token),
  }));

  if (!order.email) {
    logger.warn(`order.placed: order ${order.id} has no email`);
    return;
  }

  const content = renderOrderPlaced({
    language: toEmailLanguage(
      (order.metadata as Record<string, unknown> | null)?.language,
    ),
    displayId: order.display_id ?? order.id,
    currencyCode: order.currency_code,
    items: items.map((item) => ({
      title: item.title,
      subtitle: item.subtitle,
      quantity: Number(item.quantity),
      total: Number(item.total),
    })),
    total: Number(order.total),
    shippingMethod: order.shipping_methods?.[0]?.name ?? null,
    downloads,
    downloadDays: Number(
      process.env[DOWNLOAD_DAYS_ENV] ?? DEFAULT_DOWNLOAD_DAYS,
    ),
    maxDownloads: digital.maxDownloads,
  });

  await notifications.createNotifications({
    to: order.email,
    channel: "email",
    template: "order-placed",
    content,
    resource_id: order.id,
    resource_type: "order",
    idempotency_key: `order-placed-${order.id}`,
  });
}

export const config: SubscriberConfig = {
  event: "order.placed",
};
