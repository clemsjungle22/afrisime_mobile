import { z } from 'zod';
import { Money } from './money';

/**
 * Fidélité et parrainage (US-013, RB-007). Tout est réglé par l'administrateur dans le back-office :
 * - points gagnés à la commande livrée ou retirée (jamais sur une commande annulée), convertis en avoir ;
 * - parrainage : un avoir pour le parrain et pour le filleul quand la première commande du filleul
 *   (au-dessus d'un minimum) est livrée.
 * Le serveur calcule et attribue ; l'app affiche.
 */

// ─── Réglages ────────────────────────────────────────────────────────────────

const amount = (max: number) => z.number().int().min(0).max(max);

export const ReferralSettings = z.object({
  enabled: z.boolean(),
  /** Avoir versé au parrain quand le filleul est récompensé (0 : rien). */
  referrerReward: amount(1_000_000),
  /** Avoir de bienvenue versé au filleul (0 : rien). */
  refereeReward: amount(1_000_000),
  /** Articles minimum de la commande livrée du filleul pour déclencher les récompenses. */
  minOrderAmount: amount(10_000_000),
  /** Filleuls récompensés au plus par parrain sur 12 mois glissants (0 : sans limite). */
  maxPerYear: z.number().int().min(0).max(1000),
});
export type ReferralSettings = z.infer<typeof ReferralSettings>;

export const LoyaltySettings = z.object({
  enabled: z.boolean(),
  /** Points gagnés par tranche d'achats… */
  pointsPerStep: z.number().int().min(1, 'Au moins 1 point').max(1000),
  /** …de ce montant d'articles (après réductions, livraison non comptée). */
  stepAmount: z.number().int().min(100, 'Au moins 100 F').max(1_000_000),
  /** Valeur d'un point converti en avoir. */
  pointValue: z.number().int().min(1, 'Au moins 1 F').max(10_000),
  /** Points minimum pour convertir. */
  minRedeemPoints: z.number().int().min(1, 'Au moins 1 point').max(1_000_000),
  /** Durée de validité des points (0 : n'expirent jamais). */
  expiryMonths: z.number().int().min(0).max(60),
  /** Prévenir le client ce nombre de jours avant l'expiration (0 : pas d'alerte). */
  expiryWarningDays: z.number().int().min(0).max(90),
  referral: ReferralSettings,
});
export type LoyaltySettings = z.infer<typeof LoyaltySettings>;

export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettings = {
  enabled: true,
  pointsPerStep: 1,
  stepAmount: 1000,
  pointValue: 10,
  minRedeemPoints: 100,
  expiryMonths: 12,
  expiryWarningDays: 30,
  referral: {
    enabled: true,
    referrerReward: 1000,
    refereeReward: 1000,
    minOrderAmount: 5000,
    maxPerYear: 20,
  },
};

/** Points gagnés pour ce montant d'articles. */
export function pointsFor(amountSpent: number, s: Pick<LoyaltySettings, 'pointsPerStep' | 'stepAmount'>): number {
  if (amountSpent <= 0) return 0;
  return Math.floor(amountSpent / s.stepAmount) * s.pointsPerStep;
}

/** Libellé de la règle de gain, ex. « 1 point par tranche de 1 000 F d'achats ». */
export function earnRuleLabel(s: Pick<LoyaltySettings, 'pointsPerStep' | 'stepAmount'>, format: (n: number) => string) {
  return `${s.pointsPerStep} point${s.pointsPerStep > 1 ? 's' : ''} par tranche de ${format(s.stepAmount)} d’achats`;
}

// ─── Points du client ────────────────────────────────────────────────────────

export const LoyaltyEntryKind = z.enum(['earned', 'redeemed', 'expired', 'reversed', 'adjustment']);
export type LoyaltyEntryKind = z.infer<typeof LoyaltyEntryKind>;

export const LOYALTY_KIND_LABELS: Record<LoyaltyEntryKind, string> = {
  earned: 'Points gagnés',
  redeemed: 'Convertis en avoir',
  expired: 'Points expirés',
  reversed: 'Commande remboursée : points retirés',
  adjustment: 'Ajustement par l’équipe',
};

export const LoyaltyEntry = z.object({
  id: z.string(),
  points: z.number().int(),
  kind: LoyaltyEntryKind,
  label: z.string(),
  orderNumber: z.string().nullable(),
  at: z.string().datetime(),
  /** Points gagnés : date d'expiration (null : n'expirent pas). */
  expiresAt: z.string().datetime().nullable(),
});
export type LoyaltyEntry = z.infer<typeof LoyaltyEntry>;

/** GET /v1/me/loyalty */
export const Loyalty = z.object({
  enabled: z.boolean(),
  balance: z.number().int().nonnegative(),
  /** Valeur du solde en avoir. */
  balanceValue: Money,
  pointsPerStep: z.number().int(),
  stepAmount: Money,
  pointValue: Money,
  minRedeemPoints: z.number().int(),
  expiryMonths: z.number().int(),
  /** Prochains points à expirer. */
  nextExpiry: z.object({ points: z.number().int(), at: z.string().datetime() }).nullable(),
  entries: z.array(LoyaltyEntry),
});
export type Loyalty = z.infer<typeof Loyalty>;

/** POST /v1/me/loyalty/convert (Idempotency-Key obligatoire). */
export const ConvertPointsBody = z.object({ points: z.number().int().min(1) });
export type ConvertPointsBody = z.infer<typeof ConvertPointsBody>;

// ─── Parrainage ──────────────────────────────────────────────────────────────

export const ReferralStatus = z.enum(['pending', 'rewarded', 'cancelled']);
export type ReferralStatus = z.infer<typeof ReferralStatus>;

export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  pending: 'En attente de sa première commande',
  rewarded: 'Récompensé',
  cancelled: 'Annulé',
};

export const REFERRAL_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{3,15}$/;

export const ReferralCodeText = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase().replace(/\s+/g, ''))
  .pipe(z.string().regex(REFERRAL_CODE_PATTERN, 'Code de parrainage invalide'));

/** POST /v1/me/referral/claim */
export const ClaimReferralBody = z.object({ code: ReferralCodeText });
export type ClaimReferralBody = z.infer<typeof ClaimReferralBody>;

/** GET /v1/me/referral */
export const Referral = z.object({
  enabled: z.boolean(),
  code: z.string(),
  referrerReward: Money,
  refereeReward: Money,
  minOrderAmount: Money,
  /** Le client peut encore saisir le code d'un parrain (aucun parrain, aucune commande). */
  canClaim: z.boolean(),
  /** Son parrain, s'il en a un. */
  sponsor: z.object({ name: z.string(), status: ReferralStatus }).nullable(),
  referees: z.array(
    z.object({
      id: z.string(),
      /** Prénom et initiale du nom. */
      name: z.string(),
      status: ReferralStatus,
      /** Avoir reçu par le parrain pour ce filleul. */
      reward: Money,
      at: z.string().datetime(),
    }),
  ),
  /** Filleuls récompensés sur 12 mois, et plafond (0 : sans limite). */
  rewardedThisYear: z.number().int(),
  maxPerYear: z.number().int(),
});
export type Referral = z.infer<typeof Referral>;

// ─── Back-office ─────────────────────────────────────────────────────────────

/** GET /v1/admin/loyalty : réglages et chiffres du programme. */
export const AdminLoyaltyOverview = z.object({
  settings: LoyaltySettings,
  stats: z.object({
    /** Points en circulation (non convertis, non expirés) et leur valeur. */
    pointsOutstanding: z.number().int(),
    pointsOutstandingValue: Money,
    customersWithPoints: z.number().int(),
    /** Avoir versé sur 30 jours : points convertis et parrainages. */
    converted30d: Money,
    referralRewards30d: Money,
    referralsPending: z.number().int(),
  }),
});
export type AdminLoyaltyOverview = z.infer<typeof AdminLoyaltyOverview>;

export const AdminLoyaltyEntry = LoyaltyEntry.extend({
  note: z.string().nullable(),
  /** Membre de l'équipe pour un ajustement. */
  actorName: z.string().nullable(),
});
export type AdminLoyaltyEntry = z.infer<typeof AdminLoyaltyEntry>;

const ReferralPerson = z.object({ id: z.string(), name: z.string(), phone: z.string() });

export const AdminReferral = z.object({
  id: z.string(),
  referrer: ReferralPerson,
  referee: ReferralPerson,
  status: ReferralStatus,
  referrerReward: Money,
  refereeReward: Money,
  orderNumber: z.string().nullable(),
  /** Motif d'annulation ou remarque (plafond annuel atteint, récompense manuelle…). */
  note: z.string().nullable(),
  createdAt: z.string().datetime(),
  rewardedAt: z.string().datetime().nullable(),
});
export type AdminReferral = z.infer<typeof AdminReferral>;

export const AdminReferralListQuery = z.object({
  status: ReferralStatus.optional(),
  customerId: z.string().optional(),
});
export type AdminReferralListQuery = z.infer<typeof AdminReferralListQuery>;

export const AdminReferralList = z.object({ items: z.array(AdminReferral) });
export type AdminReferralList = z.infer<typeof AdminReferralList>;

export const AdminReferralCancelBody = z.object({
  reason: z.string().trim().min(3, 'Indiquez le motif').max(300),
});
export type AdminReferralCancelBody = z.infer<typeof AdminReferralCancelBody>;

/** Fiche client : points, historique et parrainage. */
export const AdminCustomerLoyalty = z.object({
  balance: z.number().int(),
  balanceValue: Money,
  entries: z.array(AdminLoyaltyEntry),
  referralCode: z.string().nullable(),
  referrals: z.array(AdminReferral),
});
export type AdminCustomerLoyalty = z.infer<typeof AdminCustomerLoyalty>;

/** Ajout (+) ou retrait (−) de points par l'administrateur, motif obligatoire. */
export const AdminLoyaltyAdjustBody = z.object({
  points: z
    .number()
    .int()
    .min(-1_000_000)
    .max(1_000_000)
    .refine((n) => n !== 0, 'Indiquez un nombre de points'),
  reason: z.string().trim().min(3, 'Indiquez le motif').max(200),
});
export type AdminLoyaltyAdjustBody = z.infer<typeof AdminLoyaltyAdjustBody>;
