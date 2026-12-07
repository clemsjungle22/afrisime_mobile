import { MARKET_STEP, marketQuantity, validateCart } from '@afrisime/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GET as marketRoute } from '@/app/v1/market/route';
import { loadCatalog, sellableProducts } from '@/server/catalog/repository';
import { invalidateCatalog } from '@/server/catalog/service';
import { setDb } from '@/server/db/client';
import * as s from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { call } from './call';
import { createTestDb } from './pglite';

let t: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  t = await createTestDb();
  await seedDatabase(t.db);
  setDb(t.db);
  const [category] = await t.db.select().from(s.categories).limit(1);
  await t.db.insert(s.products).values([
    { id: 'prd_gombo', slug: 'gombo', name: 'Gombo', brand: 'Marché', origin: 'local', categoryId: category!.id },
    { id: 'prd_ademe', slug: 'ademe', name: 'Adémè', brand: 'Marché', origin: 'local', categoryId: category!.id },
  ]);
  await t.db.insert(s.productVariants).values([
    // Minimum 100 F = 4 paliers de 25 F.
    { id: 'var_gombo_tas', productId: 'prd_gombo', sku: 'GOMBO-TAS', label: 'le tas', packaging: 'tas', saleMode: 'market', minQuantity: 4 },
    { id: 'var_ademe_botte', productId: 'prd_ademe', sku: 'ADEME-BOTTE', label: 'la botte', packaging: 'botte', saleMode: 'market', minQuantity: 2, isActive: false },
  ]);
  invalidateCatalog();
});
afterAll(async () => {
  setDb(null);
  await t.close();
});

describe('marché local', () => {
  it('liste les produits au montant, avec leur minimum ; un format désactivé est masqué', async () => {
    const res = await call(marketRoute, 'GET', '/v1/market');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([
      expect.objectContaining({ name: 'Gombo', variantId: 'var_gombo_tas', unitHint: 'le tas', minAmount: 100, available: true }),
    ]);
  });

  it('absents de la boutique, acceptés au panier au montant choisi', async () => {
    const catalog = await loadCatalog(t.db);
    expect(catalog.products.some((p) => p.slug === 'gombo')).toBe(false);
    expect(catalog.market.map((p) => p.slug)).toEqual(['gombo']);

    // « Gombo pour 200 F » = 8 paliers de 25 F.
    const cart = validateCart(
      {
        lines: [
          { variantId: 'var_gombo_tas', quantity: marketQuantity(200), expectedUnitPrice: MARKET_STEP, expectedAvailability: 'available' },
        ],
      },
      { products: sellableProducts(catalog), stock: catalog.stockLimits },
    );
    expect(cart.changes).toEqual([]);
    expect(cart.lines[0]).toMatchObject({ pricing: 'amount', unitPrice: 25, quantity: 8, lineTotal: 200, status: 'ok' });
    expect(cart.total).toBe(200);
  });
});
