import { z } from 'zod';
import type { OrderStatus } from './orders';

/**
 * Support client : contact (WhatsApp, appel) de l'agence du client, questions fréquentes, et
 * réclamations sur une commande (motif, message, photos) traitées par l'équipe dans le back-office.
 */

// ─── Contact et FAQ ──────────────────────────────────────────────────────────

export const SupportContact = z.object({
  /** Agence du client, ou « Service client AfriSime ». */
  name: z.string(),
  /** Numéro à appeler (E.164 ou format local). */
  phone: z.string().nullable(),
  /** Numéro WhatsApp (chiffres, indicatif compris). */
  whatsapp: z.string().nullable(),
  openingHours: z.string().nullable(),
  source: z.enum(['agency', 'central']),
});
export type SupportContact = z.infer<typeof SupportContact>;

export const FaqItem = z.object({
  id: z.string(),
  question: z.string(),
  answer: z.string(),
});
export type FaqItem = z.infer<typeof FaqItem>;

/** GET /v1/support (connexion facultative : avec, le contact est celui de l'agence du client). */
export const SupportInfo = z.object({
  contact: SupportContact.nullable(),
  faq: z.array(FaqItem),
  /** Paiement Mobile Money ouvert (un prestataire est branché). Absent : fermé, l'app ne le propose pas. */
  mobileMoney: z.boolean().default(false),
});
export type SupportInfo = z.infer<typeof SupportInfo>;

// ─── Réclamations ────────────────────────────────────────────────────────────

export const ClaimReason = z.enum([
  'missing_item',
  'damaged',
  'wrong_item',
  'late_delivery',
  'payment',
  'other',
]);
export type ClaimReason = z.infer<typeof ClaimReason>;

export const CLAIM_REASON_LABELS: Record<ClaimReason, string> = {
  missing_item: 'Produit manquant',
  damaged: 'Produit abîmé ou périmé',
  wrong_item: 'Mauvais produit reçu',
  late_delivery: 'Retard de livraison',
  payment: 'Problème de paiement',
  other: 'Autre problème',
};

export const ClaimStatus = z.enum(['open', 'in_progress', 'resolved', 'rejected']);
export type ClaimStatus = z.infer<typeof ClaimStatus>;

export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  open: 'Envoyée',
  in_progress: 'En cours de traitement',
  resolved: 'Résolue',
  rejected: 'Non retenue',
};

/** Réclamation encore à traiter (une seule à la fois par commande). */
export const isClaimOpen = (status: ClaimStatus) => status === 'open' || status === 'in_progress';

/** Une commande qui n'a jamais été payée ne fait pas l'objet d'une réclamation. */
export const canClaimOrder = (status: OrderStatus) =>
  status !== 'pending_payment' && status !== 'payment_failed';

export const CLAIM_MAX_PHOTOS = 3;
export const CLAIM_MAX_BYTES = 8 * 1024 * 1024;

export const Claim = z.object({
  id: z.string(),
  orderId: z.string(),
  orderNumber: z.string(),
  reason: ClaimReason,
  message: z.string(),
  photoCount: z.number().int().nonnegative(),
  status: ClaimStatus,
  /** Réponse de l'équipe. */
  response: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Claim = z.infer<typeof Claim>;

/** GET /v1/me/claims (?orderId= pour une commande). */
export const ClaimListQuery = z.object({ orderId: z.string().optional() });
export type ClaimListQuery = z.infer<typeof ClaimListQuery>;

export const ClaimList = z.object({ items: z.array(Claim) });
export type ClaimList = z.infer<typeof ClaimList>;

/**
 * POST /v1/me/claims (multipart) : champs « orderId », « reason », « message » et jusqu'à
 * 3 fichiers « photos » (JPEG, PNG ou WebP, 8 Mo au plus chacun).
 */
export const ClaimSubmitFields = z.object({
  orderId: z.string().min(1, 'Commande manquante'),
  reason: ClaimReason,
  message: z
    .string()
    .trim()
    .min(10, 'Décrivez le problème en quelques mots (10 caractères au moins)')
    .max(1000, 'Message trop long (1000 caractères au plus)'),
});
export type ClaimSubmitFields = z.infer<typeof ClaimSubmitFields>;

// ─── Back-office ─────────────────────────────────────────────────────────────

export const AdminClaimFilter = z.enum(['open', 'in_progress', 'closed', 'all']);
export type AdminClaimFilter = z.infer<typeof AdminClaimFilter>;

export const AdminClaimListQuery = z.object({
  filter: AdminClaimFilter.default('open'),
  cursor: z.string().optional(),
});
export type AdminClaimListQuery = z.infer<typeof AdminClaimListQuery>;

export const AdminClaimRow = z.object({
  id: z.string(),
  orderId: z.string(),
  orderNumber: z.string(),
  customerId: z.string(),
  customerName: z.string().nullable(),
  customerPhone: z.string(),
  reason: ClaimReason,
  status: ClaimStatus,
  photoCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AdminClaimRow = z.infer<typeof AdminClaimRow>;

export const AdminClaimList = z.object({
  items: z.array(AdminClaimRow),
  nextCursor: z.string().nullable(),
  counts: z.record(AdminClaimFilter, z.number().int().nonnegative()),
});
export type AdminClaimList = z.infer<typeof AdminClaimList>;

export const AdminClaimDetail = AdminClaimRow.extend({
  message: z.string(),
  response: z.string().nullable(),
  handledBy: z.string().nullable(),
  /** Photos consultables par l'équipe (adresses protégées, valables quelques minutes). */
  photos: z.array(z.string()),
});
export type AdminClaimDetail = z.infer<typeof AdminClaimDetail>;

/** POST /v1/admin/claims/{id} : changer le statut et répondre au client (réponse obligatoire pour clore). */
export const AdminClaimUpdateBody = z
  .object({
    status: ClaimStatus,
    response: z.string().trim().max(1000).optional(),
  })
  .refine(
    (v) => (v.status !== 'resolved' && v.status !== 'rejected') || (v.response?.length ?? 0) >= 3,
    { message: 'Écrivez une réponse au client', path: ['response'] },
  );
export type AdminClaimUpdateBody = z.infer<typeof AdminClaimUpdateBody>;

/** GET / PUT /v1/admin/settings/support : numéro central (secours) et questions fréquentes. */
export const AdminSupportSettings = z.object({
  contact: z.object({
    name: z.string().trim().min(2).max(60),
    phone: z.string().trim().max(30).nullable(),
    whatsapp: z.string().trim().max(30).nullable(),
    openingHours: z.string().trim().max(120).nullable(),
  }),
  faq: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        question: z.string().trim().min(3).max(200),
        answer: z.string().trim().min(3).max(2000),
      }),
    )
    .max(30),
});
export type AdminSupportSettings = z.infer<typeof AdminSupportSettings>;
