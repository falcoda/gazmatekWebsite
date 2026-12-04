import { ModuleProvider, Modules } from "@medusajs/framework/utils";

import MolliePaymentProviderService from "./service";

export default ModuleProvider(Modules.PAYMENT, {
  services: [MolliePaymentProviderService],
});
