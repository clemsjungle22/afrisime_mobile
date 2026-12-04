import type { AdminRole, ReferralStatus } from '@afrisime/shared';

/** Toute l'équipe consulte ; seul l'administrateur règle le programme, ajuste et décide (même règle que l'API). */
export const LOYALTY_VIEW_ROLES: readonly AdminRole[] = ['admin', 'catalog', 'orders', 'support', 'readonly'];
export const LOYALTY_EDIT_ROLES: readonly AdminRole[] = ['admin'];

export const REFERRAL_TONES: Record<ReferralStatus, 'warning' | 'success' | 'neutral'> = {
  pending: 'warning',
  rewarded: 'success',
  cancelled: 'neutral',
};

/** Libellés courts du back-office. */
export const REFERRAL_ADMIN_LABELS: Record<ReferralStatus, string> = {
  pending: 'En attente',
  rewarded: 'Récompensé',
  cancelled: 'Annulé',
};

export const pointsLabel = (n: number) => `${n.toLocaleString('fr-FR')} point${Math.abs(n) > 1 ? 's' : ''}`;
