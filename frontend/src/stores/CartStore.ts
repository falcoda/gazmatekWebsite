import type { HttpTypes } from "@medusajs/types";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AppLanguage } from "@/i18n/config";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import { shopClient } from "@/Utils/Services/Shop/shopClient";

const CART_STORAGE_KEY = "gazmatek-cart";
const HTTP_NOT_FOUND = 404;

/** The store API answered 404: the cart is gone for good. */
const isNotFound = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "status" in error &&
  error.status === HTTP_NOT_FOUND;

interface CartState {
  cartId: string | null;
  cart: HttpTypes.StoreCart | null;
  region: HttpTypes.StoreRegion | null;
  isLoading: boolean;
  loadRegion: () => Promise<HttpTypes.StoreRegion | null>;
  refresh: () => Promise<HttpTypes.StoreCart | null>;
  addItem: (
    variantId: string,
    quantity: number,
    language: AppLanguage,
  ) => Promise<void>;
  updateItem: (lineId: string, quantity: number) => Promise<void>;
  removeItem: (lineId: string) => Promise<void>;
  setCart: (cart: HttpTypes.StoreCart) => void;
  clear: () => void;
}

/**
 * Webshop cart. Only the cart id is persisted (localStorage): the cart itself
 * always comes from Medusa, so prices and stock are never stale. The shop has
 * a single EUR region, loaded once.
 */
export const useCartStore = create<CartState>()(
  persist(
    (set, get) => {
      const ensureCart = async (
        language: AppLanguage,
      ): Promise<HttpTypes.StoreCart> => {
        const existing = get().cart ?? (await get().refresh());

        if (existing && !existing.completed_at) {
          return existing;
        }

        const region = await get().loadRegion();
        const { cart } = await shopClient.store.cart.create({
          region_id: region?.id,
          metadata: { language },
        });
        loggerService.info(LogTag.STORE, "CartStore: cart created");
        set({ cartId: cart.id, cart });

        return cart;
      };

      return {
        cartId: null,
        cart: null,
        region: null,
        isLoading: false,

        loadRegion: async () => {
          const current = get().region;

          if (current) {
            return current;
          }

          const { regions } = await shopClient.store.region.list({ limit: 1 });
          const region = regions[0] ?? null;
          set({ region });

          return region;
        },

        refresh: async () => {
          const { cartId } = get();

          if (!cartId) {
            return null;
          }

          try {
            const { cart } = await shopClient.store.cart.retrieve(cartId);

            if (cart.completed_at) {
              set({ cartId: null, cart: null });

              return null;
            }

            set({ cart });

            return cart;
          } catch (error) {
            // Only a cart the server no longer knows is dropped; a network
            // blip or a restarting server must not empty the buyer's cart.
            if (isNotFound(error)) {
              loggerService.warn(LogTag.STORE, "CartStore: cart lost", error);
              set({ cartId: null, cart: null });
            } else {
              loggerService.error(
                LogTag.STORE,
                "CartStore: refresh failed",
                error,
              );
            }

            return null;
          }
        },

        addItem: async (variantId, quantity, language) => {
          set({ isLoading: true });

          try {
            const cart = await ensureCart(language);
            const { cart: updated } =
              await shopClient.store.cart.createLineItem(cart.id, {
                variant_id: variantId,
                quantity,
              });
            loggerService.info(LogTag.STORE, "CartStore: item added");
            set({ cart: updated });
          } finally {
            set({ isLoading: false });
          }
        },

        updateItem: async (lineId, quantity) => {
          const { cartId } = get();

          if (!cartId) {
            return;
          }

          set({ isLoading: true });

          try {
            const { cart } = await shopClient.store.cart.updateLineItem(
              cartId,
              lineId,
              { quantity },
            );
            set({ cart });
          } finally {
            set({ isLoading: false });
          }
        },

        removeItem: async (lineId) => {
          const { cartId } = get();

          if (!cartId) {
            return;
          }

          set({ isLoading: true });

          try {
            await shopClient.store.cart.deleteLineItem(cartId, lineId);
            await get().refresh();
          } finally {
            set({ isLoading: false });
          }
        },

        setCart: (cart) => {
          set({ cart, cartId: cart.id });
        },

        clear: () => {
          loggerService.info(LogTag.STORE, "CartStore: clear");
          set({ cartId: null, cart: null });
        },
      };
    },
    {
      name: CART_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ cartId: state.cartId }),
    },
  ),
);

/** Number of articles in the cart, for the cart badge. */
export const selectCartCount = (state: CartState): number =>
  (state.cart?.items ?? []).reduce((sum, item) => sum + item.quantity, 0);
