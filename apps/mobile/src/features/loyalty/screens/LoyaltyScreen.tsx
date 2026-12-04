import Ionicons from '@expo/vector-icons/Ionicons';
import { earnRuleLabel, formatFCFA, type Loyalty } from '@afrisime/shared';
import { router } from 'expo-router';
import { FlatList, RefreshControl, View } from 'react-native';
import { Button, EmptyState, ErrorState, Skeleton, Text } from '@/components/ui';
import { useRefetchOnFocus } from '@/lib/useRefetchOnFocus';
import { showSnackbar } from '@/stores/snackbar';
import { useTheme } from '@/theme';
import { useConvertPoints, useLoyalty } from '../hooks';

const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lome' });
const pts = (n: number) => `${n} point${Math.abs(n) > 1 ? 's' : ''}`;

/** Mes points : solde, conversion en avoir, règles du programme et historique. */
export function LoyaltyScreen() {
  const theme = useTheme();
  const loyalty = useLoyalty();
  useRefetchOnFocus(loyalty.refetch);

  if (loyalty.isPending) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <Skeleton height={170} radius={theme.radius.xl} />
        <Skeleton height={60} />
        <Skeleton height={60} />
      </View>
    );
  }
  if (loyalty.isError) return <ErrorState error={loyalty.error} onRetry={() => void loyalty.refetch()} />;
  const data = loyalty.data;

  return (
    <FlatList
      data={data.entries}
      keyExtractor={(e) => e.id}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
      refreshControl={
        <RefreshControl
          refreshing={loyalty.isRefetching}
          onRefresh={() => void loyalty.refetch()}
          colors={[theme.colors.primary]}
          tintColor={theme.colors.primary}
        />
      }
      ListHeaderComponent={<Header loyalty={data} />}
      ListEmptyComponent={
        <EmptyState
          icon="star-outline"
          title="Pas encore de points"
          description="Vos points arrivent quand une commande est livrée ou retirée en agence."
        />
      }
      renderItem={({ item }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
          <Ionicons
            name={item.points > 0 ? 'add-circle' : 'remove-circle'}
            size={22}
            color={item.points > 0 ? theme.colors.primary : theme.colors.textMuted}
          />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{item.label}</Text>
            <Text variant="caption" color="textMuted">
              {dateFmt.format(new Date(item.at))}
              {item.expiresAt ? ` · valables jusqu’au ${dateFmt.format(new Date(item.expiresAt))}` : ''}
            </Text>
          </View>
          <Text variant="bodyStrong" color={item.points > 0 ? 'primary' : 'text'}>
            {item.points > 0 ? '+' : '−'}
            {Math.abs(item.points)}
          </Text>
        </View>
      )}
    />
  );
}

function Header({ loyalty }: { loyalty: Loyalty }) {
  const theme = useTheme();
  const convert = useConvertPoints();
  const missing = Math.max(0, loyalty.minRedeemPoints - loyalty.balance);
  const canConvert = loyalty.enabled && missing === 0;

  const onConvert = () =>
    convert.mutate(loyalty.balance, {
      onSuccess: (after) =>
        showSnackbar({
          message: `${formatFCFA((loyalty.balance - after.balance) * loyalty.pointValue)} ajoutés à votre avoir.`,
          actionLabel: 'Voir',
          onAction: () => router.push('/avoir'),
        }),
      onError: (e) => showSnackbar({ message: e.message }),
    });

  return (
    <View style={{ gap: theme.spacing.lg, marginBottom: theme.spacing.md }}>
      <View
        style={{
          gap: theme.spacing.xs,
          padding: theme.spacing.xl,
          borderRadius: theme.radius.xl,
          backgroundColor: theme.colors.primary,
        }}
      >
        <Text style={{ color: theme.colors.onPrimary }}>Mes points</Text>
        <Text variant="display" style={{ color: theme.colors.onPrimary }} accessibilityLabel={`${pts(loyalty.balance)}`}>
          {loyalty.balance}
        </Text>
        <Text style={{ color: theme.colors.onPrimary }}>soit {formatFCFA(loyalty.balanceValue)} d’avoir</Text>
        {loyalty.nextExpiry ? (
          <Text variant="caption" style={{ color: theme.colors.onPrimary }}>
            {pts(loyalty.nextExpiry.points)} expirent le {dateFmt.format(new Date(loyalty.nextExpiry.at))}
          </Text>
        ) : null}
      </View>

      {!loyalty.enabled ? (
        <View style={{ padding: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.warningSoft }}>
          <Text color="warning">Le programme de fidélité est suspendu pour le moment. Vos points restent sur votre compte.</Text>
        </View>
      ) : canConvert ? (
        <Button
          label={`Convertir ${pts(loyalty.balance)} en ${formatFCFA(loyalty.balanceValue)}`}
          loading={convert.isPending}
          disabled={convert.isPending}
          onPress={onConvert}
        />
      ) : (
        <View style={{ gap: theme.spacing.xs, padding: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface }}>
          <Text variant="bodyStrong">Encore {pts(missing)} pour votre premier bon</Text>
          <Text variant="caption" color="textMuted">
            À partir de {pts(loyalty.minRedeemPoints)}, convertissez-les en {formatFCFA(loyalty.minRedeemPoints * loyalty.pointValue)} d’avoir.
          </Text>
        </View>
      )}

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Comment ça marche</Text>
        <Rule icon="bag-check-outline" text={`${earnRuleLabel(loyalty, formatFCFA)}, à la livraison ou au retrait.`} />
        <Rule icon="swap-horizontal-outline" text={`1 point = ${formatFCFA(loyalty.pointValue)} d’avoir, déduit de la commande de votre choix.`} />
        {loyalty.expiryMonths > 0 ? (
          <Rule icon="time-outline" text={`Les points sont valables ${loyalty.expiryMonths} mois.`} />
        ) : null}
        <Rule icon="gift-outline" text="Parrainez vos proches pour gagner de l’avoir." onPress={() => router.push('/parrainage')} />
      </View>

      <Text variant="subtitle">Historique</Text>
    </View>
  );
}

function Rule({
  icon,
  text,
  onPress,
}: {
  icon: 'bag-check-outline' | 'swap-horizontal-outline' | 'time-outline' | 'gift-outline';
  text: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
      <Ionicons name={icon} size={20} color={theme.colors.primary} />
      <Text style={{ flex: 1 }} onPress={onPress} color={onPress ? 'primary' : 'text'}>
        {text}
      </Text>
    </View>
  );
}
