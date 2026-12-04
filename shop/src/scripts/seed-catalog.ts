import { readFile } from "node:fs/promises";
import path from "node:path";

import type { ExecArgs } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils";
import {
  createInventoryLevelsWorkflow,
  createProductsWorkflow,
  deleteProductsWorkflow,
  uploadFilesWorkflow,
} from "@medusajs/medusa/core-flows";

/**
 * Demo catalogue (`npm run seed:catalog`), run after `npm run seed`:
 * 20 published products (clothing, accessories, records, one digital
 * release) with their photos from ./catalog-images, uploaded to the media
 * bucket. Products whose handle already exists are skipped, so the script
 * can run again; the two draft demo products of the base seed are removed.
 *
 * Prices, stock and copy are placeholders to adjust in the admin (/app).
 */

const IMAGES_DIR = path.join(process.cwd(), "src/scripts/catalog-images");
const DEMO_HANDLES = ["gazmatek-t-shirt", "gazmatek-digital-release"];
const STOCK_PER_VARIANT = 25;
const CLOTHING_SIZES = ["S", "M", "L", "XL", "XXL"];

interface CatalogItem {
  handle: string;
  image: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  price: number;
  sku: string;
  /** Size option for clothing; one "Unique" variant otherwise. */
  sizes?: string[];
  digital?: boolean;
}

const CATALOG: CatalogItem[] = [
  {
    handle: "hoodie-logo",
    image: "hoodie-logo",
    title: "Hoodie Logo",
    titleEn: "Logo hoodie",
    description:
      "Le hoodie noir du crew, masque et lettrage Gazmatek en grand sur la poitrine. Molleton épais, poche kangourou, capuche doublée.",
    descriptionEn:
      "The crew's black hoodie, with the Gazmatek mask and lettering large across the chest. Heavy fleece, kangaroo pocket, lined hood.",
    price: 55,
    sku: "GZK-HOOD-LOGO",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "hoodie-masque-dos",
    image: "hoodie-masque-dos",
    title: "Hoodie Masque dos",
    titleEn: "Back mask hoodie",
    description:
      "Gris anthracite, le masque imprimé en très grand dans le dos. Celui qu'on repère de loin devant le mur de son.",
    descriptionEn:
      "Anthracite grey, with the mask printed very large on the back. The one people spot from across the floor.",
    price: 60,
    sku: "GZK-HOOD-BACK",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "zip-gazmatek-system",
    image: "zip-hoodie",
    title: "Zip Gazmatek System",
    titleEn: "Gazmatek System zip hoodie",
    description:
      "Hoodie zippé noir, petit masque sur le cœur et « Gazmatek System » le long de la manche. Facile à ouvrir quand ça chauffe.",
    descriptionEn:
      'Black zip hoodie, small mask over the heart and "Gazmatek System" down the sleeve. Easy to open when the room heats up.',
    price: 65,
    sku: "GZK-ZIP",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "sweat-typo",
    image: "sweat-typo",
    title: "Sweat Typo",
    titleEn: "Lettering sweatshirt",
    description:
      "Sweat col rond noir avec le lettrage Gazmatek abîmé sur toute la largeur. Sobre, chaud, se porte partout.",
    descriptionEn:
      "Black crewneck with the distressed Gazmatek lettering across the chest. Plain, warm, goes with everything.",
    price: 45,
    sku: "GZK-CREW-TYPO",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "t-shirt-logo",
    image: "t-shirt-logo",
    title: "T-shirt Logo",
    titleEn: "Logo t-shirt",
    description: "Le basique : t-shirt noir, petit masque imprimé sur le cœur.",
    descriptionEn:
      "The basic: black t-shirt, small mask printed over the heart.",
    price: 25,
    sku: "GZK-TEE-LOGO",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "t-shirt-masque-blanc",
    image: "t-shirt-masque-blanc",
    title: "T-shirt Masque blanc",
    titleEn: "White mask t-shirt",
    description:
      "T-shirt blanc, masque et lettrage imprimés en noir en grand format.",
    descriptionEn: "White t-shirt, mask and lettering printed large in black.",
    price: 25,
    sku: "GZK-TEE-WHITE",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "t-shirt-sound-system",
    image: "t-shirt-sound-system",
    title: "T-shirt Sound System",
    titleEn: "Sound System t-shirt",
    description:
      "Gris délavé, un mur de son surmonté du masque. Pour celles et ceux qui montent les enceintes avant la teuf.",
    descriptionEn:
      "Washed grey, a speaker stack topped with the mask. For the ones who set up the rig before the party.",
    price: 28,
    sku: "GZK-TEE-SOUND",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "t-shirt-crew",
    image: "t-shirt-crew",
    title: "T-shirt Crew",
    titleEn: "Crew t-shirt",
    description:
      "T-shirt noir, « CREW » en grand dans le dos, « Since 2016 » en dessous.",
    descriptionEn:
      'Black t-shirt, "CREW" large on the back with "Since 2016" underneath.',
    price: 25,
    sku: "GZK-TEE-CREW",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "manches-longues-free-party",
    image: "longsleeve-free-party",
    title: "Manches longues Free Party",
    titleEn: "Free Party long sleeve",
    description:
      "T-shirt manches longues noir, masque et « Free Party » sur la poitrine. Pour les nuits fraîches en extérieur.",
    descriptionEn:
      'Black long-sleeve tee, mask and "Free Party" on the chest. For cold nights outdoors.',
    price: 32,
    sku: "GZK-LS-FREE",
    sizes: CLOTHING_SIZES,
  },
  {
    handle: "casquette-brodee",
    image: "casquette",
    title: "Casquette brodée",
    titleEn: "Embroidered cap",
    description:
      "Casquette six panneaux noire, masque brodé en relief sur le devant. Réglable à l'arrière.",
    descriptionEn:
      "Black six-panel cap with the mask embroidered on the front. Adjustable strap at the back.",
    price: 25,
    sku: "GZK-CAP",
  },
  {
    handle: "bonnet",
    image: "bonnet",
    title: "Bonnet",
    titleEn: "Beanie",
    description:
      "Bonnet côtelé noir à revers, petite étiquette tissée au masque.",
    descriptionEn:
      "Black ribbed beanie with a cuff and a small woven mask label.",
    price: 18,
    sku: "GZK-BEANIE",
  },
  {
    handle: "tote-bag",
    image: "tote-bag",
    title: "Tote bag",
    titleEn: "Tote bag",
    description:
      "Tote bag en toile noire épaisse, logo complet imprimé. Assez grand pour tes vinyles.",
    descriptionEn:
      "Heavy black canvas tote with the full logo printed. Big enough for your records.",
    price: 15,
    sku: "GZK-TOTE",
  },
  {
    handle: "porte-cle-masque",
    image: "porte-cle-masque",
    title: "Porte-clé Masque",
    titleEn: "Mask keyring",
    description: "Porte-clé en métal découpé à la forme du masque, émail noir.",
    descriptionEn: "Metal keyring cut to the shape of the mask, black enamel.",
    price: 8,
    sku: "GZK-KEY-MASK",
  },
  {
    handle: "porte-cle-decapsuleur",
    image: "porte-cle-decapsuleur",
    title: "Porte-clé décapsuleur",
    titleEn: "Bottle opener keyring",
    description:
      "Décapsuleur en métal noir mat, masque gravé. Toujours dans ta poche quand il faut.",
    descriptionEn:
      "Matte black metal bottle opener with the mask engraved. Always in your pocket when you need it.",
    price: 7,
    sku: "GZK-KEY-OPENER",
  },
  {
    handle: "bouchons-oreilles",
    image: "bouchons-oreilles",
    title: "Bouchons d'oreilles",
    titleEn: "Earplugs",
    description:
      "Bouchons réutilisables à filtre, avec leur boîte en alu gravée. Tu entends toujours la musique, tes oreilles te remercient le lendemain.",
    descriptionEn:
      "Reusable filtered earplugs with an engraved aluminium case. You still hear the music, and your ears thank you the next day.",
    price: 12,
    sku: "GZK-EARPLUGS",
  },
  {
    handle: "pack-stickers",
    image: "stickers",
    title: "Pack de stickers",
    titleEn: "Sticker pack",
    description:
      "Six stickers vinyle découpés : masque blanc, masque bleu, lettrage, Sound System, Free Party.",
    descriptionEn:
      "Six die-cut vinyl stickers: white mask, blue mask, lettering, Sound System, Free Party.",
    price: 5,
    sku: "GZK-STICKERS",
  },
  {
    handle: "slipmats",
    image: "slipmats",
    title: "Slipmats (la paire)",
    titleEn: "Slipmats (pair)",
    description: "Deux feutrines noires pour platines vinyle, logo imprimé.",
    descriptionEn: "Two black felt slipmats for turntables, logo printed.",
    price: 20,
    sku: "GZK-SLIPMATS",
  },
  {
    handle: "vinyle-vol-1",
    image: "vinyle-vol-1",
    title: "Vinyle Gazmatek Vol. 1",
    titleEn: "Gazmatek Vol. 1 vinyl",
    description: 'Maxi 12" noir sous pochette noire. Tracklist à venir.',
    descriptionEn: 'Black 12" record in a black sleeve. Tracklist coming soon.',
    price: 20,
    sku: "GZK-VINYL-001",
  },
  {
    handle: "vinyle-vol-2",
    image: "vinyle-vol-2",
    title: "Vinyle Gazmatek Vol. 2 (bleu)",
    titleEn: "Gazmatek Vol. 2 vinyl (blue)",
    description:
      'Maxi 12" en vinyle bleu translucide, pochette blanche. Tracklist à venir.',
    descriptionEn:
      'Translucent blue 12" record in a white sleeve. Tracklist coming soon.',
    price: 22,
    sku: "GZK-VINYL-002",
  },
  {
    handle: "gazmatek-vol-1-digital",
    image: "vinyle-vol-1",
    title: "Gazmatek Vol. 1 (digital)",
    titleEn: "Gazmatek Vol. 1 (digital)",
    description:
      "La version digitale du Vol. 1, à télécharger dès le paiement.",
    descriptionEn:
      "The digital version of Vol. 1, to download as soon as you pay.",
    price: 8,
    sku: "GZK-DIGITAL-001",
    digital: true,
  },
];

export default async function seedCatalog({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const productModule = container.resolve(Modules.PRODUCT);
  const fulfillment = container.resolve(Modules.FULFILLMENT);
  const salesChannels = container.resolve(Modules.SALES_CHANNEL);
  const stores = container.resolve(Modules.STORE);

  const [store] = await stores.listStores();
  const locationId = store?.default_location_id;
  const [channel] = await salesChannels.listSalesChannels({
    name: "Default Sales Channel",
  });
  const [profile] = await fulfillment.listShippingProfiles({ type: "default" });

  if (!locationId || !channel || !profile) {
    throw new Error("Seed catalog: run `npm run seed` first.");
  }

  const demos = await productModule.listProducts({ handle: DEMO_HANDLES });
  if (demos.length > 0) {
    logger.info(`Seed catalog: removing ${demos.length} demo product(s)...`);
    await deleteProductsWorkflow(container).run({
      input: { ids: demos.map((product) => product.id) },
    });
  }

  const existing = new Set(
    (
      await productModule.listProducts(
        { handle: CATALOG.map((item) => item.handle) },
        { select: ["handle"] },
      )
    ).map((product) => product.handle),
  );
  const missing = CATALOG.filter((item) => !existing.has(item.handle));

  if (missing.length === 0) {
    logger.info("Seed catalog: every product already exists, nothing to do.");
    return;
  }

  const imageNames = [...new Set(missing.map((item) => item.image))];
  logger.info(`Seed catalog: uploading ${imageNames.length} image(s)...`);
  const { result: uploaded } = await uploadFilesWorkflow(container).run({
    input: {
      files: await Promise.all(
        imageNames.map(async (name) => ({
          filename: `${name}.jpg`,
          mimeType: "image/jpeg",
          content: (
            await readFile(path.join(IMAGES_DIR, `${name}.jpg`))
          ).toString("base64"),
          access: "public" as const,
        })),
      ),
    },
  });
  const imageUrl = new Map(
    imageNames.map((name, index) => [name, uploaded[index].url]),
  );

  logger.info(`Seed catalog: creating ${missing.length} product(s)...`);
  await createProductsWorkflow(container).run({
    input: {
      products: missing.map((item) => {
        const url = imageUrl.get(item.image) ?? "";
        const values = item.sizes ?? [item.digital ? "Digital" : "Unique"];
        const optionTitle = item.sizes ? "Taille" : "Format";

        return {
          title: item.title,
          handle: item.handle,
          description: item.description,
          status: ProductStatus.PUBLISHED,
          thumbnail: url,
          images: [{ url }],
          // The storefront reads the English copy from these keys and the
          // `digital` flag to announce the download by email.
          metadata: {
            title_en: item.titleEn,
            description_en: item.descriptionEn,
            ...(item.digital ? { digital: true } : {}),
          },
          // A digital product has no shipping profile and no stock: it
          // never asks for a shipping method at checkout.
          ...(item.digital ? {} : { shipping_profile_id: profile.id }),
          options: [{ title: optionTitle, values }],
          variants: values.map((value) => ({
            title: value,
            sku: item.sizes ? `${item.sku}-${value}` : item.sku,
            options: { [optionTitle]: value },
            manage_inventory: !item.digital,
            prices: [{ amount: item.price, currency_code: "eur" }],
          })),
          sales_channels: [{ id: channel.id }],
        };
      }),
    },
  });

  // Every new inventory item gets its stock at the shop's location.
  const { data: items } = await query.graph({
    entity: "inventory_item",
    fields: ["id", "location_levels.id"],
  });
  const unstocked = items.filter(
    (item) => (item.location_levels ?? []).length === 0,
  );
  if (unstocked.length > 0) {
    await createInventoryLevelsWorkflow(container).run({
      input: {
        inventory_levels: unstocked.map((item) => ({
          location_id: locationId,
          inventory_item_id: item.id,
          stocked_quantity: STOCK_PER_VARIANT,
        })),
      },
    });
  }

  logger.info(
    `Seed catalog done: ${missing.length} product(s), ${unstocked.length} stock level(s).`,
  );
}
