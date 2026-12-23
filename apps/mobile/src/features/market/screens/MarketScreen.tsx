import Ionicons from '@expo/vector-icons/Ionicons';
import { formatFCFA, marketAmount, searchMarket, type MarketProduct } from '@afrisime/shared';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Keyboard, RefreshControl, StyleSheet, View } from 'react-native';
import { CART_NEXT_SPACE, FLOATING_TAB_BAR_SPACE } from '@/components/navigation/FloatingTabBar';
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  OfflineBanner,
  Pattern,
  PressableScale,
  Screen,
  Skeleton,
  Text,
} from '@/components/ui';
import { HeaderCartButton } from '@/features/cart/components/HeaderCartButton';
import { isAmountLine, useCart } from '@/features/cart/store';
import { useSupportInfo } from '@/features/support/hooks';
import { openWhatsApp } from '@/features/support/screens/SupportScreen';
import { palette, useTheme } from '@/theme';
import { MarketCard } from '../components/MarketCard';
import { MarketSearchField } from '../components/MarketSearchField';
import { useMarket } from '../hooks';
import { useMarketPicker } from '../useMarketPicker';

/** En dessous, la saisie est trop courte pour filtrer (même seuil que searchMarket). */
const MIN_QUERY = 2;

/**
 * Marché local : adémè, gombo, gboma, voanzou… Pas de prix fixe : comme au marché, le client dit
 * pour combien il en veut. Les lignes rejoignent le panier commun (une seule commande).
 */
export function MarketScreen() {
  const theme = useTheme();
  const market = useMarket();
  const lines = useCart((s) => s.lines);
  const { open, setAmount, inCart, sheet } = useMarketPicker();
  const [text, setText] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  const all = market.data?.items;
  const query = text.trim();
  const searching = query.length >= MIN_QUERY;

  const marketLines = useMemo(() => lines.filter(isAmountLine), [lines]);
  const total = marketLines.reduce((sum, l) => sum + marketAmount(l.quantity), 0);
  // Panier vidé : le filtre « Mon panier » n'a plus de sens, on revient à tout le marché
  // (et on y reste au prochain ajout). Ajusté pendant le rendu, pas dans un effet.
  if (onlyMine && marketLines.length === 0) setOnlyMine(false);
  const mine = onlyMine && marketLines.length > 0;

  const items = useMemo(() => {
    const found = searching ? searchMarket(all ?? [], query) : (all ?? []);
    if (!mine) return found;
    const ids = new Set(marketLines.map((l) => l.variantId));
    return found.filter((p) => ids.has(p.variantId));
  }, [all, searching, query, mine, marketLines]);

  const renderItem = useCallback(
    ({ item }: { item: MarketProduct }) => (
      <MarketCard product={item} amountInCart={inCart(item.variantId)} onOpen={open} onSetAmount={setAmount} />
    ),
    [inCart, open, setAmount],
  );

  return (
    <Screen padded={false}>
      <View
        style={{
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.sm,
          paddingBottom: theme.spacing.md,
          gap: theme.spacing.md,
        }}
      >
        <View style={styles.titleRow}>
          <Text variant="title" accessibilityRole="header">
            Marché local
          </Text>
          <HeaderCartButton />
        </View>
        <MarketSearchField value={text} onChange={setText} />
      </View>
      <OfflineBanner updatedAt={market.dataUpdatedAt} />

      {all ? (
        <FlashList
          data={items}
          renderItem={renderItem}
          keyExtractor={(p) => p.variantId}
          numColumns={2}
          extraData={lines}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            paddingHorizontal: theme.spacing.md,
            paddingBottom: FLOATING_TAB_BAR_SPACE + CART_NEXT_SPACE + theme.spacing.lg,
          }}
          refreshControl={
            <RefreshControl
              refreshing={market.isRefetching}
              onRefresh={() => void market.refetch()}
              colors={[theme.colors.primary]}
              tintColor={theme.colors.primary}
            />
          }
          ListHeaderComponent={
            all.length > 0 ? (
              <View style={{ gap: theme.spacing.md, paddingHorizontal: theme.spacing.xs, paddingBottom: theme.spacing.sm }}>
                {searching || mine ? null : <MarketBanner />}
                {marketLines.length > 0 ? (
                  <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                    <Chip label="Tout le marché" selected={!mine} onPress={() => setOnlyMine(false)} />
                    <Chip
                      label={`Mon panier (${marketLines.length}) · ${formatFCFA(total)}`}
                      selected={mine}
                      onPress={() => setOnlyMine(true)}
                    />
                  </View>
                ) : null}
                {searching && items.length > 0 ? (
                  <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
                    {items.length} produit{items.length > 1 ? 's' : ''} pour « {query} »
                  </Text>
                ) : null}
              </View>
            ) : null
          }
          ListEmptyComponent={
            all.length === 0 ? (
              <EmptyState
                icon="basket-outline"
                title="Le marché ouvre bientôt"
                description="Les produits de nos marchés locaux arrivent dans l’app. Revenez vite !"
              />
            ) : (
              <NotFound query={query} mine={mine} onReset={() => (mine ? setOnlyMine(false) : setText(''))} />
            )
          }
          ListFooterComponent={items.length > 0 && !mine ? <AskProduct /> : null}
        />
      ) : market.isError ? (
        <View style={{ flex: 1 }}>
          <ErrorState error={market.error} onRetry={() => void market.refetch()} />
        </View>
      ) : (
        <MarketSkeleton />
      )}

      {sheet}
    </Screen>
  );
}

/** Ce qui change par rapport à la Boutique, en une phrase. */
function MarketBanner() {
  const theme = useTheme();
  return (
    <View style={[styles.banner, { borderRadius: theme.radius.lg, padding: theme.spacing.lg, gap: theme.spacing.md }]}>
      <Pattern color={palette.white} opacity={0.07} size={36} />
      <View style={{ flex: 1, gap: theme.spacing.xs }}>
        <Text variant="subtitle" style={{ color: palette.white }}>
          Ici, c’est vous qui dites le prix
        </Text>
        <Text variant="caption" style={{ color: palette.brand200 }}>
          Touchez 200 F ou 500 F, ou tapez votre montant. Nous vous servons pour ce prix.
        </Text>
      </View>
      <View style={styles.bannerIcon}>
        <Ionicons name="basket" size={26} color={palette.brand950} />
      </View>
    </View>
  );
}

/** Ouvre WhatsApp vers le service client ; null tant que le numéro n'est pas connu. */
function useAskOnWhatsApp() {
  const number = useSupportInfo().data?.contact?.whatsapp;
  if (!number) return null;
  return (product: string) =>
    void openWhatsApp(
      number,
      product
        ? `Bonjour AfriSime, je cherche « ${product} » au Marché local. Pouvez-vous l’ajouter ?`
        : 'Bonjour AfriSime, je cherche un produit au Marché local : ',
    );
}

/** Aucun résultat : proposer une suite plutôt qu'un cul-de-sac. */
function NotFound({ query, mine, onReset }: { query: string; mine: boolean; onReset: () => void }) {
  const theme = useTheme();
  const ask = useAskOnWhatsApp();
  return (
    <View style={{ alignItems: 'center', gap: theme.spacing.md, padding: theme.spacing.lg }}>
      <Text variant="subtitle" align="center" accessibilityRole="header">
        {mine ? `Pas de « ${query} » dans votre panier du marché` : `Pas de « ${query} » au marché aujourd’hui`}
      </Text>
      {mine ? null : (
        <>
          <Text color="textMuted" align="center">
            Dites-le-nous, ou regardez dans la Boutique.
          </Text>
          {ask ? <Button label="Demander ce produit" fullWidth onPress={() => ask(query)} /> : null}
          <Button
            label="Chercher dans la Boutique"
            variant="secondary"
            fullWidth
            onPress={() => {
              Keyboard.dismiss();
              router.push({ pathname: '/search', params: { q: query } });
            }}
          />
        </>
      )}
      <Button label="Voir tout le marché" variant="ghost" onPress={onReset} />
    </View>
  );
}

function AskProduct() {
  const theme = useTheme();
  const ask = useAskOnWhatsApp();
  if (!ask) return null;
  return (
    <PressableScale
      onPress={() => ask('')}
      accessibilityRole="button"
      accessibilityLabel="Un produit manque ? Demandez-le sur WhatsApp"
      style={[
        styles.ask,
        {
          margin: theme.spacing.xs,
          marginTop: theme.spacing.md,
          padding: theme.spacing.lg,
          gap: theme.spacing.md,
          borderRadius: theme.radius.lg,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <Ionicons name="logo-whatsapp" size={26} color={theme.colors.success} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">Un produit manque ?</Text>
        <Text variant="caption" color="textMuted">
          Demandez-le-nous sur WhatsApp.
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={theme.colors.textMuted} />
    </PressableScale>
  );
}

function MarketSkeleton() {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: theme.spacing.md }}>
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={{ width: '50%', padding: theme.spacing.xs }}>
          <Skeleton height={250} radius={theme.radius.lg} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    backgroundColor: palette.brand900,
  },
  bannerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accent500,
  },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
});
