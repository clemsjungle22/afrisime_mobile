import Ionicons from '@expo/vector-icons/Ionicons';
import { formatFCFA, type MarketProduct } from '@afrisime/shared';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge, PressableScale, Text } from '@/components/ui';
import { ProductThumb } from '@/features/catalog/components/ProductThumb';
import { useTheme } from '@/theme';
import { cardAmounts, stepAmount } from '../amounts';

type Props = {
  product: MarketProduct;
  /** Montant déjà au panier, null sinon. */
  amountInCart: number | null;
  /** Fiche de saisie d'un montant libre. */
  onOpen: (product: MarketProduct) => void;
  /** Montant choisi sur la carte ; null : retirer du panier. */
  onSetAmount: (product: MarketProduct, amount: number | null) => void;
};

/** « 1 500 F » : version courte, les boutons tiennent à deux sur une demi-largeur d'écran. */
const short = (amount: number) => formatFCFA(amount).replace(/FCFA$/, 'F');

/**
 * Produit du marché. Pas encore au panier : deux montants à ajouter en un geste, ou un montant libre.
 * Au panier : − et + règlent le montant sur place, toucher le montant ouvre la saisie.
 */
export const MarketCard = memo(function MarketCard({ product, amountInCart, onOpen, onSetAmount }: Props) {
  const theme = useTheme();
  const { name, unitHint, minAmount, available } = product;
  const inCart = amountInCart !== null;

  return (
    <View style={{ padding: theme.spacing.xs, flex: 1 }}>
      <View
        style={[
          styles.card,
          {
            borderRadius: theme.radius.lg,
            backgroundColor: theme.colors.surface,
            boxShadow: theme.shadows.sm,
            // Bordure toujours présente : la carte ne bouge pas quand le produit entre au panier.
            borderColor: inCart ? theme.colors.primary : 'transparent',
            opacity: available ? 1 : 0.6,
          },
        ]}
      >
        <Pressable
          onPress={() => onOpen(product)}
          disabled={!available}
          accessibilityRole="button"
          accessibilityLabel={
            !available
              ? `${name}, pas de marché aujourd’hui`
              : inCart
                ? `${name}, au panier pour ${formatFCFA(amountInCart)}. Modifier le montant`
                : `${name}, à partir de ${formatFCFA(minAmount)}. Choisir le montant`
          }
          style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
        >
          <View style={styles.thumb}>
            <ProductThumb name={name} imageUrl={product.imageUrl} color={product.color} />
            {inCart ? (
              <View style={[styles.check, { backgroundColor: theme.colors.primary }]}>
                <Ionicons name="checkmark" size={16} color={theme.colors.onPrimary} />
              </View>
            ) : null}
          </View>
          <View style={{ paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.md }}>
            <Text variant="subtitle" numberOfLines={1}>
              {name}
            </Text>
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {unitHint ? `${unitHint} · ` : ''}dès {short(minAmount)}
            </Text>
          </View>
        </Pressable>

        <View style={{ padding: theme.spacing.md, gap: theme.spacing.xs }}>
          {!available ? (
            <Badge label="Pas de marché aujourd’hui" tone="neutral" />
          ) : inCart ? (
            <View style={[styles.stepper, { borderRadius: theme.radius.pill, backgroundColor: theme.colors.primary }]}>
              <StepButton
                icon={stepAmount(amountInCart, -1, minAmount) === null ? 'trash-outline' : 'remove'}
                label={
                  stepAmount(amountInCart, -1, minAmount) === null ? `Retirer ${name} du panier` : `Diminuer ${name}`
                }
                onPress={() => onSetAmount(product, stepAmount(amountInCart, -1, minAmount))}
              />
              <Pressable
                onPress={() => onOpen(product)}
                accessibilityRole="button"
                accessibilityLabel={`${formatFCFA(amountInCart)} de ${name}. Saisir un autre montant`}
                style={styles.amount}
              >
                <Text variant="bodyStrong" color="onPrimary" numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {short(amountInCart)}
                </Text>
              </Pressable>
              <StepButton
                icon="add"
                label={`Augmenter ${name}`}
                onPress={() => onSetAmount(product, stepAmount(amountInCart, 1, minAmount))}
              />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
              {cardAmounts(minAmount).map((amount) => (
                <PressableScale
                  key={amount}
                  onPress={() => onSetAmount(product, amount)}
                  accessibilityRole="button"
                  accessibilityLabel={`Ajouter ${name} pour ${formatFCFA(amount)}`}
                  hitSlop={{ top: 4, bottom: 4 }}
                  style={[styles.quick, { borderRadius: theme.radius.pill, backgroundColor: theme.colors.accentSoft }]}
                >
                  <Text variant="label" style={{ color: theme.colors.onAccentSoft }} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                    {short(amount)}
                  </Text>
                </PressableScale>
              ))}
            </View>
          )}
          {available ? (
            <Pressable
              onPress={() => onOpen(product)}
              accessibilityRole="button"
              accessibilityLabel={`Saisir un montant pour ${name}`}
              style={styles.other}
            >
              <Text variant="caption" color="primary">
                Autre montant
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
});

function StepButton({
  icon,
  label,
  onPress,
}: {
  icon: 'add' | 'remove' | 'trash-outline';
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      style={({ pressed }) => [styles.step, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Ionicons name={icon} size={icon === 'trash-outline' ? 18 : 22} color={theme.colors.onPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    overflow: 'hidden',
    borderWidth: 2,
  },
  thumb: {
    height: 116,
  },
  check: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quick: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  step: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  other: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
