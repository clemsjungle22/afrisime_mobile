import type { PromoRule } from '@afrisime/shared';

/** Codes promo du mode démo (mêmes règles que le serveur). */
export const mockPromoCodes: PromoRule[] = [
  {
    code: 'BIENVENUE10',
    percent: 10,
    maxDiscount: 2000,
    minOrderAmount: 0,
    startsAt: null,
    endsAt: null,
    maxUses: null,
    oncePerCustomer: true,
    firstOrderOnly: true,
    isActive: true,
  },
  {
    code: 'AFRISIME5',
    percent: 5,
    maxDiscount: null,
    minOrderAmount: 10_000,
    startsAt: null,
    endsAt: null,
    maxUses: null,
    oncePerCustomer: false,
    firstOrderOnly: false,
    isActive: true,
  },
];
