import { type Claim, CLAIM_REASON_LABELS, CLAIM_STATUS_LABELS, type OrderStatus, canClaimOrder, isClaimOpen } from '@afrisime/shared';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Badge, type BadgeTone, Button, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { useOrderClaims } from '../hooks';

const TONES: Record<Claim['status'], BadgeTone> = {
  open: 'info',
  in_progress: 'warning',
  resolved: 'success',
  rejected: 'neutral',
};

const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Africa/Lome' });

/** Réclamations d'une commande (réponse de l'équipe comprise) et bouton « Signaler un problème ». */
export function OrderClaims({
  orderId,
  orderNumber,
  status,
}: {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
}) {
  const theme = useTheme();
  const claims = useOrderClaims(orderId);
  if (!canClaimOrder(status)) return null;
  const items = claims.data?.items ?? [];
  const pending = items.some((c) => isClaimOpen(c.status));

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {items.map((c) => (
        <View
          key={c.id}
          style={{
            gap: theme.spacing.xs,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.lg,
            backgroundColor: theme.colors.surface,
            boxShadow: theme.shadows.sm,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm }}>
            <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
              {CLAIM_REASON_LABELS[c.reason]}
            </Text>
            <Badge label={CLAIM_STATUS_LABELS[c.status]} tone={TONES[c.status]} />
          </View>
          <Text variant="caption" color="textMuted">
            Signalé le {dateFmt.format(new Date(c.createdAt))}
            {c.photoCount > 0 ? ` · ${c.photoCount} photo${c.photoCount > 1 ? 's' : ''}` : ''}
          </Text>
          <Text color="textMuted" numberOfLines={3}>
            « {c.message} »
          </Text>
          {c.response ? (
            <View style={{ marginTop: theme.spacing.xs, padding: theme.spacing.md, borderRadius: theme.radius.md, backgroundColor: theme.colors.primarySoft }}>
              <Text variant="label" color="onPrimarySoft">
                Réponse de l’équipe
              </Text>
              <Text color="onPrimarySoft">{c.response}</Text>
            </View>
          ) : null}
        </View>
      ))}
      {pending ? null : (
        <Button
          label="Signaler un problème"
          variant="ghost"
          onPress={() => router.push({ pathname: '/reclamation/[orderId]', params: { orderId, orderNumber } })}
        />
      )}
    </View>
  );
}
