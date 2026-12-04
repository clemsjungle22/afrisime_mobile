import { randomInt } from 'node:crypto';
import {
  type AdminReferral,
  type AdminReferralListQuery,
  formatFCFA,
  type LoyaltySettings,
  type Referral,
  type ReferralStatus,
} from '@afrisime/shared';
import { and, desc, eq, gt, gte, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { type AdminContext, adminAudit } from '../admin/auth';
import { addStoreCredit } from '../customers/storeCredit';
import type { Db } from '../db/client';
import * as s from '../db/schema';
import { ApiError } from '../http/errors';
import { newId } from '../ids';
import { notify } from '../notifications/service';
import { loadLoyaltySettings, spentOn } from './service';

/**
 * Parrainage (US-013) : chaque client a un code ; un filleul le saisit avant sa première commande.
 * Récompenses (avoir) versées quand une commande livrée du filleul atteint le minimum réglé.
 * Garde-fous : pas son propre code, un seul parrain, pas de parrainage croisé, plafond annuel par parrain.
 */

const YEAR_MS = 365 * 86_400_000;
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const invalid = (message: string) => new ApiError('VALIDATION_ERROR', message, { field: 'code' }, 422);

/** « Ama K. » : prénom et initiale (ce qu'un parrain voit de ses filleuls). */
export function shortName(c: { firstName: string | null; lastName: string | null }) {
  const first = c.firstName?.trim();
  if (!first) return 'Client AfriSime';
  const initial = c.lastName?.trim()[0];
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}

const fullName = (c: { firstName: string | null; lastName: string | null }) =>
  [c.firstName, c.lastName].filter(Boolean).join(' ') || 'Client sans nom';

function prefixOf(firstName: string | null) {
  const letters = (firstName ?? '')
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 5);
  return letters.length >= 2 ? letters : 'AFS';
}

/** Code personnel du client, créé à la première demande (ex. AMA-7K2P). */
export async function referralCodeOf(db: Db, customerId: string): Promise<string> {
  const [c] = await db
    .select({ code: s.customers.referralCode, firstName: s.customers.firstName })
    .from(s.customers)
    .where(eq(s.customers.id, customerId));
  if (!c) throw new ApiError('NOT_FOUND', 'Client introuvable.');
  if (c.code) return c.code;
  for (let attempt = 0; attempt < 8; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) suffix += ALPHABET[randomInt(ALPHABET.length)];
    const code = `${prefixOf(c.firstName)}-${suffix}`;
    const [taken] = await db.select({ id: s.customers.id }).from(s.customers).where(eq(s.customers.referralCode, code));
    if (taken) continue;
    try {
      await db
        .update(s.customers)
        .set({ referralCode: code })
        .where(and(eq(s.customers.id, customerId), sql`${s.customers.referralCode} is null`));
    } catch {
      continue; // Code pris entre-temps par un autre client.
    }
    const [now] = await db.select({ code: s.customers.referralCode }).from(s.customers).where(eq(s.customers.id, customerId));
    if (now?.code) return now.code;
  }
  throw new ApiError('INTERNAL_ERROR', 'Code de parrainage indisponible, réessayez.');
}

async function hasOrders(db: Db, customerId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.orders)
    .where(and(eq(s.orders.customerId, customerId), ne(s.orders.status, 'cancelled')));
  return (row?.n ?? 0) > 0;
}

async function rewardedInYear(db: Db, referrerId: string, now: Date) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.referrals)
    .where(
      and(
        eq(s.referrals.referrerId, referrerId),
        eq(s.referrals.status, 'rewarded'),
        gt(s.referrals.referrerReward, 0),
        gte(s.referrals.rewardedAt, new Date(now.getTime() - YEAR_MS)),
      ),
    );
  return row?.n ?? 0;
}

// ─── Client ─────────────────────────────────────────────────────────────────

export async function getReferral(db: Db, customerId: string, now = new Date()): Promise<Referral> {
  const sponsor = alias(s.customers, 'sponsor');
  const [settings, code, [mine], referees, ordered, year] = await Promise.all([
    loadLoyaltySettings(db),
    referralCodeOf(db, customerId),
    db
      .select({ status: s.referrals.status, firstName: sponsor.firstName, lastName: sponsor.lastName })
      .from(s.referrals)
      .innerJoin(sponsor, eq(sponsor.id, s.referrals.referrerId))
      .where(eq(s.referrals.refereeId, customerId)),
    db
      .select({ referral: s.referrals, firstName: s.customers.firstName, lastName: s.customers.lastName })
      .from(s.referrals)
      .innerJoin(s.customers, eq(s.customers.id, s.referrals.refereeId))
      .where(eq(s.referrals.referrerId, customerId))
      .orderBy(desc(s.referrals.createdAt))
      .limit(100),
    hasOrders(db, customerId),
    rewardedInYear(db, customerId, now),
  ]);
  const r = settings.referral;
  return {
    enabled: r.enabled,
    code,
    referrerReward: r.referrerReward,
    refereeReward: r.refereeReward,
    minOrderAmount: r.minOrderAmount,
    canClaim: r.enabled && !mine && !ordered,
    sponsor: mine ? { name: shortName(mine), status: mine.status as ReferralStatus } : null,
    referees: referees.map((x) => ({
      id: x.referral.id,
      name: shortName(x),
      status: x.referral.status as ReferralStatus,
      reward: x.referral.referrerReward,
      at: x.referral.createdAt.toISOString(),
    })),
    rewardedThisYear: year,
    maxPerYear: r.maxPerYear,
  };
}

/** Le client saisit le code de son parrain (avant sa première commande). */
export async function claimReferral(db: Db, customerId: string, code: string, now = new Date()): Promise<Referral> {
  const settings = await loadLoyaltySettings(db);
  if (!settings.referral.enabled) throw invalid('Le parrainage est suspendu pour le moment.');
  const [referrer] = await db
    .select({ id: s.customers.id, status: s.customers.status, firstName: s.customers.firstName, lastName: s.customers.lastName })
    .from(s.customers)
    .where(eq(s.customers.referralCode, code));
  if (!referrer || referrer.status !== 'active') throw invalid('Code de parrainage inconnu.');
  if (referrer.id === customerId) throw invalid('Vous ne pouvez pas utiliser votre propre code.');

  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`referral:${customerId}`}))`);
    const [existing] = await tx.select({ id: s.referrals.id }).from(s.referrals).where(eq(s.referrals.refereeId, customerId));
    if (existing) throw invalid('Vous avez déjà un parrain.');
    if (await hasOrders(tx, customerId)) throw invalid('Le code de parrainage se saisit avant la première commande.');
    const [crossed] = await tx
      .select({ id: s.referrals.id })
      .from(s.referrals)
      .where(and(eq(s.referrals.referrerId, customerId), eq(s.referrals.refereeId, referrer.id)));
    if (crossed) throw invalid('Vous parrainez déjà cette personne : elle ne peut pas être votre parrain.');
    await tx.insert(s.referrals).values({ id: newId('ref'), referrerId: referrer.id, refereeId: customerId, createdAt: now });
    await notify(
      tx,
      referrer.id,
      {
        kind: 'loyalty',
        title: 'Nouveau filleul',
        body: `Quelqu’un a utilisé votre code de parrainage. Vous recevrez votre avoir après sa première commande livrée.`,
        link: { type: 'referral' },
      },
      now,
    );
  });
  return getReferral(db, customerId, now);
}

// ─── Récompense ─────────────────────────────────────────────────────────────

/**
 * Verse les récompenses d'un parrainage en attente (commande du filleul livrée, ou décision de l'équipe).
 * Transition conditionnelle : jamais deux fois. Plafond annuel atteint : seul le filleul est récompensé.
 */
async function reward(
  tx: Db,
  referral: typeof s.referrals.$inferSelect,
  settings: LoyaltySettings,
  at: Date,
  options: { orderId: string | null; handledBy?: string | null; note?: string | null },
): Promise<boolean> {
  const r = settings.referral;
  const capped = r.maxPerYear > 0 && (await rewardedInYear(tx, referral.referrerId, at)) >= r.maxPerYear;
  const referrerReward = capped ? 0 : r.referrerReward;
  const note = capped ? 'Plafond annuel du parrain atteint : seul le filleul est récompensé.' : (options.note ?? null);
  const [done] = await tx
    .update(s.referrals)
    .set({
      status: 'rewarded',
      referrerReward,
      refereeReward: r.refereeReward,
      orderId: options.orderId,
      handledBy: options.handledBy ?? null,
      note,
      rewardedAt: at,
    })
    .where(and(eq(s.referrals.id, referral.id), eq(s.referrals.status, 'pending')))
    .returning({ id: s.referrals.id });
  if (!done) return false;

  if (r.refereeReward > 0) {
    await addStoreCredit(tx, {
      customerId: referral.refereeId,
      amount: r.refereeReward,
      reason: 'referral_welcome',
      orderId: options.orderId,
      at,
    });
    await notify(
      tx,
      referral.refereeId,
      {
        kind: 'loyalty',
        title: `${formatFCFA(r.refereeReward)} d’avoir offerts`,
        body: 'Cadeau de bienvenue grâce à votre parrain. Il sera déduit de votre prochaine commande si vous le choisissez.',
        link: { type: 'store_credit' },
      },
      at,
    );
  }
  if (referrerReward > 0) {
    await addStoreCredit(tx, {
      customerId: referral.referrerId,
      amount: referrerReward,
      reason: 'referral',
      orderId: options.orderId,
      at,
    });
    await notify(
      tx,
      referral.referrerId,
      {
        kind: 'loyalty',
        title: `${formatFCFA(referrerReward)} d’avoir pour votre parrainage`,
        body: 'Votre filleul a reçu sa première commande. Merci de faire connaître AfriSime !',
        link: { type: 'referral' },
      },
      at,
    );
  }
  return true;
}

/** Commande livrée ou retirée : récompense le parrainage du client si elle atteint le minimum. */
export async function qualifyReferral(
  tx: Db,
  order: { id: string; customerId: string; subtotal: number; discountTotal: number },
  settings: LoyaltySettings,
  at: Date,
) {
  if (!settings.referral.enabled) return;
  const [referral] = await tx
    .select()
    .from(s.referrals)
    .where(and(eq(s.referrals.refereeId, order.customerId), eq(s.referrals.status, 'pending')));
  if (!referral || spentOn(order) < settings.referral.minOrderAmount) return;
  await reward(tx, referral, settings, at, { orderId: order.id });
}

// ─── Back-office ─────────────────────────────────────────────────────────────

/** Toute l'équipe consulte ; seul l'administrateur règle le programme, ajuste et décide. */
export const LOYALTY_VIEW_ROLES = ['admin', 'catalog', 'orders', 'support', 'readonly'] as const;
export const LOYALTY_EDIT_ROLES = ['admin'] as const;

export async function listAdminReferrals(
  db: Db,
  query: AdminReferralListQuery & { id?: string },
  limit = 200,
): Promise<AdminReferral[]> {
  const referrer = alias(s.customers, 'referrer');
  const referee = alias(s.customers, 'referee');
  const rows = await db
    .select({ r: s.referrals, referrer, referee, orderNumber: s.orders.orderNumber })
    .from(s.referrals)
    .innerJoin(referrer, eq(referrer.id, s.referrals.referrerId))
    .innerJoin(referee, eq(referee.id, s.referrals.refereeId))
    .leftJoin(s.orders, eq(s.orders.id, s.referrals.orderId))
    .where(
      and(
        query.id ? eq(s.referrals.id, query.id) : undefined,
        query.status ? eq(s.referrals.status, query.status) : undefined,
        query.customerId
          ? sql`(${s.referrals.referrerId} = ${query.customerId} or ${s.referrals.refereeId} = ${query.customerId})`
          : undefined,
      ),
    )
    .orderBy(desc(s.referrals.createdAt))
    .limit(limit);
  return rows.map(({ r, referrer: a, referee: b, orderNumber }) => ({
    id: r.id,
    referrer: { id: a.id, name: fullName(a), phone: a.phone },
    referee: { id: b.id, name: fullName(b), phone: b.phone },
    status: r.status as ReferralStatus,
    referrerReward: r.referrerReward,
    refereeReward: r.refereeReward,
    orderNumber: orderNumber ?? null,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
    rewardedAt: r.rewardedAt?.toISOString() ?? null,
  }));
}

async function loadPending(db: Db, id: string) {
  const [referral] = await db.select().from(s.referrals).where(eq(s.referrals.id, id));
  if (!referral) throw new ApiError('NOT_FOUND', 'Parrainage introuvable.');
  if (referral.status !== 'pending') {
    throw new ApiError('VALIDATION_ERROR', 'Ce parrainage est déjà traité.', undefined, 409);
  }
  return referral;
}

const one = async (db: Db, id: string) => (await listAdminReferrals(db, { id }, 1))[0]!;

/** Récompense accordée par l'administrateur sans attendre la commande (commande hors app, geste…). */
export async function rewardReferralNow(db: Db, ctx: AdminContext, id: string, now = new Date()) {
  const referral = await loadPending(db, id);
  const settings = await loadLoyaltySettings(db);
  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    const done = await reward(tx, referral, settings, now, {
      orderId: null,
      handledBy: ctx.admin.id,
      note: `Récompense accordée par ${ctx.admin.name}.`,
    });
    if (!done) throw new ApiError('VALIDATION_ERROR', 'Ce parrainage est déjà traité.', undefined, 409);
    await adminAudit(tx, { actorId: ctx.admin.id, action: 'referral.rewarded', entity: 'referral', entityId: id });
  });
  return one(db, id);
}

/** Annulation d'un parrainage en attente (abus, erreur) : aucune récompense ne sera versée. */
export async function cancelReferral(db: Db, ctx: AdminContext, id: string, reason: string) {
  await loadPending(db, id);
  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    const [done] = await tx
      .update(s.referrals)
      .set({ status: 'cancelled', note: reason, handledBy: ctx.admin.id, rewardedAt: null })
      .where(and(eq(s.referrals.id, id), eq(s.referrals.status, 'pending')))
      .returning({ id: s.referrals.id });
    if (!done) throw new ApiError('VALIDATION_ERROR', 'Ce parrainage est déjà traité.', undefined, 409);
    await adminAudit(tx, { actorId: ctx.admin.id, action: 'referral.cancelled', entity: 'referral', entityId: id, after: { reason } });
  });
  return one(db, id);
}
