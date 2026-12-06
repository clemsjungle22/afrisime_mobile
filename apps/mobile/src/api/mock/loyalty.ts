import {
  type ConvertPointsBody,
  DEFAULT_LOYALTY_SETTINGS,
  Loyalty,
  type LoyaltyEntry,
  pointsFor,
  Referral,
  type UserProfile,
} from '@afrisime/shared';
import { withAuth, withRetry } from '../client';
import { requireUser } from './authServer';
import { type MockDb, type MockLoyalty, loadDb, saveDb } from './db';
import { materialize } from './orderServer';
import { simulate, mockError } from './simulate';
import { addCredit } from './storeCredit';

/**
 * Fidélité et parrainage du mode démo : réglages par défaut du serveur, points calculés depuis les
 * commandes livrées (progression simulée), conversions enregistrées. Pas d'expiration en démo.
 */

const settings = DEFAULT_LOYALTY_SETTINGS;
const YEAR_MS = 365 * 86_400_000;

const stateOf = (db: MockDb, userId: string): MockLoyalty =>
  (db.loyalty ??= {})[userId] ?? { redeemed: [], sponsorCode: null };

function entriesOf(db: MockDb, userId: string, now: number): LoyaltyEntry[] {
  const earned: LoyaltyEntry[] = (db.orders[userId] ?? [])
    .map((o) => materialize(o, now))
    .filter((o) => o.status === 'delivered' || o.status === 'completed')
    .map((o) => {
      const at = o.history[o.history.length - 1]!.at;
      return {
        id: `pts_${o.id}`,
        points: pointsFor(o.subtotal - o.discountTotal, settings),
        kind: 'earned' as const,
        label: `Commande ${o.orderNumber}`,
        orderNumber: o.orderNumber,
        at,
        expiresAt: new Date(Date.parse(at) + YEAR_MS).toISOString(),
      };
    })
    .filter((e) => e.points > 0);
  const redeemed: LoyaltyEntry[] = stateOf(db, userId).redeemed.map((r) => ({
    id: r.id,
    points: -r.points,
    kind: 'redeemed',
    label: 'Convertis en avoir',
    orderNumber: null,
    at: r.at,
    expiresAt: null,
  }));
  return [...earned, ...redeemed].sort((a, b) => b.at.localeCompare(a.at));
}

export function loyaltyOf(db: MockDb, userId: string, now: number): Loyalty {
  const entries = entriesOf(db, userId, now);
  const balance = Math.max(0, entries.reduce((n, e) => n + e.points, 0));
  const firstEarned = [...entries].reverse().find((e) => e.kind === 'earned');
  return {
    enabled: settings.enabled,
    balance,
    balanceValue: balance * settings.pointValue,
    pointsPerStep: settings.pointsPerStep,
    stepAmount: settings.stepAmount,
    pointValue: settings.pointValue,
    minRedeemPoints: settings.minRedeemPoints,
    expiryMonths: settings.expiryMonths,
    nextExpiry: balance > 0 && firstEarned?.expiresAt ? { points: balance, at: firstEarned.expiresAt } : null,
    entries,
  };
}

export function getMockLoyalty(signal?: AbortSignal): Promise<Loyalty> {
  return withRetry(
    () =>
      withAuth((token) =>
        simulate(Loyalty, async () => {
          const user = await requireUser(token);
          return loyaltyOf(await loadDb(), user.id, Date.now());
        }),
      ),
    { canRetry: true, signal },
  );
}

export function convertMockPoints(body: ConvertPointsBody, idempotencyKey: string): Promise<Loyalty> {
  return withAuth((token) =>
    simulate(Loyalty, async () => {
      const user = await requireUser(token);
      const db = await loadDb();
      const now = Date.now();
      const state = stateOf(db, user.id);
      if (!state.redeemed.some((r) => r.key === idempotencyKey)) {
        const { balance } = loyaltyOf(db, user.id, now);
        if (body.points < settings.minRedeemPoints) {
          throw mockError('VALIDATION_ERROR', `Conversion possible à partir de ${settings.minRedeemPoints} points.`, 422, { field: 'points' });
        }
        if (body.points > balance) {
          throw mockError('VALIDATION_ERROR', `Solde insuffisant : ${balance} points disponibles.`, 422, { field: 'points' });
        }
        state.redeemed.push({ id: `pts_conv_${now.toString(36)}`, points: body.points, at: new Date(now).toISOString(), key: idempotencyKey });
        db.loyalty[user.id] = state;
        addCredit(db, user.id, {
          amount: body.points * settings.pointValue,
          reason: 'loyalty',
          label: `${body.points} points de fidélité convertis`,
          at: now,
        });
        await saveDb(db);
      }
      return loyaltyOf(db, user.id, now);
    }),
  );
}

function codeOf(user: UserProfile) {
  const prefix = (user.firstName ?? '').normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 5);
  let hash = 0;
  for (const ch of user.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `${prefix.length >= 2 ? prefix : 'AFS'}-${hash.toString(36).toUpperCase().padStart(4, '7').slice(-4)}`;
}

function referralOf(db: MockDb, user: UserProfile): Referral {
  const state = stateOf(db, user.id);
  const r = settings.referral;
  const ordered = (db.orders[user.id] ?? []).some((o) => o.status !== 'cancelled');
  return {
    enabled: r.enabled,
    code: codeOf(user),
    referrerReward: r.referrerReward,
    refereeReward: r.refereeReward,
    minOrderAmount: r.minOrderAmount,
    canClaim: r.enabled && !state.sponsorCode && !ordered,
    sponsor: state.sponsorCode ? { name: 'Kossi A.', status: 'pending' } : null,
    referees: [],
    rewardedThisYear: 0,
    maxPerYear: r.maxPerYear,
  };
}

export function getMockReferral(signal?: AbortSignal): Promise<Referral> {
  return withRetry(
    () =>
      withAuth((token) =>
        simulate(Referral, async () => {
          const user = await requireUser(token);
          return referralOf(await loadDb(), user);
        }),
      ),
    { canRetry: true, signal },
  );
}

export function claimMockReferral(code: string): Promise<Referral> {
  return withAuth((token) =>
    simulate(Referral, async () => {
      const user = await requireUser(token);
      const db = await loadDb();
      const current = referralOf(db, user);
      if (code === current.code) throw mockError('VALIDATION_ERROR', 'Vous ne pouvez pas utiliser votre propre code.', 422, { field: 'code' });
      if (current.sponsor) throw mockError('VALIDATION_ERROR', 'Vous avez déjà un parrain.', 422, { field: 'code' });
      if (!current.canClaim) {
        throw mockError('VALIDATION_ERROR', 'Le code de parrainage se saisit avant la première commande.', 422, { field: 'code' });
      }
      db.loyalty ??= {};
      db.loyalty[user.id] = { ...stateOf(db, user.id), sponsorCode: code };
      await saveDb(db);
      return referralOf(db, user);
    }),
  );
}
