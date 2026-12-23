import { mockProducts } from '@afrisime/fixtures';
import type { Availability, ProductDetail, SupportInfo } from '@afrisime/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supportKeys } from '@/features/support/hooks';
import { catalogKeys } from '../hooks';
import { ProductScreen } from '../screens/ProductScreen';

const mockSlug = 'riz-parfume-savana';
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ slug: mockSlug }),
}));
jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } });
const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

async function renderProduct(availability: Availability, support: { whatsapp: string | null; mobileMoney: boolean }) {
  const base = mockProducts.find((p) => p.slug === mockSlug)!;
  const variant = { ...base.defaultVariant, availability };
  const product: ProductDetail = { ...base, related: [], defaultVariant: variant, variants: [variant] };
  const info: SupportInfo = {
    contact: { name: 'AfriSime', phone: null, whatsapp: support.whatsapp, openingHours: null, source: 'central' },
    faq: [],
    mobileMoney: support.mobileMoney,
  };
  client.setQueryData(catalogKeys.product(mockSlug), product);
  client.setQueryData(supportKeys.info(false), info);
  await render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 740 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
    >
      <QueryClientProvider client={client}>
        <ProductScreen />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());
afterAll(() => client.clear());

describe('ProductScreen', () => {
  it('sur devis : ouvre WhatsApp avec le produit et le format déjà écrits', async () => {
    await renderProduct('quote_only', { whatsapp: '22893245764', mobileMoney: false });
    await fireEvent.press(screen.getByText('Demander un devis'));
    const url = decodeURIComponent(openURL.mock.calls[0]![0]);
    expect(url).toContain('https://wa.me/22893245764');
    expect(url).toContain('je voudrais un devis pour');
  });

  it('indisponible, numéro inconnu : mène à la page d’aide plutôt qu’à un bouton mort', async () => {
    await renderProduct('unavailable', { whatsapp: null, mobileMoney: false });
    await fireEvent.press(screen.getByText("M'alerter du retour"));
    expect(openURL).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith('/aide');
  });

  it('Mobile Money affiché seulement quand il est ouvert', async () => {
    await renderProduct('available', { whatsapp: null, mobileMoney: false });
    expect(screen.queryByText('Mobile Money')).toBeNull();
    expect(screen.getByText('En espèces')).toBeOnTheScreen();
  });
});
