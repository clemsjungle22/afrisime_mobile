import { formatFCFA, type MarketProduct } from '@afrisime/shared';
import { FlashList } from '@shopify/flash-list';
import { useCallback } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { CART_NEXT_SPACE, FLOATING_TAB_BAR_SPACE } from '@/components/navigation/FloatingTabBar';
import { Badge, EmptyState, ErrorState, OfflineBanner, Screen, Skeleton, Text } from '@/components/ui';
import { HeaderCartButton } from '@/features/cart/components/HeaderCartButton';
import { useCart } from '@/features/cart/store';
import { ProductThumb } from '@/features/catalog/components/ProductThumb';
import { useTheme } from '@/theme';
import { useMarket } from '../hooks';
import { useMarketPicker } from '../useMarketPicker';

/**
 * Marché local : adémè, gombo, gboma, voanzou… Pas de prix fixe : comme au marché, le client dit
 * pour combien il en veut. Les lignes rejoignent le panier commun (une seule commande).
 */
export function MarketScreen() {
  const theme = useTheme();
  const market = useMarket();
  const lines = useCart((s) => s.lines);
  const { open, inCart, sheet } = useMarketPicker();

  const renderItem = useCallback(
    ({ item }: { item: MarketProduct }) => (
      <MarketCard product={item} amountInCart={inCart(item.variantId)} onPress={() => open(item)} />
    ),
    [inCart, open],
  );

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm, gap: theme.spacing.xs }}>
        <View style={styles.titleRow}>
          <Text variant="title" accessibilityRole="header">
            Marché local
          </Text>
          <HeaderCartButton />
        </View>
        <Text color="textMuted">Les produits de nos marchés. Pas de prix fixe : dites pour combien vous en voulez.</Text>
      </View>
      <OfflineBanner updatedAt={market.dataUpdatedAt} />

      {market.data ? (
        <FlashList
          data={market.data.items}
          renderItem={renderItem}
          keyExtractor={(p) => p.variantId}
          numColumns={2}
          extraData={lines}
          contentContainerStyle={{
            paddingHorizontal: theme.spacing.md,
            paddingTop: theme.spacing.md,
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
          ListEmptyComponent={
            <EmptyState
              icon="basket-outline"
              title="Le marché ouvre bientôt"
              description="Les produits de nos marchés locaux arrivent dans l’app. Revenez vite !"
            />
          }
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

export function MarketCard({
  product,
  amountInCart,
  onPress,
}: {
  product: MarketProduct;
  amountInCart: number | null;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ padding: theme.spacing.xs, flex: 1 }}>
      <Pressable
        onPress={onPress}
        disabled={!product.available}
        accessibilityRole="button"
        accessibilityLabel={
          amountInCart !== null
            ? `${product.name}, au panier pour ${formatFCFA(amountInCart)}. Modifier le montant`
            : `${product.name}, à partir de ${formatFCFA(product.minAmount)}. Choisir le montant`
        }
        style={({ pressed }) => [
          styles.card,
          {
            borderRadius: theme.radius.lg,
            backgroundColor: theme.colors.surface,
            boxShadow: theme.shadows.sm,
            opacity: !product.available ? 0.55 : pressed ? 0.85 : 1,
            borderWidth: amountInCart !== null ? 2 : 0,
            borderColor: theme.colors.primary,
          },
        ]}
      >
        <View style={[styles.thumb, { borderTopLeftRadius: theme.radius.lg, borderTopRightRadius: theme.radius.lg }]}>
          <ProductThumb name={product.name} imageUrl={product.imageUrl} color={product.color} />
        </View>
        <View style={{ padding: theme.spacing.md, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {product.name}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {product.unitHint ? `Vendu ${product.unitHint} · ` : ''}dès {formatFCFA(product.minAmount)}
          </Text>
          <View style={{ marginTop: theme.spacing.sm }}>
            {!product.available ? (
              <Badge label="Pas de marché aujourd’hui" tone="neutral" />
            ) : amountInCart !== null ? (
              <Badge label={`Au panier · ${formatFCFA(amountInCart)}`} tone="success" />
            ) : (
              <Text variant="bodyStrong" color="primary">
                Choisir mon prix
              </Text>
            )}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

function MarketSkeleton() {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: theme.spacing.md }}>
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={{ width: '50%', padding: theme.spacing.xs }}>
          <Skeleton height={190} radius={theme.radius.lg} />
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
  card: {
    overflow: 'hidden',
  },
  thumb: {
    height: 110,
    overflow: 'hidden',
  },
});
