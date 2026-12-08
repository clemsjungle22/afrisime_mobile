import { z } from 'zod';
import { MAX_LINE_QUANTITY } from './cart';
import { HexColor, MediaUrl } from './catalog';
import { formatFCFA } from './money';
import { editDistance, normalize } from './searchEngine';

/**
 * Marché local : produits du marché (adémè, gombo, gboma, voanzou…) vendus AU MONTANT, comme au
 * marché (« donne-moi du gombo pour 200 F »). Le client choisit le montant ; il n'y a pas de prix
 * unitaire affiché.
 *
 * Mise en œuvre : un produit du marché a un format au montant, dont le prix unitaire vaut un PALIER
 * (25 F) et la quantité le nombre de paliers. 200 F de gombo = 8 × 25 F. Panier, commande,
 * paiement, codes promo et points marchent ainsi sans cas particulier ; seul l'affichage change.
 */

/** Palier des montants (les pièces courantes) : 25, 50, 75, 100 F… */
export const MARKET_STEP = 25;
/** Montant maximal d'une ligne (quantité maximale × palier). */
export const MARKET_MAX_AMOUNT = MAX_LINE_QUANTITY * MARKET_STEP;
/** Montants proposés en un geste sur la fiche (ceux sous le minimum du produit sont masqués). */
export const MARKET_QUICK_AMOUNTS = [100, 200, 300, 500, 1000] as const;

/** Montant → quantité de paliers (le montant doit être valide). */
export const marketQuantity = (amount: number) => Math.round(amount / MARKET_STEP);
/** Quantité de paliers → montant. */
export const marketAmount = (quantity: number) => quantity * MARKET_STEP;

/** Message d'erreur pour un montant saisi, ou null s'il est valide. */
export function marketAmountError(amount: number, minAmount: number): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return 'Indiquez un montant.';
  if (!Number.isInteger(amount) || amount % MARKET_STEP !== 0)
    return `Le montant doit être un multiple de ${MARKET_STEP} F (ex. ${formatFCFA(Math.max(minAmount, 200))}).`;
  if (amount < minAmount) return `Minimum ${formatFCFA(minAmount)} pour ce produit.`;
  if (amount > MARKET_MAX_AMOUNT) return `Maximum ${formatFCFA(MARKET_MAX_AMOUNT)} par produit.`;
  return null;
}

/** Produit du marché local : GET /v1/market. */
export const MarketProduct = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  imageUrl: MediaUrl.nullable(),
  color: HexColor,
  /** Format au montant à mettre au panier. */
  variantId: z.string(),
  /** Ce que le client reçoit, en mots (ex. « le tas », « le bol ») : libellé du format au montant. */
  unitHint: z.string(),
  /** Montant minimal, multiple de MARKET_STEP. */
  minAmount: z.number().int().positive(),
  available: z.boolean(),
});
export type MarketProduct = z.infer<typeof MarketProduct>;

export const MarketList = z.object({
  items: z.array(MarketProduct),
});
export type MarketList = z.infer<typeof MarketList>;

/**
 * Recherche dans le marché local (liste courte, filtrée sur le téléphone) : insensible aux accents,
 * début de mot accepté (« gom » → gombo), une faute de frappe tolérée par mot de 4 lettres ou plus.
 */
export function searchMarket(items: readonly MarketProduct[], query: string): MarketProduct[] {
  const q = normalize(query).split(' ').filter((t) => t.length > 0);
  if (q.length === 0 || q.join('').length < 2) return [];
  return items.filter((p) => {
    const words = normalize(`${p.name} ${p.unitHint}`).split(' ').filter(Boolean);
    const close = (t: string, w: string) =>
      t.length >= 4 && (editDistance(t, w, 1) <= 1 || editDistance(t, w.slice(0, t.length), 1) <= 1);
    return q.every((t) => words.some((w) => w.startsWith(t) || close(t, w)));
  });
}
