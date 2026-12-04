import { type AdminPromoCode, type AdminRole, formatFCFA, type PromoCodeStatus } from '@afrisime/shared';
import { formatDateTime } from './utils';

/** Toute l'équipe consulte ; seul l'administrateur crée et modifie (même règle que l'API). */
export const PROMO_VIEW_ROLES: readonly AdminRole[] = ['admin', 'catalog', 'orders', 'support', 'readonly'];
export const PROMO_EDIT_ROLES: readonly AdminRole[] = ['admin'];

export const PROMO_TONES: Record<PromoCodeStatus, 'success' | 'info' | 'warning' | 'neutral'> = {
  active: 'success',
  scheduled: 'info',
  exhausted: 'warning',
  expired: 'neutral',
  inactive: 'neutral',
};

export function promoReduction(p: AdminPromoCode): string {
  return `-${p.percent} %${p.maxDiscount ? ` · ${formatFCFA(p.maxDiscount)} max.` : ''}`;
}

export function promoConditions(p: AdminPromoCode): string[] {
  return [
    p.minOrderAmount > 0 ? `Dès ${formatFCFA(p.minOrderAmount)}` : null,
    p.oncePerCustomer ? '1 fois par client' : null,
    p.firstOrderOnly ? '1re commande' : null,
  ].filter((x): x is string => x !== null);
}

export function promoPeriod(p: AdminPromoCode): string {
  if (!p.startsAt && !p.endsAt) return 'Sans limite';
  if (!p.endsAt) return `Dès le ${formatDateTime(p.startsAt!)}`;
  if (!p.startsAt) return `Jusqu’au ${formatDateTime(p.endsAt)}`;
  return `${formatDateTime(p.startsAt)} → ${formatDateTime(p.endsAt)}`;
}
