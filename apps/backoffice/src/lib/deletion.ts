import type { AdminRole } from '@afrisime/shared';

/** Traitement des demandes de suppression de compte (même règle que l'API). */
export const DELETION_REQUEST_ROLES: readonly AdminRole[] = ['admin', 'support'];
