import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils";

import { DIGITAL_PRODUCT_MODULE } from "../../../modules/digital-product";
import type DigitalProductModuleService from "../../../modules/digital-product/service";

type UploadedFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

type VariantWithAsset = {
  id: string;
  title: string;
  digital_asset: {
    id: string;
    title: string;
    file_name: string;
    file_key: string;
  } | null;
};

const variantsOfProduct = async (
  req: AuthenticatedMedusaRequest,
  filters: Record<string, unknown>,
): Promise<VariantWithAsset[]> => {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({
    entity: "product_variant",
    fields: [
      "id",
      "title",
      "digital_asset.id",
      "digital_asset.title",
      "digital_asset.file_name",
      "digital_asset.file_key",
    ],
    filters,
  });
  return data as unknown as VariantWithAsset[];
};

/** GET /admin/digital-assets?product_id=…: each variant with its file. */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) => {
  const productId = req.query.product_id;
  if (typeof productId !== "string" || !productId) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "product_id is required",
    );
  }

  const variants = await variantsOfProduct(req, { product_id: productId });
  res.json({
    variants: variants.map((v) => ({
      id: v.id,
      title: v.title,
      digital_asset: v.digital_asset
        ? {
            id: v.digital_asset.id,
            title: v.digital_asset.title,
            file_name: v.digital_asset.file_name,
          }
        : null,
    })),
  });
};

/**
 * POST /admin/digital-assets (multipart: variant_id, title, file): stores the
 * file in the private bucket and attaches it to the variant, replacing the
 * previous file if there was one.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest<{ variant_id?: string; title?: string }>,
  res: MedusaResponse,
) => {
  const file = (req as unknown as { file?: UploadedFile }).file;
  const variantId = req.body?.variant_id;
  if (!file || typeof variantId !== "string" || !variantId) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "variant_id and file are required",
    );
  }

  const [variant] = await variantsOfProduct(req, { id: variantId });
  if (!variant) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Variant ${variantId} not found`,
    );
  }

  const digital = req.scope.resolve<DigitalProductModuleService>(
    DIGITAL_PRODUCT_MODULE,
  );
  const link = req.scope.resolve(ContainerRegistrationKeys.LINK);

  const fileKey = await digital.putFile(
    file.buffer,
    file.originalname,
    file.mimetype,
  );
  const asset = await digital.createDigitalAssets({
    title: req.body?.title?.trim() || variant.title,
    file_key: fileKey,
    file_name: file.originalname,
    mime_type: file.mimetype,
    size: file.size,
  });

  const previous = variant.digital_asset;
  if (previous) {
    await link.dismiss({
      [Modules.PRODUCT]: { product_variant_id: variant.id },
      [DIGITAL_PRODUCT_MODULE]: { digital_asset_id: previous.id },
    });
  }
  await link.create({
    [Modules.PRODUCT]: { product_variant_id: variant.id },
    [DIGITAL_PRODUCT_MODULE]: { digital_asset_id: asset.id },
  });

  // The previous asset row is kept: download grants of past orders point to
  // it and its file, so earlier buyers keep their links working.
  res.status(201).json({
    digital_asset: {
      id: asset.id,
      title: asset.title,
      file_name: asset.file_name,
    },
  });
};
