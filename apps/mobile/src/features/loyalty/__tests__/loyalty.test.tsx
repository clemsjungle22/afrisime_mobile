import { earnRuleLabel, formatFCFA, type Loyalty, pointsFor, ReferralCodeText } from '@afrisime/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { loyaltyApi } from '../api';
import { useConvertPoints } from '../hooks';

jest.mock('../api', () => ({ loyaltyApi: { convert: jest.fn() } }));
const convert = loyaltyApi.convert as jest.Mock<Promise<Loyalty>, [number, string]>;

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  convert.mockReset();
});

describe('conversion des points : jamais deux fois', () => {
  it('nouvel essai après une coupure : même clé ; autre nombre de points ou après réussite : nouvelle clé', async () => {
    convert.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue({ balance: 0 } as Loyalty);
    const { result } = await renderHook(() => useConvertPoints(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync(150).catch(() => undefined);
    });
    await act(async () => {
      await result.current.mutateAsync(150);
    });
    await act(async () => {
      await result.current.mutateAsync(150);
    });
    const keys = convert.mock.calls.map((c) => c[1]);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[1]);
  });
});

describe('règles affichées', () => {
  it('points par tranche, arrondis à la tranche inférieure', () => {
    expect(pointsFor(23_500, { pointsPerStep: 1, stepAmount: 1000 })).toBe(23);
    expect(pointsFor(999, { pointsPerStep: 1, stepAmount: 1000 })).toBe(0);
    expect(pointsFor(10_000, { pointsPerStep: 2, stepAmount: 5000 })).toBe(4);
    expect(earnRuleLabel({ pointsPerStep: 1, stepAmount: 1000 }, formatFCFA)).toMatch(/^1 point par tranche de 1[\s  ]000/);
  });

  it('code de parrainage saisi sans tenir compte des majuscules ni des espaces', () => {
    expect(ReferralCodeText.parse(' kossi-7k2p ')).toBe('KOSSI-7K2P');
    expect(ReferralCodeText.safeParse('a').success).toBe(false);
  });
});
