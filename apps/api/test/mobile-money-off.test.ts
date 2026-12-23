import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GET as deliveryOptionsRoute } from '@/app/v1/delivery/options/route';
import { GET as supportRoute } from '@/app/v1/support/route';
import { createSession } from '@/server/auth/sessions';
import { contribute, subscribe } from '@/server/carnets/service';
import { invalidateCatalog } from '@/server/catalog/service';
import { createQuote, getDeliveryOptions } from '@/server/checkout/service';
import { setDb } from '@/server/db/client';
import * as s from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { resetEnvCache } from '@/server/env';
import { DEFAULT_SUPPORT_SETTINGS, SUPPORT_SETTINGS_KEY } from '@/server/support/service';
import { call } from './call';
import { createTestDb } from './pglite';

/** Production sans prestataire (PAYMENT_PROVIDER=disabled) : rien ne propose le Mobile Money. */
let t: Awaited<ReturnType<typeof createTestDb>>;
let token = '';
const customer = { id: 'usr_sans_momo', phone: '+22890770001', segment: 'retail' };
const before = process.env.PAYMENT_PROVIDER;

const setProvider = (value: string | undefined) => {
  if (value === undefined) delete process.env.PAYMENT_PROVIDER;
  else process.env.PAYMENT_PROVIDER = value;
  resetEnvCache();
};

beforeAll(async () => {
  t = await createTestDb();
  await seedDatabase(t.db);
  setDb(t.db);
  invalidateCatalog();
  await t.db.insert(s.customers).values({ id: customer.id, phone: customer.phone });
  token = (await createSession(t.db, customer.id, null)).accessToken;
  setProvider('disabled');
});
afterAll(async () => {
  setProvider(before);
  setDb(null);
  invalidateCatalog();
  await t.close();
});

describe('Mobile Money fermé', () => {
  it('commande : seulement les espèces, et un devis Mobile Money est refusé', async () => {
    const res = await call(deliveryOptionsRoute, 'GET', '/v1/delivery/options', { token });
    expect(res.status).toBe(200);
    expect(res.body.paymentMethods.map((m: { id: string }) => m.id)).toEqual(['cash_on_delivery', 'pay_at_agency']);

    const agency = (await getDeliveryOptions(t.db, customer, null)).pickup.agencies[0]!;
    const quote = (paymentMethod: 'mixx' | 'pay_at_agency') =>
      createQuote(t.db, customer, {
        fulfillment: 'pickup',
        addressId: null,
        agencyId: agency.agencyId,
        slotId: agency.slots.find((x) => x.available)!.id,
        paymentMethod,
        useCredit: false,
        lines: [
          { variantId: 'var_riz-parfume-savana_0', quantity: 1, expectedUnitPrice: 4750, expectedAvailability: 'available' },
        ],
      });
    await expect(quote('mixx')).rejects.toMatchObject({ code: 'PAYMENT_METHOD_UNAVAILABLE' });
    expect(await quote('pay_at_agency')).toMatchObject({ paymentMethod: 'pay_at_agency', total: 4750 });
  });

  it('carnet : une cotisation par une ancienne version de l’app est refusée clairement, sans rien enregistrer', async () => {
    const [row] = await t.db.select().from(s.customers).where(eq(s.customers.id, customer.id));
    const carnet = await subscribe(t.db, row!, 'pack_quinzaine', 'cle-sans-momo-0001');
    await expect(
      contribute(t.db, row!, carnet.id, { amount: 1300, method: 'mixx', phone: '+22890770001' }, 'cle-sans-momo-0002'),
    ).rejects.toMatchObject({ code: 'PAYMENT_METHOD_UNAVAILABLE', status: 422 });
    expect(await t.db.select().from(s.carnetContributions)).toHaveLength(0);
  });

  it('aide : l’app sait que c’est fermé et la FAQ d’origine parle d’espèces', async () => {
    const paiement = async () => {
      const res = await call(supportRoute, 'GET', '/v1/support');
      return { open: res.body.mobileMoney, answer: res.body.faq.find((f: { id: string }) => f.id === 'paiement').answer };
    };
    const closed = await paiement();
    expect(closed.open).toBe(false);
    expect(closed.answer).toMatch(/^En espèces/);

    setProvider('simulated');
    const open = await paiement();
    setProvider('disabled');
    expect(open.open).toBe(true);
    expect(open.answer).toMatch(/^Par Mobile Money/);
  });

  it('aide : une réponse écrite par l’équipe n’est pas modifiée', async () => {
    const value = {
      ...DEFAULT_SUPPORT_SETTINGS,
      faq: [{ id: 'paiement', question: 'Comment payer ?', answer: 'Mobile Money au guichet uniquement.' }],
    };
    await t.db
      .insert(s.appSettings)
      .values({ key: SUPPORT_SETTINGS_KEY, value, description: '' })
      .onConflictDoUpdate({ target: s.appSettings.key, set: { value } });
    const res = await call(supportRoute, 'GET', '/v1/support');
    expect(res.body.faq[0].answer).toBe('Mobile Money au guichet uniquement.');
  });
});
