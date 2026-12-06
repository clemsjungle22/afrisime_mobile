import { z } from 'zod';
import { PhoneE164 } from './auth';
import { Money } from './money';

/**
 * Suppression de compte (exigée par Google Play) : depuis l'app (/v1/me/deletion) ou par une demande
 * envoyée depuis la page web publique, traitée par l'équipe (/v1/admin/deletion-requests).
 * Le profil est effacé ; commandes et paiements sont gardés, détachés de l'identité (obligation comptable).
 */

/** Ce qui empêche la suppression tant que ce n'est pas réglé. */
export const DeletionBlockerKind = z.enum(['credit_debt', 'open_order', 'active_carnet']);
export type DeletionBlockerKind = z.infer<typeof DeletionBlockerKind>;

export const DeletionBlocker = z.object({
  kind: DeletionBlockerKind,
  /** Message affichable (« Il vous reste 12 500 F à rembourser sur votre crédit. »). */
  message: z.string(),
});
export type DeletionBlocker = z.infer<typeof DeletionBlocker>;

/** GET /v1/me/deletion : la suppression est-elle possible, et ce qui sera perdu. */
export const AccountDeletionCheck = z.object({
  canDelete: z.boolean(),
  blockers: z.array(DeletionBlocker),
  /** Avoir non utilisé, perdu à la suppression. */
  storeCredit: Money,
  /** Points de fidélité non utilisés, perdus à la suppression. */
  points: z.number().int().nonnegative(),
});
export type AccountDeletionCheck = z.infer<typeof AccountDeletionCheck>;

export const DELETE_ACCOUNT_CONFIRMATION = 'SUPPRIMER';

/** POST /v1/me/deletion : le client recopie le mot de confirmation. */
export const DeleteAccountBody = z.object({
  confirm: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.literal(DELETE_ACCOUNT_CONFIRMATION, { message: `Écrivez ${DELETE_ACCOUNT_CONFIRMATION} pour confirmer.` })),
});
export type DeleteAccountBody = z.input<typeof DeleteAccountBody>;

// ─── Demande depuis la page web (sans l'app) ────────────────────────────────

/** POST /v1/account-deletion-requests (public). */
export const AccountDeletionRequestBody = z.object({
  phone: PhoneE164,
  message: z.string().trim().max(500).nullable().default(null),
});
export type AccountDeletionRequestBody = z.input<typeof AccountDeletionRequestBody>;

export const AccountDeletionRequestReceipt = z.object({ received: z.literal(true) });

export const DeletionRequestStatus = z.enum(['pending', 'completed', 'rejected']);
export type DeletionRequestStatus = z.infer<typeof DeletionRequestStatus>;

export const DELETION_REQUEST_STATUS_LABELS: Record<DeletionRequestStatus, string> = {
  pending: 'À traiter',
  completed: 'Compte supprimé',
  rejected: 'Rejetée',
};

export const AdminDeletionRequest = z.object({
  id: z.string(),
  phone: z.string(),
  message: z.string().nullable(),
  status: DeletionRequestStatus,
  /** Compte correspondant au numéro au moment de la demande (null : aucun compte). */
  customer: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** Ce qui bloque la suppression aujourd'hui (demande à traiter et compte existant). */
  blockers: z.array(DeletionBlocker),
  note: z.string().nullable(),
  handledBy: z.string().nullable(),
  handledAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type AdminDeletionRequest = z.infer<typeof AdminDeletionRequest>;

export const AdminDeletionRequestList = z.object({ items: z.array(AdminDeletionRequest), pending: z.number().int() });
export type AdminDeletionRequestList = z.infer<typeof AdminDeletionRequestList>;

export const AdminDeletionRequestQuery = z.object({ status: DeletionRequestStatus.optional() });

/** Rejet (motif) ou suppression (note : « identité confirmée par appel le … »). */
export const AdminDeletionDecisionBody = z.object({
  note: z.string().trim().min(3, 'Indiquez un motif (3 caractères minimum).').max(300),
});
export type AdminDeletionDecisionBody = z.infer<typeof AdminDeletionDecisionBody>;

export const AccountDeleted = z.object({ deleted: z.literal(true) });
export type AccountDeleted = z.infer<typeof AccountDeleted>;
