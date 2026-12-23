import { mockMarket } from '@afrisime/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useCart } from '@/features/cart/store';
import { cardAmounts, stepAmount } from '../amounts';
import { marketKeys } from '../hooks';
import { MarketScreen } from '../screens/MarketScreen';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock('@/components/navigation/FloatingTabBar', () => ({ CART_NEXT_SPACE: 0, FLOATING_TAB_BAR_SPACE: 0 }));
jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
// FlashList ne mesure rien sous jest : la liste native de React Native rend les mêmes éléments.
jest.mock('@shopify/flash-list', () => ({ FlashList: jest.requireActual('react-native').FlatList }));

const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } });
const gombo = mockMarket.find((p) => p.slug === 'gombo')!;
const amountOf = (variantId: string) => {
  const line = useCart.getState().lines.find((l) => l.variantId === variantId);
  return line ? line.quantity * 25 : null;
};

async function renderMarket() {
  client.setQueryData(marketKeys.list(), { items: mockMarket });
  await render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 740 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
    >
      <QueryClientProvider client={client}>
        <MarketScreen />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}
const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Rechercher au marché local'), text);

beforeEach(() => {
  jest.clearAllMocks();
  useCart.setState({ lines: [] });
});
afterAll(() => client.clear());

describe('montants des cartes', () => {
  it('propose deux montants, jamais sous le minimum', () => {
    expect(cardAmounts(100)).toEqual([200, 500]);
    expect(cardAmounts(300)).toEqual([500, 1000]);
    expect(cardAmounts(9000)).toEqual([9000]);
  });

  it('− s’arrête au minimum, puis retire', () => {
    expect(stepAmount(200, -1, 100)).toBe(150);
    expect(stepAmount(125, -1, 100)).toBe(100);
    expect(stepAmount(100, -1, 100)).toBeNull();
    expect(stepAmount(200, 1, 100)).toBe(250);
  });
});

describe('MarketScreen', () => {
  it('filtre pendant la saisie, sans accents, puis revient à tout le marché', async () => {
    await renderMarket();
    expect(screen.getByText('Gombo')).toBeOnTheScreen();
    await type('ademe');
    expect(screen.getByText('Adémè')).toBeOnTheScreen();
    expect(screen.queryByText('Gombo')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Effacer la recherche'));
    expect(screen.getByText('Gombo')).toBeOnTheScreen();
  });

  it('produit absent : propose de chercher dans la Boutique', async () => {
    await renderMarket();
    await type('igname');
    expect(screen.getByText('Pas de « igname » au marché aujourd’hui')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Chercher dans la Boutique'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/search', params: { q: 'igname' } });
  });

  it('ajoute en un geste, règle avec + et −, puis retire sous le minimum', async () => {
    await renderMarket();
    await fireEvent.press(screen.getByLabelText(/^Ajouter Gombo pour 200/));
    expect(amountOf(gombo.variantId)).toBe(200);
    await fireEvent.press(screen.getByLabelText('Augmenter Gombo'));
    expect(amountOf(gombo.variantId)).toBe(250);
    for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByLabelText('Diminuer Gombo'));
    expect(amountOf(gombo.variantId)).toBe(100);
    await fireEvent.press(screen.getByLabelText('Retirer Gombo du panier'));
    expect(amountOf(gombo.variantId)).toBeNull();
  });

  it('« Mon panier » ne garde que les produits choisis', async () => {
    await renderMarket();
    await fireEvent.press(screen.getByLabelText(/^Ajouter Gombo pour 200/));
    await fireEvent.press(screen.getByText(/^Mon panier \(1\)/));
    expect(screen.getByText('Gombo')).toBeOnTheScreen();
    expect(screen.queryByText('Adémè')).toBeNull();
  });
});
