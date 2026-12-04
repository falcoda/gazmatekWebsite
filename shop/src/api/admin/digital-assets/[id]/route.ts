import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";

import { DIGITAL_PRODUCT_MODULE } from "../../../../modules/digital-product";
import type DigitalProductModuleService from "../../../../modules/digital-product/service";

/**
 * DELETE /admin/digital-assets/:id: detaches the file from its variant, so
 * the variant stops being sold as a download. The asset row and its file
 * stay while past orders still hold download grants on it.
 */
export const DELETE = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) => {
  const id = String(req.params.id);
  const digital = req.scope.resolve<DigitalProductModuleService>(
    DIGITAL_PRODUCT_MODULE,
  );
  const link = req.scope.resolve(ContainerRegistrationKeys.LINK);
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);

  const asset = await digital.retrieveDigitalAsset(id, {
    relations: ["downloads"],
  });

  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: ["id", "digital_asset.id"],
    filters: { digital_asset: { id } } as Record<string, unknown>,
  });
  for (const variant of variants) {
    await link.dismiss({
      [Modules.PRODUCT]: { product_variant_id: variant.id },
      [DIGITAL_PRODUCT_MODULE]: { digital_asset_id: id },
    });
  }

  if (asset.downloads.length === 0) {
    await digital.deleteDigitalAssets(id);
    await digital.removeFile(asset.file_key);
  }

  res.json({ id, object: "digital_asset", deleted: true });
};
