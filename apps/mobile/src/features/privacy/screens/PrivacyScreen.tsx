import Ionicons from '@expo/vector-icons/Ionicons';
import { DELETE_ACCOUNT_CONFIRMATION, formatFCFA, LEGAL_ENTITY, type AccountDeletionCheck } from '@afrisime/shared';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Switch, View } from 'react-native';
import { isApiError } from '@/api/errors';
import { BottomSheet, Button, ErrorState, Screen, Skeleton, Text, TextField } from '@/components/ui';
import { useMe, useUpdateProfile } from '@/features/auth/hooks';
import { showSnackbar } from '@/stores/snackbar';
import { useTheme } from '@/theme';
import { useDeleteAccount, useDeletionCheck } from '../hooks';

const errorMessage = (e: unknown) =>
  isApiError(e) && !e.isNetwork ? e.message : 'Connexion instable. Vérifiez votre réseau puis réessayez.';

/** Compte › Confidentialité : offres, documents, droits sur les données et suppression du compte. */
export function PrivacyScreen() {
  const theme = useTheme();
  return (
    <Screen scroll edges={['bottom']}>
      <View style={{ gap: theme.spacing.xl }}>
        <MarketingSection />
        <Section title="Documents">
          <LinkRow label="Conditions générales" onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'cgu' } })} />
          <LinkRow
            label="Politique de confidentialité"
            onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'confidentialite' } })}
          />
        </Section>
        <Section title="Vos données">
          <Text color="textMuted">
            Vous pouvez demander une copie de vos données, leur correction ou vous opposer à leur utilisation en écrivant à{' '}
            {LEGAL_ENTITY.privacyEmail} ou auprès de votre agence. Réponse sous un mois.
          </Text>
        </Section>
        <DeletionSection />
      </View>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="subtitle" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function LinkRow({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Button
      label={label}
      variant="ghost"
      onPress={onPress}
      icon={<Ionicons name="document-text-outline" size={20} color={theme.colors.primary} />}
      style={{ justifyContent: 'flex-start' }}
    />
  );
}

function MarketingSection() {
  const theme = useTheme();
  const me = useMe();
  const update = useUpdateProfile();
  const value = update.isPending ? (update.variables?.consents?.marketing ?? false) : (me.data?.consents.marketing ?? false);
  const onChange = (marketing: boolean) =>
    update.mutate(
      { consents: { marketing } },
      {
        onSuccess: () =>
          showSnackbar({ message: marketing ? 'Vous recevrez nos offres et promotions.' : 'Vous ne recevrez plus nos offres.' }),
        onError: (e) => showSnackbar({ message: errorMessage(e) }),
      },
    );
  return (
    <Section title="Offres et promotions">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <Text style={{ flex: 1 }} color="textMuted">
          Recevoir nos offres, promotions et nouveautés. Les messages sur vos commandes, paiements et échéances restent envoyés.
        </Text>
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={!me.data || update.isPending}
          accessibilityLabel="Recevoir les offres et promotions AfriSime"
          trackColor={{ true: theme.colors.primary, false: theme.colors.border }}
        />
      </View>
    </Section>
  );
}

function DeletionSection() {
  const theme = useTheme();
  const check = useDeletionCheck();
  const [open, setOpen] = useState(false);

  return (
    <Section title="Supprimer mon compte">
      <Text color="textMuted">
        Votre profil, vos adresses, vos favoris, vos listes et vos photos d’identité sont effacés, et vous êtes déconnecté
        de tous vos appareils. Vos commandes et paiements sont conservés sans votre nom, pour la durée imposée par la loi.
      </Text>
      {check.isPending ? (
        <Skeleton height={48} />
      ) : check.isError ? (
        <ErrorState error={check.error} onRetry={() => void check.refetch()} />
      ) : check.data.canDelete ? (
        <>
          <Losses check={check.data} />
          <Button
            label="Supprimer mon compte"
            variant="danger"
            onPress={() => setOpen(true)}
            icon={<Ionicons name="trash-outline" size={20} color={theme.colors.textInverse} />}
          />
        </>
      ) : (
        <View style={{ gap: theme.spacing.sm, padding: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.warningSoft }}>
          <Text variant="bodyStrong" color="warning">
            Suppression impossible pour le moment
          </Text>
          {check.data.blockers.map((b) => (
            <Text key={b.kind} color="warning">
              • {b.message}
            </Text>
          ))}
        </View>
      )}
      {check.data?.canDelete ? <ConfirmSheet visible={open} onClose={() => setOpen(false)} check={check.data} /> : null}
    </Section>
  );
}

function Losses({ check }: { check: AccountDeletionCheck }) {
  if (check.storeCredit === 0 && check.points === 0) return null;
  const parts = [
    check.storeCredit > 0 ? `${formatFCFA(check.storeCredit)} d’avoir` : null,
    check.points > 0 ? `${check.points.toLocaleString('fr-FR')} point${check.points > 1 ? 's' : ''} de fidélité` : null,
  ].filter(Boolean);
  return (
    <Text variant="bodyStrong" color="error">
      Vous perdrez {parts.join(' et ')}. Pensez à les utiliser avant.
    </Text>
  );
}

function ConfirmSheet({ visible, onClose, check }: { visible: boolean; onClose: () => void; check: AccountDeletionCheck }) {
  const theme = useTheme();
  const remove = useDeleteAccount();
  const [typed, setTyped] = useState('');
  const ready = typed.trim().toUpperCase() === DELETE_ACCOUNT_CONFIRMATION;
  const submit = () =>
    remove.mutate(typed, {
      onSuccess: () => {
        onClose();
        router.replace('/');
        showSnackbar({ message: 'Votre compte a été supprimé.' });
      },
    });
  return (
    <BottomSheet
      visible={visible}
      title="Supprimer définitivement ?"
      onClose={() => {
        if (!remove.isPending) onClose();
      }}
      footer={
        <Button
          label="Supprimer mon compte"
          variant="danger"
          loading={remove.isPending}
          disabled={!ready || remove.isPending}
          onPress={submit}
        />
      }
    >
      <View style={{ gap: theme.spacing.md }}>
        <Text>
          Cette action est irréversible. Vous pourrez recréer un compte avec le même numéro, mais il repartira de zéro.
        </Text>
        <Losses check={check} />
        <TextField
          label={`Écrivez ${DELETE_ACCOUNT_CONFIRMATION} pour confirmer`}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          error={remove.isError ? errorMessage(remove.error) : undefined}
        />
      </View>
    </BottomSheet>
  );
}
