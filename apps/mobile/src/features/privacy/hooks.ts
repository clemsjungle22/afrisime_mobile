import { useMutation, useQuery } from '@tanstack/react-query';
import { clearLocalAccount } from '@/features/auth/session';
import { privacyApi } from './api';

export const privacyKeys = { deletion: () => ['me', 'deletion'] as const };

/** Blocages éventuels et ce qui sera perdu : toujours relu (une commande a pu être livrée entre-temps). */
export function useDeletionCheck() {
  return useQuery({
    queryKey: privacyKeys.deletion(),
    queryFn: ({ signal }) => privacyApi.getDeletionCheck(signal),
    staleTime: 0,
  });
}

/** Suppression confirmée par le serveur : le téléphone oublie tout du compte (jetons, panier, cache). */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: (confirm: string) => privacyApi.deleteAccount(confirm),
    onSuccess: () => clearLocalAccount(),
  });
}
