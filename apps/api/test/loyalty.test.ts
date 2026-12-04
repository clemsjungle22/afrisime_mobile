import type { AdminRole, LoyaltySettings, OrderStatus, QuoteRequestInput } from '@afrisime/shared';
import { DEFAULT_LOYALTY_SETTINGS } from '@afrisime/shared';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POST as adjustRoute } from '@/app/v1/admin/customers/[id]/loyalty/adjust/route';
import { GET as overviewRoute, PUT as settingsRoute } from '@/app/v1/admin/loyalty/route';
import { POST as cancelReferralRoute } from '@/app/v1/admin/referrals/[id]/cancel/route';
import { POST as rewardReferralRoute } from '@/app/v1/admin/referrals/[id]/reward/route';
import { login } from '@/server/admin/auth';
import { hashPassword } from '@/server/admin/crypto';
import { invalidateCatalog } from '@/server/catalog/service';
import { createQuote, getDeliveryOptions } from '@/server/checkout/service';
import { createAddress } from '@/server/customers/addresses';
import { storeCreditBalance } from '@/server/customers/storeCredit';
import { type Db, setDb } from '@/server/db/client';
import * as s from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { ApiError } from '@/server/http/errors';
import { claimReferral, getReferral } from '@/server/loyalty/referral';
import { convertPoints, expireLoyaltyPoints, getLoyalty, pointsBalance } from '@/server/loyalty/service';
import { createOrder } from '@/server/orders/service';
import { transition } from '@/server/orders/state';
import { call } from './call';
import { cancelAsTeam } from './cancel';
import { createTestDb } from './pglite';

let t: Awaited<ReturnType<typeof createTestDb>>;
const tokens: Partial<Record<AdminRole, string>> = {};
let seq = 0;

const NOW = new Date('2037-10-13T07:00:00.000Z');
const DAY = 86_400_000;
const RIZ_5KG = 'var_riz-parfume-savana_0'; // 4 750 F

beforeAll(async () => {
  t = await createTestDb();
  await seedDatabase(t.db);
  setDb(t.db);
  invalidateCatalog();
  const hash = await hashPassword('mot-de-passe-fidelite');
  for (const role of ['admin', 'support'] as AdminRole[]) {
    const email = `${role}@fidelite.test`;
    await t.db.insert(s.adminUsers).values({
      id: `adm_fid_${role}`,
      email,
      name: `Équipe ${role}`,
      role: role === 'admin' ? 'orders' : role,
      passwordHash: hash,
      mustChangePassword: false,
    });
    tokens[role] = (
      (await login(t.db, { email, password: 'mot-de-passe-fidelite' }, { ip: '1.1.1.1', userAgent: null })) as {
        token: string;
      }
    ).token;
  }
  await t.db.update(s.adminUsers).set({ role: 'admin' }).where(eq(s.adminUsers.id, 'adm_fid_admin'));
});
afterAll(async () => {
  setDb(null);
  invalidateCatalog();
  await t.close();
});

async function newCustomer(firstName = 'Ama') {
  const id = `usr_fid_${++seq}`;
  await t.db.insert(s.customers).values({ id, phone: `+2289${String(6200000 + seq).slice(-7)}`, firstName, lastName: 'Koffi' });
  const address = await createAddress(t.db, id, {
    label: 'Maison',
    recipientName: `${firstName} Koffi`,
    phone: '+22890112233',
    district: 'Tokoin',
    city: 'Lomé',
    landmark: 'Portail bleu',
    instructions: null,
    location: null,
    isDefault: true,
  });
  return { customer: { id, segment: 'retail' }, address };
}
type Customer = Awaited<ReturnType<typeof newCustomer>>;

/** Commande payée à la livraison de `quantity` sacs de riz (4 750 F l'un). */
async function order(c: Customer, quantity: number) {
  const options = await getDeliveryOptions(t.db, c.customer, c.address.id, NOW);
  const request: QuoteRequestInput = {
    fulfillment: 'delivery',
    addressId: c.address.id,
    agencyId: null,
    slotId: options.delivery!.slots.find((x) => x.available)!.id,
    paymentMethod: 'cash_on_delivery',
    useCredit: false,
    lines: [{ variantId: RIZ_5KG, quantity, expectedUnitPrice: 4750, expectedAvailability: 'available' }],
  };
  const q = await createQuote(t.db, c.customer, request, NOW);
  return createOrder(t.db, c.customer, q.quoteId, `cle-fid-${++seq}`, NOW);
}

async function move(orderId: string, from: OrderStatus, to: OrderStatus, at = NOW) {
  return t.db.transaction(async (txn) => transition(txn as unknown as Db, orderId, [from], to, null, at));
}

async function deliver(orderId: string, at = NOW) {
  expect(await move(orderId, 'confirmed', 'out_for_delivery', at)).toBe(true);
  expect(await move(orderId, 'out_for_delivery', 'delivered', at)).toBe(true);
}

async function setSettings(patch: Partial<LoyaltySettings>) {
  const res = await call(settingsRoute, 'PUT', '/v1/admin/loyalty', {
    token: tokens.admin,
    body: { ...DEFAULT_LOYALTY_SETTINGS, ...patch, referral: { ...DEFAULT_LOYALTY_SETTINGS.referral, ...patch.referral } },
  });
  expect(res.status).toBe(200);
}

async function refusal(promise: Promise<unknown>, message: RegExp) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).message).toMatch(message);
}

describe('points de fidélité', () => {
  it('gagnés à la livraison, une seule fois ; rien sur une commande annulée', async () => {
    const c = await newCustomer();
    const o = await order(c, 3); // 14 250 F → 14 points
    expect(await pointsBalance(t.db, c.customer.id)).toBe(0);
    await deliver(o.id);
    expect(await pointsBalance(t.db, c.customer.id)).toBe(14);

    const loyalty = await getLoyalty(t.db, c.customer.id, NOW);
    expect(loyalty).toMatchObject({ balance: 14, balanceValue: 140, minRedeemPoints: 100 });
    expect(loyalty.entries[0]).toMatchObject({ kind: 'earned', points: 14, label: `Commande ${o.orderNumber}` });
    expect(loyalty.nextExpiry?.points).toBe(14);

    const [notification] = await t.db
      .select()
      .from(s.notifications)
      .where(and(eq(s.notifications.customerId, c.customer.id), eq(s.notifications.kind, 'loyalty')));
    expect(notification?.title).toBe('+14 points de fidélité');

    const cancelled = await order(c, 3);
    await cancelAsTeam(t.db, cancelled.id, NOW);
    expect(await pointsBalance(t.db, c.customer.id)).toBe(14);

    // Remboursée après la remise : points retirés.
    expect(await move(o.id, 'delivered', 'refunded')).toBe(true);
    expect(await pointsBalance(t.db, c.customer.id)).toBe(0);
  });

  it('conversion en avoir : minimum, solde, un seul débit par appui', async () => {
    const c = await newCustomer();
    const denied = await call(adjustRoute, 'POST', `/v1/admin/customers/${c.customer.id}/loyalty/adjust`, {
      token: tokens.support,
      params: { id: c.customer.id },
      body: { points: 200, reason: 'Geste commercial' },
    });
    expect(denied.status).toBe(403);
    const added = await call(adjustRoute, 'POST', `/v1/admin/customers/${c.customer.id}/loyalty/adjust`, {
      token: tokens.admin,
      params: { id: c.customer.id },
      body: { points: 200, reason: 'Geste commercial' },
    });
    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({ balance: 200, balanceValue: 2000 });
    expect(added.body.entries[0]).toMatchObject({ kind: 'adjustment', note: 'Geste commercial', actorName: 'Équipe admin' });

    await refusal(convertPoints(t.db, c.customer.id, { points: 50 }, 'cle-conv-0001', NOW), /à partir de 100 points/);
    await refusal(convertPoints(t.db, c.customer.id, { points: 300 }, 'cle-conv-0002', NOW), /Solde insuffisant : 200 points/);

    const after = await convertPoints(t.db, c.customer.id, { points: 150 }, 'cle-conv-0003', NOW);
    expect(after.balance).toBe(50);
    expect(await storeCreditBalance(t.db, c.customer.id)).toBe(1500);
    // Même appui rejoué : rien de plus.
    await convertPoints(t.db, c.customer.id, { points: 150 }, 'cle-conv-0003', NOW);
    expect(await pointsBalance(t.db, c.customer.id)).toBe(50);
    expect(await storeCreditBalance(t.db, c.customer.id)).toBe(1500);

    // Retrait par l'administrateur, jamais en dessous de zéro.
    const tooMuch = await call(adjustRoute, 'POST', `/v1/admin/customers/${c.customer.id}/loyalty/adjust`, {
      token: tokens.admin,
      params: { id: c.customer.id },
      body: { points: -80, reason: 'Correction' },
    });
    expect(tooMuch.status).toBe(422);
  });

  it('expiration : alerte avant, puis retrait des points restants', async () => {
    await setSettings({ expiryMonths: 1, expiryWarningDays: 7 });
    const c = await newCustomer();
    const o = await order(c, 2); // 9 points
    await deliver(o.id);
    expect((await getLoyalty(t.db, c.customer.id, NOW)).expiryMonths).toBe(1);

    await expireLoyaltyPoints(t.db, new Date(NOW.getTime() + 10 * DAY));
    const warnings = () =>
      t.db
        .select()
        .from(s.notifications)
        .where(and(eq(s.notifications.customerId, c.customer.id), eq(s.notifications.title, '9 points bientôt expirés')));
    expect(await warnings()).toHaveLength(0);

    const soon = new Date(NOW.getTime() + 26 * DAY);
    await expireLoyaltyPoints(t.db, soon);
    await expireLoyaltyPoints(t.db, soon);
    expect(await warnings()).toHaveLength(1);

    await expireLoyaltyPoints(t.db, new Date(NOW.getTime() + 40 * DAY));
    expect(await pointsBalance(t.db, c.customer.id)).toBe(0);
    const loyalty = await getLoyalty(t.db, c.customer.id, NOW);
    expect(loyalty.entries[0]).toMatchObject({ kind: 'expired', points: -9 });
    await setSettings({});
  });

  it('programme coupé par l’administrateur : plus de points ni de conversion', async () => {
    const denied = await call(settingsRoute, 'PUT', '/v1/admin/loyalty', {
      token: tokens.support,
      body: DEFAULT_LOYALTY_SETTINGS,
    });
    expect(denied.status).toBe(403);
    await setSettings({ enabled: false });
    const c = await newCustomer();
    const o = await order(c, 3);
    await deliver(o.id);
    expect(await pointsBalance(t.db, c.customer.id)).toBe(0);
    await setSettings({});
    const overview = await call(overviewRoute, 'GET', '/v1/admin/loyalty', { token: tokens.support });
    expect(overview.body.settings.enabled).toBe(true);
  });
});

describe('parrainage', () => {
  it('code, garde-fous, récompense à la première commande livrée au-dessus du minimum', async () => {
    const parrain = await newCustomer('Kossi');
    const { code } = await getReferral(t.db, parrain.customer.id, NOW);
    expect(code).toMatch(/^KOSSI-[2-9A-Z]{4}$/);
    expect((await getReferral(t.db, parrain.customer.id, NOW)).code).toBe(code);

    await refusal(claimReferral(t.db, parrain.customer.id, code, NOW), /propre code/);
    await refusal(claimReferral(t.db, (await newCustomer()).customer.id, 'INCONNU-1', NOW), /inconnu/);

    const ancien = await newCustomer();
    await order(ancien, 1);
    await refusal(claimReferral(t.db, ancien.customer.id, code, NOW), /avant la première commande/);

    const filleul = await newCustomer('Afi');
    const claimed = await claimReferral(t.db, filleul.customer.id, code, NOW);
    expect(claimed).toMatchObject({ canClaim: false, sponsor: { name: 'Kossi K.', status: 'pending' } });
    await refusal(claimReferral(t.db, filleul.customer.id, code, NOW), /déjà un parrain/);
    // Parrainage croisé refusé.
    const filleulCode = (await getReferral(t.db, filleul.customer.id, NOW)).code;
    await refusal(claimReferral(t.db, parrain.customer.id, filleulCode, NOW), /parrainez déjà|avant la première commande/);

    // Première commande sous le minimum (5 000 F) : rien ; la suivante déclenche.
    const small = await order(filleul, 1);
    await deliver(small.id);
    expect((await getReferral(t.db, parrain.customer.id, NOW)).referees[0]?.status).toBe('pending');
    const big = await order(filleul, 2);
    await deliver(big.id);

    const mine = await getReferral(t.db, parrain.customer.id, NOW);
    expect(mine.referees[0]).toMatchObject({ name: 'Afi K.', status: 'rewarded', reward: 1000 });
    expect(mine.rewardedThisYear).toBe(1);
    expect(await storeCreditBalance(t.db, parrain.customer.id)).toBe(1000);
    expect(await storeCreditBalance(t.db, filleul.customer.id)).toBe(1000);

    // Rejoué : jamais deux fois.
    expect(await move(big.id, 'delivered', 'refunded')).toBe(true);
    expect(await storeCreditBalance(t.db, parrain.customer.id)).toBe(1000);
  });

  it('plafond annuel, récompense manuelle et annulation par l’administrateur', async () => {
    await setSettings({ referral: { ...DEFAULT_LOYALTY_SETTINGS.referral, maxPerYear: 1, referrerReward: 2000, refereeReward: 500 } });
    const parrain = await newCustomer('Yao');
    const { code } = await getReferral(t.db, parrain.customer.id, NOW);
    const [a, b, c] = [await newCustomer('Abla'), await newCustomer('Badu'), await newCustomer('Cica')];
    for (const x of [a, b, c]) await claimReferral(t.db, x.customer.id, code, NOW);
    const ids = async () => {
      const rows = await t.db.select().from(s.referrals).where(eq(s.referrals.referrerId, parrain.customer.id));
      return new Map(rows.map((r) => [r.refereeId, r.id]));
    };
    const byReferee = await ids();

    const rewarded = await call(rewardReferralRoute, 'POST', '/v1/admin/referrals/x/reward', {
      token: tokens.admin,
      params: { id: byReferee.get(a.customer.id)! },
    });
    expect(rewarded.status).toBe(200);
    expect(rewarded.body).toMatchObject({ status: 'rewarded', referrerReward: 2000, refereeReward: 500 });
    expect(await storeCreditBalance(t.db, parrain.customer.id)).toBe(2000);

    // Plafond atteint : seul le filleul reçoit son avoir (même horloge que la récompense manuelle).
    const o = await order(b, 2);
    await deliver(o.id, new Date());
    const [capped] = await t.db.select().from(s.referrals).where(eq(s.referrals.id, byReferee.get(b.customer.id)!));
    expect(capped).toMatchObject({ status: 'rewarded', referrerReward: 0, refereeReward: 500 });
    expect(capped?.note).toMatch(/Plafond/);
    expect(await storeCreditBalance(t.db, parrain.customer.id)).toBe(2000);
    expect(await storeCreditBalance(t.db, b.customer.id)).toBe(500);

    const cancelled = await call(cancelReferralRoute, 'POST', '/v1/admin/referrals/x/cancel', {
      token: tokens.admin,
      params: { id: byReferee.get(c.customer.id)! },
      body: { reason: 'Même personne, deux numéros' },
    });
    expect(cancelled.body).toMatchObject({ status: 'cancelled', note: 'Même personne, deux numéros' });
    const later = await order(c, 2);
    await deliver(later.id);
    expect(await storeCreditBalance(t.db, c.customer.id)).toBe(0);
    await setSettings({});
  });
});
