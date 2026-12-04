import { model } from "@medusajs/framework/utils";

import DigitalAsset from "./digital-asset";

/**
 * A customer's right to download one asset, created when the order is
 * placed. The token is the only secret in the emailed link; it expires and
 * is capped to a number of downloads so a forwarded link cannot be shared
 * forever.
 */
const DigitalDownload = model.define("digital_download", {
  id: model.id({ prefix: "ddl" }).primaryKey(),
  token: model.text().unique(),
  order_id: model.text().index(),
  line_item_id: model.text(),
  expires_at: model.dateTime(),
  download_count: model.number().default(0),
  max_downloads: model.number(),
  asset: model.belongsTo(() => DigitalAsset, { mappedBy: "downloads" }),
});

export default DigitalDownload;
