import {
  type Address,
  type CheckoutCredit,
  type CheckoutZone,
  CheckoutRuleError,
  type DeliveryOptions,
  type IsSlotFull,
  type ProductDetail,
  type Quote,
  type QuoteRequest,
  type Slot,
  buildDeliveryOptions,
  type PromoRule,
  type PromoUsage,
  promoRefusal,
  buildQuote as buildQuoteShared,
  buildSlots as buildSlotsShared,
  validateCart,
} from '@afrisime/shared';
import { DELIVERY_RULES, mockOnboardingOptions, mockZones, zoneFor } from '@afrisime/fixtures';
import { type CatalogOverrides, noOverrides } from './scenarios';
import { mockError } from './simulate';

/**
 * Checkout du mode démo : les règles viennent de @afrisime/shared (les mêmes que le serveur),
 * appliquées aux données d'exemple. Seul ajout : le créneau 12h–16h du lendemain est complet (cas de test).
 */

const demoFull: IsSlotFull = ({ dayIndex, fromHour }) => dayIndex === 1 && fromHour === 12;

const zoneOf = (address: Address | null): CheckoutZone | null =>
  (address?.zoneId ? mockZones.find((z) => z.id === address.zoneId) : null) ?? null;

/** Traduit une règle métier non respectée en erreur d'API, comme le ferait le client HTTP. */
function rethrow(error: unknown): never {
  if (error instanceof CheckoutRuleError) throw mockError(error.code, error.message, error.status, error.details);
  throw error;
}

export function buildSlots(kind: string, windows: { from: number; to: number }[], now: Date): Slot[] {
  return buildSlotsShared(kind, windows, now, DELIVERY_RULES.leadTimeMs, demoFull);
}

export function deliveryOptions(address: Address | null, now: Date, credit: CheckoutCredit = null): DeliveryOptions {
  return buildDeliveryOptions({
    address,
    zone: zoneOf(address),
    agencies: mockOnboardingOptions.agencies,
    rules: DELIVERY_RULES,
    now,
    isFull: demoFull,
    credit,
  });
}

/** Attribue la zone d'une adresse (création / modification). */
export function withZone<T extends { district: string; city: string }>(a: T): T & { zoneId: string | null; zoneName: string | null } {
  const zone = zoneFor(a.district, a.city);
  return { ...a, zoneId: zone?.id ?? null, zoneName: zone?.name ?? null };
}

type QuoteContext = {
  products: ProductDetail[];
  stock: ReadonlyMap<string, number>;
  overrides?: CatalogOverrides;
  addresses: Address[];
  now: Date;
  newId: () => string;
  /** Solde d'avoir du client. */
  storeCreditBalance?: number;
  /** Crédit de la cliente (vente à crédit). */
  credit?: CheckoutCredit;
  /** Code promo saisi : sa règle et les utilisations déjà faites. */
  promo?: { rule: PromoRule; usage: PromoUsage } | null;
};

/** Devis final : revalidation du panier, frais, créneau et moyen de paiement. Le total fait foi. */
export function buildQuote(request: QuoteRequest, ctx: QuoteContext): Quote {
  const validated = validateCart(
    { lines: request.lines },
    { products: ctx.products, stock: ctx.stock, overrides: ctx.overrides ?? noOverrides, now: ctx.now },
  );
  const address = ctx.addresses.find((a) => a.id === request.addressId) ?? null;
  let promo: { code: string; percent: number; maxDiscount: number | null } | null = null;
  if (ctx.promo && validated.changes.length === 0) {
    const refusal = promoRefusal(ctx.promo.rule, ctx.promo.usage, validated.subtotal, ctx.now);
    if (refusal) throw mockError('VALIDATION_ERROR', refusal, 422, { field: 'promoCode' });
    promo = { code: ctx.promo.rule.code, percent: ctx.promo.rule.percent, maxDiscount: ctx.promo.rule.maxDiscount };
  }
  try {
    return buildQuoteShared(request, {
      validated,
      address,
      zone: zoneOf(address),
      agency: mockOnboardingOptions.agencies.find((a) => a.id === request.agencyId) ?? null,
      rules: DELIVERY_RULES,
      now: ctx.now,
      quoteId: ctx.newId(),
      isFull: demoFull,
      storeCreditBalance: ctx.storeCreditBalance,
      credit: ctx.credit ?? null,
      promo,
    });
  } catch (error) {
    rethrow(error);
  }
}
