import { MARKET_MAX_AMOUNT } from '@afrisime/shared';

/** Montants proposés directement sur la carte (deux au plus, pour rester lisibles à deux colonnes). */
const CARD_AMOUNTS = [200, 500, 1000, 2000, 5000];
/** Pas des boutons − et + de la carte (multiple de MARKET_STEP) ; la fiche permet les paliers de 25 F. */
export const CARD_STEP = 50;

/** Deux montants à ajouter en un geste, jamais sous le minimum du produit. */
export function cardAmounts(minAmount: number): number[] {
  const picked = CARD_AMOUNTS.filter((a) => a >= minAmount).slice(0, 2);
  return picked.length > 0 ? picked : [minAmount];
}

/** Montant après un appui sur − ou + ; null : on passe sous le minimum, la ligne est retirée. */
export function stepAmount(current: number, direction: 1 | -1, minAmount: number): number | null {
  if (direction === 1) return Math.min(MARKET_MAX_AMOUNT, current + CARD_STEP);
  if (current <= minAmount) return null;
  return Math.max(minAmount, current - CARD_STEP);
}
