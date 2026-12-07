import Ionicons from '@expo/vector-icons/Ionicons';
import { formatFCFA, marketAmount, marketQuantity, type ValidatedCartLine } from '@afrisime/shared';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge, Text } from '@/components/ui';
import { presentAvailability } from '@/features/catalog/availability';
import { ProductThumb } from '@/features/catalog/components/ProductThumb';
import { QuantityStepper } from '@/features/catalog/components/QuantityStepper';
import { MarketAmountSheet } from '@/features/market/components/MarketAmountSheet';
import { openProduct } from '@/lib/links';
import { minTouchSize, useTheme } from '@/theme';
import { isAmountLine, type LocalCartLine } from '../store';

type Props = {
  line: LocalCartLine;
  /** Ligne revalidée par le serveur (prix et stock qui font foi), si disponible. */
  server: ValidatedCartLine | undefined;
  onQuantityChange: (variantId: string, quantity: number) => void;
  onRemove: (variantId: string) => void;
};

export const CartLineItem = memo(function CartLineItem({ line, server, onQuantityChange, onRemove }: Props) {
  const theme = useTheme();
  const s = line.snapshot;
  const availability = server?.availability ?? s.availability;
  const unavailable = availability === 'unavailable' || server?.status === 'unavailable';
  const unitPrice = server?.unitPrice ?? s.unitPrice;
  const presentation = presentAvailability(availability, server?.leadTimeDays ?? s.leadTimeDays);
  const lineTotal = unitPrice !== null && !unavailable ? unitPrice * line.quantity : null;
  const max = server?.maxQuantity ?? undefined;
  // Marché local : ligne au montant (la quantité est un nombre de paliers de 25 F).
  const byAmount = isAmountLine(line);
  const [editing, setEditing] = useState(false);

  return (
    <View
      style={[
        styles.row,
        {
          gap: theme.spacing.md,
          padding: theme.spacing.md,
          borderRadius: theme.radius.lg,
          borderWidth: unavailable ? 1.5 : 0,
          borderColor: unavailable ? theme.colors.error : 'transparent',
          backgroundColor: theme.colors.surface,
          boxShadow: theme.shadows.sm,
        },
      ]}
    >
      <Pressable
        onPress={() => (byAmount ? setEditing(true) : openProduct(s.productSlug))}
        accessibilityRole="button"
        accessibilityLabel={byAmount ? `Modifier le montant de ${s.name}` : `Voir ${s.name}`}
        style={[styles.thumb, { borderRadius: theme.radius.md, opacity: unavailable ? 0.5 : 1 }]}
      >
        <ProductThumb name={s.name} imageUrl={s.imageUrl} color={s.color} />
      </Pressable>

      <View style={[styles.flex, { gap: 2 }]}>
        <View style={[styles.titleRow, { gap: theme.spacing.xs }]}>
          <Text variant="bodyStrong" numberOfLines={2} style={styles.flex}>
            {s.name}
          </Text>
          <Pressable
            onPress={() => onRemove(line.variantId)}
            accessibilityRole="button"
            accessibilityLabel={`Retirer ${s.name} du panier`}
            hitSlop={8}
            style={styles.remove}
          >
            <Ionicons name="trash-outline" size={20} color={theme.colors.textMuted} />
          </Pressable>
        </View>
        <Text variant="caption" color="textMuted">
          {byAmount
            ? `Marché local${s.variantLabel ? ` · vendu ${s.variantLabel}` : ''}`
            : `${s.variantLabel}${unitPrice !== null ? ` · ${formatFCFA(unitPrice)} l'unité` : ''}`}
        </Text>
        {availability === 'on_order' && presentation.hint ? (
          <Text variant="caption" color="info">
            Sur commande · {presentation.hint}
          </Text>
        ) : null}
        {unavailable ? (
          <Badge label="Plus disponible — non compté" tone="error" style={{ marginTop: 4 }} />
        ) : null}
        {!byAmount && max !== undefined && !unavailable && line.quantity >= max ? (
          <Text variant="caption" color="warning">
            Stock limité : {max} au maximum
          </Text>
        ) : null}

        <View style={[styles.bottomRow, { marginTop: theme.spacing.sm }]}>
          {unavailable ? (
            <View />
          ) : byAmount ? (
            <Pressable
              onPress={() => setEditing(true)}
              accessibilityRole="button"
              accessibilityLabel={`Modifier le montant de ${s.name}`}
              hitSlop={8}
              style={[styles.editAmount, { gap: 6, paddingVertical: theme.spacing.xs }]}
            >
              <Ionicons name="create-outline" size={18} color={theme.colors.primary} />
              <Text variant="bodyStrong" color="primary">
                Modifier le montant
              </Text>
            </Pressable>
          ) : (
            <QuantityStepper
              value={line.quantity}
              min={s.minQuantity}
              max={max}
              onChange={(q) => onQuantityChange(line.variantId, q)}
            />
          )}
          <Text variant="price" color={unavailable ? 'textMuted' : 'text'}>
            {lineTotal !== null ? formatFCFA(lineTotal) : '—'}
          </Text>
        </View>
      </View>
      {byAmount ? (
        <MarketAmountSheet
          visible={editing}
          name={s.name}
          unitHint={s.variantLabel}
          minAmount={marketAmount(s.minQuantity)}
          initialAmount={marketAmount(line.quantity)}
          confirmLabel="Mettre à jour"
          onConfirm={(amount) => {
            onQuantityChange(line.variantId, marketQuantity(amount));
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
  },
  thumb: {
    width: 84,
    height: 84,
    overflow: 'hidden',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  remove: {
    width: minTouchSize - 8,
    height: minTouchSize - 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -8,
    marginRight: -8,
  },
  editAmount: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
