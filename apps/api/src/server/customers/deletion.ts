import {
  type AccountDeletionCheck,
  type AdminDeletionRequest,
  type AdminDeletionRequestList,
  type DeletionBlocker,
  type DeletionRequestStatus,
  FINAL_ORDER_STATUSES,
  formatFCFA,
} from '@afrisime/shared';
import { and, count, desc, eq, gt, inArray, isNull, notInArray, sql } from 'drizzle-orm';
import { type AdminContext, adminAudit } from '../admin/auth';
import type { Db } from '../db/client';
import * as s from '../db/schema';
import { ApiError } from '../http/errors';
import { newId } from '../ids';
import { log } from '../log';
import { pointsBalance } from '../loyalty/service';
import { mediaStorage } from '../media';
import { storeCreditBalance } from './storeCredit';

/**
 * Suppression de compte (Google Play, loi n° 2019-014) :
 * - refusée tant qu'il reste une dette de crédit, une commande en cours ou un carnet non remis ;
 * - efface le profil, les adresses, les photos d'identité, les sessions, le panier, les favoris, les listes ;
 * - garde commandes, paiements, crédit, carnets, avoir, points et réclamations, rattachés à une fiche
 *   anonyme (obligations comptables, litiges) ;
 * - libère le numéro : une nouvelle inscription avec ce numéro crée un compte neuf.
 */

export const DELETION_REQUEST_ROLES = ['admin', 'support'] as const;
/** Demandes web acceptées par adresse IP et par heure (formulaire public). */
export const MAX_REQUESTS_PER_IP_PER_HOUR = 5;
const DELETED_NAME = 'Client supprimé';

const OPEN_CARNET = ['active', 'completed'];
const FINAL = [...FINAL_ORDER_STATUSES];

/** Ce qui empêche la suppression aujourd'hui. */
export async function deletionBlockers(db: Db, customerId: string): Promise<DeletionBlocker[]> {
  const [[debt], openOrders, [carnet]] = await Promise.all([
    db
      .select({ remaining: sql<number>`coalesce(sum(${s.creditDebts.amount} - ${s.creditDebts.paid}), 0)::int` })
      .from(s.creditDebts)
      .where(and(eq(s.creditDebts.customerId, customerId), eq(s.creditDebts.status, 'open'))),
    db
      .select({ orderNumber: s.orders.orderNumber })
      .from(s.orders)
      .where(and(eq(s.orders.customerId, customerId), notInArray(s.orders.status, FINAL)))
      .orderBy(desc(s.orders.createdAt))
      .limit(3),
    db
      .select({ n: count() })
      .from(s.carnets)
      .where(and(eq(s.carnets.customerId, customerId), inArray(s.carnets.status, OPEN_CARNET))),
  ]);
  const blockers: DeletionBlocker[] = [];
  if ((debt?.remaining ?? 0) > 0)
    blockers.push({
      kind: 'credit_debt',
      message: `Il vous reste ${formatFCFA(debt!.remaining)} à rembourser sur votre crédit.`,
    });
  if (openOrders.length > 0)
    blockers.push({
      kind: 'open_order',
      message: `Commande${openOrders.length > 1 ? 's' : ''} en cours (${openOrders.map((o) => o.orderNumber).join(', ')}) : attendez la livraison ou demandez l’annulation à votre agence.`,
    });
  if ((carnet?.n ?? 0) > 0)
    blockers.push({
      kind: 'active_carnet',
      message: 'Vous avez un carnet en cours ou un pack à retirer : soldez-le et retirez le pack, ou abandonnez le carnet.',
    });
  return blockers;
}

export async function checkAccountDeletion(db: Db, customerId: string): Promise<AccountDeletionCheck> {
  const [blockers, storeCredit, points] = await Promise.all([
    deletionBlockers(db, customerId),
    storeCreditBalance(db, customerId),
    pointsBalance(db, customerId),
  ]);
  return { canDelete: blockers.length === 0, blockers, storeCredit, points };
}

const blocked = (blockers: DeletionBlocker[]) =>
  new ApiError(
    'VALIDATION_ERROR',
    `Suppression impossible pour le moment. ${blockers.map((b) => b.message).join(' ')}`,
    { blockers },
    422,
  );

/**
 * Efface le compte. `by` : le client lui-même, ou un membre de l'équipe (demande reçue par la page web).
 * Renvoie les clés des photos à supprimer du stockage (après la transaction).
 */
async function eraseCustomer(
  tx: Db,
  customerId: string,
  by: { type: 'customer' } | { type: 'admin'; adminId: string; ip: string | null; note: string },
  now: Date,
): Promise<string[]> {
  // Verrou sur le client : pas deux suppressions en même temps, blocages relus dans la transaction.
  const [c] = await tx.select().from(s.customers).where(eq(s.customers.id, customerId)).for('update');
  if (!c) throw new ApiError('NOT_FOUND', 'Compte introuvable.', undefined, 404);
  if (c.status === 'deleted') throw new ApiError('VALIDATION_ERROR', 'Ce compte est déjà supprimé.', undefined, 422);
  const blockers = await deletionBlockers(tx, customerId);
  if (blockers.length > 0) throw blocked(blockers);

  const kyc = await tx
    .select({ photos: s.kycSubmissions.photos })
    .from(s.kycSubmissions)
    .where(eq(s.kycSubmissions.customerId, customerId));
  const photoKeys = kyc.flatMap((k) => Object.values((k.photos ?? {}) as Record<string, string>)).filter(Boolean);

  await Promise.all([
    tx.delete(s.kycSubmissions).where(eq(s.kycSubmissions.customerId, customerId)),
    tx.delete(s.sessions).where(eq(s.sessions.customerId, customerId)),
    tx.delete(s.carts).where(eq(s.carts.customerId, customerId)),
    tx.delete(s.favorites).where(eq(s.favorites.customerId, customerId)),
    tx.delete(s.shoppingLists).where(eq(s.shoppingLists.customerId, customerId)),
    tx.delete(s.pushTokens).where(eq(s.pushTokens.customerId, customerId)),
    tx.delete(s.notifications).where(eq(s.notifications.customerId, customerId)),
    // Devis non transformés en commande (ceux d'une commande en font partie et sont gardés avec elle).
    tx
      .delete(s.quotes)
      .where(
        and(
          eq(s.quotes.customerId, customerId),
          sql`not exists (select 1 from ${s.orders} where ${s.orders.quoteId} = ${s.quotes.id})`,
        ),
      ),
    tx.delete(s.otpRequests).where(eq(s.otpRequests.phone, c.phone)),
    // Adresses gardées (référencées par les commandes livrées), vidées de tout ce qui identifie.
    tx
      .update(s.addresses)
      .set({
        label: 'Adresse supprimée',
        recipientName: DELETED_NAME,
        phone: '',
        landmark: '',
        instructions: null,
        latitude: null,
        longitude: null,
        accuracy: null,
        isDefault: false,
        deletedAt: sql`coalesce(${s.addresses.deletedAt}, ${now.toISOString()}::timestamptz)`,
      })
      .where(eq(s.addresses.customerId, customerId)),
    // Parrainages en attente : plus de récompense possible.
    tx
      .update(s.referrals)
      .set({ status: 'cancelled', note: 'Compte supprimé' })
      .where(
        and(
          eq(s.referrals.status, 'pending'),
          sql`(${s.referrals.referrerId} = ${customerId} or ${s.referrals.refereeId} = ${customerId})`,
        ),
      ),
  ]);

  await tx
    .update(s.customers)
    .set({
      // Numéro libéré (colonne unique) : la fiche n'est plus retrouvable par le numéro.
      phone: `deleted:${customerId}`,
      firstName: null,
      lastName: null,
      email: null,
      marketingConsent: false,
      referralCode: null,
      kycStatus: 'none',
      status: 'deleted',
      deletedAt: now,
      updatedAt: now,
    })
    .where(eq(s.customers.id, customerId));

  await tx.insert(s.auditLog).values({
    actorType: by.type,
    actorId: by.type === 'admin' ? by.adminId : customerId,
    action: 'customer.deleted',
    entity: 'customer',
    entityId: customerId,
    // Aucune donnée personnelle dans l'historique.
    before: { status: c.status },
    after: { status: 'deleted', ...(by.type === 'admin' ? { note: by.note } : {}) },
    ip: by.type === 'admin' ? by.ip : null,
  });
  return photoKeys;
}

async function removePhotos(keys: string[]) {
  await Promise.all(
    keys.map((key) =>
      mediaStorage()
        .remove(key)
        .catch((error: unknown) => log.warn('photo d’identité non supprimée', { key, error })),
    ),
  );
}

/** Le client supprime son compte depuis l'app. */
export async function deleteOwnAccount(db: Db, customerId: string, now = new Date()): Promise<void> {
  const keys = await db.transaction((tx) => eraseCustomer(tx as unknown as Db, customerId, { type: 'customer' }, now));
  await removePhotos(keys);
}

// ─── Demandes depuis la page web ────────────────────────────────────────────

/**
 * Enregistre une demande (formulaire public). Réponse identique que le numéro ait un compte ou non :
 * la page ne révèle pas qui est client. L'équipe confirme l'identité par téléphone avant de supprimer.
 */
export async function requestAccountDeletion(
  db: Db,
  body: { phone: string; message: string | null },
  ip: string,
  now = new Date(),
): Promise<{ received: true }> {
  const since = new Date(now.getTime() - 3_600_000);
  const [recent] = await db
    .select({ n: count() })
    .from(s.accountDeletionRequests)
    .where(and(eq(s.accountDeletionRequests.ip, ip), gt(s.accountDeletionRequests.createdAt, since)));
  if ((recent?.n ?? 0) >= MAX_REQUESTS_PER_IP_PER_HOUR)
    throw new ApiError('RATE_LIMITED', 'Trop de demandes. Réessayez dans une heure.');

  const [pending] = await db
    .select({ id: s.accountDeletionRequests.id })
    .from(s.accountDeletionRequests)
    .where(and(eq(s.accountDeletionRequests.phone, body.phone), eq(s.accountDeletionRequests.status, 'pending')));
  if (pending) return { received: true };

  const [customer] = await db
    .select({ id: s.customers.id })
    .from(s.customers)
    .where(and(eq(s.customers.phone, body.phone), isNull(s.customers.deletedAt)));
  await db.insert(s.accountDeletionRequests).values({
    id: newId('del'),
    phone: body.phone,
    message: body.message,
    customerId: customer?.id ?? null,
    ip,
    createdAt: now,
  });
  log.info('demande de suppression de compte reçue', { hasAccount: Boolean(customer) });
  return { received: true };
}

type RequestRow = typeof s.accountDeletionRequests.$inferSelect;

async function toAdmin(db: Db, r: RequestRow, handlers: Map<string, string>): Promise<AdminDeletionRequest> {
  let customer: AdminDeletionRequest['customer'] = null;
  let blockers: DeletionBlocker[] = [];
  if (r.customerId) {
    const [c] = await db
      .select({ id: s.customers.id, firstName: s.customers.firstName, lastName: s.customers.lastName, status: s.customers.status })
      .from(s.customers)
      .where(eq(s.customers.id, r.customerId));
    if (c) {
      customer = {
        id: c.id,
        name: c.status === 'deleted' ? DELETED_NAME : [c.firstName, c.lastName].filter(Boolean).join(' ') || 'Profil incomplet',
      };
      if (r.status === 'pending' && c.status !== 'deleted') blockers = await deletionBlockers(db, c.id);
    }
  }
  return {
    id: r.id,
    phone: r.phone,
    message: r.message,
    status: r.status as DeletionRequestStatus,
    customer,
    blockers,
    note: r.note,
    handledBy: r.handledBy ? (handlers.get(r.handledBy) ?? null) : null,
    handledAt: r.handledAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function listDeletionRequests(db: Db, status?: DeletionRequestStatus): Promise<AdminDeletionRequestList> {
  const [rows, [pending], admins] = await Promise.all([
    db
      .select()
      .from(s.accountDeletionRequests)
      .where(status ? eq(s.accountDeletionRequests.status, status) : undefined)
      .orderBy(desc(s.accountDeletionRequests.createdAt))
      .limit(200),
    db.select({ n: count() }).from(s.accountDeletionRequests).where(eq(s.accountDeletionRequests.status, 'pending')),
    db.select({ id: s.adminUsers.id, name: s.adminUsers.name }).from(s.adminUsers),
  ]);
  const handlers = new Map(admins.map((a) => [a.id, a.name]));
  return { items: await Promise.all(rows.map((r) => toAdmin(db, r, handlers))), pending: pending?.n ?? 0 };
}

async function loadPending(db: Db, id: string): Promise<RequestRow> {
  const [r] = await db.select().from(s.accountDeletionRequests).where(eq(s.accountDeletionRequests.id, id));
  if (!r) throw new ApiError('NOT_FOUND', 'Demande introuvable.', undefined, 404);
  if (r.status !== 'pending') throw new ApiError('VALIDATION_ERROR', 'Cette demande a déjà été traitée.', undefined, 422);
  return r;
}

async function single(db: Db, id: string): Promise<AdminDeletionRequest> {
  const [r] = await db.select().from(s.accountDeletionRequests).where(eq(s.accountDeletionRequests.id, id));
  const admins = await db.select({ id: s.adminUsers.id, name: s.adminUsers.name }).from(s.adminUsers);
  return toAdmin(db, r!, new Map(admins.map((a) => [a.id, a.name])));
}

/**
 * Supprime le compte visé par la demande, après confirmation de l'identité par l'équipe (note obligatoire).
 * Sans compte (numéro inconnu ou déjà supprimé) : la demande est simplement close.
 */
export async function completeDeletionRequest(
  db: Db,
  ctx: AdminContext,
  id: string,
  note: string,
  ip: string | null,
  now = new Date(),
): Promise<AdminDeletionRequest> {
  const r = await loadPending(db, id);
  const keys = await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    // Compte actuel du numéro (il a pu être créé après la demande).
    const [c] = await t
      .select({ id: s.customers.id })
      .from(s.customers)
      .where(and(eq(s.customers.phone, r.phone), isNull(s.customers.deletedAt)));
    const photoKeys = c
      ? await eraseCustomer(t, c.id, { type: 'admin', adminId: ctx.admin.id, ip, note }, now)
      : [];
    await t
      .update(s.accountDeletionRequests)
      .set({ status: 'completed', customerId: c?.id ?? r.customerId, note, handledBy: ctx.admin.id, handledAt: now })
      .where(eq(s.accountDeletionRequests.id, id));
    await adminAudit(t, {
      actorId: ctx.admin.id,
      action: 'deletion_request.completed',
      entity: 'deletion_request',
      entityId: id,
      ip,
      after: { customerId: c?.id ?? null, note },
    });
    return photoKeys;
  });
  await removePhotos(keys);
  return single(db, id);
}

export async function rejectDeletionRequest(
  db: Db,
  ctx: AdminContext,
  id: string,
  note: string,
  ip: string | null,
  now = new Date(),
): Promise<AdminDeletionRequest> {
  await loadPending(db, id);
  await db.transaction(async (tx) => {
    await tx
      .update(s.accountDeletionRequests)
      .set({ status: 'rejected', note, handledBy: ctx.admin.id, handledAt: now })
      .where(eq(s.accountDeletionRequests.id, id));
    await adminAudit(tx as unknown as Db, {
      actorId: ctx.admin.id,
      action: 'deletion_request.rejected',
      entity: 'deletion_request',
      entityId: id,
      ip,
      after: { note },
    });
  });
  return single(db, id);
}
