import { model } from "@medusajs/framework/utils";

import DigitalDownload from "./digital-download";

/**
 * A downloadable file sold with a product variant (track, set, sample
 * pack...). The file itself lives in the private bucket under `file_key`;
 * customers only ever get short-lived signed URLs to it.
 */
const DigitalAsset = model.define("digital_asset", {
  id: model.id({ prefix: "dasset" }).primaryKey(),
  title: model.text(),
  file_key: model.text(),
  file_name: model.text(),
  mime_type: model.text(),
  size: model.bigNumber().nullable(),
  downloads: model.hasMany(() => DigitalDownload, { mappedBy: "asset" }),
});

export default DigitalAsset;
