import { formatFCFA, type Order } from '@afrisime/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { z } from 'zod';
import { isApiError } from '@/api/errors';
import { Badge, Button, ErrorState, OfflineBanner, PaymentLogo, Skeleton, Text } from '@/components/ui';
import { ProductThumb } from '@/features/catalog/components/ProductThumb';
import { SaveOrderAsListSheet } from '@/features/lists/components/SaveOrderAsListSheet';
import { OrderClaims } from '@/features/support/components/OrderClaims';
import { useMe } from '@/features/auth/hooks';
import { formatSlotDay, formatSlotHours } from '@/lib/dates';
import { openProduct } from '@/lib/links';
import { useNow } from '@/lib/useNow';
import { showSnackbar } from '@/stores/snackbar';
import { useTheme } from '@/theme';
import { OrderProgress } from '../components/OrderProgress';
import { StatusTimeline } from '../components/StatusTimeline';
import { useOrder, useReorder } from '../hooks';
import { receiptButtonLabel, shareReceipt } from '../receipt';
import { orderStatusInfo, paymentMethodLabels } from '../status';
import { useRefetchOnFocus } from '@/lib/useRefetchOnFocus';

const Params = z.object({ orderId: z.string().min(1) });

export function OrderDetailScreen() {
  const parsed = Params.safeParse(useLocalSearchParams());
  if (!parsed.success) return <ErrorState error={null} onRetry={() => router.replace('/commandes')} />;
  return <OrderLoader orderId={parsed.data.orderId} />;
}

function OrderLoader({ orderId }: { orderId: string }) {
  const theme = useTheme();
  const order = useOrder(orderId);
  useRefetchOnFocus(order.refetch);
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Stack.Screen options={{ title: order.data?.orderNumber ?? 'Commande' }} />
      <OfflineBanner updatedAt={order.dataUpdatedAt} />
      {order.data ? (
        <OrderContent order={order.data} />
      ) : order.isError ? (
        <ErrorState error={order.error} onRetry={() => void order.refetch()} />
      ) : (
        <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
          <Skeleton height={60} />
          <Skeleton height={160} />
          <Skeleton height={120} />
        </View>
      )}
    </View>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
      }}
    >
      <Text variant="subtitle" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text color={strong ? 'text' : 'textMuted'} variant={strong ? 'bodyStrong' : 'body'}>
        {label}
      </Text>
      <Text variant={strong ? 'price' : 'bodyStrong'}>{value}</Text>
    </View>
  );
}

function OrderContent({ order }: { order: Order }) {
  const theme = useTheme();
  const reorder = useReorder(order.id);
  const [saveAsList, setSaveAsList] = useState(false);
  const me = useMe();
  const [sharing, setSharing] = useState(false);
  const onReceipt = async () => {
    setSharing(true);
    try {
      await shareReceipt(order, me.data ?? null);
    } catch {
      showSnackbar({ message: 'Impossible de créer le document. Réessayez.' });
    } finally {
      setSharing(false);
    }
  };
  const status = orderStatusInfo[order.status];
  // Rafraîchi chaque minute : le délai de paiement affiché reste juste sans rendu impur.
  const now = useNow(60_000, order.paymentDeadline !== null);
  const deadline = order.paymentDeadline ? Date.parse(order.paymentDeadline) - now : 0;

  const onReorder = () =>
    reorder.mutate(undefined, {
      onSuccess: ({ added, unavailable }) => {
        showSnackbar({
          message:
            added === 0
              ? 'Ces produits ne sont plus disponibles.'
              : unavailable > 0
                ? `${added} produit${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''} · ${unavailable} indisponible${unavailable > 1 ? 's' : ''}`
                : 'Produits ajoutés au panier.',
          actionLabel: added > 0 ? 'Voir le panier' : undefined,
          onAction: added > 0 ? () => router.navigate('/panier') : undefined,
        });
      },
      onError: () => showSnackbar({ message: 'Impossible pour le moment. Réessayez.' }),
    });

  return (
    <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Badge label={status.label} tone={status.tone} />
        <Text variant="priceLg" color="primary">{formatFCFA(order.total)}</Text>
      </View>

      <OrderProgress status={order.status} fulfillment={order.fulfillment} />

      {order.payable ? (
        <View style={{ gap: theme.spacing.sm, padding: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.warningSoft }}>
          <Text variant="bodyStrong" color="warning">
            {order.status === 'payment_failed' ? 'Le paiement n’a pas abouti.' : 'Paiement à finaliser.'}
          </Text>
          {deadline > 0 ? (
            <Text variant="caption" color="warning">
              Sans paiement dans les {Math.ceil(deadline / 60_000)} min, la commande sera annulée automatiquement.
            </Text>
          ) : null}
          <Button
            label={`Payer ${formatFCFA(order.total)}`}
            onPress={() => router.push({ pathname: '/payment/[orderId]', params: { orderId: order.id } })}
          />
        </View>
      ) : null}

      {order.pickupCode && order.status !== 'cancelled' && order.status !== 'completed' ? (
        <View style={{ alignItems: 'center', gap: 4, padding: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.primarySoft }}>
          <Text variant="label" color="onPrimarySoft">
            Code de retrait
          </Text>
          <Text variant="display" color="onPrimarySoft" selectable>
            {order.pickupCode}
          </Text>
        </View>
      ) : null}

      <Card title="Suivi">
        <StatusTimeline history={order.history} />
      </Card>

      <Card title="Réception">
        <Text>{order.fulfillmentSummary}</Text>
        <Text color="textMuted">
          {formatSlotDay(order.slot.start)} · {formatSlotHours(order.slot.start, order.slot.end)}
        </Text>
      </Card>

      <Card title={`Articles (${order.itemCount})`}>
        {order.lines
          .filter((l) => l.quantity > 0)
          .map((l) => (
            <View key={l.variantId} style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }}>
              <View style={{ width: 44, height: 44, borderRadius: theme.radius.sm, overflow: 'hidden' }}>
                <ProductThumb name={l.productName} imageUrl={l.imageUrl} color={l.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  variant="bodyStrong"
                  numberOfLines={1}
                  onPress={l.pricing === 'amount' ? undefined : () => openProduct(l.productSlug)}
                  accessibilityRole={l.pricing === 'amount' ? 'text' : 'link'}
                >
                  {l.productName}
                </Text>
                <Text variant="caption" color="textMuted">
                  {l.pricing === 'amount'
                    ? `Marché local${l.variantLabel ? ` · ${l.variantLabel}` : ''}`
                    : `${l.quantity} × ${l.variantLabel}`}
                </Text>
              </View>
              <Text variant="bodyStrong">{formatFCFA(l.lineTotal)}</Text>
            </View>
          ))}
        <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: theme.spacing.xs }} />
        <Row label="Sous-total" value={formatFCFA(order.subtotal)} />
        {order.fulfillment === 'delivery' ? (
          <Row label="Livraison" value={order.deliveryFee === 0 ? 'Offerte' : formatFCFA(order.deliveryFee)} />
        ) : null}
        {order.discountTotal > 0 ? (
          <Row
            label={
              order.promoCode
                ? `Code promo ${order.promoCode}`
                : order.total === order.deliveryFee && order.discountTotal === order.subtotal
                  ? 'Payé par votre carnet'
                  : 'Remises'
            }
            value={`-${formatFCFA(order.discountTotal)}`}
          />
        ) : null}
        {order.deliveryBonus > 0 ? <Row label="Bonus Mobile Money (livraison)" value={`-${formatFCFA(order.deliveryBonus)}`} /> : null}
        {order.storeCreditUsed > 0 ? <Row label="Avoir utilisé" value={`-${formatFCFA(order.storeCreditUsed)}`} /> : null}
        <Row label="Total" value={formatFCFA(order.total)} strong />
      </Card>

      <Card title="Paiement">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
          <PaymentLogo method={order.payment.method} />
          <Text variant="bodyStrong">{paymentMethodLabels[order.payment.method]}</Text>
        </View>
        <Text variant="caption" color="textMuted">
          {order.payment.status === 'succeeded'
            ? 'Payé'
            : order.payment.status === 'refunded'
              ? 'Remboursement en cours'
              : order.payment.method === 'cash_on_delivery'
                ? 'À régler au livreur'
                : order.payment.method === 'pay_at_agency'
                  ? 'À régler en agence'
                  : order.payment.method === 'credit'
                    ? 'À rembourser chaque jour depuis « Mon crédit »'
                    : 'Non payé'}
        </Text>
        {order.payment.method === 'credit' && order.status !== 'cancelled' ? (
          <Button label="Voir mon crédit" variant="ghost" onPress={() => router.push('/credit')} />
        ) : null}
      </Card>

      <View style={{ gap: theme.spacing.sm }}>
        <Button label="Commander à nouveau" variant="secondary" loading={reorder.isPending} onPress={onReorder} />
        <Button label="Enregistrer comme liste d’achats" variant="ghost" onPress={() => setSaveAsList(true)} />
        <Button label={receiptButtonLabel(order)} variant="ghost" loading={sharing} disabled={sharing} onPress={onReceipt} />
        <OrderClaims orderId={order.id} orderNumber={order.orderNumber} status={order.status} />
        {['pending_payment', 'payment_failed', 'confirmed', 'preparing'].includes(order.status) ? (
          <Text variant="caption" color="textMuted" align="center">
            Besoin d’annuler ou de modifier cette commande ?{' '}
            <Text variant="caption" color="primary" accessibilityRole="link" onPress={() => router.push('/aide')}>
              Contactez votre agence AfriSime
            </Text>
            .
          </Text>
        ) : null}
      </View>
      <SaveOrderAsListSheet
        visible={saveAsList}
        onClose={() => setSaveAsList(false)}
        orderId={order.id}
        defaultName={`Comme la commande ${order.orderNumber}`}
      />
    </ScrollView>
  );
}
