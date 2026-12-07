import { MARKET_STEP, type MarketProduct, type ProductDetail, summarizeVariants } from '@afrisime/shared';

/**
 * Marché local d'EXEMPLE (mode démo de l'app) : produits vendus au montant. Non insérés dans la
 * base : en vrai, l'équipe les crée dans le back-office (format « Marché local »).
 */
const SEED: { slug: string; name: string; unit: string; minAmount: number; description: string }[] = [
  { slug: 'gombo', name: 'Gombo', unit: 'le tas', minAmount: 100, description: 'Gombo frais du marché, pour la sauce gombo.' },
  { slug: 'ademe', name: 'Adémè', unit: 'la botte', minAmount: 100, description: 'Feuilles d’adémè (corète) fraîches.' },
  { slug: 'gboma', name: 'Gboma', unit: 'la botte', minAmount: 100, description: 'Feuilles de gboma pour le gboma dessi.' },
  { slug: 'voanzou', name: 'Voanzou', unit: 'le bol', minAmount: 200, description: 'Pois de terre (voandzou), secs.' },
  { slug: 'piment-frais', name: 'Piment frais', unit: 'le tas', minAmount: 50, description: 'Piment frais, rouge et vert.' },
  { slug: 'tomate-fraiche', name: 'Tomate fraîche', unit: 'le tas', minAmount: 100, description: 'Tomates du marché, mûres.' },
];

const COLOR = '#4f8a2b';

export const mockMarketProducts: ProductDetail[] = SEED.map((p, i) => {
  const variants = [
    {
      id: `var_marche_${p.slug}`,
      sku: `MARCHE-${p.slug.toUpperCase()}`,
      label: p.unit,
      packaging: 'marché',
      price: MARKET_STEP,
      compareAtPrice: null,
      availability: 'available' as const,
      leadTimeDays: null,
      minQuantity: p.minAmount / MARKET_STEP,
      isPro: false,
      pricing: 'amount' as const,
    },
  ];
  return {
    id: `prd_marche_${i}`,
    slug: p.slug,
    name: p.name,
    brand: 'Marché local',
    origin: 'local',
    imageUrl: null,
    badges: [],
    ...summarizeVariants(variants),
    priceRange: null,
    color: COLOR,
    description: p.description,
    categoryId: 'marche-local',
    images: [],
    variants,
    related: [],
  };
});

/** Vue « Marché local » des produits d'exemple (même calcul que GET /v1/market). */
export const mockMarket: MarketProduct[] = mockMarketProducts.flatMap((p) =>
  p.variants.map((v) => ({
    id: v.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    imageUrl: p.imageUrl,
    color: p.color,
    variantId: v.id,
    unitHint: v.label,
    minAmount: v.minQuantity * MARKET_STEP,
    available: v.availability === 'available',
  })),
);
