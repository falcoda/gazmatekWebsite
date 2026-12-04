/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public URL of the Medusa store API (e.g. https://shop-api.gazmatek.com). */
  readonly VITE_MEDUSA_BACKEND_URL?: string;
  /** Medusa publishable API key of the webshop sales channel (pk_...). */
  readonly VITE_MEDUSA_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Google Consent Mode / gtag global
interface Window {
  gtag: (...args: unknown[]) => void;
  dataLayer: unknown[];
}
