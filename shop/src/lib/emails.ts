/**
 * Transactional email content (FR/EN), rendered here and handed to the SMTP
 * notification provider as ready-made subject/html/text.
 */

export type EmailLanguage = "fr" | "en";

export type OrderEmailItem = {
  title: string;
  subtitle?: string | null;
  quantity: number;
  total: number;
};

export type OrderEmailDownload = {
  title: string;
  url: string;
};

export type OrderPlacedEmail = {
  language: EmailLanguage;
  displayId: number | string;
  currencyCode: string;
  items: OrderEmailItem[];
  total: number;
  shippingMethod?: string | null;
  downloads: OrderEmailDownload[];
  downloadDays: number;
  maxDownloads: number;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const COPY = {
  fr: {
    subject: (id: string) => `Gazmatek : commande #${id} confirmée`,
    hello: "Merci pour ta commande !",
    summary: (id: string) => `Voici le récapitulatif de ta commande #${id}.`,
    total: "Total",
    shipping: "Livraison",
    downloadsTitle: "Tes téléchargements",
    downloadsInfo: (days: number, max: number) =>
      `Chaque lien reste valable ${days} jours et permet ${max} téléchargements.`,
    download: "Télécharger",
    footer: "Une question ? Réponds simplement à cet email.",
  },
  en: {
    subject: (id: string) => `Gazmatek: order #${id} confirmed`,
    hello: "Thanks for your order!",
    summary: (id: string) => `Here is the summary of your order #${id}.`,
    total: "Total",
    shipping: "Shipping",
    downloadsTitle: "Your downloads",
    downloadsInfo: (days: number, max: number) =>
      `Each link stays valid for ${days} days and allows ${max} downloads.`,
    download: "Download",
    footer: "Any question? Just reply to this email.",
  },
} as const;

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

export const toEmailLanguage = (value: unknown): EmailLanguage =>
  value === "en" ? "en" : "fr";

export const renderOrderPlaced = (email: OrderPlacedEmail): RenderedEmail => {
  const copy = COPY[email.language];
  const id = String(email.displayId);
  const money = new Intl.NumberFormat(
    email.language === "en" ? "en-IE" : "fr-BE",
    { style: "currency", currency: email.currencyCode.toUpperCase() },
  );

  const itemLabel = (item: OrderEmailItem): string =>
    item.subtitle && item.subtitle !== item.title
      ? `${item.title} (${item.subtitle})`
      : item.title;

  const rows = email.items
    .map(
      (item) =>
        `<tr><td style="padding:6px 0">${item.quantity} × ${escapeHtml(itemLabel(item))}</td>` +
        `<td style="padding:6px 0;text-align:right">${money.format(item.total)}</td></tr>`,
    )
    .join("");

  const downloadsHtml = email.downloads.length
    ? `<h2 style="font-size:18px;margin-top:28px">${copy.downloadsTitle}</h2>
<ul style="padding-left:18px">${email.downloads
        .map(
          (d) =>
            `<li style="margin:6px 0">${escapeHtml(d.title)}: <a href="${escapeHtml(d.url)}">${copy.download}</a></li>`,
        )
        .join("")}</ul>
<p style="color:#666;font-size:13px">${copy.downloadsInfo(email.downloadDays, email.maxDownloads)}</p>`
    : "";

  const shippingHtml = email.shippingMethod
    ? `<p>${copy.shipping}: ${escapeHtml(email.shippingMethod)}</p>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="${email.language}"><body style="font-family:Arial,sans-serif;color:#111;max-width:560px;margin:auto">
<h1 style="font-size:22px">${copy.hello}</h1>
<p>${copy.summary(id)}</p>
<table style="width:100%;border-collapse:collapse">${rows}
<tr><td style="padding:10px 0;border-top:1px solid #ddd"><strong>${copy.total}</strong></td>
<td style="padding:10px 0;border-top:1px solid #ddd;text-align:right"><strong>${money.format(email.total)}</strong></td></tr>
</table>
${shippingHtml}
${downloadsHtml}
<p style="color:#666;font-size:13px;margin-top:28px">${copy.footer}</p>
</body></html>`;

  const text = [
    copy.hello,
    copy.summary(id),
    "",
    ...email.items.map(
      (item) =>
        `${item.quantity} x ${itemLabel(item)}: ${money.format(item.total)}`,
    ),
    `${copy.total}: ${money.format(email.total)}`,
    ...(email.shippingMethod
      ? [`${copy.shipping}: ${email.shippingMethod}`]
      : []),
    ...(email.downloads.length
      ? [
          "",
          copy.downloadsTitle,
          ...email.downloads.map((d) => `${d.title}: ${d.url}`),
          copy.downloadsInfo(email.downloadDays, email.maxDownloads),
        ]
      : []),
    "",
    copy.footer,
  ].join("\n");

  return { subject: copy.subject(id), html, text };
};

export type OrderNotificationAddress = {
  name: string;
  lines: string[];
  phone?: string | null;
};

export type OrderNotificationEmail = {
  displayId: number | string;
  currencyCode: string;
  customerEmail: string;
  items: OrderEmailItem[];
  total: number;
  shippingMethod?: string | null;
  shippingTotal?: number | null;
  /** null for a digital-only order: nothing to send by post. */
  address: OrderNotificationAddress | null;
  adminUrl: string;
};

/** Internal "new order" email for the crew, always in French. */
export const renderOrderNotification = (
  email: OrderNotificationEmail,
): RenderedEmail => {
  const id = String(email.displayId);
  const money = new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: email.currencyCode.toUpperCase(),
  });
  const itemLabel = (item: OrderEmailItem): string =>
    item.subtitle && item.subtitle !== item.title
      ? `${item.title} (${item.subtitle})`
      : item.title;
  const total = money.format(email.total);
  const who = email.address?.name || email.customerEmail;
  const shippingLabel =
    typeof email.shippingTotal === "number"
      ? `${email.shippingMethod ?? ""} (${money.format(email.shippingTotal)})`
      : (email.shippingMethod ?? "");

  const rows = email.items
    .map(
      (item) =>
        `<tr><td style="padding:6px 0">${item.quantity} × ${escapeHtml(itemLabel(item))}</td>` +
        `<td style="padding:6px 0;text-align:right">${money.format(item.total)}</td></tr>`,
    )
    .join("");

  const addressHtml = email.address
    ? `<h2 style="font-size:16px;margin-top:24px">À envoyer à</h2>
<p style="line-height:1.5">${[email.address.name, ...email.address.lines]
        .map(escapeHtml)
        .join("<br>")}${
        email.address.phone ? `<br>${escapeHtml(email.address.phone)}` : ""
      }</p>`
    : `<p style="margin-top:24px">Commande 100 % digitale : rien à envoyer, les liens sont partis par email.</p>`;

  const html = `<!DOCTYPE html>
<html lang="fr"><body style="font-family:Arial,sans-serif;color:#111;max-width:560px;margin:auto">
<h1 style="font-size:22px">Nouvelle commande #${escapeHtml(id)}</h1>
<p>${escapeHtml(who)} (<a href="mailto:${escapeHtml(email.customerEmail)}">${escapeHtml(email.customerEmail)}</a>) vient de commander pour <strong>${total}</strong>.</p>
<table style="width:100%;border-collapse:collapse">${rows}
<tr><td style="padding:10px 0;border-top:1px solid #ddd"><strong>Total</strong></td>
<td style="padding:10px 0;border-top:1px solid #ddd;text-align:right"><strong>${total}</strong></td></tr>
</table>
${email.shippingMethod ? `<p>Livraison : ${escapeHtml(shippingLabel)}</p>` : ""}
${addressHtml}
<p style="margin-top:28px"><a href="${escapeHtml(email.adminUrl)}" style="display:inline-block;padding:10px 18px;background:#169bff;color:#0b0b0d;text-decoration:none;border-radius:8px;font-weight:bold">Ouvrir la commande</a></p>
</body></html>`;

  const text = [
    `Nouvelle commande #${id}`,
    `${who} (${email.customerEmail}) vient de commander pour ${total}.`,
    "",
    ...email.items.map(
      (item) =>
        `${item.quantity} x ${itemLabel(item)}: ${money.format(item.total)}`,
    ),
    `Total: ${total}`,
    ...(email.shippingMethod ? [`Livraison : ${shippingLabel}`] : []),
    "",
    ...(email.address
      ? [
          "À envoyer à :",
          email.address.name,
          ...email.address.lines,
          ...(email.address.phone ? [email.address.phone] : []),
        ]
      : ["Commande 100 % digitale : rien à envoyer."]),
    "",
    `Ouvrir la commande : ${email.adminUrl}`,
  ].join("\n");

  return {
    subject: `Nouvelle commande #${id} : ${total} (${who})`,
    html,
    text,
  };
};
