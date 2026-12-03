import type { AdminRole, OrderStatus } from '@afrisime/shared';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GET as adminClaimRoute, POST as updateClaimRoute } from '@/app/v1/admin/claims/[id]/route';
import { GET as adminClaimsRoute } from '@/app/v1/admin/claims/route';
import {
  GET as getSupportSettingsRoute,
  PUT as putSupportSettingsRoute,
} from '@/app/v1/admin/settings/support/route';
import { GET as kycPhotoRoute } from '@/app/v1/kyc-photo/route';
import { GET as myClaimsRoute, POST as submitClaimRoute } from '@/app/v1/me/claims/route';
import { GET as supportRoute } from '@/app/v1/support/route';
import { GET as publicMediaRoute } from '@/app/media/[...key]/route';
import { login } from '@/server/admin/auth';
import { hashPassword } from '@/server/admin/crypto';
import { createSession } from '@/server/auth/sessions';
import { invalidateCatalog } from '@/server/catalog/service';
import { setDb } from '@/server/db/client';
import * as s from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { type MediaStorage, setMediaStorage } from '@/server/media';
import { listNotifications } from '@/server/notifications/service';
import { whatsappNumber } from '@/server/support/service';
import { call } from './call';
import { createTestDb } from './pglite';

let t: Awaited<ReturnType<typeof createTestDb>>;
const tokens: Partial<Record<AdminRole, string>> = {};
const files = new Map<string, Buffer>();
const memory: MediaStorage = {
  async put(key, data) {
    files.set(key, data);
  },
  async get(key) {
    const data = files.get(key);
    return data ? { data, contentType: 'image/webp' } : null;
  },
  async remove(key) {
    files.delete(key);
  },
};

beforeAll(async () => {
  t = await createTestDb();
  await seedDatabase(t.db);
  setDb(t.db);
  setMediaStorage(memory);
  invalidateCatalog();
  const hash = await hashPassword('mot-de-passe-support');
  for (const role of ['admin', 'support', 'readonly', 'catalog'] as AdminRole[]) {
    const email = `${role}@support.test`;
    await t.db.insert(s.adminUsers).values({
      id: `adm_sup_${role}`,
      email,
      name: `Équipe ${role}`,
      // Un administrateur doit passer la 2FA : connexion avec un autre rôle, promu ensuite.
      role: role === 'admin' ? 'orders' : role,
      passwordHash: hash,
      mustChangePassword: false,
    });
    tokens[role] = (
      (await login(
        t.db,
        { email, password: 'mot-de-passe-support' },
        { ip: '1.1.1.1', userAgent: null },
      )) as { token: string }
    ).token;
  }
  await t.db.update(s.adminUsers).set({ role: 'admin' }).where(eq(s.adminUsers.id, 'adm_sup_admin'));
});
afterAll(async () => {
  setMediaStorage(null);
  setDb(null);
  invalidateCatalog();
  await t.close();
});

let seq = 0;
async function customer(agencyId: string | null = null) {
  const id = `usr_sup_${++seq}`;
  await t.db.insert(s.customers).values({
    id,
    phone: `+2289${String(7700000 + seq).slice(-7)}`,
    firstName: 'Ama',
    lastName: `Support${seq}`,
    agencyId,
  });
  const session = await createSession(t.db, id, null);
  return { id, token: session.accessToken };
}

async function order(customerId: string, status: OrderStatus = 'delivered') {
  const id = `ord_sup_${++seq}`;
  await t.db.insert(s.quotes).values({
    id: `qte_sup_${seq}`,
    customerId,
    payload: {},
    total: 5000,
    expiresAt: new Date(Date.now() + 3600_000),
  });
  await t.db.insert(s.orders).values({
    id,
    orderNumber: `AFS-SUP-${seq}`,
    customerId,
    status,
    fulfillment: 'pickup',
    fulfillmentSummary: 'Retrait',
    slot: {},
    paymentMethod: 'pay_at_agency',
    paymentStatus: 'succeeded',
    itemCount: 1,
    subtotal: 5000,
    deliveryFee: 0,
    total: 5000,
    quoteId: `qte_sup_${seq}`,
  });
  return id;
}

const photo = () =>
  sharp({ create: { width: 64, height: 40, channels: 3, background: '#aa5588' } })
    .jpeg()
    .toBuffer();

async function submit(
  token: string,
  fields: Record<string, string>,
  photoCount = 0,
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- corps JSON libre, vérifié par les assertions
): Promise<{ status: number; body: any }> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  for (let i = 0; i < photoCount; i++)
    form.append('photos', new File([await photo()], `p${i}.jpg`, { type: 'image/jpeg' }));
  const res = await submitClaimRoute(
    new Request('http://localhost/v1/me/claims', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: form,
    }),
  );
  return { status: res.status, body: await res.json() };
}

describe('aide : contact et FAQ', () => {
  it('numéro WhatsApp : indicatif du Togo ajouté au numéro local', () => {
    expect(whatsappNumber('90 12 34 56')).toBe('22890123456');
    expect(whatsappNumber('+228 90 12 34 56')).toBe('22890123456');
    expect(whatsappNumber('00228 90123456')).toBe('22890123456');
    expect(whatsappNumber('123')).toBeNull();
    expect(whatsappNumber(null)).toBeNull();
  });

  it('agence du client, sinon agence par défaut, sinon numéro central', async () => {
    // Aucun numéro connu : pas de contact, FAQ par défaut.
    const empty = await call(supportRoute, 'GET', '/v1/support');
    expect(empty.body.contact).toBeNull();
    expect(empty.body.faq.length).toBeGreaterThan(0);

    // Numéro central réglé par l'administrateur.
    const settings = await call(getSupportSettingsRoute, 'GET', '/v1/admin/settings/support', {
      token: tokens.admin,
    });
    const saved = await call(putSupportSettingsRoute, 'PUT', '/v1/admin/settings/support', {
      token: tokens.admin,
      body: {
        contact: { ...settings.body.contact, phone: '+228 22 00 00 00', whatsapp: '90 00 00 01' },
        faq: [{ id: 'q1', question: 'Une question ?', answer: 'Une réponse.' }],
      },
    });
    expect(saved.status).toBe(200);
    const central = await call(supportRoute, 'GET', '/v1/support');
    expect(central.body).toMatchObject({
      contact: { source: 'central', phone: '+228 22 00 00 00', whatsapp: '22890000001' },
      faq: [{ id: 'q1' }],
    });
    // Seul l'administrateur règle le support.
    const denied = await call(putSupportSettingsRoute, 'PUT', '/v1/admin/settings/support', {
      token: tokens.support,
      body: saved.body,
    });
    expect(denied.status).toBe(403);

    // Agence par défaut avec un numéro, puis agence du client.
    await t.db
      .update(s.agencies)
      .set({ phone: '+228 22 11 11 11' })
      .where(eq(s.agencies.id, 'agc_lome_centre'));
    await t.db
      .update(s.agencies)
      .set({ phone: '91 22 22 22' })
      .where(eq(s.agencies.id, 'agc_lome_be'));
    expect((await call(supportRoute, 'GET', '/v1/support')).body.contact).toMatchObject({
      name: 'Lomé Centre',
      source: 'agency',
    });
    const c = await customer('agc_lome_be');
    expect(
      (await call(supportRoute, 'GET', '/v1/support', { token: c.token })).body.contact,
    ).toMatchObject({ name: 'Lomé Bè', whatsapp: '22891222222', source: 'agency' });
  });
});

describe('réclamations', () => {
  it('le client signale un problème avec photos ; l’équipe répond ; le client est prévenu', async () => {
    const c = await customer();
    const orderId = await order(c.id);

    const bad = await submit(c.token, { orderId, reason: 'damaged', message: 'court' });
    expect(bad.status).toBe(422);

    const sent = await submit(
      c.token,
      { orderId, reason: 'damaged', message: 'Le sac de riz est arrivé déchiré.' },
      2,
    );
    expect(sent.status).toBe(201);
    expect(sent.body).toMatchObject({ status: 'open', photoCount: 2, orderId });

    // Une seule réclamation en cours par commande.
    const again = await submit(c.token, { orderId, reason: 'other', message: 'Encore un souci ici.' });
    expect(again.status).toBe(422);

    const mine = await call(myClaimsRoute, 'GET', `/v1/me/claims?orderId=${orderId}`, {
      token: c.token,
    });
    expect(mine.body.items).toHaveLength(1);

    // Liste de l'équipe (lecture seule comprise), compteurs.
    const list = await call(adminClaimsRoute, 'GET', '/v1/admin/claims?filter=open', {
      token: tokens.readonly,
    });
    expect(list.body.counts.open).toBeGreaterThanOrEqual(1);
    const row = list.body.items.find((r: { id: string }) => r.id === sent.body.id);
    expect(row).toMatchObject({ customerName: expect.stringContaining('Ama'), photoCount: 2 });
    const forbidden = await call(adminClaimsRoute, 'GET', '/v1/admin/claims', {
      token: tokens.catalog,
    });
    expect(forbidden.status).toBe(403);

    // Photos : adresses signées seulement, jamais publiques.
    const detail = await call(adminClaimRoute, 'GET', `/v1/admin/claims/${sent.body.id}`, {
      token: tokens.support,
      params: { id: sent.body.id },
    });
    expect(detail.body.photos).toHaveLength(2);
    const signed = new URL(detail.body.photos[0], 'http://localhost');
    expect((await kycPhotoRoute(new Request(signed))).status).toBe(200);
    const key = signed.searchParams.get('key')!;
    expect(key.startsWith('claims/')).toBe(true);
    const pub = await publicMediaRoute(new Request(`http://localhost/media/${key}`), {
      params: Promise.resolve({ key: key.split('/') }),
    });
    expect(pub.status).toBe(404);

    // Lecture seule : pas de traitement. Clore sans réponse : refusé.
    const ro = await call(updateClaimRoute, 'POST', `/v1/admin/claims/${sent.body.id}`, {
      token: tokens.readonly,
      params: { id: sent.body.id },
      body: { status: 'in_progress' },
    });
    expect(ro.status).toBe(403);
    const noAnswer = await call(updateClaimRoute, 'POST', `/v1/admin/claims/${sent.body.id}`, {
      token: tokens.support,
      params: { id: sent.body.id },
      body: { status: 'resolved' },
    });
    expect(noAnswer.status).toBe(400);

    const resolved = await call(updateClaimRoute, 'POST', `/v1/admin/claims/${sent.body.id}`, {
      token: tokens.support,
      params: { id: sent.body.id },
      body: { status: 'resolved', response: 'Un sac neuf vous sera remis en agence.' },
    });
    expect(resolved.body).toMatchObject({
      status: 'resolved',
      response: 'Un sac neuf vous sera remis en agence.',
      handledBy: 'Équipe support',
    });
    const [n] = (await listNotifications(t.db, c.id)).items;
    expect(n).toMatchObject({
      kind: 'order',
      link: { type: 'order', orderId },
    });
    expect(n!.body).toContain('Un sac neuf');

    // Close : le client peut en ouvrir une nouvelle.
    const next = await submit(c.token, { orderId, reason: 'other', message: 'Il manque aussi l’huile.' });
    expect(next.status).toBe(201);
  });

  it('refusée pour la commande d’un autre client ou une commande non payée', async () => {
    const a = await customer();
    const b = await customer();
    const other = await order(b.id);
    const notMine = await submit(a.token, {
      orderId: other,
      reason: 'other',
      message: 'Ce n’est pas ma commande.',
    });
    expect(notMine.status).toBe(404);
    const unpaid = await order(a.id, 'pending_payment');
    const res = await submit(a.token, {
      orderId: unpaid,
      reason: 'payment',
      message: 'Je n’arrive pas à payer.',
    });
    expect(res.status).toBe(422);
  });
});
