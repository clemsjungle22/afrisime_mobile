import type { Order } from '@afrisime/shared';
import { receiptButtonLabel, receiptHtml, receiptKind } from '../receipt';

jest.mock('expo-print', () => ({ printToFileAsync: jest.fn(), printAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(), isAvailableAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: {} }));

const base = {
  id: 'ord_1',
  orderNumber: 'AFS-2026-000123',
  status: 'delivered',
  createdAt: '2026-12-01T10:00:00.000Z',
  total: 23_500,
  itemCount: 3,
  fulfillment: 'delivery',
  fulfillmentSummary: 'Livraison · Maison — Tokoin',
  slot: { start: '2026-12-02T09:00:00.000Z', end: '2026-12-02T12:00:00.000Z' },
  payable: false,
  lines: [
    { variantId: 'v1', productName: 'Riz <parfumé> & co', variantLabel: 'Sac 25 kg', quantity: 1, unitPrice: 20_000, lineTotal: 20_000 },
    { variantId: 'v2', productName: 'Huile', variantLabel: '1 L', quantity: 2, unitPrice: 1_500, lineTotal: 3_000 },
    { variantId: 'v3', productName: 'Retiré', variantLabel: '1 L', quantity: 0, unitPrice: 1_000, lineTotal: 0 },
  ],
  subtotal: 23_000,
  deliveryFee: 1_500,
  discountTotal: 1_000,
  deliveryBonus: 0,
  storeCreditUsed: 0,
  promoCode: 'NOEL',
  payment: { method: 'mixx', status: 'succeeded', paymentId: 'pay_1', paidAt: '2026-12-01T10:02:00.000Z' },
} as unknown as Order;

const customer = { firstName: 'Kossi', lastName: 'Mensah', phone: '+22890123456', email: null };

describe('reçu PDF', () => {
  it('reçu de paiement : client, lignes, réductions et total payé', () => {
    const html = receiptHtml(base, customer, new Date('2026-12-04T08:00:00.000Z'));
    expect(receiptKind(base)).toBe('paid');
    expect(receiptButtonLabel(base)).toBe('Télécharger le reçu (PDF)');
    expect(html).toContain('Reçu de paiement');
    expect(html).toContain('AFS-2026-000123');
    expect(html).toContain('Kossi Mensah');
    expect(html).toContain('Code promo NOEL');
    expect(html).toContain('Total payé');
    expect(html).not.toContain('Retiré');
    expect(html).not.toContain('pas un reçu');
  });

  it('échappe le texte des produits', () => {
    const html = receiptHtml(base, customer);
    expect(html).toContain('Riz &lt;parfumé&gt; &amp; co');
    expect(html).not.toContain('<parfumé>');
  });

  it('commande non payée ou annulée : récapitulatif, jamais un reçu', () => {
    const unpaid = { ...base, status: 'confirmed', payment: { ...base.payment, method: 'cash_on_delivery', status: 'initiated', paidAt: null } } as Order;
    expect(receiptKind(unpaid)).toBe('unpaid');
    expect(receiptButtonLabel(unpaid)).toBe('Récapitulatif (PDF)');
    expect(receiptHtml(unpaid, null)).toContain('Ce document n’est pas un reçu');
    expect(receiptHtml(unpaid, null)).not.toContain('Total payé');

    const cancelled = { ...base, status: 'cancelled', payment: { ...base.payment, status: 'failed' } } as Order;
    expect(receiptKind(cancelled)).toBe('cancelled');

    const refunded = { ...base, status: 'refunded', payment: { ...base.payment, status: 'refunded' } } as Order;
    expect(receiptKind(refunded)).toBe('refunded');
    expect(receiptHtml(refunded, customer)).toContain('remboursée');
  });
});
