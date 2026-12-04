import { z } from 'zod';
import { formatFCFA, Money } from './money';

/**
 * Codes promo (US-014, RB-006) : une réduction en pourcentage sur les articles du panier,
 * avec plafond facultatif. Période, minimum d'achat, nombre d'utilisations, une utilisation par
 * client et « première commande » sont réglés par l'équipe. Le calcul est toujours serveur.
 */

/** Lettres, chiffres, « - » et « _ », 3 à 20 caractères ; saisi sans tenir compte des majuscules. */
export const PROMO_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,19}$/;

export const PromoCodeText = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(PROMO_CODE_PATTERN, 'Code promo invalide : lettres et chiffres, 3 à 20 caractères'));

/** Code appliqué à un devis ou à une commande. */
export const AppliedPromo = z.object({
  code: z.string(),
  percent: z.number().int(),
  discount: Money,
});
export type AppliedPromo = z.infer<typeof AppliedPromo>;

/** Règle d'un code, telle qu'enregistrée par l'équipe. */
export type PromoRule = {
  code: string;
  percent: number;
  maxDiscount: number | null;
  minOrderAmount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  maxUses: number | null;
  oncePerCustomer: boolean;
  firstOrderOnly: boolean;
  isActive: boolean;
};

/** Utilisations déjà faites (commandes non annulées ni remboursées). */
export type PromoUsage = {
  total: number;
  byCustomer: number;
  /** Le client a déjà une commande (non annulée). */
  customerHasOrders: boolean;
};

export const PROMO_UNKNOWN_MESSAGE = 'Code promo inconnu.';

/** Raison du refus d'un code, ou null s'il s'applique. */
export function promoRefusal(rule: PromoRule, usage: PromoUsage, subtotal: number, now: Date): string | null {
  if (!rule.isActive) return 'Ce code promo n’est plus valable.';
  if (rule.startsAt && now < rule.startsAt) return 'Ce code promo n’est pas encore valable.';
  if (rule.endsAt && now >= rule.endsAt) return 'Ce code promo a expiré.';
  if (rule.maxUses !== null && usage.total >= rule.maxUses) return 'Ce code promo n’est plus disponible.';
  if (rule.oncePerCustomer && usage.byCustomer > 0) return 'Vous avez déjà utilisé ce code promo.';
  if (rule.firstOrderOnly && usage.customerHasOrders) return 'Ce code est réservé à la première commande.';
  if (subtotal < rule.minOrderAmount) return `Ce code s’applique dès ${formatFCFA(rule.minOrderAmount)} d’achats.`;
  return null;
}

/** Montant de la réduction : pourcentage des articles, arrondi à l'unité inférieure, plafonné. */
export function promoDiscount(subtotal: number, percent: number, maxDiscount: number | null): number {
  const raw = Math.floor((subtotal * percent) / 100);
  return Math.max(0, Math.min(raw, maxDiscount ?? raw, subtotal));
}

// ─── Back-office ─────────────────────────────────────────────────────────────

export const PromoCodeStatus = z.enum(['active', 'scheduled', 'expired', 'exhausted', 'inactive']);
export type PromoCodeStatus = z.infer<typeof PromoCodeStatus>;

export const PROMO_STATUS_LABELS: Record<PromoCodeStatus, string> = {
  active: 'Actif',
  scheduled: 'Programmé',
  expired: 'Expiré',
  exhausted: 'Épuisé',
  inactive: 'Désactivé',
};

export function promoStatus(rule: PromoRule, uses: number, now: Date): PromoCodeStatus {
  if (!rule.isActive) return 'inactive';
  if (rule.endsAt && now >= rule.endsAt) return 'expired';
  if (rule.maxUses !== null && uses >= rule.maxUses) return 'exhausted';
  if (rule.startsAt && now < rule.startsAt) return 'scheduled';
  return 'active';
}

export const AdminPromoCodeBody = z
  .object({
    code: PromoCodeText,
    /** Note interne (jamais montrée au client). */
    description: z.string().trim().max(200).nullable().default(null),
    percent: z.number().int().min(1, 'Entre 1 et 90 %').max(90, 'Entre 1 et 90 %'),
    /** Réduction maximale en FCFA (null : sans plafond). */
    maxDiscount: z.number().int().positive().nullable().default(null),
    minOrderAmount: Money.default(0),
    startsAt: z.string().datetime().nullable().default(null),
    endsAt: z.string().datetime().nullable().default(null),
    /** Nombre total d'utilisations (null : illimité). */
    maxUses: z.number().int().positive().nullable().default(null),
    oncePerCustomer: z.boolean().default(true),
    firstOrderOnly: z.boolean().default(false),
    isActive: z.boolean().default(true),
  })
  .refine((p) => !p.startsAt || !p.endsAt || Date.parse(p.endsAt) > Date.parse(p.startsAt), {
    message: 'La fin doit être après le début',
    path: ['endsAt'],
  });
export type AdminPromoCodeBody = z.infer<typeof AdminPromoCodeBody>;
export type AdminPromoCodeBodyInput = z.input<typeof AdminPromoCodeBody>;

export const AdminPromoCode = z.object({
  id: z.string(),
  code: z.string(),
  description: z.string().nullable(),
  percent: z.number().int(),
  maxDiscount: Money.nullable(),
  minOrderAmount: Money,
  startsAt: z.string().datetime().nullable(),
  endsAt: z.string().datetime().nullable(),
  maxUses: z.number().int().nullable(),
  oncePerCustomer: z.boolean(),
  firstOrderOnly: z.boolean(),
  isActive: z.boolean(),
  /** Commandes passées avec ce code (hors annulées et remboursées). */
  uses: z.number().int(),
  /** Total des réductions accordées par ces commandes. */
  discountGiven: Money,
  status: PromoCodeStatus,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AdminPromoCode = z.infer<typeof AdminPromoCode>;

export const AdminPromoCodeList = z.object({ items: z.array(AdminPromoCode) });
export type AdminPromoCodeList = z.infer<typeof AdminPromoCodeList>;
