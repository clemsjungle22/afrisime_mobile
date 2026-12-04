import Ionicons from '@expo/vector-icons/Ionicons';
import { formatFCFA, REFERRAL_STATUS_LABELS, type Referral } from '@afrisime/shared';
import { useState } from 'react';
import { RefreshControl, Share, View } from 'react-native';
import { Badge, type BadgeTone, Button, ErrorState, Screen, Skeleton, Text, TextField } from '@/components/ui';
import { useRefetchOnFocus } from '@/lib/useRefetchOnFocus';
import { showSnackbar } from '@/stores/snackbar';
import { useTheme } from '@/theme';
import { useClaimReferral, useReferral } from '../hooks';

const TONES: Record<Referral['referees'][number]['status'], BadgeTone> = {
  pending: 'warning',
  rewarded: 'success',
  cancelled: 'neutral',
};

/** Parrainage : mon code à partager, mes filleuls, et le code de mon parrain si je n'ai pas encore commandé. */
export function ReferralScreen() {
  const theme = useTheme();
  const referral = useReferral();
  useRefetchOnFocus(referral.refetch);

  if (referral.isPending) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <Skeleton height={200} radius={theme.radius.xl} />
        <Skeleton height={60} />
      </View>
    );
  }
  if (referral.isError) return <ErrorState error={referral.error} onRetry={() => void referral.refetch()} />;
  const data = referral.data;

  return (
    <Screen
      scroll
      edges={[]}
      refreshControl={
        <RefreshControl
          refreshing={referral.isRefetching}
          onRefresh={() => void referral.refetch()}
          colors={[theme.colors.primary]}
          tintColor={theme.colors.primary}
        />
      }
    >
      <View style={{ gap: theme.spacing.xl }}>
        {data.enabled ? <ShareCard referral={data} /> : (
          <View style={{ padding: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.warningSoft }}>
            <Text color="warning">Le parrainage est suspendu pour le moment.</Text>
          </View>
        )}
        {data.canClaim ? <ClaimCard referral={data} /> : null}
        {data.sponsor ? (
          <Text color="textMuted">
            Votre parrain : {data.sponsor.name} · {REFERRAL_STATUS_LABELS[data.sponsor.status].toLowerCase()}
          </Text>
        ) : null}
        <Referees referral={data} />
      </View>
    </Screen>
  );
}

function ShareCard({ referral }: { referral: Referral }) {
  const theme = useTheme();
  const both = referral.referrerReward > 0 && referral.refereeReward > 0;
  const headline = both
    ? `${formatFCFA(referral.referrerReward)} pour vous, ${formatFCFA(referral.refereeReward)} pour votre proche`
    : referral.referrerReward > 0
      ? `${formatFCFA(referral.referrerReward)} d’avoir pour chaque proche parrainé`
      : `${formatFCFA(referral.refereeReward)} offerts à votre proche`;
  const minimum = referral.minOrderAmount > 0 ? ` d’au moins ${formatFCFA(referral.minOrderAmount)}` : '';
  const message =
    `Je fais mes courses sur AfriSime. Avec mon code ${referral.code}` +
    (referral.refereeReward > 0 ? `, tu reçois ${formatFCFA(referral.refereeReward)} d’avoir` : '') +
    ` dès ta première commande livrée${minimum}. Saisis-le dans l’app, rubrique Compte › Parrainage, avant ta première commande.`;

  return (
    <View style={{ gap: theme.spacing.md, padding: theme.spacing.xl, borderRadius: theme.radius.xl, backgroundColor: theme.colors.primary }}>
      <Ionicons name="gift" size={32} color={theme.colors.onPrimary} />
      <Text variant="title" style={{ color: theme.colors.onPrimary }}>
        {headline}
      </Text>
      <Text style={{ color: theme.colors.onPrimary }}>
        Partagez votre code. Votre proche le saisit avant sa première commande ; vous êtes récompensés quand elle est
        livrée{minimum}.
      </Text>
      <View
        style={{
          alignItems: 'center',
          paddingVertical: theme.spacing.md,
          borderRadius: theme.radius.md,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: theme.colors.onPrimary,
        }}
      >
        <Text variant="title" selectable style={{ color: theme.colors.onPrimary, letterSpacing: 2 }} accessibilityLabel={`Votre code : ${referral.code}`}>
          {referral.code}
        </Text>
      </View>
      <Button
        label="Partager mon code"
        variant="accent"
        icon={<Ionicons name="share-social" size={20} color={theme.colors.onAccent} />}
        onPress={() => void Share.share({ message }).catch(() => undefined)}
      />
      {referral.maxPerYear > 0 && referral.referrerReward > 0 ? (
        <Text variant="caption" style={{ color: theme.colors.onPrimary }}>
          {referral.rewardedThisYear} / {referral.maxPerYear} parrainages récompensés sur 12 mois.
        </Text>
      ) : null}
    </View>
  );
}

function ClaimCard({ referral }: { referral: Referral }) {
  const theme = useTheme();
  const claim = useClaimReferral();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    setError(null);
    claim.mutate(code, {
      onSuccess: () => showSnackbar({ message: 'Code enregistré. Votre avoir arrive après votre première commande livrée.' }),
      onError: (e) => setError(e.message),
    });
  };
  return (
    <View style={{ gap: theme.spacing.md, padding: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface }}>
      <Text variant="subtitle">Un proche vous a parrainé ?</Text>
      <Text color="textMuted">
        Saisissez son code avant votre première commande
        {referral.refereeReward > 0 ? ` : vous recevrez ${formatFCFA(referral.refereeReward)} d’avoir` : ''}.
      </Text>
      <TextField
        label="Code de parrainage"
        value={code}
        onChangeText={(v) => setCode(v.toUpperCase())}
        placeholder="Ex. KOSSI-7K2P"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={16}
        error={error ?? undefined}
      />
      <Button label="Valider le code" variant="secondary" loading={claim.isPending} disabled={code.trim().length < 4 || claim.isPending} onPress={submit} />
    </View>
  );
}

function Referees({ referral }: { referral: Referral }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="subtitle">Mes filleuls</Text>
      {referral.referees.length === 0 ? (
        <Text color="textMuted">Personne n’a encore utilisé votre code.</Text>
      ) : (
        referral.referees.map((r) => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
            <Ionicons name="person-circle-outline" size={28} color={theme.colors.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{r.name}</Text>
              <Badge label={REFERRAL_STATUS_LABELS[r.status]} tone={TONES[r.status]} />
            </View>
            {r.reward > 0 ? (
              <Text variant="bodyStrong" color="primary">
                +{formatFCFA(r.reward)}
              </Text>
            ) : null}
          </View>
        ))
      )}
    </View>
  );
}
