import {
  type AdminPromoCode,
  type AdminPromoCodeBody,
  type AdminRole,
  PROMO_UNKNOWN_MESSAGE,
  type PromoRule,
  type PromoUsage,
  promoRefusal,
  promoStatus,
} from '@afrisime/shared';
import { and, asc, eq, ne, notInArray, sql } from 'drizzle-orm';
import { type AdminContext, adminAudit } from '../admin/auth';
import type { Db } from '../db/client';
import * as s from '../db/schema';
import { ApiError } from '../http/errors';
import { newId } from '../ids';

/** Toute l'équipe voit les codes ; seul l'administrateur les crée et les modifie. */
export const PROMO_VIEW_ROLES: AdminRole[] = ['admin', 'catalog', 'orders', 'support', 'readonly'];
export const PROMO_EDIT_ROLES: AdminRole[] = ['admin'];

/** Une commande annulée ou remboursée rend son utilisation du code. */
const RELEASED = ['cancelled', 'refunded'] as const;

type PromoRow = typeof s.promoCodes.$inferSelect;

const promoError = (message: string) =>
  new ApiError('VALIDATION_ERROR', message, { field: 'promoCode' }, 422);
const invalid = (message: string, field: string) =>
  new ApiError('VALIDATION_ERROR', message, { field }, 422);

async function usageOf(db: Db, promoId: string, customerId: string): Promise<PromoUsage> {
  const [usage] = await db
    .select({
      total: sql<number>`count(*)::int`,
      byCustomer: sql<number>`count(*) filter (where ${s.orders.customerId} = ${customerId})::int`,
    })
    .from(s.orders)
    .where(and(eq(s.orders.promoCodeId, promoId), notInArray(s.orders.status, [...RELEASED])));
  const [prior] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.orders)
    .where(and(eq(s.orders.customerId, customerId), ne(s.orders.status, 'cancelled')));
  return { total: usage?.total ?? 0, byCustomer: usage?.byCustomer ?? 0, customerHasOrders: (prior?.n ?? 0) > 0 };
}

const ruleOf = (row: PromoRow): PromoRule => ({
  code: row.code,
  percent: row.percent,
  maxDiscount: row.maxDiscount,
  minOrderAmount: row.minOrderAmount,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  maxUses: row.maxUses,
  oncePerCustomer: row.oncePerCustomer,
  firstOrderOnly: row.firstOrderOnly,
  isActive: row.isActive,
});

/**
 * Code promo saisi au checkout : vérifié pour ce client et ce montant d'articles.
 * Refus → erreur sur le champ « promoCode » avec la raison (expiré, déjà utilisé, minimum…).
 * `lock` : appelé pendant la création de commande, sous verrou (dernières utilisations disputées).
 */
export async function resolvePromo(
  db: Db,
  customerId: string,
  code: string,
  subtotal: number,
  now: Date,
  options: { lock?: boolean } = {},
) {
  const query = db.select().from(s.promoCodes).where(eq(s.promoCodes.code, code.trim().toUpperCase()));
  const [row] = options.lock ? await query.for('update') : await query;
  if (!row) throw promoError(PROMO_UNKNOWN_MESSAGE);
  const refusal = promoRefusal(ruleOf(row), await usageOf(db, row.id, customerId), subtotal, now);
  if (refusal) throw promoError(refusal);
  return { id: row.id, code: row.code, percent: row.percent, maxDiscount: row.maxDiscount };
}

// ─── Back-office ─────────────────────────────────────────────────────────────

async function toAdmin(db: Db, rows: PromoRow[], now: Date): Promise<AdminPromoCode[]> {
  if (!rows.length) return [];
  const stats = await db
    .select({
      id: s.orders.promoCodeId,
      uses: sql<number>`count(*)::int`,
      given: sql<number>`coalesce(sum(${s.orders.discountTotal}), 0)::int`,
    })
    .from(s.orders)
    .where(notInArray(s.orders.status, [...RELEASED]))
    .groupBy(s.orders.promoCodeId);
  const byId = new Map(stats.map((x) => [x.id, x]));
  return rows.map((r) => {
    const uses = byId.get(r.id)?.uses ?? 0;
    return {
      id: r.id,
      code: r.code,
      description: r.description,
      percent: r.percent,
      maxDiscount: r.maxDiscount,
      minOrderAmount: r.minOrderAmount,
      startsAt: r.startsAt?.toISOString() ?? null,
      endsAt: r.endsAt?.toISOString() ?? null,
      maxUses: r.maxUses,
      oncePerCustomer: r.oncePerCustomer,
      firstOrderOnly: r.firstOrderOnly,
      isActive: r.isActive,
      uses,
      discountGiven: byId.get(r.id)?.given ?? 0,
      status: promoStatus(ruleOf(r), uses, now),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}

export async function listPromoCodes(db: Db, now = new Date()) {
  const rows = await db.select().from(s.promoCodes).orderBy(asc(s.promoCodes.code));
  // Actifs et programmés d'abord, puis les autres.
  const order = { active: 0, scheduled: 1, exhausted: 2, expired: 3, inactive: 4 } as const;
  const items = (await toAdmin(db, rows, now)).sort((a, b) => order[a.status] - order[b.status]);
  return { items };
}

export async function getPromoCode(db: Db, id: string, now = new Date()) {
  const [row] = await db.select().from(s.promoCodes).where(eq(s.promoCodes.id, id));
  if (!row) throw new ApiError('NOT_FOUND', 'Code promo introuvable.');
  return (await toAdmin(db, [row], now))[0]!;
}

const valuesOf = (body: AdminPromoCodeBody) => ({
  code: body.code,
  description: body.description,
  percent: body.percent,
  maxDiscount: body.maxDiscount,
  minOrderAmount: body.minOrderAmount,
  startsAt: body.startsAt ? new Date(body.startsAt) : null,
  endsAt: body.endsAt ? new Date(body.endsAt) : null,
  maxUses: body.maxUses,
  oncePerCustomer: body.oncePerCustomer,
  firstOrderOnly: body.firstOrderOnly,
  isActive: body.isActive,
});

async function assertCodeFree(db: Db, code: string, exceptId: string | null) {
  const [taken] = await db.select({ id: s.promoCodes.id }).from(s.promoCodes).where(eq(s.promoCodes.code, code));
  if (taken && taken.id !== exceptId) throw invalid('Ce code existe déjà.', 'code');
}

export async function createPromoCode(db: Db, ctx: AdminContext, body: AdminPromoCodeBody, now = new Date()) {
  await assertCodeFree(db, body.code, null);
  const id = newId('prm');
  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    await tx.insert(s.promoCodes).values({ id, ...valuesOf(body), createdBy: ctx.admin.id, createdAt: now, updatedAt: now });
    await adminAudit(tx, { actorId: ctx.admin.id, action: 'promo.created', entity: 'promo_code', entityId: id, after: body });
  });
  return getPromoCode(db, id, now);
}

export async function updatePromoCode(
  db: Db,
  ctx: AdminContext,
  id: string,
  body: AdminPromoCodeBody,
  now = new Date(),
) {
  const before = await getPromoCode(db, id, now);
  // Le texte du code est figé dès qu'il a servi (les commandes le citent).
  if (body.code !== before.code) {
    if (before.uses > 0) throw invalid('Ce code a déjà servi : créez-en un nouveau plutôt que de le renommer.', 'code');
    await assertCodeFree(db, body.code, id);
  }
  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    await tx.update(s.promoCodes).set({ ...valuesOf(body), updatedAt: now }).where(eq(s.promoCodes.id, id));
    await adminAudit(tx, { actorId: ctx.admin.id, action: 'promo.updated', entity: 'promo_code', entityId: id, before, after: body });
  });
  return getPromoCode(db, id, now);
}
