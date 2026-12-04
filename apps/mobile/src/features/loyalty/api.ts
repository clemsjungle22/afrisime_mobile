import { ClaimReferralBody, ConvertPointsBody, Loyalty, Referral } from '@afrisime/shared';
import { request } from '@/api/client';
import { apiConfig } from '@/api/config';
import { claimMockReferral, convertMockPoints, getMockLoyalty, getMockReferral } from '@/api/mock/loyalty';

/** Fidélité et parrainage : le serveur calcule les points et verse les récompenses. */
export type LoyaltyApi = {
  getLoyalty(signal?: AbortSignal): Promise<Loyalty>;
  /** Idempotency-Key obligatoire : un double appui ne convertit qu'une fois. */
  convert(points: number, idempotencyKey: string): Promise<Loyalty>;
  getReferral(signal?: AbortSignal): Promise<Referral>;
  claim(code: string): Promise<Referral>;
};

const httpLoyaltyApi: LoyaltyApi = {
  getLoyalty(signal) {
    return request('/v1/me/loyalty', { schema: Loyalty, signal });
  },
  convert(points, idempotencyKey) {
    return request('/v1/me/loyalty/convert', {
      method: 'POST',
      body: ConvertPointsBody.parse({ points }),
      schema: Loyalty,
      idempotencyKey,
    });
  },
  getReferral(signal) {
    return request('/v1/me/referral', { schema: Referral, signal });
  },
  claim(code) {
    return request('/v1/me/referral/claim', { method: 'POST', body: ClaimReferralBody.parse({ code }), schema: Referral });
  },
};

const mockLoyaltyApi: LoyaltyApi = {
  getLoyalty: getMockLoyalty,
  convert: (points, key) => convertMockPoints({ points }, key),
  getReferral: getMockReferral,
  claim: (code) => claimMockReferral(ClaimReferralBody.parse({ code }).code),
};

export const loyaltyApi: LoyaltyApi = apiConfig.mock ? mockLoyaltyApi : httpLoyaltyApi;
