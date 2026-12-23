export interface PhoneCatalogFamily {
  brand: string;
  model: string;
  modelCode?: string;
  storages: string[];
}

export interface PhoneCatalogVariant {
  key: string;
  brand: string;
  model: string;
  modelCode?: string;
  storage: string;
  name: string;
  keywords: string;
}

/**
 * Curated reference catalog of popular mobile phone models & storage variants.
 * Kept in code (not seeded into item_masters) so the shop's database only
 * contains models they actually buy, sell, or repair.
 */
export const PHONE_CATALOG_FAMILIES: PhoneCatalogFamily[] = [
  // Apple
  { brand: "Apple", model: "iPhone 18 Pro Max", storages: ["256GB", "512GB", "1TB", "2TB"] },
  { brand: "Apple", model: "iPhone 18 Pro", storages: ["256GB", "512GB", "1TB", "2TB"] },
  { brand: "Apple", model: "iPhone Fold", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone 17 Pro Max", storages: ["256GB", "512GB", "1TB", "2TB"] },
  { brand: "Apple", model: "iPhone 17 Pro", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone Air", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone 17", storages: ["256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 17e", storages: ["128GB", "256GB"] },
  { brand: "Apple", model: "iPhone 16 Pro Max", modelCode: "A3296", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone 16 Pro", modelCode: "A3293", storages: ["128GB", "256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone 16 Plus", modelCode: "A3290", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 16", modelCode: "A3287", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 16e", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 15 Pro Max", modelCode: "A3106", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone 15 Pro", modelCode: "A3102", storages: ["128GB", "256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone 15 Plus", modelCode: "A3094", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 15", modelCode: "A3090", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 14 Pro Max", modelCode: "A2894", storages: ["128GB", "256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone 14 Pro", modelCode: "A2890", storages: ["128GB", "256GB", "512GB", "1TB"] },
  { brand: "Apple", model: "iPhone 14 Plus", modelCode: "A2886", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 14", modelCode: "A2882", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 13 Pro Max", modelCode: "A2643", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 13 Pro", modelCode: "A2638", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 13", modelCode: "A2633", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 13 mini", modelCode: "A2628", storages: ["128GB", "256GB"] },
  { brand: "Apple", model: "iPhone 12 Pro Max", modelCode: "A2411", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Apple", model: "iPhone 12", modelCode: "A2403", storages: ["64GB", "128GB", "256GB"] },
  { brand: "Apple", model: "iPhone 11", modelCode: "A2221", storages: ["64GB", "128GB"] },
  { brand: "Apple", model: "iPhone SE (3rd Gen)", modelCode: "A2783", storages: ["64GB", "128GB", "256GB"] },

  // Samsung
  { brand: "Samsung", model: "Galaxy S26 Ultra", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Samsung", model: "Galaxy S26+", storages: ["256GB", "512GB"] },
  { brand: "Samsung", model: "Galaxy S26", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Samsung", model: "Galaxy Z Fold7", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Samsung", model: "Galaxy Z Flip7", storages: ["256GB", "512GB"] },
  { brand: "Samsung", model: "Galaxy S25 Ultra", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Samsung", model: "Galaxy S25+", storages: ["256GB", "512GB"] },
  { brand: "Samsung", model: "Galaxy S25", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Samsung", model: "Galaxy S25 FE", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy S24 Ultra", modelCode: "SM-S928B", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Samsung", model: "Galaxy S24+", modelCode: "SM-S926B", storages: ["256GB", "512GB"] },
  { brand: "Samsung", model: "Galaxy S24", modelCode: "SM-S921B", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy S24 FE", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy S23 Ultra", modelCode: "SM-S918B", storages: ["256GB", "512GB"] },
  { brand: "Samsung", model: "Galaxy S23", modelCode: "SM-S911B", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy S23 FE", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy Z Fold6", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Samsung", model: "Galaxy Z Flip6", storages: ["256GB", "512GB"] },
  { brand: "Samsung", model: "Galaxy A57 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A37 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A56 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A36 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A26 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A17 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A55 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A35 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A25 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A16 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A15 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy A06", storages: ["64GB", "128GB"] },
  { brand: "Samsung", model: "Galaxy M55 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy M35 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy M15 5G", storages: ["128GB"] },
  { brand: "Samsung", model: "Galaxy F55 5G", storages: ["128GB", "256GB"] },
  { brand: "Samsung", model: "Galaxy F15 5G", storages: ["128GB"] },

  // OnePlus
  { brand: "OnePlus", model: "OnePlus 15", storages: ["256GB", "512GB", "1TB"] },
  { brand: "OnePlus", model: "OnePlus 15R", storages: ["256GB", "512GB"] },
  { brand: "OnePlus", model: "OnePlus 13s", storages: ["256GB", "512GB"] },
  { brand: "OnePlus", model: "OnePlus 13", storages: ["256GB", "512GB"] },
  { brand: "OnePlus", model: "OnePlus 13R", storages: ["256GB", "512GB"] },
  { brand: "OnePlus", model: "OnePlus Nord 5", storages: ["128GB", "256GB"] },
  { brand: "OnePlus", model: "OnePlus Nord CE 5", storages: ["128GB", "256GB"] },
  { brand: "OnePlus", model: "OnePlus 12", storages: ["256GB", "512GB"] },
  { brand: "OnePlus", model: "OnePlus 12R", storages: ["128GB", "256GB"] },
  { brand: "OnePlus", model: "OnePlus 11", storages: ["128GB", "256GB"] },
  { brand: "OnePlus", model: "OnePlus 11R", storages: ["128GB", "256GB"] },
  { brand: "OnePlus", model: "OnePlus Nord 4", storages: ["128GB", "256GB"] },
  { brand: "OnePlus", model: "OnePlus Nord CE 4", storages: ["128GB", "256GB"] },
  { brand: "OnePlus", model: "OnePlus Nord CE 4 Lite", storages: ["128GB", "256GB"] },
  { brand: "OnePlus", model: "OnePlus Nord CE 3 Lite", storages: ["128GB", "256GB"] },

  // Xiaomi & Redmi & Poco
  { brand: "Xiaomi", model: "Xiaomi 17 Ultra", storages: ["512GB", "1TB"] },
  { brand: "Xiaomi", model: "Xiaomi 17", storages: ["256GB", "512GB"] },
  { brand: "Xiaomi", model: "Xiaomi 15 Ultra", storages: ["512GB"] },
  { brand: "Xiaomi", model: "Xiaomi 15", storages: ["256GB", "512GB"] },
  { brand: "Xiaomi", model: "Xiaomi 14 Ultra", storages: ["512GB"] },
  { brand: "Xiaomi", model: "Xiaomi 14", storages: ["512GB"] },
  { brand: "Xiaomi", model: "Xiaomi 14 CIVI", storages: ["256GB", "512GB"] },
  { brand: "Redmi", model: "Redmi Note 15 Pro+ 5G", storages: ["256GB", "512GB"] },
  { brand: "Redmi", model: "Redmi Note 15 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Redmi", model: "Redmi Note 15 5G", storages: ["128GB", "256GB"] },
  { brand: "Redmi", model: "Redmi 15 5G", storages: ["128GB", "256GB"] },
  { brand: "Redmi", model: "Redmi Note 14 Pro+ 5G", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Redmi", model: "Redmi Note 14 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Redmi", model: "Redmi Note 14 5G", storages: ["128GB", "256GB"] },
  { brand: "Redmi", model: "Redmi Note 13 Pro+ 5G", storages: ["256GB", "512GB"] },
  { brand: "Redmi", model: "Redmi Note 13 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Redmi", model: "Redmi Note 13 5G", storages: ["128GB", "256GB"] },
  { brand: "Redmi", model: "Redmi 13 5G", storages: ["128GB"] },
  { brand: "Redmi", model: "Redmi 13C 5G", storages: ["128GB", "256GB"] },
  { brand: "Redmi", model: "Redmi 14C 5G", storages: ["64GB", "128GB"] },
  { brand: "Redmi", model: "Redmi A3", storages: ["64GB", "128GB"] },
  { brand: "Poco", model: "POCO F7 Ultra", storages: ["256GB", "512GB"] },
  { brand: "Poco", model: "POCO F7 Pro", storages: ["256GB", "512GB"] },
  { brand: "Poco", model: "POCO F7", storages: ["256GB", "512GB"] },
  { brand: "Poco", model: "POCO X7 Pro 5G", storages: ["256GB", "512GB"] },
  { brand: "Poco", model: "POCO X7 5G", storages: ["128GB", "256GB"] },
  { brand: "Poco", model: "POCO M7 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Poco", model: "POCO F6 5G", storages: ["256GB", "512GB"] },
  { brand: "Poco", model: "POCO X6 Pro 5G", storages: ["256GB", "512GB"] },
  { brand: "Poco", model: "POCO X6 5G", storages: ["256GB", "512GB"] },
  { brand: "Poco", model: "POCO M6 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Poco", model: "POCO C65", storages: ["128GB", "256GB"] },

  // Vivo & iQOO
  { brand: "Vivo", model: "vivo X300 Pro", storages: ["256GB", "512GB"] },
  { brand: "Vivo", model: "vivo X300", storages: ["256GB", "512GB"] },
  { brand: "Vivo", model: "vivo X200 Pro", storages: ["512GB"] },
  { brand: "Vivo", model: "vivo X200", storages: ["256GB", "512GB"] },
  { brand: "Vivo", model: "vivo X100 Pro", storages: ["512GB"] },
  { brand: "Vivo", model: "vivo V60", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Vivo", model: "vivo V50 Pro", storages: ["256GB", "512GB"] },
  { brand: "Vivo", model: "vivo V50", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Vivo", model: "vivo V40 Pro", storages: ["256GB", "512GB"] },
  { brand: "Vivo", model: "vivo V40", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Vivo", model: "vivo V40e", storages: ["128GB", "256GB"] },
  { brand: "Vivo", model: "vivo V30 Pro", storages: ["256GB", "512GB"] },
  { brand: "Vivo", model: "vivo V30", storages: ["128GB", "256GB"] },
  { brand: "Vivo", model: "vivo T4 5G", storages: ["128GB", "256GB"] },
  { brand: "Vivo", model: "vivo T4x 5G", storages: ["128GB", "256GB"] },
  { brand: "Vivo", model: "vivo T3 Ultra", storages: ["128GB", "256GB"] },
  { brand: "Vivo", model: "vivo T3 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Vivo", model: "vivo T3 5G", storages: ["128GB", "256GB"] },
  { brand: "Vivo", model: "vivo T3x 5G", storages: ["128GB", "256GB"] },
  { brand: "Vivo", model: "vivo Y200 Pro 5G", storages: ["128GB"] },
  { brand: "Vivo", model: "vivo Y28 5G", storages: ["128GB"] },
  { brand: "Vivo", model: "vivo Y18", storages: ["64GB", "128GB"] },
  { brand: "iQOO", model: "iQOO 15", storages: ["256GB", "512GB"] },
  { brand: "iQOO", model: "iQOO 13", storages: ["256GB", "512GB"] },
  { brand: "iQOO", model: "iQOO 12", storages: ["256GB", "512GB"] },
  { brand: "iQOO", model: "iQOO Neo 10", storages: ["128GB", "256GB"] },
  { brand: "iQOO", model: "iQOO Neo 9 Pro", storages: ["128GB", "256GB"] },
  { brand: "iQOO", model: "iQOO Z10 5G", storages: ["128GB", "256GB"] },
  { brand: "iQOO", model: "iQOO Z9s Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "iQOO", model: "iQOO Z9 5G", storages: ["128GB", "256GB"] },
  { brand: "iQOO", model: "iQOO Z9x 5G", storages: ["128GB"] },

  // Oppo
  { brand: "Oppo", model: "OPPO Find X9 Pro", storages: ["512GB"] },
  { brand: "Oppo", model: "OPPO Find X9", storages: ["256GB", "512GB"] },
  { brand: "Oppo", model: "OPPO Find X8 Pro", storages: ["512GB"] },
  { brand: "Oppo", model: "OPPO Find X8", storages: ["256GB", "512GB"] },
  { brand: "Oppo", model: "OPPO Reno15 Pro 5G", storages: ["256GB", "512GB"] },
  { brand: "Oppo", model: "OPPO Reno15 5G", storages: ["256GB", "512GB"] },
  { brand: "Oppo", model: "OPPO Reno14 Pro 5G", storages: ["256GB", "512GB"] },
  { brand: "Oppo", model: "OPPO Reno14 5G", storages: ["256GB", "512GB"] },
  { brand: "Oppo", model: "OPPO Reno13 Pro 5G", storages: ["256GB", "512GB"] },
  { brand: "Oppo", model: "OPPO Reno13 5G", storages: ["128GB", "256GB"] },
  { brand: "Oppo", model: "OPPO F29 Pro+ 5G", storages: ["128GB", "256GB"] },
  { brand: "Oppo", model: "OPPO F29 5G", storages: ["128GB", "256GB"] },
  { brand: "Oppo", model: "OPPO Reno12 Pro 5G", storages: ["256GB", "512GB"] },
  { brand: "Oppo", model: "OPPO Reno12 5G", storages: ["256GB"] },
  { brand: "Oppo", model: "OPPO Reno11 Pro 5G", storages: ["256GB"] },
  { brand: "Oppo", model: "OPPO F27 Pro+ 5G", storages: ["128GB", "256GB"] },
  { brand: "Oppo", model: "OPPO F27 5G", storages: ["128GB", "256GB"] },
  { brand: "Oppo", model: "OPPO A3 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Oppo", model: "OPPO A3x 5G", storages: ["64GB", "128GB"] },
  { brand: "Oppo", model: "OPPO K12x 5G", storages: ["128GB", "256GB"] },

  // Realme
  { brand: "Realme", model: "realme GT 8 Pro", storages: ["256GB", "512GB"] },
  { brand: "Realme", model: "realme GT 7 Pro", storages: ["256GB", "512GB"] },
  { brand: "Realme", model: "realme 15 Pro+ 5G", storages: ["256GB", "512GB"] },
  { brand: "Realme", model: "realme 15 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme 15 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme 14 Pro+ 5G", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Realme", model: "realme 14 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme P3 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme Narzo 80 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme GT 6", storages: ["256GB", "512GB"] },
  { brand: "Realme", model: "realme GT 6T", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Realme", model: "realme 13 Pro+ 5G", storages: ["256GB", "512GB"] },
  { brand: "Realme", model: "realme 13 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme 13+ 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme P2 Pro 5G", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Realme", model: "realme P1 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme Narzo 70 Pro 5G", storages: ["128GB", "256GB"] },
  { brand: "Realme", model: "realme C65 5G", storages: ["64GB", "128GB"] },

  // Motorola
  { brand: "Motorola", model: "Motorola Edge 60 Ultra", storages: ["512GB"] },
  { brand: "Motorola", model: "Motorola Edge 60 Pro", storages: ["256GB", "512GB"] },
  { brand: "Motorola", model: "Motorola Edge 60 Fusion", storages: ["128GB", "256GB"] },
  { brand: "Motorola", model: "Moto G96 5G", storages: ["128GB", "256GB"] },
  { brand: "Motorola", model: "Moto G86 5G", storages: ["128GB", "256GB"] },
  { brand: "Motorola", model: "Moto G56 5G", storages: ["128GB", "256GB"] },
  { brand: "Motorola", model: "Motorola Edge 50 Ultra", storages: ["512GB"] },
  { brand: "Motorola", model: "Motorola Edge 50 Pro", storages: ["256GB"] },
  { brand: "Motorola", model: "Motorola Edge 50 Fusion", storages: ["128GB", "256GB"] },
  { brand: "Motorola", model: "Motorola Edge 50 Neo", storages: ["256GB"] },
  { brand: "Motorola", model: "Moto G85 5G", storages: ["128GB", "256GB"] },
  { brand: "Motorola", model: "Moto G64 5G", storages: ["128GB", "256GB"] },
  { brand: "Motorola", model: "Moto G45 5G", storages: ["128GB"] },
  { brand: "Motorola", model: "Moto G35 5G", storages: ["128GB"] },

  // Google
  { brand: "Google", model: "Pixel 11 Pro Fold", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Google", model: "Pixel 11 Pro XL", storages: ["256GB", "512GB", "1TB"] },
  { brand: "Google", model: "Pixel 11 Pro", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Google", model: "Pixel 11", storages: ["128GB", "256GB"] },
  { brand: "Google", model: "Pixel 10 Pro Fold", storages: ["256GB", "512GB"] },
  { brand: "Google", model: "Pixel 10 Pro XL", storages: ["256GB", "512GB"] },
  { brand: "Google", model: "Pixel 10 Pro", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Google", model: "Pixel 10", storages: ["128GB", "256GB"] },
  { brand: "Google", model: "Pixel 10a", storages: ["128GB", "256GB"] },
  { brand: "Google", model: "Pixel 9a", storages: ["128GB", "256GB"] },
  { brand: "Google", model: "Pixel 9 Pro XL", storages: ["256GB", "512GB"] },
  { brand: "Google", model: "Pixel 9 Pro", storages: ["256GB"] },
  { brand: "Google", model: "Pixel 9", storages: ["256GB"] },
  { brand: "Google", model: "Pixel 8a", storages: ["128GB", "256GB"] },
  { brand: "Google", model: "Pixel 8", storages: ["128GB", "256GB"] },
  { brand: "Google", model: "Pixel 7a", storages: ["128GB"] },

  // Nothing
  { brand: "Nothing", model: "Nothing Phone (4a)", storages: ["128GB", "256GB"] },
  { brand: "Nothing", model: "Nothing Phone (4b)", storages: ["128GB", "256GB"] },
  { brand: "Nothing", model: "Nothing Phone (3)", storages: ["256GB", "512GB"] },
  { brand: "Nothing", model: "Nothing Phone (3a) Pro", storages: ["128GB", "256GB"] },
  { brand: "Nothing", model: "Nothing Phone (3a)", storages: ["128GB", "256GB"] },
  { brand: "Nothing", model: "CMF Phone 2 Pro", storages: ["128GB", "256GB"] },
  { brand: "Nothing", model: "Nothing Phone (2)", storages: ["128GB", "256GB", "512GB"] },
  { brand: "Nothing", model: "Nothing Phone (2a) Plus", storages: ["256GB"] },
  { brand: "Nothing", model: "Nothing Phone (2a)", storages: ["128GB", "256GB"] },
  { brand: "Nothing", model: "CMF Phone 1", storages: ["128GB"] },

  // Nokia / HMD & Budget
  { brand: "Nokia", model: "Nokia G42 5G", storages: ["128GB"] },
  { brand: "Nokia", model: "Nokia 105 (Feature Phone)", storages: ["4MB"] },
  { brand: "Nokia", model: "Nokia 110 4G", storages: ["128MB"] },
  { brand: "Tecno", model: "TECNO Camon 30 5G", storages: ["256GB", "512GB"] },
  { brand: "Tecno", model: "TECNO POVA 6 Pro 5G", storages: ["256GB"] },
  { brand: "Infinix", model: "Infinix GT 20 Pro", storages: ["256GB"] },
  { brand: "Infinix", model: "Infinix Note 40 Pro 5G", storages: ["256GB"] },
  { brand: "Lava", model: "Lava Agni 3 5G", storages: ["128GB", "256GB"] },
  { brand: "Lava", model: "Lava Blaze Curve 5G", storages: ["128GB", "256GB"] },
];

export const PHONE_CATALOG_VARIANTS: PhoneCatalogVariant[] =
  PHONE_CATALOG_FAMILIES.flatMap((fam) =>
    fam.storages.map((storage) => {
      const name = `${fam.model} ${storage}`;
      const key = `${fam.brand}|${fam.model}|${storage}`;
      return {
        key,
        brand: fam.brand,
        model: fam.model,
        modelCode: fam.modelCode,
        storage,
        name,
        keywords: `${fam.brand} ${fam.model} ${storage} ${fam.modelCode ?? ""}`.trim(),
      };
    })
  );

export function findCatalogVariant(key: string): PhoneCatalogVariant | undefined {
  return PHONE_CATALOG_VARIANTS.find((v) => v.key === key);
}
