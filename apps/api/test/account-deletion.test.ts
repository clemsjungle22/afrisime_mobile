import type { AdminRole, OrderStatus, QuoteRequestInput } from '@afrisime/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POST as completeRoute } from '@/app/v1/admin/deletion-requests/[id]/complete/route';
import { POST as rejectRoute } from '@/app/v1/admin/deletion-requests/[id]/reject/route';
import { GET as listRoute } from '@/app/v1/admin/deletion-requests/route';
import { POST as unblockRoute } from '@/app/v1/admin/customers/[id]/unblock/route';
import { login } from '@/server/admin/auth';
import { hashPassword } from '@/server/admin/crypto';
import { invalidateCatalog } from '@/server/catalog/service';
import { createQuote, getDeliveryOptions } from '@/server/checkout/service';
import { createAddress } from '@/server/customers/addresses';
import {
  checkAccountDeletion,
  deleteOwnAccount,
  MAX_REQUESTS_PER_IP_PER_HOUR,
  requestAccountDeletion,
} from '@/server/customers/deletion';
import { addStoreCredit } from '@/server/customers/storeCredit';
import { type Db, setDb } from '@/server/db/client';
import * as s from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { ApiError } from '@/server/http/errors';
import { type MediaStorage, setMediaStorage } from '@/server/media';
import { createOrder } from '@/server/orders/service';
import { transition } from '@/server/orders/state';
import { call } from './call';
import { createTestDb } from './pglite';

let t: Awaited<ReturnType<typeof createTestDb>>;
const tokens: Partial<Record<AdminRole, string>> = {};
let seq = 0;
const NOW = new Date('2037-10-13T07:00:00.000Z');
const RIZ_5KG = 'var_riz-parfume-savana_0';
const removed: string[] = [];

const memoryStorage: MediaStorage = {
  put: async () => undefined,
  get: async () => null,
  remove: async (key) => {
    removed.push(key);
  },
};

beforeAll(async () => {
  t = await createTestDb();
  await seedDatabase(t.db);
  setDb(t.db);
  setMediaStorage(memoryStorage);
  invalidateCatalog();
  const hash = await hashPassword('mot-de-passe-suppression');
  for (const role of ['support', 'catalog'] as AdminRole[]) {
    const email = `${role}@suppression.test`;
    await t.db.insert(s.adminUsers).values({
      id: `adm_del_${role}`,
      email,
      name: `Équipe ${role}`,
      role,
      passwordHash: hash,
      mustChangePassword: false,
    });
    tokens[role] = (
      (await login(t.db, { email, password: 'mot-de-passe-suppression' }, { ip: '1.1.1.1', userAgent: null })) as {
        token: string;
      }
    ).token;
  }
});
afterAll(async () => {
  setDb(null);
  setMediaStorage(null);
  invalidateCatalog();
  await t.close();
});

async function newCustomer() {
  const id = `usr_del_${++seq}`;
  const phone = `+2289${String(6300000 + seq).slice(-7)}`;
  await t.db.insert(s.customers).values({ id, phone, firstName: 'Kossi', lastName: 'Mensah', email: 'kossi@exemple.tg', marketingConsent: true });
  const address = await createAddress(t.db, id, {
    label: 'Maison',
    recipientName: 'Kossi Mensah',
    phone: '+22890112233',
    district: 'Tokoin',
    city: 'Lomé',
    landmark: 'Portail bleu',
    instructions: 'Appeler en arrivant',
    location: null,
    isDefault: true,
  });
  return { id, phone, customer: { id, segment: 'retail' }, address };
}
type Customer = Awaited<ReturnType<typeof newCustomer>>;

async function order(c: Customer) {
  const options = await getDeliveryOptions(t.db, c.customer, c.address.id, NOW);
  const request: QuoteRequestInput = {
    fulfillment: 'delivery',
    addressId: c.address.id,
    agencyId: null,
    slotId: options.delivery!.slots.find((x) => x.available)!.id,
    paymentMethod: 'cash_on_delivery',
    useCredit: false,
    lines: [{ variantId: RIZ_5KG, quantity: 1, expectedUnitPrice: 4750, expectedAvailability: 'available' }],
  };
  const q = await createQuote(t.db, c.customer, request, NOW);
  return createOrder(t.db, c.customer, q.quoteId, `cle-del-${++seq}`, NOW);
}

const move = (orderId: string, from: OrderStatus, to: OrderStatus) =>
  t.db.transaction(async (txn) => transition(txn as unknown as Db, orderId, [from], to, null, NOW));

async function deliver(orderId: string) {
  expect(await move(orderId, 'confirmed', 'out_for_delivery')).toBe(true);
  expect(await move(orderId, 'out_for_delivery', 'delivered')).toBe(true);
}

async function refusal(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  return (error as ApiError).message;
}

describe('suppression de compte depuis l’app', () => {
  it('bloquée par une commande en cours, une dette de crédit ou un carnet non remis', async () => {
    const c = await newCustomer();
    const o = await order(c);
    let check = await checkAccountDeletion(t.db, c.id);
    expect(check.canDelete).toBe(false);
    expect(check.blockers.map((b) => b.kind)).toEqual(['open_order']);
    expect(check.blockers[0]!.message).toContain(o.orderNumber);
    expect(await refusal(deleteOwnAccount(t.db, c.id))).toMatch(/Suppression impossible.*Commande en cours/);

    await deliver(o.id);
    await t.db.insert(s.creditDebts).values({
      id: `debt_del_${seq}`,
      customerId: c.id,
      orderId: o.id,
      amount: 4750,
      paid: 1000,
      termDays: 30,
      dailyAmount: 159,
      startedAt: NOW,
      dueAt: new Date(NOW.getTime() + 30 * 86_400_000),
    });
    const [pack] = await t.db.select().from(s.packs).limit(1);
    await t.db.insert(s.carnets).values({
      id: `car_del_${seq}`,
      customerId: c.id,
      packId: pack!.id,
      snapshot: {},
      price: 10_000,
      durationDays: 30,
      dailyAmount: 334,
      startedAt: NOW,
      dueAt: NOW,
      deadlineAt: NOW,
    } as typeof s.carnets.$inferInsert);
    check = await checkAccountDeletion(t.db, c.id);
    expect(check.blockers.map((b) => b.kind)).toEqual(['credit_debt', 'active_carnet']);
    expect(check.blockers[0]!.message).toMatch(/3[\s  ]750/);
  });

  it('efface le profil, les adresses et les photos d’identité ; garde les commandes ; libère le numéro', async () => {
    const c = await newCustomer();
    const o = await order(c);
    await deliver(o.id);
    await t.db.transaction((tx) => addStoreCredit(tx as unknown as Db, { customerId: c.id, amount: 500, reason: 'adjustment', at: NOW }));
    await t.db.insert(s.kycSubmissions).values({
      id: `kyc_del_${seq}`,
      customerId: c.id,
      docType: 'cni',
      docNumber: 'TG123456',
      photos: { front: 'kyc/recto-del.jpg', back: 'kyc/verso-del.jpg', selfie: 'kyc/selfie-del.jpg' },
    });
    await t.db.insert(s.sessions).values({
      id: `ses_del_${seq}`,
      customerId: c.id,
      refreshTokenHash: 'x',
      expiresAt: new Date(NOW.getTime() + 86_400_000),
    });

    const check = await checkAccountDeletion(t.db, c.id);
    expect(check).toMatchObject({ canDelete: true, blockers: [], storeCredit: 500 });

    await deleteOwnAccount(t.db, c.id, NOW);

    const [after] = await t.db.select().from(s.customers).where(eq(s.customers.id, c.id));
    expect(after).toMatchObject({
      status: 'deleted',
      firstName: null,
      lastName: null,
      email: null,
      marketingConsent: false,
      referralCode: null,
      phone: `deleted:${c.id}`,
    });
    expect(after!.deletedAt).not.toBeNull();
    const [address] = await t.db.select().from(s.addresses).where(eq(s.addresses.id, c.address.id));
    expect(address).toMatchObject({ recipientName: 'Client supprimé', phone: '', landmark: '', instructions: null });
    expect(await t.db.select().from(s.kycSubmissions).where(eq(s.kycSubmissions.customerId, c.id))).toHaveLength(0);
    expect(await t.db.select().from(s.sessions).where(eq(s.sessions.customerId, c.id))).toHaveLength(0);
    expect(removed).toEqual(expect.arrayContaining(['kyc/recto-del.jpg', 'kyc/verso-del.jpg', 'kyc/selfie-del.jpg']));
    // Commande gardée (comptabilité), rattachée à la fiche anonyme.
    const [kept] = await t.db.select().from(s.orders).where(eq(s.orders.id, o.id));
    expect(kept!.customerId).toBe(c.id);
    // Historique sans donnée personnelle.
    const [entry] = await t.db.select().from(s.auditLog).where(eq(s.auditLog.action, 'customer.deleted'));
    expect(JSON.stringify(entry)).not.toContain('Kossi');

    // Le numéro est libre : une nouvelle inscription repart de zéro.
    await t.db.insert(s.customers).values({ id: `usr_del_new_${seq}`, phone: c.phone });
    expect(await refusal(deleteOwnAccount(t.db, c.id))).toMatch(/déjà supprimé/);
  });
});

describe('demande depuis la page web', () => {
  it('ne révèle pas si le numéro a un compte, limite les envois, une seule demande en attente par numéro', async () => {
    const c = await newCustomer();
    expect(await requestAccountDeletion(t.db, { phone: c.phone, message: null }, '9.9.9.1', NOW)).toEqual({ received: true });
    expect(await requestAccountDeletion(t.db, { phone: c.phone, message: 'Encore' }, '9.9.9.1', NOW)).toEqual({ received: true });
    expect(await requestAccountDeletion(t.db, { phone: '+22870000001', message: null }, '9.9.9.1', NOW)).toEqual({ received: true });
    const mine = await t.db.select().from(s.accountDeletionRequests).where(eq(s.accountDeletionRequests.phone, c.phone));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.customerId).toBe(c.id);

    for (let i = 0; i < MAX_REQUESTS_PER_IP_PER_HOUR; i++)
      await requestAccountDeletion(t.db, { phone: `+2287000010${i}`, message: null }, '9.9.9.2', NOW).catch(() => undefined);
    expect(await refusal(requestAccountDeletion(t.db, { phone: '+22870000999', message: null }, '9.9.9.2', NOW))).toMatch(
      /Trop de demandes/,
    );
  });

  it('l’équipe (support) supprime après confirmation, ou rejette ; rôles contrôlés ; compte supprimé non débloquable', async () => {
    const c = await newCustomer();
    await requestAccountDeletion(t.db, { phone: c.phone, message: 'Je n’utilise plus l’app' }, '9.9.9.3', NOW);
    const other = await newCustomer();
    await requestAccountDeletion(t.db, { phone: other.phone, message: null }, '9.9.9.3', NOW);

    expect((await call(listRoute, 'GET', '/v1/admin/deletion-requests', { token: tokens.catalog })).status).toBe(403);
    const list = await call(listRoute, 'GET', '/v1/admin/deletion-requests?status=pending', { token: tokens.support });
    expect(list.status).toBe(200);
    const req = list.body.items.find((r: { phone: string }) => r.phone === c.phone);
    expect(req).toMatchObject({ status: 'pending', customer: { id: c.id, name: 'Kossi Mensah' }, blockers: [] });

    const done = await call(completeRoute, 'POST', `/v1/admin/deletion-requests/${req.id}/complete`, {
      token: tokens.support,
      params: { id: req.id },
      body: { note: 'Identité confirmée par appel' },
    });
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ status: 'completed', handledBy: 'Équipe support', customer: { name: 'Client supprimé' } });
    const [gone] = await t.db.select().from(s.customers).where(eq(s.customers.id, c.id));
    expect(gone!.status).toBe('deleted');

    const again = await call(completeRoute, 'POST', `/v1/admin/deletion-requests/${req.id}/complete`, {
      token: tokens.support,
      params: { id: req.id },
      body: { note: 'Deux fois' },
    });
    expect(again.status).toBe(422);

    const otherReq = (await call(listRoute, 'GET', '/v1/admin/deletion-requests', { token: tokens.support })).body.items.find(
      (r: { phone: string }) => r.phone === other.phone,
    );
    const rejected = await call(rejectRoute, 'POST', `/v1/admin/deletion-requests/${otherReq.id}/reject`, {
      token: tokens.support,
      params: { id: otherReq.id },
      body: { note: 'Le titulaire du numéro ne confirme pas' },
    });
    expect(rejected.body).toMatchObject({ status: 'rejected' });
    const [kept] = await t.db.select().from(s.customers).where(eq(s.customers.id, other.id));
    expect(kept!.status).toBe('active');

    // Un compte supprimé ne peut pas être « débloqué » (il redeviendrait actif).
    await t.db.update(s.adminUsers).set({ role: 'admin' }).where(eq(s.adminUsers.id, 'adm_del_support'));
    const unblock = await call(unblockRoute, 'POST', `/v1/admin/customers/${c.id}/unblock`, {
      token: tokens.support,
      params: { id: c.id },
      body: { reason: 'Test de déblocage' },
    });
    expect(unblock.status).toBe(422);
    await t.db.update(s.adminUsers).set({ role: 'support' }).where(eq(s.adminUsers.id, 'adm_del_support'));
  });
});
