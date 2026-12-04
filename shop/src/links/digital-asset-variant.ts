import { defineLink } from "@medusajs/framework/utils";
import ProductModule from "@medusajs/medusa/product";

import DigitalProductModule from "../modules/digital-product";

/**
 * A product variant sells at most one digital asset; an asset belongs to one
 * variant. Query it as `product_variant.digital_asset`.
 */
export default defineLink(
  ProductModule.linkable.productVariant,
  DigitalProductModule.linkable.digitalAsset,
);
