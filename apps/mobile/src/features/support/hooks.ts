import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/features/auth/session';
import { type ClaimSubmission, supportApi } from './api';

export const supportKeys = {
  info: (authenticated: boolean) => ['support', 'info', authenticated] as const,
  claims: (orderId?: string) => ['support', 'claims', orderId ?? 'all'] as const,
};

/** Contact (agence du client si connecté) et questions fréquentes. */
export function useSupportInfo() {
  const authenticated = useSession((s) => s.status === 'authenticated');
  return useQuery({
    queryKey: supportKeys.info(authenticated),
    queryFn: ({ signal }) => supportApi.info(signal),
    staleTime: 10 * 60_000,
  });
}

/** Le Mobile Money est proposé seulement si le serveur dit qu'il est ouvert. */
export const useMobileMoney = () => useSupportInfo().data?.mobileMoney ?? false;

/** Réclamations d'une commande (relues régulièrement pour voir la réponse de l'équipe). */
export function useOrderClaims(orderId: string) {
  const authenticated = useSession((s) => s.status === 'authenticated');
  return useQuery({
    queryKey: supportKeys.claims(orderId),
    queryFn: ({ signal }) => supportApi.claims(orderId, signal),
    enabled: authenticated && orderId.length > 0,
    staleTime: 30_000,
  });
}

export function useSubmitClaim() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ClaimSubmission) => supportApi.submitClaim(input),
    onSuccess: (claim) => {
      void client.invalidateQueries({ queryKey: ['support', 'claims'] });
      client.setQueryData(supportKeys.claims(claim.orderId), (old: { items: (typeof claim)[] } | undefined) => ({
        items: [claim, ...(old?.items ?? [])],
      }));
    },
  });
}
