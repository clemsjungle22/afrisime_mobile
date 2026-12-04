import type {
  AdminCustomerLoyalty,
  AdminLoyaltyAdjustBody,
  AdminLoyaltyOverview,
  LoyaltySettings,
} from '@afrisime/shared';
import { and, eq, gt, gte, inArray, sql } from 'drizzle-orm';
import { type AdminContext, adminAudit } from '../admin/auth';
import type { Db } from '../db/client';
import * as s from '../db/schema';
import { ApiError } from '../http/errors';
import { listAdminReferrals } from './referral';
import {
  consumePoints,
  entryOf,
  grantPoints,
  LOYALTY_SETTINGS_KEY,
  loadLoyaltySettings,
  loyaltyEntriesOf,
  pointsBalance,
} from './service';

/** Réglages et chiffres du programme (page « Fidélité » du back-office). */
export async function getLoyaltyOverview(db: Db, now = new Date()): Promise<AdminLoyaltyOverview> {
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const [settings, [outstanding], [credit], [pending]] = await Promise.all([
    loadLoyaltySettings(db),
    db
      .select({
        points: sql<number>`coalesce(sum(${s.loyaltyEntries.remaining}), 0)::int`,
        customers: sql<number>`count(distinct ${s.loyaltyEntries.customerId})::int`,
      })
      .from(s.loyaltyEntries)
      .where(gt(s.loyaltyEntries.remaining, 0)),
    db
      .select({
        converted: sql<number>`coalesce(sum(${s.storeCreditEntries.amount}) filter (where ${s.storeCreditEntries.reason} = 'loyalty'), 0)::int`,
        referral: sql<number>`coalesce(sum(${s.storeCreditEntries.amount}) filter (where ${s.storeCreditEntries.reason} in ('referral', 'referral_welcome')), 0)::int`,
      })
      .from(s.storeCreditEntries)
      .where(
        and(
          inArray(s.storeCreditEntries.reason, ['loyalty', 'referral', 'referral_welcome']),
          gte(s.storeCreditEntries.createdAt, since),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(s.referrals)
      .where(eq(s.referrals.status, 'pending')),
  ]);
  const points = outstanding?.points ?? 0;
  return {
    settings,
    stats: {
      pointsOutstanding: points,
      pointsOutstandingValue: points * settings.pointValue,
      customersWithPoints: outstanding?.customers ?? 0,
      converted30d: credit?.converted ?? 0,
      referralRewards30d: credit?.referral ?? 0,
      referralsPending: pending?.n ?? 0,
    },
  };
}

/** Enregistre les réglages. Valables pour les prochaines commandes livrées ; les points acquis restent. */
export async function saveLoyaltySettings(db: Db, ctx: AdminContext, body: LoyaltySettings) {
  const before = await loadLoyaltySettings(db);
  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    await tx
      .insert(s.appSettings)
      .values({ key: LOYALTY_SETTINGS_KEY, value: body, description: 'Programme de fidélité et parrainage' })
      .onConflictDoUpdate({ target: s.appSettings.key, set: { value: body, updatedAt: new Date() } });
    await adminAudit(tx, {
      actorId: ctx.admin.id,
      action: 'settings.loyalty_updated',
      entity: 'settings',
      entityId: LOYALTY_SETTINGS_KEY,
      before,
      after: body,
    });
  });
  return getLoyaltyOverview(db);
}

async function assertCustomer(db: Db, id: string) {
  const [c] = await db.select({ id: s.customers.id, referralCode: s.customers.referralCode }).from(s.customers).where(eq(s.customers.id, id));
  if (!c) throw new ApiError('NOT_FOUND', 'Client introuvable.');
  return c;
}

/** Fiche client : solde, historique des points, parrainages (comme parrain ou filleul). */
export async function getCustomerLoyalty(db: Db, customerId: string): Promise<AdminCustomerLoyalty> {
  const customer = await assertCustomer(db, customerId);
  const [settings, balance, rows, referrals] = await Promise.all([
    loadLoyaltySettings(db),
    pointsBalance(db, customerId),
    loyaltyEntriesOf(db, customerId, 100),
    listAdminReferrals(db, { customerId }),
  ]);
  return {
    balance,
    balanceValue: balance * settings.pointValue,
    entries: rows.map((r) => ({ ...entryOf(r), note: r.entry.note, actorName: r.actorName ?? null })),
    referralCode: customer.referralCode,
    referrals,
  };
}

/** Ajout ou retrait de points par l'administrateur (motif obligatoire, journalisé). */
export async function adjustPoints(
  db: Db,
  ctx: AdminContext,
  customerId: string,
  body: AdminLoyaltyAdjustBody,
  now = new Date(),
) {
  await assertCustomer(db, customerId);
  const settings = await loadLoyaltySettings(db);
  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    if (body.points > 0) {
      await grantPoints(tx, {
        customerId,
        points: body.points,
        kind: 'adjustment',
        expiryMonths: settings.expiryMonths,
        note: body.reason,
        actorId: ctx.admin.id,
        at: now,
      });
    } else {
      await consumePoints(tx, {
        customerId,
        points: -body.points,
        kind: 'adjustment',
        note: body.reason,
        actorId: ctx.admin.id,
        at: now,
      });
    }
    await adminAudit(tx, {
      actorId: ctx.admin.id,
      action: 'loyalty.adjusted',
      entity: 'customer',
      entityId: customerId,
      after: body,
    });
  });
  return getCustomerLoyalty(db, customerId);
}
