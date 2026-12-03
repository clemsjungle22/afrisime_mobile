import Ionicons from '@expo/vector-icons/Ionicons';
import type { FaqItem, SupportContact } from '@afrisime/shared';
import { type ComponentProps, useState } from 'react';
import { Linking, RefreshControl, ScrollView, View } from 'react-native';
import { Button, ErrorState, PressableScale, Skeleton, Text } from '@/components/ui';
import { showSnackbar } from '@/stores/snackbar';
import { useTheme } from '@/theme';
import { useSupportInfo } from '../hooks';

async function open(url: string, fallback: string) {
  try {
    await Linking.openURL(url);
  } catch {
    showSnackbar({ message: fallback });
  }
}

export const openWhatsApp = (number: string, text?: string) =>
  open(
    `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`,
    'WhatsApp ne s’ouvre pas sur ce téléphone.',
  );

export const callNumber = (phone: string) =>
  open(`tel:${phone.replace(/[^\d+]/g, '')}`, 'Appel impossible depuis ce téléphone.');

/** Aide et contact : WhatsApp ou appel vers l'agence du client, questions fréquentes. */
export function SupportScreen() {
  const theme = useTheme();
  const info = useSupportInfo();

  if (info.isPending) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <Skeleton height={150} radius={theme.radius.xl} />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={56} radius={theme.radius.lg} />
        ))}
      </View>
    );
  }
  if (info.isError) return <ErrorState error={info.error} onRetry={() => void info.refetch()} />;

  return (
    <ScrollView
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg, paddingBottom: theme.spacing.xxl }}
      refreshControl={
        <RefreshControl
          refreshing={info.isRefetching}
          onRefresh={() => void info.refetch()}
          colors={[theme.colors.primary]}
          tintColor={theme.colors.primary}
        />
      }
    >
      <ContactCard contact={info.data.contact} />
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Questions fréquentes</Text>
        {info.data.faq.map((item) => (
          <FaqRow key={item.id} item={item} />
        ))}
      </View>
      <Text variant="caption" color="textMuted" align="center">
        Un souci avec une commande ? Ouvrez-la dans « Mes commandes » et touchez « Signaler un problème ».
      </Text>
    </ScrollView>
  );
}

function ContactCard({ contact }: { contact: SupportContact | null }) {
  const theme = useTheme();
  return (
    <View
      style={{
        gap: theme.spacing.md,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.xl,
        backgroundColor: theme.colors.surface,
        boxShadow: theme.shadows.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.primarySoft,
          }}
        >
          <Ionicons name="headset-outline" size={22} color={theme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{contact ? contact.name : 'Service client AfriSime'}</Text>
          <Text variant="caption" color="textMuted">
            {contact?.source === 'agency' ? 'Votre agence' : 'Nous sommes là pour vous aider'}
            {contact?.openingHours ? ` · ${contact.openingHours}` : ''}
          </Text>
        </View>
      </View>
      {contact ? (
        <View style={{ gap: theme.spacing.sm }}>
          {contact.whatsapp ? (
            <Button
              label="Écrire sur WhatsApp"
              size="lg"
              fullWidth
              onPress={() => void openWhatsApp(contact.whatsapp!, 'Bonjour AfriSime, ')}
              icon={<Ionicons name="logo-whatsapp" size={20} color={theme.colors.onPrimary} />}
            />
          ) : null}
          {contact.phone ? (
            <Button
              label="Appeler"
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => void callNumber(contact.phone!)}
              icon={<Ionicons name="call-outline" size={20} color={theme.colors.onPrimarySoft} />}
            />
          ) : null}
        </View>
      ) : (
        <Text color="textMuted">
          Rendez-vous dans votre agence AfriSime : l’équipe vous répondra sur place.
        </Text>
      )}
    </View>
  );
}

function FaqRow({ item }: { item: FaqItem }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const icon: ComponentProps<typeof Ionicons>['name'] = open ? 'chevron-up' : 'chevron-down';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={item.question}
      onPress={() => setOpen((v) => !v)}
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surface,
        boxShadow: theme.shadows.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {item.question}
        </Text>
        <Ionicons name={icon} size={18} color={theme.colors.textMuted} />
      </View>
      {open ? <Text color="textMuted">{item.answer}</Text> : null}
    </PressableScale>
  );
}
