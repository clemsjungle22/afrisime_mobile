import { useQuery } from '@tanstack/react-query';
import { marketApi } from './api';

export const marketKeys = { list: () => ['market', 'list'] as const };

/** Le marché change peu dans la journée : quelques minutes de cache suffisent. */
const MARKET_STALE_MS = 5 * 60_000;

export function useMarket() {
  return useQuery({
    queryKey: marketKeys.list(),
    queryFn: ({ signal }) => marketApi.list(signal),
    staleTime: MARKET_STALE_MS,
  });
}
