import type { AdminClaimFilter, AdminRole, ClaimStatus } from '@afrisime/shared';

/** Lecture des réclamations (même liste que l'API). */
export const CLAIM_VIEW_ROLES: readonly AdminRole[] = ['admin', 'orders', 'support', 'readonly'];
/** Traitement (statut, réponse au client). */
export const CLAIM_HANDLE_ROLES: readonly AdminRole[] = ['admin', 'orders', 'support'];

export const CLAIM_FILTER_LABELS: Record<AdminClaimFilter, string> = {
  open: 'Nouvelles',
  in_progress: 'En cours',
  closed: 'Closes',
  all: 'Toutes',
};

export const CLAIM_TONES: Record<ClaimStatus, 'accent' | 'info' | 'success' | 'neutral'> = {
  open: 'accent',
  in_progress: 'info',
  resolved: 'success',
  rejected: 'neutral',
};
