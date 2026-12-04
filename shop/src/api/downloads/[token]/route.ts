import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";

import { DIGITAL_PRODUCT_MODULE } from "../../../modules/digital-product";
import type DigitalProductModuleService from "../../../modules/digital-product/service";

const EXPIRED_PAGE = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>Gazmatek</title></head>
<body style="font-family:Arial,sans-serif;max-width:520px;margin:60px auto;text-align:center">
<h1>Lien expiré / Link expired</h1>
<p>Ce lien de téléchargement n'est plus valide. Réponds à ton email de commande et on t'en renvoie un.</p>
<p>This download link is no longer valid. Reply to your order email and we will send you a new one.</p>
</body></html>`;

/**
 * Emailed download link. Outside /store on purpose: a link opened from a
 * mailbox cannot send the publishable API key header. The token is the only
 * credential; it is checked, counted, then the browser is sent to a signed
 * URL valid for a few minutes.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const digital = req.scope.resolve<DigitalProductModuleService>(
    DIGITAL_PRODUCT_MODULE,
  );

  try {
    const url = await digital.redeem(String(req.params.token));
    res.setHeader("Cache-Control", "no-store");
    res.redirect(302, url);
  } catch (error) {
    if (error instanceof MedusaError && error.type === MedusaError.Types.NOT_FOUND) {
      res.status(404).type("html").send(EXPIRED_PAGE);
      return;
    }
    throw error;
  }
};
