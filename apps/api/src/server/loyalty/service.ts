import {
  type ConvertPointsBody,
  DEFAULT_LOYALTY_SETTINGS,
  LOYALTY_KIND_LABELS,
  type Loyalty,
  type LoyaltyEntryKind,
  LoyaltySettings,
  pointsFor,
} from '@afrisime/shared';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { addStoreCredit } from '../customers/storeCredit';
import type { Db } from '../db/client';
import * as s from '../db/schema';
import { ApiError } from '../http/errors';
import { newId } from '../ids';
import { once } from '../idempotency';
import { notify } from '../notifications/service';
import { qualifyReferral } from './referral';

/**
 * Points de fidélité (US-013, RB-007) : gagnés à la commande livrée ou retirée, jamais sur une commande
 * annulée ; retirés si elle est remboursée ; convertis en avoir par le client ; expirés après le délai réglé.
 */

export const LOYALTY_SETTINGS_KEY = 'loyalty.program';

/** Réglages du programme (app_settings) ; valeur absente ou illisible : réglages par défaut. */
export async function loadLoyaltySettings(db: Db): Promise<LoyaltySettings> {
  const [row] = await db.select().from(s.appSettings).where(eq(s.appSettings.key, LOYALTY_SETTINGS_KEY));
  const stored = (row?.value ?? {}) as Partial<LoyaltySettings>;
  const parsed = LoyaltySettings.safeParse({
    ...DEFAULT_LOYALTY_SETTINGS,
    ...stored,
    referral: { ...DEFAULT_LOYALTY_SETTINGS.referral, ...(stored.referral ?? {}) },
  });
  return parsed.success ? parsed.data : DEFAULT_LOYALTY_SETTINGS;
}

/** Verrou par client pour la durée de la transaction : deux opérations ne dépensent pas les mêmes points. */
export const lockPoints = (tx: Db, customerId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`points:${customerId}`}))`);

export async function pointsBalance(db: Db, customerId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${s.loyaltyEntries.points}), 0)::int` })
    .from(s.loyaltyEntries)
    .where(eq(s.loyaltyEntries.customerId, customerId));
  return Math.max(0, Number(row?.total ?? 0));
}

const addMonths = (at: Date, months: number) => {
  const d = new Date(at);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
};

/**
 * Ajoute des points (gagnés ou ajoutés par l'équipe). Sans effet si cette commande a déjà rapporté
 * ses points ; renvoie true si la ligne a été ajoutée.
 */
export async function grantPoints(
  tx: Db,
  entry: {
    customerId: string;
    points: number;
    kind: 'earned' | 'adjustment';
    expiryMonths: number;
    orderId?: string | null;
    note?: string | null;
    actorId?: string | null;
    at: Date;
  },
): Promise<boolean> {
  if (entry.points <= 0) return false;
  const rows = await tx
    .insert(s.loyaltyEntries)
    .values({
      id: newId('pts'),
      customerId: entry.customerId,
      points: entry.points,
      kind: entry.kind,
      orderId: entry.orderId ?? null,
      note: entry.note ?? null,
      actorId: entry.actorId ?? null,
      remaining: entry.points,
      expiresAt: entry.expiryMonths > 0 ? addMonths(entry.at, entry.expiryMonths) : null,
      createdAt: entry.at,
    })
    .onConflictDoNothing()
    .returning({ id: s.loyaltyEntries.id });
  return rows.length > 0;
}

/**
 * Retire des points, des plus anciens (qui expirent le plus tôt) aux plus récents.
 * `partial` : retire ce qui reste si le solde ne suffit pas (commande remboursée) ; sinon refus.
 * Renvoie les points retirés (0 si rien, ou si cette commande a déjà été traitée).
 */
export async function consumePoints(
  tx: Db,
  entry: {
    customerId: string;
    points: number;
    kind: 'redeemed' | 'reversed' | 'adjustment';
    orderId?: string | null;
    note?: string | null;
    actorId?: string | null;
    at: Date;
    partial?: boolean;
  },
): Promise<{ id: string; points: number } | null> {
  await lockPoints(tx, entry.customerId);
  if (entry.orderId) {
    const [done] = await tx
      .select({ id: s.loyaltyEntries.id })
      .from(s.loyaltyEntries)
      .where(and(eq(s.loyaltyEntries.orderId, entry.orderId), eq(s.loyaltyEntries.kind, entry.kind)));
    if (done) return null;
  }
  const sources = await tx
    .select({ id: s.loyaltyEntries.id, remaining: s.loyaltyEntries.remaining })
    .from(s.loyaltyEntries)
    .where(and(eq(s.loyaltyEntries.customerId, entry.customerId), gt(s.loyaltyEntries.remaining, 0)))
    .orderBy(sql`${s.loyaltyEntries.expiresAt} asc nulls last`, asc(s.loyaltyEntries.createdAt));
  const available = sources.reduce((n, r) => n + r.remaining, 0);
  if (available < entry.points && !entry.partial) {
    throw new ApiError('VALIDATION_ERROR', `Solde insuffisant : ${available} point${available > 1 ? 's' : ''} disponible${available > 1 ? 's' : ''}.`, { field: 'points' }, 422);
  }
  const take = Math.min(entry.points, available);
  if (take <= 0) return null;
  let left = take;
  for (const r of sources) {
    if (left === 0) break;
    const used = Math.min(left, r.remaining);
    await tx.update(s.loyaltyEntries).set({ remaining: r.remaining - used }).where(eq(s.loyaltyEntries.id, r.id));
    left -= used;
  }
  const id = newId('pts');
  await tx.insert(s.loyaltyEntries).values({
    id,
    customerId: entry.customerId,
    points: -take,
    kind: entry.kind,
    orderId: entry.orderId ?? null,
    note: entry.note ?? null,
    actorId: entry.actorId ?? null,
    createdAt: entry.at,
  });
  return { id, points: take };
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

type FulfilledOrder = {
  id: string;
  customerId: string;
  orderNumber: string;
  subtotal: number;
  discountTotal: number;
};

/** Montant qui rapporte des points et compte pour le parrainage : articles après réductions. */
export const spentOn = (o: Pick<FulfilledOrder, 'subtotal' | 'discountTotal'>) => Math.max(0, o.subtotal - o.discountTotal);

/** Commande livrée ou retirée : points gagnés, et récompenses de parrainage si c'est la commande qui compte. */
export async function onOrderFulfilled(tx: Db, order: FulfilledOrder, at: Date) {
  const settings = await loadLoyaltySettings(tx);
  if (settings.enabled) {
    const points = pointsFor(spentOn(order), settings);
    const added = await grantPoints(tx, {
      customerId: order.customerId,
      points,
      kind: 'earned',
      expiryMonths: settings.expiryMonths,
      orderId: order.id,
      at,
    });
    if (added) {
      await notify(
        tx,
        order.customerId,
        {
          kind: 'loyalty',
          title: `+${plural(points, 'point')} de fidélité`,
          body: `Merci pour votre commande ${order.orderNumber}. Convertissez vos points en avoir dès ${plural(settings.minRedeemPoints, 'point')}.`,
          link: { type: 'loyalty' },
        },
        at,
      );
    }
  }
  await qualifyReferral(tx, order, settings, at);
}

/** Commande remboursée après sa remise : les points qu'elle a rapportés sont retirés (dans la limite du solde). */
export async function onOrderRefunded(tx: Db, order: { id: string; customerId: string }, at: Date) {
  const [earned] = await tx
    .select({ points: s.loyaltyEntries.points })
    .from(s.loyaltyEntries)
    .where(and(eq(s.loyaltyEntries.orderId, order.id), eq(s.loyaltyEntries.kind, 'earned')));
  if (!earned) return;
  await consumePoints(tx, {
    customerId: order.customerId,
    points: earned.points,
    kind: 'reversed',
    orderId: order.id,
    at,
    partial: true,
  });
}

// ─── Client ─────────────────────────────────────────────────────────────────

export async function loyaltyEntriesOf(db: Db, customerId: string, limit: number) {
  return db
    .select({
      entry: s.loyaltyEntries,
      orderNumber: s.orders.orderNumber,
      actorName: s.adminUsers.name,
    })
    .from(s.loyaltyEntries)
    .leftJoin(s.orders, eq(s.orders.id, s.loyaltyEntries.orderId))
    .leftJoin(s.adminUsers, eq(s.adminUsers.id, s.loyaltyEntries.actorId))
    .where(eq(s.loyaltyEntries.customerId, customerId))
    .orderBy(desc(s.loyaltyEntries.createdAt), desc(s.loyaltyEntries.id))
    .limit(limit);
}

export const entryOf = (r: Awaited<ReturnType<typeof loyaltyEntriesOf>>[number]) => {
  const kind = r.entry.kind as LoyaltyEntryKind;
  return {
    id: r.entry.id,
    points: r.entry.points,
    kind,
    label:
      kind === 'earned' && r.orderNumber
        ? `Commande ${r.orderNumber}`
        : kind === 'adjustment'
          ? r.entry.points > 0
            ? 'Points offerts par AfriSime'
            : 'Points retirés par AfriSime'
          : LOYALTY_KIND_LABELS[kind],
    orderNumber: r.orderNumber ?? null,
    at: r.entry.createdAt.toISOString(),
    expiresAt: r.entry.points > 0 ? (r.entry.expiresAt?.toISOString() ?? null) : null,
  };
};

export async function nextExpiry(db: Db, customerId: string, now: Date) {
  const [row] = await db
    .select({ at: s.loyaltyEntries.expiresAt, points: sql<number>`sum(${s.loyaltyEntries.remaining})::int` })
    .from(s.loyaltyEntries)
    .where(
      and(
        eq(s.loyaltyEntries.customerId, customerId),
        gt(s.loyaltyEntries.remaining, 0),
        isNotNull(s.loyaltyEntries.expiresAt),
        gt(s.loyaltyEntries.expiresAt, now),
      ),
    )
    .groupBy(s.loyaltyEntries.expiresAt)
    .orderBy(asc(s.loyaltyEntries.expiresAt))
    .limit(1);
  return row?.at ? { points: Number(row.points), at: row.at.toISOString() } : null;
}

export async function getLoyalty(db: Db, customerId: string, now = new Date()): Promise<Loyalty> {
  const [settings, balance, rows, expiry] = await Promise.all([
    loadLoyaltySettings(db),
    pointsBalance(db, customerId),
    loyaltyEntriesOf(db, customerId, 50),
    nextExpiry(db, customerId, now),
  ]);
  return {
    enabled: settings.enabled,
    balance,
    balanceValue: balance * settings.pointValue,
    pointsPerStep: settings.pointsPerStep,
    stepAmount: settings.stepAmount,
    pointValue: settings.pointValue,
    minRedeemPoints: settings.minRedeemPoints,
    expiryMonths: settings.expiryMonths,
    nextExpiry: expiry,
    entries: rows.map(entryOf),
  };
}

/** Conversion de points en avoir (Idempotency-Key : un double appui ne convertit qu'une fois). */
export async function convertPoints(
  db: Db,
  customerId: string,
  body: ConvertPointsBody,
  key: string,
  now = new Date(),
): Promise<Loyalty> {
  return once(
    db,
    { customerId, key, route: 'POST /v1/me/loyalty/convert', body },
    async (tx) => {
      const settings = await loadLoyaltySettings(tx);
      if (!settings.enabled) {
        throw new ApiError('VALIDATION_ERROR', 'Le programme de fidélité est suspendu pour le moment.', undefined, 422);
      }
      if (body.points < settings.minRedeemPoints) {
        throw new ApiError(
          'VALIDATION_ERROR',
          `Conversion possible à partir de ${plural(settings.minRedeemPoints, 'point')}.`,
          { field: 'points' },
          422,
        );
      }
      const used = await consumePoints(tx, { customerId, points: body.points, kind: 'redeemed', at: now });
      await addStoreCredit(tx, {
        customerId,
        amount: body.points * settings.pointValue,
        reason: 'loyalty',
        note: `${plural(body.points, 'point')} de fidélité convertis`,
        at: now,
      });
      return used!.id;
    },
    () => getLoyalty(db, customerId, now),
  );
}

// ─── Tâche périodique ───────────────────────────────────────────────────────

const dayFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lome' });

/**
 * Expiration des points (une ligne « expirés » par client) et alerte avant expiration
 * (une notification par lot de points, une seule fois).
 */
export async function expireLoyaltyPoints(db: Db, now = new Date()): Promise<{ expired: number; warned: number }> {
  const expiredWhere = (customerId?: string) =>
    and(
      customerId ? eq(s.loyaltyEntries.customerId, customerId) : undefined,
      gt(s.loyaltyEntries.remaining, 0),
      isNotNull(s.loyaltyEntries.expiresAt),
      lte(s.loyaltyEntries.expiresAt, now),
    );
  const due = await db.selectDistinct({ customerId: s.loyaltyEntries.customerId }).from(s.loyaltyEntries).where(expiredWhere());
  for (const { customerId } of due) {
    await db.transaction(async (txn) => {
      const tx = txn as unknown as Db;
      await lockPoints(tx, customerId);
      const rows = await tx
        .select({ id: s.loyaltyEntries.id, remaining: s.loyaltyEntries.remaining })
        .from(s.loyaltyEntries)
        .where(expiredWhere(customerId));
      const points = rows.reduce((n, r) => n + r.remaining, 0);
      if (points === 0) return;
      await tx
        .update(s.loyaltyEntries)
        .set({ remaining: 0 })
        .where(inArray(s.loyaltyEntries.id, rows.map((r) => r.id)));
      await tx.insert(s.loyaltyEntries).values({
        id: newId('pts'),
        customerId,
        points: -points,
        kind: 'expired',
        createdAt: now,
      });
    });
  }

  const settings = await loadLoyaltySettings(db);
  let warned = 0;
  if (settings.enabled && settings.expiryWarningDays > 0) {
    const horizon = new Date(now.getTime() + settings.expiryWarningDays * 86_400_000);
    const soon = await db
      .select({
        id: s.loyaltyEntries.id,
        customerId: s.loyaltyEntries.customerId,
        remaining: s.loyaltyEntries.remaining,
        expiresAt: s.loyaltyEntries.expiresAt,
      })
      .from(s.loyaltyEntries)
      .where(
        and(
          gt(s.loyaltyEntries.remaining, 0),
          isNull(s.loyaltyEntries.expiryNotifiedAt),
          gt(s.loyaltyEntries.expiresAt, now),
          lte(s.loyaltyEntries.expiresAt, horizon),
        ),
      )
      .orderBy(asc(s.loyaltyEntries.expiresAt));
    const byCustomer = new Map<string, typeof soon>();
    for (const r of soon) byCustomer.set(r.customerId, [...(byCustomer.get(r.customerId) ?? []), r]);
    for (const [customerId, rows] of byCustomer) {
      const points = rows.reduce((n, r) => n + r.remaining, 0);
      const first = rows[0]!.expiresAt!;
      await db.transaction(async (txn) => {
        const tx = txn as unknown as Db;
        await tx
          .update(s.loyaltyEntries)
          .set({ expiryNotifiedAt: now })
          .where(inArray(s.loyaltyEntries.id, rows.map((r) => r.id)));
        await notify(
          tx,
          customerId,
          {
            kind: 'loyalty',
            title: `${plural(points, 'point')} bientôt expiré${points > 1 ? 's' : ''}`,
            body: `À partir du ${dayFmt.format(first)}. Convertissez-les en avoir avant cette date.`,
            link: { type: 'loyalty' },
          },
          now,
        );
      });
      warned++;
    }
  }
  return { expired: due.length, warned };
}
