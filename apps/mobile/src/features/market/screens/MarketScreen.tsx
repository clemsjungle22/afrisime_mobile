import { formatFCFA, marketAmount, marketQuantity, type MarketProduct, type Variant, MARKET_STEP } from '@afrisime/shared';
import { FlashList } from '@shopify/flash-list';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { CART_NEXT_SPACE, FLOATING_TAB_BAR_SPACE } from '@/components/navigation/FloatingTabBar';
import { Badge, EmptyState, ErrorState, OfflineBanner, Screen, Skeleton, Text } from '@/components/ui';
import { HeaderCartButton } from '@/features/cart/components/HeaderCartButton';
import { useCart } from '@/features/cart/store';
import { ProductThumb } from '@/features/catalog/components/ProductThumb';
import { router } from 'expo-router';
import { showSnackbar } from '@/stores/snackbar';
import { useTheme } from '@/theme';
import { MarketAmountSheet } from '../components/MarketAmountSheet';
import { useMarket } from '../hooks';

/** Format au montant tel que le panier l'attend (prix = palier de 25 F, quantité = paliers). */
function toVariant(p: MarketProduct): Variant {
  return {
    id: p.variantId,
    sku: '',
    label: p.unitHint,
    packaging: 'marché',
    price: MARKET_STEP,
    compareAtPrice: null,
    availability: p.available ? 'available' : 'unavailable',
    leadTimeDays: null,
    minQuantity: marketQuantity(p.minAmount),
    isPro: false,
    pricing: 'amount',
  };
}

/**
 * Marché local : adémè, gombo, gboma, voanzou… Pas de prix fixe : comme au marché, le client dit
 * pour combien il en veut. Les lignes rejoignent le panier commun (une seule commande).
 */
export function MarketScreen() {
  const theme = useTheme();
  const market = useMarket();
  const lines = useCart((s) => s.lines);
  const [selected, setSelected] = useState<MarketProduct | null>(null);

  const inCart = useCallback(
    (variantId: string) => {
      const line = lines.find((l) => l.variantId === variantId);
      return line ? marketAmount(line.quantity) : null;
    },
    [lines],
  );

  const onConfirm = (amount: number) => {
    if (!selected) return;
    const quantity = marketQuantity(amount);
    const cart = useCart.getState();
    const already = cart.lines.some((l) => l.variantId === selected.variantId);
    // Comme au marché, le montant choisi REMPLACE le précédent (pas de cumul).
    if (already) cart.setQuantity(selected.variantId, quantity);
    else
      cart.add(
        { slug: selected.slug, name: selected.name, brand: 'Marché local', color: selected.color, imageUrl: selected.imageUrl },
        toVariant(selected),
        quantity,
      );
    showSnackbar({
      message: `${selected.name} pour ${formatFCFA(amount)} ${already ? 'mis à jour' : 'ajouté au panier'}.`,
      actionLabel: 'Voir le panier',
      onAction: () => router.navigate('/panier'),
    });
    setSelected(null);
  };

  const renderItem = useCallback(
    ({ item }: { item: MarketProduct }) => (
      <MarketCard product={item} amountInCart={inCart(item.variantId)} onPress={() => setSelected(item)} />
    ),
    [inCart],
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

      <MarketAmountSheet
        visible={selected !== null}
        name={selected?.name ?? ''}
        unitHint={selected?.unitHint ?? ''}
        minAmount={selected?.minAmount ?? MARKET_STEP}
        initialAmount={selected ? (inCart(selected.variantId) ?? undefined) : undefined}
        confirmLabel={selected && inCart(selected.variantId) !== null ? 'Mettre à jour' : 'Ajouter au panier'}
        onConfirm={onConfirm}
        onClose={() => setSelected(null)}
      />
    </Screen>
  );
}

function MarketCard({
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
