import type { Loyalty, Referral } from '@afrisime/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { newIdempotencyKey } from '@/api/client';
import { useSession } from '@/features/auth/session';
import { carnetsKeys } from '@/features/carnets/hooks';
import { loyaltyApi } from './api';

export const loyaltyKeys = {
  loyalty: ['loyalty'] as const,
  referral: ['referral'] as const,
};

export function useLoyalty() {
  const authenticated = useSession((s) => s.status === 'authenticated');
  return useQuery({
    queryKey: loyaltyKeys.loyalty,
    queryFn: ({ signal }) => loyaltyApi.getLoyalty(signal),
    enabled: authenticated,
    staleTime: 60_000,
  });
}

export function useReferral() {
  const authenticated = useSession((s) => s.status === 'authenticated');
  return useQuery({
    queryKey: loyaltyKeys.referral,
    queryFn: ({ signal }) => loyaltyApi.getReferral(signal),
    enabled: authenticated,
    staleTime: 60_000,
  });
}

/**
 * Convertir des points en avoir : une clé par intention (même nombre de points), gardée jusqu'à la
 * réussite. Un nouvel essai après coupure réseau ne convertit jamais deux fois.
 */
export function useConvertPoints() {
  const client = useQueryClient();
  const key = useRef<{ points: number; key: string } | null>(null);
  return useMutation({
    mutationFn: (points: number) => {
      if (key.current?.points !== points) key.current = { points, key: newIdempotencyKey() };
      return loyaltyApi.convert(points, key.current.key);
    },
    onSuccess: (loyalty: Loyalty) => {
      key.current = null;
      client.setQueryData(loyaltyKeys.loyalty, loyalty);
      void client.invalidateQueries({ queryKey: carnetsKeys.storeCredit });
    },
  });
}

/** Saisir le code d'un parrain. */
export function useClaimReferral() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => loyaltyApi.claim(code),
    onSuccess: (referral: Referral) => client.setQueryData(loyaltyKeys.referral, referral),
  });
}
