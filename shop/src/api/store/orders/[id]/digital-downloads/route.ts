import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";

import { DIGITAL_PRODUCT_MODULE } from "../../../../../modules/digital-product";
import type DigitalProductModuleService from "../../../../../modules/digital-product/service";

/**
 * Download links of an order, for the storefront confirmation page. Order ids
 * are random and only known to the buyer (Medusa's own GET /store/orders/:id
 * relies on the same property). Remaining downloads are reported so the page
 * can tell an exhausted link apart.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const digital = req.scope.resolve<DigitalProductModuleService>(
    DIGITAL_PRODUCT_MODULE,
  );

  const downloads = await digital.listDigitalDownloads(
    { order_id: String(req.params.id) },
    { relations: ["asset"] },
  );

  res.json({
    digital_downloads: downloads.map((d) => ({
      id: d.id,
      title: d.asset.title,
      file_name: d.asset.file_name,
      url: digital.downloadUrl(d.token),
      expires_at: d.expires_at,
      remaining: Math.max(0, d.max_downloads - d.download_count),
    })),
  });
};
