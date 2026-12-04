import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";

import { renderOrderNotification } from "../lib/emails";

/** Comma-separated crew addresses; empty: no internal notification. */
const NOTIFY_TO_ENV = "SHOP_ORDER_NOTIFY_TO";

type Address = {
  first_name: string | null;
  last_name: string | null;
  address_1: string | null;
  address_2: string | null;
  postal_code: string | null;
  city: string | null;
  country_code: string | null;
  phone: string | null;
} | null;

type OrderItem = {
  title: string;
  subtitle: string | null;
  quantity: number;
  total: number;
  requires_shipping: boolean | null;
};

const recipients = (): string[] =>
  (process.env[NOTIFY_TO_ENV] ?? "")
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);

/**
 * On every new order: tells the crew by email (who ordered, what, where to
 * send it) with a link to the order in the admin, so a parcel never waits.
 */
export default async function orderPlacedTeamHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const to = recipients();
  if (to.length === 0) {
    return;
  }

  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const notifications = container.resolve(Modules.NOTIFICATION);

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
      "shipping_total",
      "items.title",
      "items.subtitle",
      "items.quantity",
      "items.total",
      "items.requires_shipping",
      "shipping_methods.name",
      "shipping_address.*",
    ],
    filters: { id: data.id },
  });

  if (!order) {
    logger.warn(`order.placed (team): order ${data.id} not found`);
    return;
  }

  const items = (order.items ?? []) as unknown as OrderItem[];
  const address = order.shipping_address as unknown as Address;
  const shipsByPost =
    items.some((item) => item.requires_shipping) && Boolean(address);

  const content = renderOrderNotification({
    displayId: order.display_id ?? order.id,
    currencyCode: order.currency_code,
    customerEmail: order.email ?? "",
    items: items.map((item) => ({
      title: item.title,
      subtitle: item.subtitle,
      quantity: Number(item.quantity),
      total: Number(item.total),
    })),
    total: Number(order.total),
    shippingMethod: order.shipping_methods?.[0]?.name ?? null,
    shippingTotal:
      order.shipping_total === null || order.shipping_total === undefined
        ? null
        : Number(order.shipping_total),
    address:
      shipsByPost && address
        ? {
            name: [address.first_name, address.last_name]
              .filter(Boolean)
              .join(" "),
            lines: [
              address.address_1,
              address.address_2,
              [address.postal_code, address.city].filter(Boolean).join(" "),
              address.country_code?.toUpperCase(),
            ].filter((line): line is string => Boolean(line)),
            phone: address.phone,
          }
        : null,
    adminUrl: `${process.env.MEDUSA_BACKEND_URL ?? ""}/app/orders/${order.id}`,
  });

  await notifications.createNotifications(
    to.map((recipient) => ({
      to: recipient,
      channel: "email",
      template: "order-placed-team",
      content,
      resource_id: order.id,
      resource_type: "order",
      idempotency_key: `order-placed-team-${order.id}-${recipient}`,
    })),
  );
}

export const config: SubscriberConfig = {
  event: "order.placed",
};
