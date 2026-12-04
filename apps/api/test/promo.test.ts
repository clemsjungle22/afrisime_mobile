import type { AdminPromoCodeBodyInput, AdminRole, CartValidateLine, QuoteRequestInput } from '@afrisime/shared';
import { AdminPromoCodeBody, promoDiscount } from '@afrisime/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PUT as updatePromoRoute } from '@/app/v1/admin/promo-codes/[id]/route';
import { GET as listPromosRoute, POST as createPromoRoute } from '@/app/v1/admin/promo-codes/route';
import { login } from '@/server/admin/auth';
import { hashPassword } from '@/server/admin/crypto';
import { getAdminOrder } from '@/server/admin/orders';
import { invalidateCatalog } from '@/server/catalog/service';
import { createQuote, getDeliveryOptions } from '@/server/checkout/service';
import { createAddress } from '@/server/customers/addresses';
import { setDb } from '@/server/db/client';
import * as s from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { ApiError } from '@/server/http/errors';
import { createOrder } from '@/server/orders/service';
import { call } from './call';
import { cancelAsTeam } from './cancel';
import { createTestDb } from './pglite';

let t: Awaited<ReturnType<typeof createTestDb>>;
const tokens: Partial<Record<AdminRole, string>> = {};
let seq = 0;

/** Même horloge que les tests de commande : créneaux du jour à partir de 08:00. */
const NOW = new Date('2037-10-13T07:00:00.000Z');
const RIZ_5KG = 'var_riz-parfume-savana_0'; // 4 750 F
const line = (quantity: number): CartValidateLine => ({
  variantId: RIZ_5KG,
  quantity,
  expectedUnitPrice: 4750,
  expectedAvailability: 'available',
});

beforeAll(async () => {
  t = await createTestDb();
  await seedDatabase(t.db);
  setDb(t.db);
  invalidateCatalog();
  const hash = await hashPassword('mot-de-passe-promo');
  for (const role of ['admin', 'support'] as AdminRole[]) {
    const email = `${role}@promo.test`;
    await t.db.insert(s.adminUsers).values({
      id: `adm_promo_${role}`,
      email,
      name: `Équipe ${role}`,
      // Un administrateur doit passer la 2FA : connexion avec un autre rôle, promu ensuite.
      role: role === 'admin' ? 'orders' : role,
      passwordHash: hash,
      mustChangePassword: false,
    });
    tokens[role] = (
      (await login(t.db, { email, password: 'mot-de-passe-promo' }, { ip: '1.1.1.1', userAgent: null })) as {
        token: string;
      }
    ).token;
  }
  await t.db.update(s.adminUsers).set({ role: 'admin' }).where(eq(s.adminUsers.id, 'adm_promo_admin'));
});
afterAll(async () => {
  setDb(null);
  invalidateCatalog();
  await t.close();
});

async function newCustomer() {
  const id = `usr_promo_${++seq}`;
  await t.db.insert(s.customers).values({ id, phone: `+2289${String(6100000 + seq).slice(-7)}` });
  const address = await createAddress(t.db, id, {
    label: 'Maison',
    recipientName: 'Ama Koffi',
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

async function quote(c: Awaited<ReturnType<typeof newCustomer>>, promoCode: string | null, quantity = 2) {
  const options = await getDeliveryOptions(t.db, c.customer, c.address.id, NOW);
  const request: QuoteRequestInput = {
    fulfillment: 'delivery',
    addressId: c.address.id,
    agencyId: null,
    slotId: options.delivery!.slots.find((x) => x.available)!.id,
    paymentMethod: 'cash_on_delivery',
    useCredit: false,
    promoCode,
    lines: [line(quantity)],
  };
  return createQuote(t.db, c.customer, request, NOW);
}

/** Refus attendu sur le champ « promoCode », avec ce message. */
async function refused(promise: Promise<unknown>, message: RegExp) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).details).toMatchObject({ field: 'promoCode' });
  expect((error as ApiError).message).toMatch(message);
}

async function createCode(body: AdminPromoCodeBodyInput) {
  const res = await call(createPromoRoute, 'POST', '/v1/admin/promo-codes', { token: tokens.admin, body });
  expect(res.status).toBe(201);
  return res.body as { id: string; code: string };
}

describe('codes promo : réglages par l’équipe', () => {
  it('seul l’administrateur crée et modifie ; code unique ; toute l’équipe consulte', async () => {
    const denied = await call(createPromoRoute, 'POST', '/v1/admin/promo-codes', {
      token: tokens.support,
      body: { code: 'INTERDIT', percent: 10 },
    });
    expect(denied.status).toBe(403);

    const created = await createCode({ code: ' ete10 ', percent: 10, maxDiscount: 1000 });
    expect(created).toMatchObject({ code: 'ETE10', status: 'active', uses: 0, oncePerCustomer: true });

    const twice = await call(createPromoRoute, 'POST', '/v1/admin/promo-codes', {
      token: tokens.admin,
      body: { code: 'ETE10', percent: 5 },
    });
    expect(twice.status).toBe(422);

    const off = await call(updatePromoRoute, 'PUT', `/v1/admin/promo-codes/${created.id}`, {
      token: tokens.admin,
      params: { id: created.id },
      body: { ...AdminPromoCodeBody.parse({ code: 'ETE10', percent: 15, maxDiscount: 1000 }), isActive: false },
    });
    expect(off.body).toMatchObject({ percent: 15, isActive: false, status: 'inactive' });

    const list = await call(listPromosRoute, 'GET', '/v1/admin/promo-codes', { token: tokens.support });
    expect(list.status).toBe(200);
    expect(list.body.items.map((p: { code: string }) => p.code)).toContain('ETE10');
  });

  it('calcul : pourcentage arrondi à l’unité inférieure, plafonné, jamais plus que les articles', () => {
    expect(promoDiscount(9500, 10, null)).toBe(950);
    expect(promoDiscount(9999, 15, null)).toBe(1499);
    expect(promoDiscount(9500, 10, 500)).toBe(500);
    expect(promoDiscount(100, 90, null)).toBe(90);
  });
});

describe('codes promo au checkout', () => {
  it('réduction dans le devis et la commande ; une seule utilisation par client ; rendue si annulée', async () => {
    await createCode({ code: 'RIZ10', percent: 10, maxDiscount: 800 });
    const c = await newCustomer();

    const q = await quote(c, 'riz10');
    expect(q.subtotal).toBe(9500);
    expect(q.promo).toEqual({ code: 'RIZ10', percent: 10, discount: 800 });
    expect(q.discountTotal).toBe(800);
    const without = await quote(c, null);
    expect(q.total).toBe(without.total - 800);

    const order = await createOrder(t.db, c.customer, q.quoteId, 'cle-promo-1', NOW);
    expect(order).toMatchObject({ promoCode: 'RIZ10', discountTotal: 800, total: q.total });
    expect((await getAdminOrder(t.db, order.id, 'admin')).promoCode).toBe('RIZ10');

    await refused(quote(c, 'RIZ10'), /déjà utilisé/);
    // Un autre client peut l'utiliser.
    expect((await quote(await newCustomer(), 'RIZ10')).promo?.code).toBe('RIZ10');

    // Commande annulée : l'utilisation est rendue.
    await cancelAsTeam(t.db, order.id, NOW);
    expect((await quote(c, 'RIZ10')).promo?.discount).toBe(800);
  });

  it('refus clairs : inconnu, désactivé, pas commencé, expiré, minimum, première commande', async () => {
    const c = await newCustomer();
    await refused(quote(c, 'NEXISTEPAS'), /inconnu/);

    await createCode({ code: 'PAUSE', percent: 10, isActive: false });
    await refused(quote(c, 'PAUSE'), /plus valable/);

    await createCode({ code: 'BIENTOT', percent: 10, startsAt: '2037-10-20T00:00:00.000Z' });
    await refused(quote(c, 'BIENTOT'), /pas encore valable/);

    await createCode({ code: 'FINI', percent: 10, endsAt: '2037-10-01T00:00:00.000Z' });
    await refused(quote(c, 'FINI'), /expiré/);

    await createCode({ code: 'GROS', percent: 10, minOrderAmount: 10_000 });
    await refused(quote(c, 'GROS', 2), /dès 10[\s ]000/);
    expect((await quote(c, 'GROS', 3)).promo?.code).toBe('GROS');

    await createCode({ code: 'BIENVENUE', percent: 20, firstOrderOnly: true });
    const first = await quote(c, 'BIENVENUE');
    expect(first.promo?.percent).toBe(20);
    await createOrder(t.db, c.customer, (await quote(c, null)).quoteId, 'cle-promo-2', NOW);
    await refused(quote(c, 'BIENVENUE'), /première commande/);
  });

  it('nombre total d’utilisations : la commande est refusée si le dernier code part entre-temps', async () => {
    await createCode({ code: 'UNSEUL', percent: 10, maxUses: 1 });
    const a = await newCustomer();
    const b = await newCustomer();
    const qa = await quote(a, 'UNSEUL');
    const qb = await quote(b, 'UNSEUL');
    await createOrder(t.db, a.customer, qa.quoteId, 'cle-promo-3', NOW);

    const late = await createOrder(t.db, b.customer, qb.quoteId, 'cle-promo-4', NOW).catch((e: unknown) => e);
    expect(late).toBeInstanceOf(ApiError);
    expect((late as ApiError).code).toBe('QUOTE_EXPIRED');
    expect((late as ApiError).message).toMatch(/plus disponible/);
    await refused(quote(b, 'UNSEUL'), /plus disponible/);

    const list = await call(listPromosRoute, 'GET', '/v1/admin/promo-codes', { token: tokens.admin });
    const row = list.body.items.find((p: { code: string }) => p.code === 'UNSEUL');
    expect(row).toMatchObject({ uses: 1, status: 'exhausted', discountGiven: 950 });
  });
});
