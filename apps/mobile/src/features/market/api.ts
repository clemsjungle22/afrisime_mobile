import { MarketList } from '@afrisime/shared';
import { mockMarket } from '@afrisime/fixtures';
import { request, withRetry } from '@/api/client';
import { apiConfig } from '@/api/config';
import { simulate } from '@/api/mock/simulate';

/** Marché local : produits vendus au montant (GET /v1/market). */
export type MarketApi = {
  list(signal?: AbortSignal): Promise<MarketList>;
};

const httpMarketApi: MarketApi = {
  list(signal) {
    return request('/v1/market', { schema: MarketList, signal });
  },
};

const mockMarketApi: MarketApi = {
  list(signal) {
    return withRetry(() => simulate(MarketList, () => ({ items: mockMarket })), { canRetry: true, signal });
  },
};

export const marketApi: MarketApi = apiConfig.mock ? mockMarketApi : httpMarketApi;
